#!/usr/bin/env node
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { applyMatrixToConfig, readHaConfig, validationError, withFileLock } from "./lib/runtime-refresh.mjs";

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
  notInGroup.runtime.selection.route = "cliproxyapi/c:low";
  assert.match(validationError(notInGroup, now), /not in the selected group/);
});

test("merges reachable entries and preserves unrelated groups and fields", () => {
  const config = { groups: { other: { entries: [{ id: "x" }] }, main: { name: "Custom", priority: 3, entries: [{ id: "old" }] } }, something: true };
  const updated = applyMatrixToConfig(config, artifact());
  assert.deepEqual(updated.groups.main.entries, [{ id: "cliproxyapi/a:high" }]);
  assert.equal(updated.groups.main.name, "Main");
  assert.equal(updated.groups.main.priority, 3);
  assert.equal(updated.groups.main.cooldownMs, 30000);
  assert.deepEqual(updated.groups.other, { entries: [{ id: "x" }] });
  assert.equal(updated.something, true);
  assert.deepEqual(config.groups.main.entries, [{ id: "old" }], "the input config is not mutated");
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
    assert.deepEqual(updated.groups.main.entries, [{ id: "cliproxyapi/a:high" }]);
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
