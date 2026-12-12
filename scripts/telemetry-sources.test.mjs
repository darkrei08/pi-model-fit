import assert from "node:assert/strict";
import test from "node:test";
import { fetchKeeperObservations, normalizeObservation, resolveTelemetrySources } from "./lib/telemetry-sources.mjs";

const piEntry = (over = {}) => ({
  timestamp: "2026-12-10T10:00:00.000Z",
  message: {
    role: "assistant", provider: "opencode-go", model: "deepseek-v4.1-flash",
    thinkingLevel: "high", durationMs: 1234, stopReason: "stop",
    usage: { input: 100, output: 40, cacheRead: 900, cacheWrite: 0, reasoning: 5, totalTokens: 1045, cost: { input: 0.1, output: 0.2, cacheRead: 0, cacheWrite: 0, total: 0.3, totalFromProvider: false } },
    ...over,
  },
});

test("Pi JSONL normalizes literally emitted fields; cost stays api-equivalent", () => {
  const obs = normalizeObservation(piEntry(), { source: "pi-session-jsonl" });
  assert.equal(obs.provider, "opencode-go");
  assert.equal(obs.model, "deepseek-v4.1-flash");
  assert.equal(obs.effort, "high");
  assert.equal(obs.role, null);
  assert.equal(obs.timestamp, "2026-12-10T10:00:00.000Z");
  assert.equal(obs.durationMs, 1234);
  assert.equal(obs.inputUncached, 100);
  assert.equal(obs.outputTokens, 40);
  assert.equal(obs.cacheRead, 900);
  assert.equal(obs.cacheWrite, 0);
  assert.equal(obs.providerAccounted.tokens, 1045);
  assert.equal(obs.providerAccounted.costEquivUsd, 0.3);
  assert.equal(obs.pricingBasis, "api-equivalent");
  assert.equal(obs.ttftMs, null);
  assert.equal(obs.outputTps, null);
  assert.equal(obs.retries, null);
  assert.equal(obs.error, null);
  assert.ok(obs.missingFields.includes("role"));
  assert.ok(obs.missingFields.includes("ttftMs"));
  assert.ok(!obs.missingFields.includes("inputUncached"));
});

test("Pi provider-accounted cost keeps its literal basis; TPS is never derived", () => {
  const entry = piEntry();
  entry.message.usage.cost.totalFromProvider = true;
  const obs = normalizeObservation(entry, { source: "pi-session-jsonl" });
  assert.equal(obs.pricingBasis, "provider-accounted");
  assert.equal(obs.providerAccounted.costEquivUsd, 0.3);
  assert.equal(obs.outputTps, null);
});

test("Pi error stopReason becomes an error string, others stay null", () => {
  const entry = piEntry({ stopReason: "error", rawStopReason: "provider_error" });
  assert.equal(normalizeObservation(entry, { source: "pi-session-jsonl" }).error, "provider_error");
  assert.equal(normalizeObservation(piEntry({ stopReason: "toolUse" }), { source: "pi-session-jsonl" }).error, null);
});

test("Beacon event maps nested cache fields; input stays null (semantics unproven)", () => {
  const obs = normalizeObservation({
    timestamp: "2026-12-09T00:00:00.000Z", model: "gpt-x", harness: { name: "pi" }, session: { id: "s1" },
    gen_ai: { usage: { input_tokens: 100, output_tokens: 10, cache_read: { input_tokens: 5 }, cache_creation: { input_tokens: 2 }, cost_usd: 0.25, reasoning: { output_tokens: 3 } } },
  }, { source: "agent-beacon" });
  assert.equal(obs.provider, null);
  assert.equal(obs.model, "gpt-x");
  assert.equal(obs.inputUncached, null);
  assert.ok(obs.missingFields.includes("inputUncached"));
  assert.equal(obs.outputTokens, 10);
  assert.equal(obs.cacheRead, 5);
  assert.equal(obs.cacheWrite, 2);
  assert.equal(obs.providerAccounted.costEquivUsd, 0.25);
  assert.equal(obs.providerAccounted.tokens, undefined);
  assert.equal(obs.pricingBasis, "api-equivalent");
  assert.equal(obs.durationMs, null);
});

