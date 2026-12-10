#!/usr/bin/env node
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { applyCompaction, compareWithSettings, deriveContextPolicy, deriveForModel, modelsFromInventory, parseCountBounds, readPolicy, renderCompaction, summarize } from "./context-policy.mjs";

const policy = {
  hardCeilingTokens: 300000,
  targetTriggerTokens: 276000,
  preferredOperationalTokens: 256000,
  delegationThresholdTokens: 150000,
  reserveFloorTokens: 16384,
};

test("derives models from the runtime inventory alone, whatever catalogs exist on disk", () => {
  const inventory = {
    modelsMetadata: {
      "cliproxyapi/kimi-k3": { context: "1M", maxOut: "16.4K" },
      "cliproxyapi/gemini-embedding-2": { context: "8.2K", maxOut: "16.4K" },
      "cliproxyapi/no-window": { context: "", maxOut: "16.4K" },
    },
  };
  const models = modelsFromInventory(inventory);
  assert.deepEqual(models.map((model) => [model.route, model.context, model.maxOut, model.maxOutSource]), [
    ["cliproxyapi/kimi-k3", 1000000, 16450, "pi --list-models"],
    ["cliproxyapi/gemini-embedding-2", 8250, 16450, "pi --list-models"],
    ["cliproxyapi/no-window", null, 16450, "pi --list-models"],
  ]);
  assert.equal(models[1].nonGenerative, true);
  assert.equal(models[0].nonGenerative, false);
});

test("reports a route with an unusable native window instead of dropping it", () => {
  const rows = deriveContextPolicy({ policy, models: [{ route: "x/nowindow", context: null }, { route: "x/fraction", context: 1.5 }] });
  assert.deepEqual(rows.map((row) => row.issues[0].code), ["native-invalid", "native-invalid"]);
  assert.deepEqual(rows.map((row) => row.applicable), [true, true]);
});

test("policy validation rejects a malformed threshold policy", () => {
  const dir = mkdtempSync(join(tmpdir(), "context-policy-"));
  mkdirSync(join(dir, "references"), { recursive: true });
  const file = join(dir, "references", "threshold-policy.json");
  const write = (value) => writeFileSync(file, JSON.stringify(value));
  const base = { maxContextTokens: 300000, targetTriggerTokens: 276000, preferredOperationalTokens: 256000, delegationThresholdTokens: 150000 };
  write({ localOrchestration: base, defaults: { reserveFloor: 16384 } });
  assert.equal(readPolicy(dir).hardCeilingTokens, 300000);
  write({ localOrchestration: { ...base, targetTriggerTokens: "276000" }, defaults: { reserveFloor: 16384 } });
  assert.throws(() => readPolicy(dir), /targetTriggerTokens must be a non-negative integer/);
  write({ localOrchestration: { ...base, targetTriggerTokens: 300000 }, defaults: { reserveFloor: 16384 } });
  assert.throws(() => readPolicy(dir), /must be below maxContextTokens/);
  write({ localOrchestration: { ...base, minimumTriggerTokens: 280000 }, defaults: { reserveFloor: 16384 } });
  assert.throws(() => readPolicy(dir), /minimumTriggerTokens/);
  writeFileSync(file, "{ not json");
  assert.throws(() => readPolicy(dir), /unreadable or not JSON/);
});

test("counts every state once, so text and JSON cannot disagree", () => {
  const checked = ["match", "drift", "invalid", "unresolved", "unknown", "not-applicable", "match"].map((state) => ({ state }));
  assert.deepEqual(summarize(checked), { match: 2, drift: 1, invalid: 1, unresolved: 1, unknown: 1, notApplicable: 1 });
});

test("reads the inventory display as an interval, not a point", () => {
  assert.deepEqual(parseCountBounds("1M"), { lower: 1000000, exact: 1000000, upper: 1000000, rounded: false });
  assert.deepEqual(parseCountBounds("1.0M"), { lower: 950000, exact: 1000000, upper: 1050000, rounded: true });
  assert.deepEqual(parseCountBounds("4.2M"), { lower: 4150000, exact: 4200000, upper: 4250000, rounded: true });
  assert.deepEqual(parseCountBounds("262.1K"), { lower: 262050, exact: 262100, upper: 262150, rounded: true });
  assert.deepEqual(parseCountBounds("16.4K"), { lower: 16350, exact: 16400, upper: 16450, rounded: true });
  assert.deepEqual(parseCountBounds("8192"), { lower: 8192, exact: 8192, upper: 8192, rounded: false });
  assert.equal(parseCountBounds(""), null);
});

