import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { buildPriceIndex, normalizeGatewayModel, resolveMaxOutput, selectPriceRows, sync } from "./cliproxyapi-sync.mjs";

test("normalizes gateway models without exposing credentials", () => {
  const model = normalizeGatewayModel({
    slug: "go/deepseek-v4.1-flash",
    context_window: 1048576,
    max_tokens: 16384,
    supported_reasoning_levels: ["low", { level: "high" }],
  });
  assert.equal(model.route, "cliproxyapi/go/deepseek-v4.1-flash");
  assert.equal(model.providerType, "opencode-go");
  assert.deepEqual(model.effort, ["low", "high"]);
  assert.doesNotMatch(JSON.stringify(model), /apiKey|Bearer/);
});

test("selects price rows by bare gateway id and keeps unmatched ids", () => {
  const index = buildPriceIndex({
    "opencode-go": { models: { "deepseek-v4.1-flash": { cost: { input: 0, output: 0 } } } },
  });
  const models = [
    normalizeGatewayModel({ slug: "go/deepseek-v4.1-flash" }),
    normalizeGatewayModel({ slug: "unknown-model" }),
  ];
  const result = selectPriceRows(models, index);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].modelId, "go/deepseek-v4.1-flash");
  assert.deepEqual(result.unmatched, ["unknown-model"]);
});

test("fills a missing output limit from the preferred vendor as a labeled claim", () => {
  const match = {
    preferredProvider: "opencode-go",
    matches: [
      { provider: "other", limit: { output: 1 } },
      { provider: "opencode-go", limit: { output: 384000 } },
    ],
  };
  assert.deepEqual(resolveMaxOutput({ maxOutput: null }, match), { maxOutput: 384000, maxOutputSource: "vendor-claim" });
  assert.deepEqual(resolveMaxOutput({ maxOutput: 16384 }, match), { maxOutput: 16384, maxOutputSource: "gateway" });
  assert.deepEqual(resolveMaxOutput({ maxOutput: null }, { preferredProvider: "x", matches: [] }), { maxOutput: null, maxOutputSource: "unknown" });
});

test("sync writes the derived catalog with raw-payload provenance and a redacted endpoint", async () => {
  const dir = mkdtempSync(join(tmpdir(), "cliproxyapi-sync-"));
  const configPath = join(dir, "cliproxyapi.json");
  writeFileSync(configPath, JSON.stringify({ baseUrl: "http://127.0.0.1:8317", apiKey: "secret-token" }));
  const gateway = { models: [{ slug: "deepseek-v4.1-flash", context_window: 1000, max_tokens: 500, supported_reasoning_levels: ["high"] }] };
  const prices = { "opencode-go": { models: { "deepseek-v4.1-flash": { cost: { input: 0, output: 0 } } } } };
  try {
    const result = await sync({
      configPath,
      outDir: join(dir, "out"),
      fetchImpl: async (url) => ({ payload: url.includes("/v1/models") ? gateway : prices, status: 200 }),
      now: new Date("2026-11-21T12:00:00.000Z"),
    });
    const meta = JSON.parse(readFileSync(join(result.outputDir, "sync.json"), "utf8"));
    assert.equal(meta.modelCount, 1);
    assert.equal(meta.prices.matchedModels, 1);
    assert.equal(meta.gateway.endpoint, "http://127.0.0.1:8317");
    assert.doesNotMatch(readFileSync(join(result.outputDir, "sync.json"), "utf8"), /secret-token/);
    assert.deepEqual(meta.files, ["catalog.json", "sync.json"]);
    const derived = JSON.parse(readFileSync(join(result.outputDir, "catalog.json"), "utf8"));
    assert.equal(derived.rows[0].route, "cliproxyapi/deepseek-v4.1-flash");
    assert.equal(derived.derivedFrom.sourceUrl, "http://127.0.0.1:8317/v1/models?client_version=pi");
    assert.equal(derived.derivedFrom.capturedAt, "2026-11-21T12:00:00.000Z");
    const sha256 = (name) => createHash("sha256").update(readFileSync(join(result.outputDir, name))).digest("hex");
    assert.equal(derived.derivedFrom.rawSha256, sha256("gateway-models.raw.json"));
    assert.equal(derived.derivedFrom.prices.rawSha256, sha256("prices.raw.json"));
    assert.equal(derived.derivedFrom.prices.sourceUrl, "https://models.dev/api.json");
    assert.deepEqual(meta.derivedFrom, derived.derivedFrom);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
