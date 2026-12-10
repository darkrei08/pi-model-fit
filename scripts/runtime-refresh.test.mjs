#!/usr/bin/env node
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { applyMatrixToConfig, createSingleFlight, readHaConfig, refreshRuntime, validationError, withFileLock } from "./lib/runtime-refresh.mjs";
import { buildSnapshot } from "./preflight.mjs";

const now = Date.parse("2026-12-09T12:00:00Z");
const artifact = () => ({
  expiresAt: "2026-12-09T13:00:00Z",
  probe: { status: "ok" },
  matrix: {
    main: {
      name: "Main",
      state: "ready",
      cooldownMs: 30000,
      entries: [
        { route: "cliproxyapi/a:high", state: "reachable" },
        { route: "cliproxyapi/b:low", state: "dead" },
      ],
    },
  },
  runtime: { defaultGroup: "main", selection: { provider: "cliproxyapi", model: "a", effort: "high", route: "cliproxyapi/a:high", state: "reachable" } },
});

test("accepts a fresh, complete artifact", () => {
  assert.equal(validationError(artifact(), now), null);
});

test("rejects stale, malformed and contradictory artifacts", () => {
  assert.match(validationError({ ...artifact(), expiresAt: "2026-12-09T11:00:00Z" }, now), /stale artifact/);
  assert.match(validationError({ ...artifact(), expiresAt: "not a date" }, now), /stale artifact/);
  assert.equal(validationError(null, now), "malformed artifact");
  assert.match(validationError({ ...artifact(), probe: { status: "degraded" } }, now), /unknown probe status/);
  assert.match(validationError({ ...artifact(), matrix: null }, now), /missing matrix/);
  assert.match(validationError({ ...artifact(), runtime: { defaultGroup: "main" } }, now), /missing runtime selection/);
  const missingGroup = artifact();
  missingGroup.runtime.defaultGroup = "other";
  assert.match(validationError(missingGroup, now), /missing group other/);
  const blocked = artifact();
  blocked.matrix.main.state = "blocked";
  blocked.runtime.selection = null;
  assert.match(validationError(blocked, now), /blocked group/);
  const noSelection = artifact();
  noSelection.runtime.selection = null;
  assert.match(validationError(noSelection, now), /no reachable selection/);
  const unreachable = artifact();
  unreachable.runtime.selection.state = "dead";
  assert.match(validationError(unreachable, now), /unavailable route/);
  const incomplete = artifact();
  delete incomplete.runtime.selection.model;
  assert.match(validationError(incomplete, now), /incomplete selection/);
  const notInGroup = artifact();
  notInGroup.runtime.selection.route = "cliproxyapi/a:low";
  notInGroup.runtime.selection.effort = "low";
  assert.match(validationError(notInGroup, now), /not in the selected group/);
});

test("merges routes in artifact order and preserves unrelated groups and fields", () => {
  const config = { groups: { other: { entries: [{ id: "x" }] }, main: { name: "Custom", priority: 3, entries: [{ id: "old" }] } }, something: true };
  const updated = applyMatrixToConfig(config, artifact());
  // A route that is unreachable right now stays a failover backup.
  assert.deepEqual(updated.groups.main.entries, [{ id: "cliproxyapi/a:high" }, { id: "cliproxyapi/b:low" }]);
  assert.equal(updated.groups.main.name, "Main");
  assert.equal(updated.groups.main.priority, 3);
  assert.equal(updated.groups.main.cooldownMs, 30000);
  assert.deepEqual(updated.groups.other, { entries: [{ id: "x" }] });
  assert.equal(updated.something, true);
  assert.deepEqual(config.groups.main.entries, [{ id: "old" }], "the input config is not mutated");
  const messy = artifact();
  messy.matrix.main.entries.push({ route: "cliproxyapi/c:low", state: "invalid" }, { route: "cliproxyapi/a:high", state: "reachable" }, { state: "dead" });
  assert.deepEqual(applyMatrixToConfig(config, messy).groups.main.entries, [{ id: "cliproxyapi/a:high" }, { id: "cliproxyapi/b:low" }], "invalid routes drop and duplicates collapse");
});

test("rejects an empty matrix, a blocked group and a group without reachable routes", () => {
  assert.throws(() => applyMatrixToConfig({}, { matrix: {} }), /empty or malformed/);
  assert.throws(() => applyMatrixToConfig(null, artifact()), /HA config is malformed/);
  const blocked = artifact();
  blocked.matrix.main.state = "blocked";
  assert.throws(() => applyMatrixToConfig({}, blocked), /blocked failover group: main/);
  const dead = artifact();
  dead.matrix.main.entries = [{ route: "cliproxyapi/b:low", state: "dead" }];
  assert.throws(() => applyMatrixToConfig({}, dead), /no reachable routes/);
});