test("regression: the 1048576 window displayed as 1.0M keeps the runtime trigger under the ceiling", () => {
  const models = modelsFromInventory({ modelsMetadata: { "cliproxyapi/kimi-k3": { context: "1.0M", maxOut: "16.4K" } } });
  const [row] = deriveContextPolicy({ policy, models });
  assert.equal(row.native, 1050000);
  assert.equal(row.nativeLower, 950000);
  assert.equal(row.reserve, 774000);
  const trueWindow = 1048576;
  assert.equal(trueWindow - row.reserve, 274576);
  assert.ok(trueWindow - row.reserve <= policy.targetTriggerTokens);
  assert.ok(trueWindow - row.reserve <= 300000);
  assert.ok(row.reserve >= trueWindow - 300000, "at least 748576 keeps the trigger under the ceiling");
});

test("regression: the 4194304 window displayed as 4.2M stays under the ceiling", () => {
  const models = modelsFromInventory({ modelsMetadata: { "cliproxyapi/subq-savant-1.4-free": { context: "4.2M", maxOut: "4.2M" } } });
  const [row] = deriveContextPolicy({ policy, models });
  assert.equal(row.trigger, policy.targetTriggerTokens);
  assert.equal(4194304 - row.reserve, 220304);
  assert.ok(4194304 - row.reserve <= policy.targetTriggerTokens);
});

test("judges an installed reserve against the lower bound of a rounded window", () => {
  const models = modelsFromInventory({ modelsMetadata: { "cliproxyapi/kimi-k3": { context: "1.0M", maxOut: "16.4K" } } });
  const rows = deriveContextPolicy({ policy, models });
  const [checked] = compareWithSettings(rows, { compaction: { modelOverrides: { "cliproxyapi/kimi-k3": { reserveTokens: 960000 } } } });
  assert.equal(checked.state, "invalid");
});

// The verified formatter from pi-coding-agent dist/cli/list-models.js, copied
// here so the interval contract is checked against the real rounding rule.
const formatTokenCount = (count) => {
  if (count >= 1_000_000) { const m = count / 1e6; return m % 1 === 0 ? `${m}M` : `${m.toFixed(1)}M`; }
  if (count >= 1_000) { const t = count / 1e3; return t % 1 === 0 ? `${t}K` : `${t.toFixed(1)}K`; }
  return count.toString();
};

test("every displayed value is an interval that contains the true count", () => {
  const samples = [1, 999, 1000, 1001, 1024, 8192, 16384, 16400, 131072, 262144, 272000, 500000, 950000, 999999, 1000000, 1048576, 1050000, 2000000, 4194304, 4200000, 4250000];
  for (const count of samples) {
    const shown = formatTokenCount(count);
    const bounds = parseCountBounds(shown);
    assert.ok(bounds, `parses ${shown}`);
    assert.ok(bounds.lower <= count && count <= bounds.upper, `${shown} contains ${count}: ${JSON.stringify(bounds)}`);
    if (!bounds.rounded) assert.equal(bounds.exact, count, `${shown} is exact`);
  }
  // A whole multiple of the unit is printed exactly; a remainder keeps one decimal.
  assert.equal(formatTokenCount(1000000), "1M");
  assert.equal(formatTokenCount(1048576), "1.0M");
  assert.equal(formatTokenCount(4194304), "4.2M");
  assert.equal(parseCountBounds("1M").rounded, false);
  assert.equal(parseCountBounds("1.0M").rounded, true);
});

test("malformed values are rejected instead of becoming zero", () => {
  for (const value of ["", "M", "1.2.3M", "-1M", "1e6", Number.NaN, null, undefined]) assert.equal(parseCountBounds(value), null, String(value));
});

