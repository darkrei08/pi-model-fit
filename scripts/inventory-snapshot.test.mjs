#!/usr/bin/env node
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { buildInventory, getInventorySnapshot, resetInventorySnapshots } from "./lib/inventory-snapshot.mjs";

const CATALOG = [
  "anthropic claude-sonnet-5-5 1M 128K yes yes",
  "cliproxyapi gpt-6-luna 272K 128K yes no",
].join("\n");

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "pi-model-fit-snapshot-"));
  const piDir = join(root, "agent");
  const rolesDir = join(piDir, "pi-ext-roles", "roles");
  mkdirSync(rolesDir, { recursive: true });
  writeFileSync(join(rolesDir, "developer.md"), "---\nmodel: anthropic/claude-sonnet-5-5:high\n---\n");
  writeFileSync(join(piDir, "pi-ext-roles", "settings.json"), JSON.stringify({ modelAliases: { fast: "cliproxyapi/gpt-6-luna" } }));
  writeFileSync(join(piDir, "auth.json"), JSON.stringify({ anthropic: { access: "secret" } }));
  writeFileSync(join(piDir, "settings.json"), JSON.stringify({ enabledModels: ["anthropic/claude-sonnet-5-5"] }));
  writeFileSync(join(root, "ha.json"), JSON.stringify({ groups: { development: { entries: [{ id: "anthropic/claude-sonnet-5-5" }] } } }));
  return { root, piDir, cachePath: join(root, "preflight.json"), haConfigPath: join(root, "ha.json") };
}

test("concurrent and duplicate requests share one probe and one snapshot", async () => {
  const { piDir, cachePath, haConfigPath } = fixture();
  let probes = 0;
  const options = {
    piDir, cachePath, haConfigPath, refresh: true, now: 1_700_000_000_000,
    hasCommand: () => false,
    execImpl: async () => { probes += 1; return { stdout: CATALOG, stderr: "" }; },
  };
  const [a, b] = await Promise.all([getInventorySnapshot(options), getInventorySnapshot(options)]);
  const c = await getInventorySnapshot(options);
  assert.equal(probes, 1);
  assert.equal(a, b);
  assert.equal(c, a);
  assert.equal(a.inventory.availableModels.length, 2);
  assert.equal(a.inventory.roles[0].available, true);
  assert.equal(a.inventory.aliases.fast.model, "cliproxyapi/gpt-6-luna");
  assert.equal(a.preflight.probe.modelCount, 2);
  resetInventorySnapshots();
});

test("provenance names the preflight source, acquisition time and cache outcome", async () => {
  const { piDir, cachePath, haConfigPath } = fixture();
  const options = {
    piDir, cachePath, haConfigPath, refresh: true, now: 1_700_000_000_000,
    hasCommand: () => true,
    execImpl: async () => ({ stdout: CATALOG, stderr: "" }),
  };
  const first = await getInventorySnapshot(options);
  assert.deepEqual(first.provenance.source, { command: "pi --list-models", timeoutMs: 30_000, catalogVisibilityOnly: true });
  assert.equal(first.provenance.acquiredAt, new Date(1_700_000_000_000).toISOString());
  assert.equal(first.provenance.cacheHit, false);
  assert.equal(first.provenance.cachePath, cachePath);
  resetInventorySnapshots();

  // The same preflight file cache serves a non-refresh request with no probe.
  const second = await getInventorySnapshot({
    ...options, refresh: false, now: 1_700_000_001_000,
    execImpl: async () => { throw new Error("cache should be used"); },
  });
  assert.equal(second.provenance.cacheHit, true);
  assert.equal(second.provenance.acquiredAt, first.provenance.acquiredAt);
  assert.deepEqual(second.inventory.availableModels, first.inventory.availableModels);
  resetInventorySnapshots();
});

test("the acquired catalog is persisted through the preflight cache file without secrets", async () => {
  const { piDir, cachePath, haConfigPath } = fixture();
  await getInventorySnapshot({
    piDir, cachePath, haConfigPath, refresh: true, now: 1_700_000_000_000,
    hasCommand: () => false,
    execImpl: async () => ({ stdout: CATALOG, stderr: "" }),
  });
  const cached = JSON.parse(readFileSync(cachePath, "utf8"));
  assert.equal(cached.probe.modelCount, 2);
  assert.equal(cached.matrix.development.state, "ready");
  assert.equal(readFileSync(cachePath, "utf8").includes("secret"), false);
  resetInventorySnapshots();
});

