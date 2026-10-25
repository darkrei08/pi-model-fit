import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import registerRuntimeModelRefresh from "../extensions/runtime-model-refresh.mjs";

function fixture() {
  return {
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    probe: { status: "ok" },
    runtime: {
      defaultGroup: "development",
      selection: {
        provider: "cliproxyapi",
        model: "gpt-6-luna",
        effort: "high",
        route: "cliproxyapi/gpt-6-luna:high",
        state: "reachable",
      },
    },
    matrix: {
      development: {
        name: "development",
        state: "ready",
        entries: [
          { route: "cliproxyapi/gpt-6-luna:high", state: "reachable" },
          { route: "cliproxyapi/gpt-6-sol:medium", state: "reachable" },
        ],
      },
      reviewer: {
        name: "Reviewer fallback",
        state: "ready",
        entries: [{ route: "cliproxyapi/gemini-3.8-flash-high:high", state: "reachable" }],
      },
    },
  };
}

function host() {
  let command;
  let selectedModel;
  let selectedEffort;
  const model = { id: "gpt-6-luna" };
  const pi = {
    registerCommand(_name, spec) { command = spec.handler; },
    on() {},
    async setModel(value) { selectedModel = value; return true; },
    setThinkingLevel(value) { selectedEffort = value; },
  };
  return {
    pi,
    invoke: () => command("", {
      modelRegistry: { find: () => model },
      model: { id: "old-model" },
      thinkingLevel: "off",
      ui: { notify() {} },
    }),
    get selectedModel() { return selectedModel; },
    get selectedEffort() { return selectedEffort; },
  };
}

test("refresh persists all reachable matrix routes and applies selected effort", async () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-model-fit-ha-"));
  const haPath = join(dir, "ha.json");
  writeFileSync(haPath, JSON.stringify({
    defaultGroup: "development",
    preserved: { keep: true },
    groups: { old: { name: "old", entries: [{ id: "cliproxyapi/old:low" }] } },
  }));
  const runtime = host();
  registerRuntimeModelRefresh(runtime.pi, {
    haPath,
    loadArtifact: async () => fixture(),
    now: Date.now(),
  });

  assert.deepEqual(await runtime.invoke(), { applied: true });
  assert.equal(runtime.selectedModel.id, "gpt-6-luna");
  assert.equal(runtime.selectedEffort, "high");
  const saved = JSON.parse(readFileSync(haPath, "utf8"));
  assert.deepEqual(saved.preserved, { keep: true });
  assert.deepEqual(saved.groups.development.entries, [
    { id: "cliproxyapi/gpt-6-luna:high" },
    { id: "cliproxyapi/gpt-6-sol:medium" },
  ]);
  assert.deepEqual(saved.groups.reviewer.entries, [{ id: "cliproxyapi/gemini-3.8-flash-high:high" }]);
  assert.equal(existsSync(`${haPath}.lock`), false);
});

test("refresh rejects unavailable selected routes before session or HA mutation", async () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-model-fit-ha-"));
  const haPath = join(dir, "ha.json");
  const original = { preserved: true, groups: {} };
  writeFileSync(haPath, JSON.stringify(original));
  const runtime = host();
  const artifact = fixture();
  artifact.runtime.selection.state = "unknown";
  registerRuntimeModelRefresh(runtime.pi, { haPath, loadArtifact: async () => artifact });

  assert.deepEqual(await runtime.invoke(), {
    applied: false,
    reason: "unavailable route: unknown",
  });
  assert.equal(runtime.selectedModel, undefined);
  assert.deepEqual(JSON.parse(readFileSync(haPath, "utf8")), original);
});