test("every accepted interval derives a positive trigger inside the target and keeps headroom", () => {
  const windows = [32000, 64000, 128000, 131072, 262144, 272000, 500000, 950000, 1000000, 1048576, 1050000, 2000000, 4194304, 4200000];
  for (const trueWindow of windows) {
    const shown = formatTokenCount(trueWindow);
    const bounds = parseCountBounds(shown);
    const models = modelsFromInventory({ modelsMetadata: { "x/route": { context: shown, maxOut: "16.4K" } } });
    const [row] = deriveContextPolicy({ policy, models });
    assert.equal(row.valid, true, shown);
    // The reserve is below every window the display could mean.
    assert.ok(row.reserve < bounds.lower, `reserve ${row.reserve} below ${bounds.lower} for ${shown}`);
    // The trigger for the true window is positive and inside the target.
    const trueTrigger = trueWindow - row.reserve;
    assert.ok(trueTrigger > 0, `positive trigger for ${shown}`);
    assert.ok(trueTrigger <= policy.targetTriggerTokens, `trigger ${trueTrigger} <= target for ${shown}`);
    // Known generation headroom is preserved.
    assert.ok(row.reserve >= 16450, `headroom for ${shown}`);
  }
});

test("a window too small for the reserve is rejected, never given a zero trigger", () => {
  for (const shown of ["8.2K", "1K"]) {
    const [row] = deriveContextPolicy({ policy, models: modelsFromInventory({ modelsMetadata: { "x/tiny": { context: shown, maxOut: "1K" } } }) });
    assert.equal(row.valid, false, shown);
    assert.equal(row.issues[0].code, "trigger-not-positive");
    assert.equal(row.trigger, undefined);
  }
  // A 16.4K window is feasible but unusable: a 66-token trigger is positive, so
  // it is accepted and honestly reported as neither preferred nor delegable.
  const [tiny] = deriveContextPolicy({ policy, models: modelsFromInventory({ modelsMetadata: { "x/tiny": { context: "16.4K", maxOut: "1K" } } }) });
  assert.equal(tiny.valid, true);
  assert.equal(tiny.trigger, 66);
  assert.equal(tiny.preferred, false);
  assert.equal(tiny.delegable, false);
});

test("keeps a fixed 276K trigger by growing the reserve with the native window", () => {
  assert.deepEqual(deriveForModel({ native: 1000000, maxOut: 128000, policy }), {
    native: 1000000, maxOut: 128000, maxOutSource: null, ceiling: 276000, trigger: 276000, reserve: 724000, preferred: true, delegable: true, valid: true,
  });
  assert.equal(deriveForModel({ native: 1048576, maxOut: 128000, policy }).reserve, 772576);
  assert.equal(deriveForModel({ native: 500000, maxOut: 128000, policy }).reserve, 224000);
});

test("never inflates a smaller window and never drops below the output reserve", () => {
  const small = deriveForModel({ native: 272000, maxOut: 16384, policy });
  assert.equal(small.ceiling, 255616);
  assert.equal(small.reserve, 16384);
  assert.equal(small.trigger, 255616);
  const tiny = deriveForModel({ native: 128000, maxOut: 8000, policy });
  assert.equal(tiny.reserve, 16384);
  assert.equal(tiny.trigger, 111616);
  assert.equal(tiny.preferred, false);
  assert.equal(deriveForModel({ native: 0, policy }), null);
});

test("prompt plus reserved generation never exceeds the native window", () => {
  const cases = [
    [32000, 8000, 16384],
    [64000, 8000, 16384],
    [128000, 32000, 32000],
    [200000, 32000, 32000],
    [256000, 16384, 16384],
    [300000, 128000, 128000],
    [400000, 128000, 128000],
    [1000000, 128000, 724000],
    [4200000, 128000, 3924000],
  ];
  for (const [native, maxOut, reserve] of cases) {
    const row = deriveForModel({ native, maxOut, policy });
    assert.equal(row.reserve, reserve, `reserve for ${native}`);
    assert.ok(row.trigger + row.reserve <= native, `invariant for ${native}`);
    assert.ok(row.ceiling <= row.trigger, `ceiling never above the trigger for ${native}`);
    assert.ok(row.ceiling <= native, `never inflated for ${native}`);
  }
  assert.equal(deriveForModel({ native: 300000, maxOut: 128000, policy }).trigger, 172000);
  assert.equal(deriveForModel({ native: 128000, maxOut: 32000, policy }).trigger, 96000);
});

