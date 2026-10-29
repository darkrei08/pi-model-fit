#!/usr/bin/env node
import assert from "node:assert/strict";
import {
  classifyRoute,
  collectCatalog,
  filterFreeOpenCodeGo,
  openCodePromotion,
  recommendRoles,
} from "./opencode-go-fit.mjs";

const response = (status, body) => ({
  status,
  ok: status >= 200 && status < 300,
  async arrayBuffer() { return new TextEncoder().encode(body).buffer; },
});

const modelCatalog = JSON.stringify({
  data: [
    {
      id: "cat-jam-free",
      provider_id: "opencode-go",
      context_window: 262144,
      max_output_tokens: 131072,
      input_modalities: ["text"],
      output_modalities: ["text"],
      reasoning_levels: ["low", "medium"],
      pricing: { input: 0, output: 0 },
    },
    { id: "opencode-go/paid-model", pricing: { input: 1, output: 2 } },
    { id: "other/free-model", free: true },
  ],
});

const cases = [
  ["NOT RUN", {}, "no configured endpoint"],
  ["UNVERIFIED", { url: "http://gateway.local/v1/models", fetchImpl: async () => response(200, modelCatalog) }, "missing token"],
  ["UNAUTHORIZED", { url: "http://gateway.local/v1/models", token: "secret", fetchImpl: async () => response(401, "token=do-not-print") }, "HTTP 401"],
  ["EMPTY", { url: "http://gateway.local/v1/models", token: "secret", fetchImpl: async () => response(200, JSON.stringify({ data: [] })) }, "empty catalog"],
  ["MALFORMED", { url: "http://gateway.local/v1/models", token: "secret", fetchImpl: async () => response(200, "not-json") }, "invalid JSON"],
  ["MALFORMED", { url: "http://gateway.local/v1/models", token: "secret", fetchImpl: async () => response(200, JSON.stringify({ data: [{ id: "valid-model" }, null] })) }, "partially malformed catalog"],
  ["NO_FREE_MODELS", { url: "http://gateway.local/v1/models", token: "secret", fetchImpl: async () => response(200, JSON.stringify({ data: [{ id: "paid-model", pricing: { input: 1, output: 2 } }] })) }, "no free OpenCode Go models"],
  ["UNAVAILABLE",  { url: "http://gateway.local/v1/models", token: "secret", fetchImpl: async () => { throw new Error("connect ECONNREFUSED") } }, "gateway unavailable"],
];

for (const [status, options, reason] of cases) {
  const result = await collectCatalog(options);
  assert.equal(result.status, status, reason);
  assert(!JSON.stringify(result).includes("do-not-print"));
  if (status === "NO_FREE_MODELS") assert.equal(result.reason, "catalog contains no free OpenCode Go or Zen models");
  if (reason === "partially malformed catalog") assert.deepEqual(result.models, []);
}

const running = await collectCatalog({
  url: "http://gateway.local/v1/models?token=secret",
  token: "secret",
  fetchImpl: async (url, options) => {
    assert.equal(url, "http://gateway.local/v1/models?token=secret");
    assert.equal(options.headers.authorization, "Bearer secret");
    return response(200, modelCatalog);
  },
});
assert.equal(running.status, "OK");
assert(!JSON.stringify(running).includes("secret"));
const free = filterFreeOpenCodeGo(running.models);
assert.deepEqual(free.map((model) => model.id), ["cat-jam-free"]);
assert.equal(free[0].provider, "opencode-go");
assert.equal(free[0].providerId, "opencode-go");
assert.equal(free[0].providerModelId, "cat-jam-free");
assert.equal(free[0].contextWindow, 262144);
assert.equal(free[0].maxOutput, 131072);
assert.deepEqual(free[0].reasoningLevels, ["low", "medium"]);
assert.equal(free[0].gatewayAvailability, "available");

const recommendations = recommendRoles(free);
assert.equal(recommendations.find((row) => row.role === "scout").recommendation, "cat-jam-free:low");
assert.equal(recommendations.find((row) => row.role === "developer").catalogSuitability, "suitable");
assert.equal(recommendations.find((row) => row.role === "developer").inferenceStatus, "NOT RUN");

const zenCatalog = JSON.stringify({
  data: [
    {
      id: "zen-promo-free",
      provider_id: "opencode-zen",
      context_window: 262144,
      max_output_tokens: 131072,
      input_modalities: ["text"],
      reasoning_levels: ["low", "medium"],
      pricing: { input: 0, output: 0 },
    },
    { id: "zen-paid", provider_id: "opencode-zen", pricing: { input: 1, output: 2 } },
  ],
});
const zenResult = await collectCatalog({ input: zenCatalog });
assert.equal(zenResult.status, "OK");
const zenFree = filterFreeOpenCodeGo(zenResult.models);
assert.deepEqual(zenFree.map((model) => model.id), ["zen-promo-free"]);
assert.equal(zenFree[0].providerFamily, "opencode-zen");
assert.equal(zenFree[0].promotion, "time-limited");
assert.equal(zenFree[0].stableDefault, false);
const zenRecommendation = recommendRoles(zenFree)[0];
assert.equal(zenRecommendation.promotion, "time-limited");
assert.equal(zenRecommendation.stableDefault, false);

assert.equal(openCodePromotion({ provider: "opencode-zen", id: "zen-free", cost: { input: 0, output: 0 } }), "time-limited");
assert.equal(openCodePromotion({ provider: "opencode-zen", id: "zen-paid", cost: { input: 1, output: 2 } }), null);
assert.equal(openCodePromotion({ provider: "opencode-go", id: "beam-free", cost: { input: 0, output: 0 } }), null);

assert.equal(classifyRoute({ provider: "opencode-go", modelId: "deepseek-v4.1-flash" }).class, "subscription");
assert.equal(classifyRoute({ provider: "opencode-go", modelId: "beam-free" }).class, "free");
assert.equal(classifyRoute({ provider: "opencode-zen", modelId: "zen-promo-free" }).freePromotion, true);
assert.equal(classifyRoute({ provider: "openrouter", modelId: "vendor/model" }).class, "paid-api");
console.log("opencode-go-fit checks passed");