function tempHa(initial) {
  const dir = mkdtempSync(join(tmpdir(), "runtime-refresh-"));
  const path = join(dir, "ha.json");
  if (initial !== undefined) writeFileSync(path, initial);
  return { dir, path };
}

test("persists atomically, keeps the file mode and leaves no temporary file", async () => {
  const { dir, path } = tempHa(JSON.stringify({ groups: { other: { entries: [{ id: "x" }] } }, keep: true }));
  const before = statSync(path).mode & 0o777;
  try {
    const updated = await withFileLock(path, (current) => applyMatrixToConfig(current, artifact()));
    assert.deepEqual(updated.groups.main.entries, [{ id: "cliproxyapi/a:high" }, { id: "cliproxyapi/b:low" }]);
    assert.equal(updated.keep, true);
    assert.equal(readHaConfig(path).groups.other.entries[0].id, "x");
    assert.equal(statSync(path).mode & 0o777, before, "the file mode is preserved");
    assert.deepEqual(readdirSync(dir), ["ha.json"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("never overwrites a malformed config and releases the lock", async () => {
  const { dir, path } = tempHa("{not json");
  try {
    await assert.rejects(withFileLock(path, (current) => current), /HA config is malformed/);
    assert.equal(readFileSync(path, "utf8"), "{not json");
    assert.equal(existsSync(`${path}.lock`), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("keeps the last known good config when the update throws", async () => {
  const original = JSON.stringify({ groups: {}, keep: 1 });
  const { dir, path } = tempHa(original);
  try {
    await assert.rejects(withFileLock(path, () => { throw new Error("persist failed"); }), /persist failed/);
    assert.equal(readFileSync(path, "utf8"), original);
    assert.equal(existsSync(`${path}.lock`), false);
    assert.deepEqual(readdirSync(dir), ["ha.json"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("bounds contention and never removes a foreign lock", async () => {
  const { dir, path } = tempHa("{}");
  writeFileSync(`${path}.lock`, "999999\n");
  try {
    await assert.rejects(withFileLock(path, (current) => current, { attempts: 2, waitMs: 1 }), /lock is busy/);
    assert.equal(readFileSync(`${path}.lock`, "utf8"), "999999\n");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("refuses a stale lock instead of removing it", async () => {
  const { dir, path } = tempHa("{}");
  writeFileSync(`${path}.lock`, "999999\n");
  const old = new Date(Date.now() - 3600 * 1000);
  utimesSync(`${path}.lock`, old, old);
  try {
    await assert.rejects(withFileLock(path, (current) => current, { attempts: 2, waitMs: 1 }), /lock is stale/);
    assert.equal(existsSync(`${path}.lock`), true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("serializes concurrent writers so no update is lost", async () => {
  const { dir, path } = tempHa(JSON.stringify({ groups: {} }));
  try {
    await Promise.all([
      withFileLock(path, (current) => ({ ...current, first: 1 })),
      withFileLock(path, (current) => ({ ...current, second: 2 })),
    ]);
    const final = readHaConfig(path);
    assert.equal(final.first, 1);
    assert.equal(final.second, 2);
    assert.equal(existsSync(`${path}.lock`), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("single-flight joins a running refresh and runs a later one again", async () => {
  const single = createSingleFlight();
  let runs = 0;
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const fn = () => { runs += 1; return gate.then(() => runs); };
  const first = single(fn);
  const second = single(fn);
  assert.equal(first, second);
  release();
  assert.equal(await first, 1);
  assert.equal(runs, 1);
  assert.equal(await single(async () => "again"), "again");
});

// Producer-shaped: the artifact comes from buildSnapshot, the same function the
// extension reads at runtime, so a contract change breaks these tests too.
const catalog = {
  status: "ok",
  rows: [{ provider: "cliproxyapi", model: "a", id: "cliproxyapi/a", context: "200K", maxOut: "16K", thinking: true, images: false }],
  warnings: [],
};
const selection = (overrides = {}) => {
  const snapshot = buildSnapshot({
    catalog,
    piDir: "/nonexistent",
    haConfig: { defaultGroup: "main", groups: { main: { entries: [{ id: "cliproxyapi/a:high" }] } } },
    generatedAt: "2026-12-09T12:00:00Z",
    ttlMs: 60 * 60 * 1000,
  });
  return { ...snapshot, runtime: { ...snapshot.runtime, selection: { ...snapshot.runtime.selection, ...overrides } } };
};
const clock = () => now;

test("applies a valid refresh and persists the matrix", async () => {
  const calls = [];
  const result = await refreshRuntime({
    pi: { setModel: async (m) => { calls.push(["setModel", m.id]); return true; }, setThinkingLevel: (l) => calls.push(["effort", l]) },
    context: { modelRegistry: { find: () => ({ id: "a" }) }, model: { id: "old" }, thinkingLevel: "low", ui: { notify: (...a) => calls.push(["notify", ...a]) } },
    loadArtifact: async () => selection(),
    persist: async (update) => update({ groups: {} }),
    now: clock,
  });
  assert.deepEqual(result, { applied: true });
  assert.deepEqual(calls, [["setModel", "a"], ["effort", "high"], ["notify", "model-fit applied: cliproxyapi/a:high", "info"]]);
});

test("rejects a stale artifact and an unavailable model before touching the session", async () => {
  let touched = 0;
  const base = { pi: { setModel: async () => { touched += 1; return true; } }, persist: async () => { touched += 1; }, now: clock };
  const stale = await refreshRuntime({ ...base, context: {}, loadArtifact: async () => ({ ...selection(), expiresAt: "2026-12-09T11:00:00Z" }) });
  assert.match(stale.reason, /stale artifact/);
  const missing = await refreshRuntime({ ...base, context: { modelRegistry: { find: () => undefined } }, loadArtifact: async () => selection() });
  assert.match(missing.reason, /model unavailable/);
  const loadFailed = await refreshRuntime({ ...base, context: {}, loadArtifact: async () => { throw new Error("timeout"); } });
  assert.match(loadFailed.reason, /load failed: timeout/);
  assert.equal(touched, 0);
});

test("rolls the session back when persistence fails, and reports a failed rollback", async () => {
  const calls = [];
  const pi = { setModel: async (m) => { calls.push(m.id); return m.id !== "old-broken"; }, setThinkingLevel: (l) => calls.push(`effort:${l}`) };
  const failed = await refreshRuntime({
    pi,
    context: { modelRegistry: { find: () => ({ id: "new" }) }, model: { id: "old" }, thinkingLevel: "low" },
    loadArtifact: async () => selection(),
    persist: async () => { throw new Error("disk full"); },
    now: clock,
  });
  assert.equal(failed.applied, false);
  assert.match(failed.reason, /refresh blocked: disk full/);
  assert.deepEqual(calls, ["new", "effort:high", "old", "effort:low"]);
  calls.length = 0;
  const broken = await refreshRuntime({
    pi,
    context: { modelRegistry: { find: () => ({ id: "new" }) }, model: { id: "old-broken" }, thinkingLevel: "low" },
    loadArtifact: async () => selection(),
    persist: async () => { throw new Error("disk full"); },
    now: clock,
  });
  assert.match(broken.reason, /session rollback failed: previous model was rejected/);
  calls.length = 0;
  // The event context may omit the level: the rollback reads the live getter instead of leaving it applied.
  const viaGetter = await refreshRuntime({
    pi: { ...pi, getThinkingLevel: () => "medium" },
    context: { modelRegistry: { find: () => ({ id: "new" }) }, model: { id: "old" } },
    loadArtifact: async () => selection(),
    persist: async () => { throw new Error("disk full"); },
    now: clock,
  });
  assert.equal(viaGetter.applied, false);
  assert.deepEqual(calls, ["new", "effort:high", "old", "effort:medium"]);
});

test("rejects an effort outside Pi's thinking levels", async () => {
  let touched = 0;
  const result = await refreshRuntime({
    pi: { setModel: async () => { touched += 1; return true; } },
    context: { modelRegistry: { find: () => ({ id: "a" }) } },
    loadArtifact: async () => selection({ effort: "turbo" }),
    persist: async () => { touched += 1; },
    now: clock,
  });
  assert.deepEqual(result, { applied: false, reason: "invalid effort: turbo" });
  assert.equal(touched, 0);
});

test("rejects a selection that disagrees with its route", async () => {
  let touched = 0;
  const result = await refreshRuntime({
    pi: { setModel: async () => { touched += 1; return true; } },
    context: { modelRegistry: { find: () => ({ id: "a" }) } },
    // The route is in the group but names another model: applying it would persist the wrong one.
    loadArtifact: async () => selection({ route: "cliproxyapi/b:low", effort: "low" }),
    persist: async () => { touched += 1; },
    now: clock,
  });
  assert.deepEqual(result, { applied: false, reason: "malformed artifact: selection does not match its route" });
  assert.equal(touched, 0);
});