test("caps a generation budget at the native window instead of deriving a zero trigger", () => {
  for (const maxOut of [4194304, 4200000]) {
    const row = deriveForModel({ native: 4194304, maxOut, policy });
    assert.equal(row.valid, true);
    assert.equal(row.issues[0].code, "maxOut-capped");
    assert.equal(row.issues[0].provenance, "local-operational-cap");
    assert.equal(row.maxOut, 3918304);
    assert.equal(row.maxOutSource, "local-operational-cap");
    assert.equal(row.reserve, 3918304);
    assert.equal(row.trigger, 276000);
  }
});

test("keeps a legitimate generation budget below the window intact", () => {
  const row = deriveForModel({ native: 400000, maxOut: 128000, policy });
  assert.equal(row.valid, true);
  assert.equal(row.maxOut, 128000);
  assert.equal(row.reserve, 128000);
  assert.equal(row.trigger, 272000);
});

test("treats a missing, negative or non-numeric maxOut as unknown instead of zero or NaN", () => {
  const missing = deriveForModel({ native: 1000000, policy });
  assert.equal(missing.valid, true);
  assert.equal(missing.reserve, 724000);
  const negative = deriveForModel({ native: 1000000, maxOut: -1, policy });
  assert.equal(negative.valid, true);
  assert.equal(negative.maxOut, null);
  assert.equal(negative.issues[0].code, "maxOut-invalid");
  const nan = deriveForModel({ native: 1000000, maxOut: Number.NaN, policy });
  assert.equal(Number.isNaN(nan.reserve), false);
  assert.equal(nan.reserve, 724000);
});

test("never returns a zero or negative trigger", () => {
  const row = deriveForModel({ native: 1000, maxOut: 100, policy });
  assert.equal(row.valid, false);
  assert.equal(row.issues[0].code, "trigger-not-positive");
});

test("unresolved rows never match the settings and are never written", () => {
  const rows = deriveContextPolicy({ policy, models: [{ route: "x/bad", context: null }] });
  const settings = { compaction: { modelOverrides: { "x/bad": { reserveTokens: 1000, note: "keep" } } } };
  const checked = compareWithSettings(rows, settings);
  assert.equal(checked[0].state, "unresolved");
  assert.equal(checked[0].expected, null);
  assert.deepEqual(renderCompaction(rows, settings).modelOverrides["x/bad"], { reserveTokens: 1000, note: "keep" });
});

test("flags an active override at or above the native window as invalid and repairs it", () => {
  const rows = deriveContextPolicy({ policy, models: [{ route: "x/big", context: 4194304, maxOut: 4194304 }] });
  const settings = { compaction: { reserveTokens: 16384, keepRecentTokens: 20000, modelOverrides: { "x/keep": { reserveTokens: 1 }, "x/big": { reserveTokens: 4194304, note: "keep" } } } };
  const checked = compareWithSettings(rows, settings);
  assert.equal(checked[0].state, "invalid");
  const rendered = renderCompaction(rows, settings);
  assert.deepEqual(rendered.modelOverrides["x/big"], { reserveTokens: 3918304, note: "keep" });
  assert.equal(rendered.reserveTokens, 16384);
  assert.equal(rendered.keepRecentTokens, 20000);
  assert.deepEqual(rendered.modelOverrides["x/keep"], { reserveTokens: 1 });
});

test("flags an installed reserve at or above the native window even when the derived policy is valid", () => {
  const rows = deriveContextPolicy({ policy, models: [{ route: "x/big", context: 4194304, maxOut: 16400 }] });
  assert.equal(rows[0].valid, true);
  for (const reserve of [4194304, 5000000]) {
    const [checked] = compareWithSettings(rows, { compaction: { modelOverrides: { "x/big": { reserveTokens: reserve } } } });
    assert.equal(checked.state, "invalid", `reserve ${reserve}`);
    assert.equal(checked.reason, "reserve-not-below-native");
  }
});

test("flags an unsafe global fallback reserve for a route without an override", () => {
  const rows = deriveContextPolicy({ policy, models: [{ route: "x/small", context: 272000, maxOut: 16384 }] });
  const [checked] = compareWithSettings(rows, { compaction: { reserveTokens: 272000 } });
  assert.equal(checked.current, 272000);
  assert.equal(checked.state, "invalid");
});

