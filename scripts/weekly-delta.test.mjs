#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { compareSnapshots } from "./weekly-delta.mjs";

const NOW = "2026-01-15T00:00:00.000Z";
const FRESH = "2026-01-14T00:00:00.000Z";
const OLD = "2026-01-01T00:00:00.000Z"; // 14 days before NOW

function fixturePrevious() {
  return {
    capturedAt: "2026-01-08T00:00:00.000Z",
    models: {
      "price-model": { status: "active", priceUsd: 2.5, checkedAt: FRESH },
      "context-model": { status: "active", contextWindow: 128000, checkedAt: FRESH },
      "output-model": { status: "active", maxOutput: 4096, checkedAt: FRESH },
      "effort-model": { status: "active", efforts: ["low", "high"], checkedAt: FRESH },
      "retired-model": { status: "active", checkedAt: FRESH },
      "deprecated-model": { status: "active", checkedAt: FRESH },
      "conflict-model": { status: "active", priceUsd: 1, checkedAt: FRESH },
      "unchanged-model": { status: "active", priceUsd: 5, efforts: ["low"], checkedAt: FRESH },
      "stale-model": { status: "active", priceUsd: 5, checkedAt: OLD },
      "gone-model": { status: "active", checkedAt: FRESH },
    },
    sources: {
      "source-down": { status: "ok", checkedAt: FRESH },
    },
    providers: {
      "provider-x": { status: "active", checkedAt: FRESH },
    },
  };
}

function fixtureNext() {
  return {
    capturedAt: NOW,
    models: {
      "price-model": { status: "active", price: 3, checkedAt: FRESH },
      "context-model": { status: "active", context: 256000, checkedAt: FRESH },
      "output-model": { status: "active", maxTokens: 8192, checkedAt: FRESH },
      "effort-model": { status: "active", efforts: ["medium", "high"], checkedAt: FRESH },
      "retired-model": { status: "retired", checkedAt: FRESH },
      "deprecated-model": { status: "announced-deprecated", checkedAt: FRESH },
      "conflict-model": { status: "active", priceUsd: 1, conflicts: [{ field: "price", values: [1, 2] }], checkedAt: FRESH },
      "unchanged-model": { status: "active", priceUsd: 5, efforts: ["low"], checkedAt: FRESH },
      "stale-model": { status: "active", priceUsd: 5, checkedAt: OLD },
      "tombstone-model": { status: "removed", checkedAt: FRESH },
      // "gone-model" absent: next is not complete and not partial -> source-unavailable
    },
    sources: {
      "source-down": { status: "unavailable", checkedAt: FRESH },
    },
    // providers section missing entirely -> stale-observation, never removal
  };
}

function byKey(result) {
  return Object.fromEntries(result.changes.map((c) => [`${c.section}/${c.id}`, c]));
}

test("fixture pair exercises every change class", () => {
  const result = compareSnapshots(fixturePrevious(), fixtureNext(), { now: NOW, maxAgeDays: 7 });
  assert.equal(result.shadowOnly, true);
  assert.equal(result.tool, "weekly-delta");
  assert.equal(result.failedRefresh, false);
  assert.equal(result.generatedAt, NOW);
  const byId = byKey(result);
  assert.equal(byId["models/price-model"]?.class, "confirmed-change");
  assert.equal(byId["models/context-model"]?.class, "confirmed-change");
  assert.equal(byId["models/output-model"]?.class, "confirmed-change");
  assert.equal(byId["models/effort-model"]?.class, "confirmed-change");
  assert.equal(byId["models/retired-model"]?.class, "verified-retirement");
  assert.equal(byId["models/deprecated-model"]?.class, "announced-deprecation");
  assert.equal(byId["models/conflict-model"]?.class, "new-conflict");
  assert.equal(byId["models/unchanged-model"]?.class, "unchanged");
  assert.equal(byId["models/stale-model"]?.class, "unchanged");
  assert.equal(byId["models/stale-model"]?.stale, true);
  assert.equal(byId["models/gone-model"]?.class, "source-unavailable");
  assert.equal(byId["models/tombstone-model"]?.class, "removed");
  assert.equal(byId["sources/source-down"]?.class, "source-unavailable");
  assert.equal(byId["providers/provider-x"]?.class, "stale-observation");
  const classes = new Set(result.changes.map((c) => c.class));
  for (const cls of ["added", "removed", "confirmed-change", "announced-deprecation", "verified-retirement", "stale-observation", "source-unavailable", "new-conflict", "unchanged"]) {
    if (cls === "added") continue;
    assert.ok(classes.has(cls), `fixture missing class ${cls}`);
  }
  assert.equal(result.summary["confirmed-change"], 4);
  assert.equal(result.summary["source-unavailable"], 2);
  assert.equal(result.summary["unchanged"], 2);
});

