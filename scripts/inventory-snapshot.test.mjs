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

test("#320 MR-01 resolves exact ids before effort suffixes and preserves alias chains", () => {
  const { piDir } = fixture();
  const models = [
    { provider: "cliproxyapi", model: "meta/muse-ember-1.1:free", id: "cliproxyapi/meta/muse-ember-1.1:free", context: "1M", maxOut: "65K", thinking: false, images: true },
    { provider: "cliproxyapi", model: "exact-high", id: "cliproxyapi/exact-high", context: "1M", maxOut: "65K", thinking: true, images: true },
    { provider: "cliproxyapi", model: "effort-model", id: "cliproxyapi/effort-model", context: "1M", maxOut: "65K", thinking: true, images: true },
    { provider: "cliproxyapi", model: "gemini-4-hydrogen-xhigh", id: "cliproxyapi/gemini-4-hydrogen-xhigh", context: "1M", maxOut: "65K", thinking: true, images: true },
    { provider: "cliproxyapi", model: "no-thinking", id: "cliproxyapi/no-thinking", context: "1M", maxOut: "65K", thinking: false, images: true },
  ];
  writeFileSync(join(piDir, "settings.json"), JSON.stringify({}));
  writeFileSync(join(piDir, "pi-ext-roles", "settings.json"), JSON.stringify({ modelAliases: {
    free: "cliproxyapi/meta/muse-ember-1.1:free",
    exact: "cliproxyapi/exact-high",
    effort: "cliproxyapi/effort-model:xhigh",
    embedded: "cliproxyapi/gemini-4-hydrogen-xhigh",
    mixed: "CLIPROXYAPI/EXACT-HIGH",
    unknown: "cliproxyapi/missing:nitro",
    unknownFree: "cliproxyapi/missing:free",
    unsupported: "cliproxyapi/no-thinking:high",
    chain: "effort",
    mid: "cliproxyapi/no-thinking",
    outer: "mid:high",
  } }));
  const inventory = buildInventory({ piDir, hasCommand: () => false, models });
  assert.equal(inventory.aliases.free.model, "cliproxyapi/meta/muse-ember-1.1:free");
  assert.equal(inventory.aliases.free.effort, null);
  assert.equal(inventory.aliases.exact.effort, null);
  assert.equal(inventory.aliases.effort.model, "cliproxyapi/effort-model");
  assert.equal(inventory.aliases.effort.effort, "xhigh");
  assert.equal(inventory.aliases.embedded.effort, null);
  assert.equal(inventory.aliases.mixed.model, "cliproxyapi/exact-high");
  assert.equal(inventory.aliases.mixed.available, true);
  assert.equal(inventory.aliases.unknown.model, "cliproxyapi/missing:nitro");
  assert.equal(inventory.aliases.unknown.effort, null);
  assert.equal(inventory.aliases.unknownFree.effort, null);
  assert.equal(inventory.aliases.chain.effort, "xhigh");
  assert.equal(inventory.aliases.outer.effort, "high");
  assert.equal(inventory.aliasDiagnostics.find((entry) => entry.alias === "outer").code, "UNSUPPORTED_EFFORT");
});

test("#320 MR-02 applies Pi thinking suffix splitting and fuzzy matching to non-glob enabledModels patterns", () => {
  const { piDir } = fixture();
  const models = [
    { provider: "anthropic", model: "claude-sonnet-5-5", id: "anthropic/claude-sonnet-5-5", context: "1M", maxOut: "65K", thinking: true, images: true },
    { provider: "provider", model: "base", id: "provider/base", context: "1M", maxOut: "65K", thinking: true, images: false },
  ];
  writeFileSync(join(piDir, "pi-ext-roles", "settings.json"), JSON.stringify({ modelAliases: {
    suffixed: "anthropic/claude-sonnet-5-5",
    fuzzy: "anthropic/claude-sonnet-5-5",
    noMatch: "provider/base",
  } }));
  writeFileSync(join(piDir, "settings.json"), JSON.stringify({ enabledModels: ["anthropic/claude-sonnet-5-5:high", "sonnet", "zzz-no-match"] }));
  const inventory = buildInventory({ piDir, hasCommand: () => false, models });
  assert.equal(inventory.aliases.suffixed.enabled, true);
  assert.equal(inventory.aliases.fuzzy.enabled, true);
  assert.equal(inventory.aliases.noMatch.enabled, false);
});