test("flags negative, zero, non-finite and non-numeric installed reserves", () => {
  const rows = deriveContextPolicy({ policy, models: [{ route: "x/ok", context: 1000000, maxOut: 128000 }] });
  const cases = [[-1, "reserve-not-positive"], [0, "reserve-not-positive"], [Number.NaN, "reserve-not-finite"], [Infinity, "reserve-not-finite"], ["1000", "reserve-not-finite"]];
  for (const [reserve, reason] of cases) {
    const [checked] = compareWithSettings(rows, { compaction: { modelOverrides: { "x/ok": { reserveTokens: reserve } } } });
    assert.equal(checked.state, "invalid", `reserve ${String(reserve)}`);
    assert.equal(checked.reason, reason);
  }
});

test("an unsafe reserve on a route with a bogus generation claim is invalid, not merely unresolved", () => {
  // The claim is capped locally, so the route has a derived reserve; the
  // installed override at the window is still an active invalid configuration.
  const rows = deriveContextPolicy({ policy, models: [{ route: "x/bad", context: 4194304, maxOut: 4194304 }] });
  const [checked] = compareWithSettings(rows, { compaction: { reserveTokens: 16384, modelOverrides: { "x/bad": { reserveTokens: 4194304 } } } });
  assert.equal(checked.state, "invalid");
  const [safe] = compareWithSettings(rows, { compaction: { reserveTokens: 16384 } });
  assert.equal(safe.state, "drift");
});

test("does not judge a reserve when the native window is missing or invalid", () => {
  const rows = [
    { route: "x/missing", native: null, applicable: true, valid: false, issues: [{ code: "invalid-metadata" }] },
    { route: "x/nan", native: Number.NaN, applicable: true, valid: false, issues: [{ code: "invalid-metadata" }] },
  ];
  const checked = compareWithSettings(rows, { compaction: { reserveTokens: 16384 } });
  assert.deepEqual(checked.map((row) => row.state), ["unresolved", "unresolved"]);
});

test("removes an invalid override object only when nothing else is left in it", () => {
  const rows = deriveContextPolicy({ policy, models: [{ route: "x/tiny", context: 1000, maxOut: 100 }] });
  assert.equal(rows[0].valid, false);
  const kept = renderCompaction(rows, { compaction: { modelOverrides: { "x/tiny": { reserveTokens: 2000, note: "keep" } } } });
  assert.deepEqual(kept.modelOverrides["x/tiny"], { note: "keep" });
  const dropped = renderCompaction(rows, { compaction: { modelOverrides: { "x/tiny": { reserveTokens: 2000 } } } });
  assert.equal(dropped.modelOverrides["x/tiny"], undefined);
});

test("apply is a locked transaction that preserves unrelated settings, permissions and idempotence", async () => {
  const dir = mkdtempSync(join(tmpdir(), "context-policy-"));
  const settingsPath = join(dir, "settings.json");
  writeFileSync(settingsPath, JSON.stringify({ theme: "dark", compaction: { reserveTokens: 16384, modelOverrides: { "x/keep": { reserveTokens: 1, note: "keep" } } } }, null, 2));
  chmodSync(settingsPath, 0o640);
  const rows = deriveContextPolicy({ policy, models: [{ route: "x/a", context: 1000000, maxOut: 128000 }] });
  const summary = await applyCompaction(settingsPath, rows);
  const once = readFileSync(settingsPath, "utf8");
  const after = JSON.parse(once);
  assert.equal(after.theme, "dark");
  assert.equal(after.compaction.reserveTokens, 16384);
  assert.deepEqual(after.compaction.modelOverrides["x/keep"], { reserveTokens: 1, note: "keep" });
  assert.equal(after.compaction.modelOverrides["x/a"].reserveTokens, 724000);
  assert.equal(statSync(settingsPath).mode & 0o777, 0o640);
  assert.ok(existsSync(summary.backup));
  await applyCompaction(settingsPath, rows);
  assert.equal(readFileSync(settingsPath, "utf8"), once);
});