test("fixture pair also covers added for a plain new id", () => {
  const next = fixtureNext();
  next.models["brand-new"] = { status: "active", checkedAt: FRESH };
  const result = compareSnapshots(fixturePrevious(), next, { now: NOW, maxAgeDays: 7 });
  assert.equal(byKey(result)["models/brand-new"]?.class, "added");
});

test("field diffs carry exact from/to for price, context and output", () => {
  const result = compareSnapshots(fixturePrevious(), fixtureNext(), { now: NOW, maxAgeDays: 7 });
  const byId = byKey(result);
  assert.deepEqual(byId["models/price-model"]?.fields, { price: { from: 2.5, to: 3 } });
  assert.deepEqual(byId["models/context-model"]?.fields, { context: { from: 128000, to: 256000 } });
  assert.deepEqual(byId["models/output-model"]?.fields, { output: { from: 4096, to: 8192 } });
});

test("effort arrays are compared as sets (add/remove, order-insensitive)", () => {
  const result = compareSnapshots(fixturePrevious(), fixtureNext(), { now: NOW, maxAgeDays: 7 });
  assert.deepEqual(byKey(result)["models/effort-model"]?.fields, { efforts: { from: ["high", "low"], to: ["high", "medium"] } });
  const reordered = compareSnapshots(
    { models: { m: { efforts: ["low", "high"], checkedAt: FRESH } } },
    { models: { m: { efforts: ["high", "low", "high"], checkedAt: FRESH } }, capturedAt: NOW },
    { now: NOW, maxAgeDays: 7 },
  );
  assert.equal(reordered.changes[0]?.class, "unchanged");
});

test("tombstone retired is verified-retirement, announced deprecation stays distinct", () => {
  const prev = { models: { a: { status: "active" }, b: { status: "active" }, c: { status: "active" } } };
  const next = {
    models: {
      a: { status: "deprecated-retired" },
      b: { status: "deprecated" },
      c: { status: "announced-deprecated" },
    },
  };
  const byId = byKey(compareSnapshots(prev, next, { now: NOW }));
  assert.equal(byId["models/a"]?.class, "verified-retirement");
  assert.equal(byId["models/b"]?.class, "announced-deprecation");
  assert.equal(byId["models/c"]?.class, "announced-deprecation");
});

test("absent id is removed only when next.complete===true asserts completeness", () => {
  const prev = { models: { gone: { status: "active" }, kept: { status: "active" } } };
  const incomplete = compareSnapshots(prev, { models: { kept: { status: "active" } } }, { now: NOW });
  assert.equal(byKey(incomplete)["models/gone"]?.class, "source-unavailable");
  assert.equal(incomplete.summary["removed"], 0);
  const complete = compareSnapshots(prev, { complete: true, models: { kept: { status: "active" } } }, { now: NOW });
  assert.equal(byKey(complete)["models/gone"]?.class, "removed");
});

test("partial next or missing section yields stale-observation and zero removals from that section", () => {
  const prev = { models: { gone: { status: "active" } }, providers: { p: { status: "active" } } };
  const partial = compareSnapshots(prev, { partial: true, complete: true, models: {} }, { now: NOW });
  assert.equal(byKey(partial)["models/gone"]?.class, "stale-observation");
  assert.equal(byKey(partial)["providers/p"]?.class, "stale-observation");
  assert.equal(partial.summary["removed"], 0);
});