test("#320 MR-02 fuzzy scope selects Pi's single best model, never a provider substring", () => {
  const { piDir } = fixture();
  const models = [
    { provider: "anthropic", model: "claude-sonnet-5-5", id: "anthropic/claude-sonnet-5-5", context: "1M", maxOut: "65K", thinking: true, images: true },
    { provider: "provider", model: "sonnet-9", id: "provider/sonnet-9", context: "1M", maxOut: "65K", thinking: true, images: false },
  ];
  writeFileSync(join(piDir, "pi-ext-roles", "settings.json"), JSON.stringify({ modelAliases: {
    anthropicModel: "anthropic/claude-sonnet-5-5",
    providerModel: "provider/sonnet-9",
  } }));
  writeFileSync(join(piDir, "settings.json"), JSON.stringify({ enabledModels: ["sonnet"] }));
  const inventory = buildInventory({ piDir, hasCommand: () => false, models });
  assert.equal(inventory.aliases.anthropicModel.enabled, false);
  assert.equal(inventory.aliases.providerModel.enabled, true);
});

test("#320 MR-02 provider-only fuzzy pattern scopes no model", () => {
  const { piDir } = fixture();
  const models = [
    { provider: "anthropic", model: "claude-sonnet-5-5", id: "anthropic/claude-sonnet-5-5", context: "1M", maxOut: "65K", thinking: true, images: true },
    { provider: "provider", model: "sonnet-9", id: "provider/sonnet-9", context: "1M", maxOut: "65K", thinking: true, images: false },
  ];
  writeFileSync(join(piDir, "pi-ext-roles", "settings.json"), JSON.stringify({ modelAliases: {
    available: "anthropic/claude-sonnet-5-5",
  } }));
  writeFileSync(join(piDir, "settings.json"), JSON.stringify({ enabledModels: ["anthropic"] }));
  const inventory = buildInventory({ piDir, hasCommand: () => false, models });
  assert.equal(inventory.aliases.available.enabled, false);
  assert.equal(inventory.aliasDiagnostics.find((entry) => entry.alias === "available").code, "MODEL_DISABLED");
});

test("#320 MR-02 invalid glob fails closed without throwing", () => {
  const { piDir } = fixture();
  const models = [{ provider: "provider", model: "sonnet-9", id: "provider/sonnet-9", context: "1M", maxOut: "65K", thinking: true, images: false }];
  writeFileSync(join(piDir, "pi-ext-roles", "settings.json"), JSON.stringify({ modelAliases: {
    available: "provider/sonnet-9",
  } }));
  writeFileSync(join(piDir, "settings.json"), JSON.stringify({ enabledModels: ["[z-a]"] }));
  assert.doesNotThrow(() => {
    const inventory = buildInventory({ piDir, hasCommand: () => false, models });
    assert.equal(inventory.aliases.available.enabled, false);
    assert.equal(inventory.aliasDiagnostics.find((entry) => entry.alias === "available").code, "MODEL_DISABLED");
  });
});