test("concurrent applies never lose an update", async () => {
  const dir = mkdtempSync(join(tmpdir(), "context-policy-"));
  const settingsPath = join(dir, "settings.json");
  writeFileSync(settingsPath, JSON.stringify({ compaction: { reserveTokens: 16384 } }));
  const a = deriveContextPolicy({ policy, models: [{ route: "x/a", context: 1000000, maxOut: 128000 }] });
  const b = deriveContextPolicy({ policy, models: [{ route: "x/b", context: 272000, maxOut: 16384 }] });
  await Promise.all([applyCompaction(settingsPath, a), applyCompaction(settingsPath, b)]);
  const after = JSON.parse(readFileSync(settingsPath, "utf8"));
  assert.equal(after.compaction.modelOverrides["x/a"].reserveTokens, 724000);
  assert.equal(after.compaction.modelOverrides["x/b"].reserveTokens, 16384);
});

test("a malformed settings file is never replaced and leaves no backup", async () => {
  const dir = mkdtempSync(join(tmpdir(), "context-policy-"));
  const settingsPath = join(dir, "settings.json");
  writeFileSync(settingsPath, "{ not json");
  await assert.rejects(() => applyCompaction(settingsPath, []), /malformed/);
  assert.equal(readFileSync(settingsPath, "utf8"), "{ not json");
  assert.deepEqual(readdirSync(dir), ["settings.json"]);
});

test("gives a non-generative route no compaction policy", () => {
  const rows = deriveContextPolicy({ policy, models: [{ route: "cliproxyapi/gemini-embedding-2", context: 8192, nonGenerative: true }] });
  assert.equal(rows[0].applicable, false);
  assert.equal(rows[0].valid, false);
  const settings = { compaction: { reserveTokens: 16384, modelOverrides: { "cliproxyapi/gemini-embedding-2": { reserveTokens: 16384 } } } };
  assert.equal(compareWithSettings(rows, settings)[0].state, "not-applicable");
  assert.deepEqual(renderCompaction(rows, settings).modelOverrides["cliproxyapi/gemini-embedding-2"], { reserveTokens: 16384 });
});

test("apply is idempotent and leaves no active invalid override", () => {
  const rows = deriveContextPolicy({
    policy,
    models: [{ route: "x/ok", context: 1000000, maxOut: 128000 }, { route: "x/bad", context: 4194304, maxOut: 4194304 }],
  });
  const current = { compaction: { reserveTokens: 16384, modelOverrides: { "x/ok": { reserveTokens: 1 }, "x/bad": { reserveTokens: 4194304 } } } };
  const once = renderCompaction(rows, current);
  const twice = renderCompaction(rows, { compaction: once });
  assert.deepEqual(twice, once);
  const checked = compareWithSettings(rows, { compaction: once });
  assert.deepEqual(checked.map((row) => row.state), ["match", "match"]);
  assert.ok(checked.every((row) => row.state !== "invalid"));
});

test("compares the derived reserve with the installed settings without writing", () => {
  const rows = deriveContextPolicy({
    policy,
    models: [{ route: "cliproxyapi/big", context: 1000000, maxOut: 128000 }, { route: "cliproxyapi/small", context: 272000, maxOut: 16384 }],
  });
  const checked = compareWithSettings(rows, {
    compaction: { reserveTokens: 16384, modelOverrides: { "cliproxyapi/big": { reserveTokens: 724000 }, "cliproxyapi/small": { reserveTokens: 999 } } },
  });
  assert.deepEqual(checked.map((row) => row.state), ["match", "drift"]);
  const fallback = compareWithSettings(rows, { compaction: { reserveTokens: 16384 } });
  assert.equal(fallback[0].current, 16384);
  assert.equal(fallback[0].state, "drift");
});

test("renders compaction overrides while preserving unrelated settings", () => {
  const rows = deriveContextPolicy({ policy, models: [{ route: "cliproxyapi/big", context: 1000000, maxOut: 128000 }] });
  const rendered = renderCompaction(rows, {
    theme: "dark",
    compaction: { enabled: true, keepRecentTokens: 20000, modelOverrides: { "cliproxyapi/gone": { reserveTokens: 1 }, "cliproxyapi/big": { reserveTokens: 999, note: "keep" } } },
  });
  assert.equal(rendered.enabled, true);
  assert.equal(rendered.keepRecentTokens, 20000);
  assert.deepEqual(rendered.modelOverrides["cliproxyapi/gone"], { reserveTokens: 1 });
  assert.deepEqual(rendered.modelOverrides["cliproxyapi/big"], { reserveTokens: 724000, note: "keep" });
});
