#!/usr/bin/env node
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { buildSnapshot } from "./preflight.mjs";
import registerRuntimeModelRefresh from "../extensions/runtime-model-refresh.mjs";

const NOW = Date.parse("2026-10-23T12:00:00.000Z");
const ROUTE = "cliproxyapi/gpt-5.6-luna:high";

function selection(overrides = {}) {
  return {
    provider: "cliproxyapi",
    model: "gpt-5.6-luna",
    effort: "high",
    route: ROUTE,
    state: "reachable",
    ...overrides,
  };
}

function artifact(overrides = {}) {
  return {
    version: 1,
    generatedAt: "2026-10-23T11:45:00.000Z",
    expiresAt: "2026-10-23T12:15:00.000Z",
    probe: { status: "ok", reason: null },
    runtime: {
      defaultGroup: "development",
      selection: selection(),
    },
    matrix: {
      development: {
        name: "Development",
        state: "ready",
        cooldownMs: 30_000,
        entries: [selection()],
        selected: selection(),
      },
    },
    ...overrides,
  };
}

function fakePi() {
  const commands = new Map();
  const events = new Map();
  const model = { provider: "cliproxyapi", id: "gpt-5.6-luna" };
  const calls = { models: [], efforts: [], notifications: [] };
  return {
    commands,
    events,
    calls,
    modelRegistry: { find: (provider, id) => provider === model.provider && id === model.id ? model : null },
    registerCommand(name, definition) { commands.set(name, definition); },
    on(name, handler) { events.set(name, handler); },
    async setModel(value) { calls.models.push(value); return true; },
    setThinkingLevel(value) { calls.efforts.push(value); },
    context: {
      modelRegistry: { find: (provider, id) => provider === model.provider && id === model.id ? model : null },
      model: { provider: "anthropic", id: "old-model" },
      thinkingLevel: "low",
      ui: { notify: (message, level) => calls.notifications.push({ message, level }) },
    },
  };
}

function tempSettings() {
  const root = mkdtempSync(join(tmpdir(), "pi-model-fit-runtime-refresh-"));
  const haPath = join(root, "ha.json");
  writeFileSync(haPath, JSON.stringify({
    groups: { legacy: { entries: [{ id: "anthropic/old" }] } },
    unrelated: { keep: true },
  }));
  return { root, haPath };
}

function setup({ currentArtifact, withLock, loadArtifact, now = NOW } = {}) {
  const { haPath } = tempSettings();
  const pi = fakePi();
  const refreshes = [];
  registerRuntimeModelRefresh(pi, {
    now,
    haPath,
    loadArtifact: loadArtifact ?? (async (options) => {
      refreshes.push(options);
      return currentArtifact ?? artifact();
    }),
    withLock: withLock ?? (async (path, update) => {
      const current = JSON.parse(readFileSync(path, "utf8"));
      const next = await update(current);
      writeFileSync(path, JSON.stringify(next));
      return next;
    }),
  });
  return { haPath, pi, refreshes };
}

async function runCommand(harness) {
  const command = harness.pi.commands.get("model-fit-refresh");
  assert.ok(command, "the extension must register /model-fit-refresh");
  return command.handler("", harness.pi.context);
}

test("extends the preflight artifact with canonical runtime selection and non-secret HA metadata", () => {
  const snapshot = buildSnapshot({
    catalog: {
      status: "ok",
      reason: null,
      warnings: [],
      rows: [{
        id: "cliproxyapi/gpt-5.6-luna",
        provider: "cliproxyapi",
        model: "gpt-5.6-luna",
        thinking: true,
      }],
    },
    piDir: "/tmp/pi-model-fit-test",
    haConfig: {
      defaultGroup: "development",
      groups: {
        development: {
          name: "Development",
          cooldownMs: 30_000,
          entries: [{ id: ROUTE, provider: "cliproxyapi", model: "gpt-5.6-luna", effort: "high" }],
        },
      },
    },
    generatedAt: "2026-10-23T11:45:00.000Z",
  });

  assert.equal(snapshot.runtime.defaultGroup, "development");
  assert.deepEqual(snapshot.runtime.selection, selection());
  assert.equal(snapshot.matrix.development.cooldownMs, 30_000);
  assert.deepEqual(snapshot.matrix.development.entries[0], selection());
  assert.equal(JSON.stringify(snapshot).includes("secret"), false);
});

test("refreshes on the explicit command and applies the reachable model and effort", async () => {
  const harness = setup();
  const result = await runCommand(harness);

  assert.equal(result.applied, true);
  assert.deepEqual(harness.pi.calls.models, [{ provider: "cliproxyapi", id: "gpt-5.6-luna" }]);
  assert.deepEqual(harness.pi.calls.efforts, ["high"]);
  assert.deepEqual(harness.refreshes, [{ refresh: true }]);
});

test("refreshes in the active session without applying a non-reachable selection", async () => {
  const harness = setup({ currentArtifact: artifact() });
  const handler = harness.pi.events.get("session_start");
  assert.ok(handler, "the extension must subscribe to session_start");

  const result = await handler({ reason: "new" }, harness.pi.context);

  assert.equal(result.applied, true);
  assert.deepEqual(harness.pi.calls.efforts, ["high"]);
  assert.deepEqual(harness.refreshes, [{ refresh: true }]);
});