test("#320 MR-02/MR-03 mirrors enabledModels glob scope and fail-closed malformed settings", () => {
  const { piDir } = fixture();
  const models = [
    { provider: "cliproxyapi", model: "gpt-6-luna", id: "cliproxyapi/gpt-6-luna", context: "1M", maxOut: "65K", thinking: true, images: true },
    { provider: "anthropic", model: "claude-sonnet-5-5", id: "anthropic/claude-sonnet-5-5", context: "1M", maxOut: "65K", thinking: true, images: true },
    { provider: "provider", model: "base", id: "provider/base", context: "1M", maxOut: "65K", thinking: true, images: true },
  ];
  writeFileSync(join(piDir, "pi-ext-roles", "settings.json"), JSON.stringify({ modelAliases: {
    gateway: "cliproxyapi/gpt-6-luna",
    sonnet: "anthropic/claude-sonnet-5-5",
    effort: "provider/base:high",
    other: "provider/base",
  } }));
  writeFileSync(join(piDir, "settings.json"), JSON.stringify({ enabledModels: ["cliproxyapi/*", "*sonnet*", "PROVIDER/*:high", "provider/bas[e]"] }));
  const scoped = buildInventory({ piDir, hasCommand: () => false, models });
  assert.equal(scoped.aliases.gateway.enabled, true);
  assert.equal(scoped.aliases.sonnet.enabled, true);
  assert.equal(scoped.aliases.effort.enabled, true);
  assert.equal(scoped.aliases.other.enabled, true);
  writeFileSync(join(piDir, "settings.json"), JSON.stringify({ enabledModels: ["other/*"] }));
  const disabled = buildInventory({ piDir, hasCommand: () => false, models });
  assert.equal(disabled.aliases.gateway.enabled, false);
  assert.equal(disabled.aliases.sonnet.enabled, false);
  assert.equal(disabled.aliases.other.enabled, false);
});

test("#320 MR-03 treats absent, null and empty enabledModels as unscoped, malformed values as invalid", () => {
  const { piDir } = fixture();
  const models = [{ provider: "p", model: "m", id: "p/m", context: "1M", maxOut: "65K", thinking: true, images: false }];
  writeFileSync(join(piDir, "pi-ext-roles", "settings.json"), JSON.stringify({ modelAliases: { route: "p/m" } }));
  for (const settings of [{}, { enabledModels: null }, { enabledModels: [] }]) {
    writeFileSync(join(piDir, "settings.json"), JSON.stringify(settings));
    assert.equal(buildInventory({ piDir, hasCommand: () => false, models }).aliases.route.enabled, true);
  }
  for (const enabledModels of ["p/*", [42, null]]) {
    writeFileSync(join(piDir, "settings.json"), JSON.stringify({ enabledModels }));
    const inventory = buildInventory({ piDir, hasCommand: () => false, models });
    assert.equal(inventory.aliases.route.enabled, false);
  }
});

test("#320 MR-04 diagnostics prioritize unknown, disabled, then unsupported effort", () => {
  const { piDir } = fixture();
  const models = [
    { provider: "p", model: "disabled", id: "p/disabled", context: "1M", maxOut: "65K", thinking: true, images: false },
    { provider: "p", model: "no-thinking", id: "p/no-thinking", context: "1M", maxOut: "65K", thinking: false, images: false },
  ];
  writeFileSync(join(piDir, "pi-ext-roles", "settings.json"), JSON.stringify({ modelAliases: {
    unknown: "p/missing:high",
    disabled: "p/disabled:high",
    unsupported: "p/no-thinking:high",
  } }));
  writeFileSync(join(piDir, "settings.json"), JSON.stringify({ enabledModels: ["p/no-thinking"] }));
  const diagnostics = buildInventory({ piDir, hasCommand: () => false, models }).aliasDiagnostics;
  assert.deepEqual(Object.fromEntries(diagnostics.map((entry) => [entry.alias, entry.code])), {
    disabled: "MODEL_DISABLED",
    unknown: "UNKNOWN_MODEL",
    unsupported: "UNSUPPORTED_EFFORT",
  });
  writeFileSync(join(piDir, "settings.json"), JSON.stringify({ enabledModels: ["*"] }));
  const enabled = buildInventory({ piDir, hasCommand: () => false, models });
  assert.equal(enabled.aliases.unsupported.thinking, false);
  assert.equal(enabled.aliasDiagnostics.find((entry) => entry.alias === "unsupported").code, "UNSUPPORTED_EFFORT");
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
