import test from "node:test";
import assert from "node:assert/strict";
import { classifyProvider, normalizeCatalog, providerSummary, safeUrl } from "./cliproxyapi-catalog.mjs";

test("normalizes every authenticated gateway model without losing provider family", () => {
  const result = normalizeCatalog({
    data: [
      {
        id: "deepseek-v4.1-flash",
        canonical_id: "deepseek/deepseek-v4.1-flash-1017",
        owned_by: "opencode",
        limit: { context: 1000000, output: 384000 },
        capabilities: { reasoning: { effort: ["low", "high"] }, tools: { supported: true }, structured_output: true },
        cost: { text: { input: { price: 0.15 }, output: { price: 0.6 } } },
        go: { monthly_usage: { go: 100 }, training: false, zdr: true },
      },
      {
        id: "qwen3.8-flash",
        canonical_id: "alibaba/qwen3.8-flash",
        owned_by: "opencode",
        limit: { context: 1000000, output: 131072 },
        capabilities: { reasoning: { effort: ["low", "medium", "xhigh"] }, tools: { supported: true } },
      },
      {
        id: "go/beam-free",
        family: "beam",
        owned_by: "opencode",
        limit: { context: 1048576, output: 131072 },
        cost: { text: { input: { price: 0 }, output: { price: 0 } } },
      },
    ],
  });

  assert.deepEqual(result.map((model) => model.route), [
    "cliproxyapi/deepseek-v4.1-flash",
    "cliproxyapi/qwen3.8-flash",
    "cliproxyapi/go/beam-free",
  ]);
  assert.equal(result[0].providerType, "deepseek");
  assert.equal(result[1].providerType, "alibaba");
  assert.equal(result[2].providerType, "beam");
  assert.equal(result[0].contextWindow, 1000000);
  assert.equal(result[0].maxOutput, 384000);
  assert.deepEqual(result[0].effort, ["low", "high"]);
  assert.equal(result[0].free, false);
  assert.equal(result[2].free, true);
});

test("summarizes provider families and keeps gateway URL credentials out", () => {
  assert.equal(classifyProvider({ canonical_id: "xai/grok-4.7" }), "xai");
  assert.equal(classifyProvider({ owned_by: "opencode", family: "mimo" }), "mimo");
  assert.deepEqual(providerSummary(normalizeCatalog({ models: [{ id: "a", provider: "anthropic" }, { id: "b", provider: "anthropic" }, { id: "c", provider: "google" }] })), { anthropic: 2, google: 1 });
  assert.equal(safeUrl("https://user:secret@example.test/v1/models?token=secret"), "https://example.test/v1/models");
});