test("failed refresh (next=null) marks every previous id source-unavailable with zero removals", () => {
  const result = compareSnapshots(fixturePrevious(), null, { now: NOW });
  assert.equal(result.failedRefresh, true);
  assert.equal(result.shadowOnly, true);
  assert.equal(result.generatedAt, NOW);
  assert.equal(result.summary["removed"], 0);
  assert.equal(result.summary["source-unavailable"], result.changes.length);
  assert.ok(result.changes.length > 0);
  assert.ok(result.changes.every((c) => c.class === "source-unavailable"));
  for (const bad of [undefined, "down", 42, []]) {
    const r = compareSnapshots(fixturePrevious(), bad, { now: NOW });
    assert.equal(r.failedRefresh, true, `next=${String(bad)}`);
    assert.equal(r.summary["removed"], 0);
  }
});

test("stale flag comes from injected now, class stays unchanged when nothing else differs", () => {
  const prev = { models: { m: { status: "active", checkedAt: OLD } } };
  const next = { capturedAt: NOW, models: { m: { status: "active", checkedAt: OLD } } };
  const stale = compareSnapshots(prev, next, { now: NOW, maxAgeDays: 7 });
  assert.equal(stale.changes[0]?.class, "unchanged");
  assert.equal(stale.changes[0]?.stale, true);
  const fresh = compareSnapshots(prev, next, { now: "2026-01-03T00:00:00.000Z", maxAgeDays: 7 });
  assert.equal(fresh.changes[0]?.stale, undefined);
});

test("generatedAt falls back to next.capturedAt then null, never wall-clock", () => {
  const noNow = compareSnapshots({}, { capturedAt: NOW, models: {} }, {});
  assert.equal(noNow.generatedAt, NOW);
  const neither = compareSnapshots({}, { models: {} }, {});
  assert.equal(neither.generatedAt, null);
  const failed = compareSnapshots({ models: { m: {} } }, null, {});
  assert.equal(failed.generatedAt, null);
});

test("inputs are never mutated (deep-frozen snapshots)", () => {
  const deepFreeze = (v) => {
    if (v && typeof v === "object") { for (const child of Object.values(v)) deepFreeze(child); Object.freeze(v); }
    return v;
  };
  const prev = deepFreeze(fixturePrevious());
  const next = deepFreeze(fixtureNext());
  const before = JSON.stringify({ prev, next });
  const result = compareSnapshots(prev, next, { now: NOW, maxAgeDays: 7 });
  assert.ok(result.changes.length > 0);
  assert.equal(JSON.stringify({ prev, next }), before);
});

test("output is deterministic: run twice deep-equal and sorted by section then id", () => {
  const first = compareSnapshots(fixturePrevious(), fixtureNext(), { now: NOW, maxAgeDays: 7 });
  const second = compareSnapshots(fixturePrevious(), fixtureNext(), { now: NOW, maxAgeDays: 7 });
  assert.deepEqual(first, second);
  const keys = first.changes.map((c) => `${c.section}\0${c.id}`);
  assert.deepEqual(keys, [...keys].sort());
});

test("CLI --json prints shadowOnly document and human default prints one line per change plus summary", () => {
  const dir = mkdtempSync(join(tmpdir(), "weekly-delta-"));
  try {
    const prevPath = join(dir, "prev.json");
    const nextPath = join(dir, "next.json");
    writeFileSync(prevPath, JSON.stringify(fixturePrevious()));
    writeFileSync(nextPath, JSON.stringify(fixtureNext()));
    const script = join(import.meta.dirname, "weekly-delta.mjs");
    const jsonRun = spawnSync(process.execPath, [script, prevPath, nextPath, "--now", NOW, "--json"], { encoding: "utf8" });
    assert.equal(jsonRun.status, 0, jsonRun.stderr);
    const doc = JSON.parse(jsonRun.stdout);
    assert.equal(doc.shadowOnly, true);
    assert.equal(doc.failedRefresh, false);
    const humanRun = spawnSync(process.execPath, [script, prevPath, nextPath, "--now", NOW], { encoding: "utf8" });
    assert.equal(humanRun.status, 0, humanRun.stderr);
    const lines = humanRun.stdout.trim().split("\n");
    assert.equal(lines.length, doc.changes.length + 1);
    assert.match(lines.at(-1), /^summary:/);
    assert.ok(readFileSync(prevPath, "utf8").includes("price-model"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