const rejectionCases = [
  ["stale", { expiresAt: "2026-10-23T11:59:59.000Z" }, /stale|expired/i],
  ["invalid expiry", { expiresAt: "not-a-date" }, /stale|invalid/i],
  ["unknown probe", { probe: { status: "unknown" } }, /unknown/i],
  ["malformed artifact", { runtime: { defaultGroup: "development" } }, /malformed|invalid/i],
  ["missing matrix", { matrix: undefined }, /malformed|invalid/i],
  ["missing group", { runtime: { defaultGroup: "missing", selection: null } }, /malformed|missing/i],
  ["blocked group", {
    runtime: { defaultGroup: "development", selection: null },
    matrix: { development: { state: "blocked", entries: [], selected: null } },
  }, /blocked/i],
  ["unavailable route", { runtime: { defaultGroup: "development", selection: selection({ state: "unavailable" }) } }, /unavailable|reachable/i],
];

for (const [name, invalid, reason] of rejectionCases) {
  test(`rejects ${name} evidence without mutating active or persisted state`, async () => {
    const harness = setup({ currentArtifact: artifact(invalid) });
    const before = readFileSync(harness.haPath, "utf8");
    const result = await runCommand(harness);

    assert.equal(result.applied, false);
    assert.match(String(result.reason), reason);
    assert.deepEqual(harness.pi.calls.models, []);
    assert.deepEqual(harness.pi.calls.efforts, []);
    assert.equal(readFileSync(harness.haPath, "utf8"), before);
  });
}

test("persists the canonical HA matrix through a locked read-modify-write and preserves unrelated settings", async () => {
  const lockCalls = [];
  const harness = setup({
    withLock: async (path, update) => {
      lockCalls.push(path);
      const current = JSON.parse(readFileSync(path, "utf8"));
      const next = await update(current);
      writeFileSync(path, JSON.stringify(next));
      return next;
    },
  });

  const result = await runCommand(harness);
  const persisted = JSON.parse(readFileSync(harness.haPath, "utf8"));

  assert.equal(result.applied, true);
  assert.deepEqual(lockCalls, [harness.haPath]);
  assert.deepEqual(persisted.groups.development, {
    name: "Development",
    cooldownMs: 30_000,
    entries: [{ id: ROUTE }],
  });
  assert.deepEqual(persisted.groups.legacy, { entries: [{ id: "anthropic/old" }] });
  assert.deepEqual(persisted.unrelated, { keep: true });
});

test("uses the default locked writer when no lock implementation is injected", async () => {
  const harness = setup({ withLock: undefined });
  const result = await runCommand(harness);
  const persisted = JSON.parse(readFileSync(harness.haPath, "utf8"));

  assert.equal(result.applied, true);
  assert.deepEqual(persisted.groups.development.entries, [{ id: ROUTE }]);
  assert.equal(existsSync(`${harness.haPath}.lock`), false);
});

test("fails closed when the HA lock cannot be acquired", async () => {
  const harness = setup({
    withLock: async () => { throw new Error("lock busy"); },
  });
  const before = readFileSync(harness.haPath, "utf8");

  const result = await runCommand(harness);

  assert.equal(result.applied, false);
  assert.match(String(result.reason), /lock/i);
  assert.deepEqual(harness.pi.calls.models, []);
  assert.deepEqual(harness.pi.calls.efforts, []);
  assert.equal(readFileSync(harness.haPath, "utf8"), before);
});

test("rejects an unavailable Pi registry model before taking the HA lock", async () => {
  const harness = setup();
  harness.pi.context.modelRegistry.find = () => null;
  const before = readFileSync(harness.haPath, "utf8");

  const result = await runCommand(harness);

  assert.equal(result.applied, false);
  assert.match(String(result.reason), /unavailable|registry/i);
  assert.deepEqual(harness.pi.calls.models, []);
  assert.equal(readFileSync(harness.haPath, "utf8"), before);
});

test("rejects a Pi model application failure without writing the HA config", async () => {
  const harness = setup();
  harness.pi.setModel = async () => false;
  const before = readFileSync(harness.haPath, "utf8");

  const result = await runCommand(harness);

  assert.equal(result.applied, false);
  assert.match(String(result.reason), /rejected|blocked/i);
  assert.equal(readFileSync(harness.haPath, "utf8"), before);
  assert.deepEqual(harness.pi.calls.efforts, []);
});

test("restores the active session when HA persistence fails after applying it", async () => {
  const harness = setup({
    withLock: async (path, update) => {
      const current = JSON.parse(readFileSync(path, "utf8"));
      await update(current);
      throw new Error("disk full");
    },
  });
  const before = readFileSync(harness.haPath, "utf8");

  const result = await runCommand(harness);

  assert.equal(result.applied, false);
  assert.match(String(result.reason), /disk full/i);
  assert.deepEqual(harness.pi.calls.models, [
    { provider: "cliproxyapi", id: "gpt-5.6-luna" },
    { provider: "anthropic", id: "old-model" },
  ]);
  assert.deepEqual(harness.pi.calls.efforts, ["high", "low"]);
  assert.equal(readFileSync(harness.haPath, "utf8"), before);
});

test("evaluates freshness at each refresh instead of capturing registration time", async () => {
  let now = NOW;
  const harness = setup({ now: () => now });

  assert.equal((await runCommand(harness)).applied, true);
  now += 20 * 60 * 1000;
  const result = await runCommand(harness);

  assert.equal(result.applied, false);
  assert.match(String(result.reason), /stale|expired/i);
});

console.log("runtime model refresh checks passed");