test("cacheOnly with no cached catalog fails closed instead of probing", async () => {
  const { piDir, cachePath, haConfigPath } = fixture();
  let probes = 0;
  await assert.rejects(
    getInventorySnapshot({
      piDir, cachePath, haConfigPath, cacheOnly: true, now: 1_700_000_000_000,
      hasCommand: () => false,
      execImpl: async () => { probes += 1; return { stdout: CATALOG, stderr: "" }; },
    }),
    /cacheOnly/,
  );
  assert.equal(probes, 0);
  resetInventorySnapshots();
});

test("#320 alias diagnostics distinguish catalog-listed, enabled, not-enabled and unknown routes", () => {
  const { piDir } = fixture();
  const inventory = buildInventory({
    piDir,
    hasCommand: () => false,
    models: [
      { provider: "anthropic", model: "claude-sonnet-5-5", id: "anthropic/claude-sonnet-5-5", context: "1M", maxOut: "128K", thinking: true, images: true },
      { provider: "cliproxyapi", model: "gemini-4-hydrogen-xhigh", id: "cliproxyapi/gemini-4-hydrogen-xhigh", context: "1M", maxOut: "65K", thinking: true, images: true },
    ],
  });
  writeFileSync(join(piDir, "pi-ext-roles", "settings.json"), JSON.stringify({ modelAliases: { fast: "cliproxyapi/gpt-6-luna", reviewer: "cliproxyapi/gemini-4-hydrogen-xhigh", dev: "anthropic/claude-sonnet-5-5:high" } }));
  const withAliases = buildInventory({
    piDir,
    hasCommand: () => false,
    models: [
      { provider: "anthropic", model: "claude-sonnet-5-5", id: "anthropic/claude-sonnet-5-5", context: "1M", maxOut: "128K", thinking: true, images: true },
      { provider: "cliproxyapi", model: "gemini-4-hydrogen-xhigh", id: "cliproxyapi/gemini-4-hydrogen-xhigh", context: "1M", maxOut: "65K", thinking: true, images: true },
    ],
  });
  assert.deepEqual(withAliases.enabledModels, ["anthropic/claude-sonnet-5-5"]);
  assert.equal(withAliases.aliases.dev.enabled, true);
  assert.equal(withAliases.aliases.reviewer.available, true);
  assert.equal(withAliases.aliases.reviewer.enabled, false);
  assert.deepEqual(withAliases.aliasDiagnostics, [
    { alias: "dev", role: "dev", route: "anthropic/claude-sonnet-5-5", effort: "high", code: "OK", available: true, enabled: true },
    { alias: "fast", role: "fast", route: "cliproxyapi/gpt-6-luna", effort: null, code: "UNKNOWN_MODEL", available: false, enabled: false },
    { alias: "reviewer", role: "reviewer", route: "cliproxyapi/gemini-4-hydrogen-xhigh", effort: null, code: "MODEL_DISABLED", available: true, enabled: false },
  ]);
  assert.equal(inventory.aliasDiagnostics.length, 1);
});

test("buildInventory derives metadata, aliases and roles from catalog rows alone", () => {
  const { piDir } = fixture();
  const inventory = buildInventory({
    piDir,
    hasCommand: (cmd) => cmd === "pi",
    models: [
      { provider: "anthropic", model: "claude-sonnet-5-5", id: "anthropic/claude-sonnet-5-5", context: "1M", maxOut: "128K", thinking: true, images: true },
    ],
  });
  assert.deepEqual(inventory.modelsMetadata["anthropic/claude-sonnet-5-5"], {
    provider: "anthropic", model: "claude-sonnet-5-5", context: "1M", maxOut: "128K", thinking: true, images: true,
  });
  assert.deepEqual(inventory.harnesses, { pi: true, claude: false, codex: false, opencode: false, gemini: false });
  assert.deepEqual(inventory.loggedInProviders, ["anthropic"]);
  assert.equal(inventory.roles[0].effort, "high");
  assert.equal(inventory.aliases.fast.available, false);
});
