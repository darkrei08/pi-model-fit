import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { buildPriceIndex, normalizeGatewayModel, selectPriceRows, sync } from "./cliproxyapi-sync.mjs";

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

test("sync writes dated raw and normalized outputs with a redacted endpoint", async () => {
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
    assert.equal(JSON.parse(readFileSync(join(result.outputDir, "catalog.json"), "utf8"))[0].route, "cliproxyapi/deepseek-v4.1-flash");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