test("Keeper row maps ttft/latency and reasoning_effort; cache-inclusive input never becomes uncached", () => {
  const obs = normalizeObservation({
    provider: "openai-codex", model: "gpt-x", reasoning_effort: "high", timestamp: "2026-12-10T09:00:00.000Z",
    ttft_ms: 250, latency_ms: 900, input_tokens: 1000, output_tokens: 50, cache_read_tokens: 800,
    cache_creation_tokens: 0, total_tokens: 1050, cost_usd: 1.5, cost_available: true, failed: false, status_code: 200,
  }, { source: "cpa-usage-keeper" });
  assert.equal(obs.effort, "high");
  assert.equal(obs.ttftMs, 250);
  assert.equal(obs.durationMs, 900);
  assert.equal(obs.inputUncached, null);
  assert.equal(obs.cacheRead, 800);
  assert.equal(obs.providerAccounted.tokens, 1050);
  assert.equal(obs.providerAccounted.costEquivUsd, 1.5);
  assert.equal(obs.pricingBasis, "api-equivalent");
  assert.equal(obs.error, null);
});

test("Keeper failed row surfaces a literal error; no invented quota anywhere", () => {
  const obs = normalizeObservation({ model: "m", failed: true, status_code: 429, timestamp: "2026-12-10T09:00:00.000Z" }, { source: "cpa-usage-keeper" });
  assert.equal(obs.error, "failed status_code=429");
  assert.equal(obs.providerAccounted, null);
  assert.equal(obs.pricingBasis, null);
  assert.ok(obs.missingFields.includes("providerAccounted"));
});

test("registry resolves availability from measured presence and env names only", () => {
  const absent = resolveTelemetrySources({ env: {}, availability: { beacon: "absent", pi: "absent" } });
  const keeper = absent.find((s) => s.id === "cpa-usage-keeper");
  assert.equal(keeper.availability, "absent");
  assert.match(keeper.reason, /CPA_USAGE_KEEPER_URL/);
  const gateway = absent.find((s) => s.id === "cliproxyapi-gateway");
  assert.equal(gateway.integrated, false);
  assert.ok(gateway.reason.includes("usage-queue"));
  const configured = resolveTelemetrySources({ env: { CPA_USAGE_KEEPER_URL: "http://127.0.0.1:8080", CPA_USAGE_KEEPER_TOKEN: "x" } });
  assert.equal(configured.find((s) => s.id === "cpa-usage-keeper").availability, "unknown");
  assert.equal(resolveTelemetrySources({ env: {} })[0].availability, "unknown");
});

test("keeper fetch without env degrades to absent and never calls fetch", async () => {
  let called = false;
  const result = await fetchKeeperObservations({ env: {}, fetchImpl: async () => { called = true; } });
  assert.equal(result.availability, "absent");
  assert.equal(called, false);
  assert.deepEqual(result.records, []);
});

test("keeper fetch normalizes rows from a fake transport and degrades on failure", async () => {
  const env = { CPA_USAGE_KEEPER_URL: "http://keeper.invalid", CPA_USAGE_KEEPER_TOKEN: "t" };
  const ok = await fetchKeeperObservations({
    env,
    fetchImpl: async (url, opts) => {
      assert.match(url, /\/api\/v1\/usage\/events/);
      assert.equal(opts.signal instanceof AbortSignal, true);
      return { ok: true, json: async () => ({ data: [{ provider: "p", model: "m", ttft_ms: 10, latency_ms: 20, output_tokens: 3, timestamp: "2026-12-10T00:00:00.000Z" }] }) };
    },
  });
  assert.equal(ok.availability, "present");
  assert.equal(ok.records[0].ttftMs, 10);
  const down = await fetchKeeperObservations({ env, fetchImpl: async () => { throw new Error("boom"); } });
  assert.equal(down.availability, "unreachable");
  assert.deepEqual(down.records, []);
  const http401 = await fetchKeeperObservations({ env, fetchImpl: async () => ({ ok: false, status: 401 }) });
  assert.equal(http401.availability, "unreachable");
  assert.match(http401.reason, /401/);
});

test("keeper events live contract: range required, page_size in {20,50,100}", async () => {
  const env = { CPA_USAGE_KEEPER_URL: "http://keeper.invalid", CPA_USAGE_KEEPER_TOKEN: "t" };
  const seen = [];
  const fetchImpl = async (url) => { seen.push(new URL(url)); return { ok: true, json: async () => ({ events: [] }) }; };
  await fetchKeeperObservations({ env, fetchImpl });
  assert.equal(seen[0].searchParams.get("range"), "30d");
  assert.equal(seen[0].searchParams.get("page_size"), "100");
  assert.equal(seen[0].searchParams.get("limit"), null);
  await fetchKeeperObservations({ env, fetchImpl, limit: 10, range: "today" });
  assert.equal(seen[1].searchParams.get("page_size"), "20");
  assert.equal(seen[1].searchParams.get("range"), "today");
  await fetchKeeperObservations({ env, fetchImpl, limit: 60, range: "bogus" });
  assert.equal(seen[2].searchParams.get("page_size"), "50");
  assert.equal(seen[2].searchParams.get("range"), "30d");
});
