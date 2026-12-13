import assert from "node:assert/strict";
import test from "node:test";
import { TELEMETRY_SOURCES, correlationKeys, effortProvenance, normalizeObservation, primaryCorrelationKey } from "./lib/telemetry-sources.mjs";

const keeperSource = TELEMETRY_SOURCES.find((s) => s.id === "cpa-usage-keeper");

test("keeper registry cites the per-request sent-effort and correlation fields from repo evidence", () => {
  for (const field of ["reasoning_effort_sent", "reasoning_tokens", "request_id", "session_id", "trace_id", "is_compaction"]) {
    assert.ok(keeperSource.fields.includes(field), `keeper fields include ${field}`);
  }
});

test("keeper per-request row keeps requested, sent and reasoning tokens as separate fields", () => {
  const obs = normalizeObservation({
    provider: "openai-codex", model: "gpt-x", reasoning_effort: "max", reasoning_effort_sent: "high",
    reasoning_tokens: 42, request_id: "req-1", session_id: "sess-1", trace_id: "trace-1", is_compaction: false,
    timestamp: "2026-12-13T00:00:00.000Z", input_tokens: 100, output_tokens: 10, total_tokens: 110,
  }, { source: "cpa-usage-keeper" });
  assert.equal(obs.effort, "max");
  assert.equal(obs.sentEffort, "high");
  assert.equal(obs.reasoningTokens, 42);
  assert.equal(obs.requestId, "req-1");
  assert.equal(obs.sessionId, "sess-1");
  assert.equal(obs.traceId, "trace-1");
  assert.equal(obs.isCompaction, false);
  assert.ok(!obs.missingFields.includes("sentEffort"));
});

test("Pi thinkingLevel is requested only: sent stays null, reasoning tokens are counts not effort", () => {
  const obs = normalizeObservation({
    timestamp: "2026-12-13T00:00:00.000Z",
    message: {
      role: "assistant", provider: "opencode-go", model: "m", thinkingLevel: "high", durationMs: 10,
      stopReason: "stop",
      usage: { input: 1, output: 2, cacheRead: 0, cacheWrite: 0, reasoning: 7, totalTokens: 3, cost: { total: 0, totalFromProvider: false } },
    },
  }, { source: "pi-session-jsonl" });
  assert.equal(obs.effort, "high");
  assert.equal(obs.sentEffort, null);
  assert.equal(obs.reasoningTokens, 7);
  assert.ok(obs.missingFields.includes("sentEffort"));
  const prov = effortProvenance(obs);
  assert.equal(prov.requested, "high");
  assert.equal(prov.sent, null);
  assert.equal(prov.verified, null);
  assert.equal(prov.inferredFromReasoningTokens, false);
});

test("effort is never verified from sent or reasoning tokens alone", () => {
  const obs = normalizeObservation({
    provider: "p", model: "m", reasoning_effort: "high", reasoning_effort_sent: "high", reasoning_tokens: 999,
    timestamp: "2026-12-13T00:00:00.000Z",
  }, { source: "cpa-usage-keeper" });
  const prov = effortProvenance(obs);
  assert.equal(prov.sent, "high");
  assert.equal(prov.verified, null);
  assert.equal(prov.inferredFromReasoningTokens, false);
});

test("Beacon session.id and reasoning output tokens survive normalization; sent stays absent", () => {
  const obs = normalizeObservation({
    timestamp: "2026-12-13T00:00:00.000Z", model: "gpt-x", harness: { name: "pi" }, session: { id: "s1" },
    gen_ai: { usage: { input_tokens: 1, output_tokens: 2, reasoning: { output_tokens: 3 } } },
  }, { source: "agent-beacon" });
  assert.equal(obs.sessionId, "s1");
  assert.equal(obs.reasoningTokens, 3);
  assert.equal(obs.sentEffort, null);
});

test("correlation key ladder prefers exact ids and never fabricates a fuzzy key", () => {
  assert.deepEqual(correlationKeys({ requestId: "r", sessionId: "s", traceId: "t" }), { requestId: "r", sessionId: "s", traceId: "t" });
  assert.equal(primaryCorrelationKey({ requestId: "r", sessionId: "s", traceId: "t" }), "request:r");
  assert.equal(primaryCorrelationKey({ sessionId: "s", traceId: "t" }), "session:s");
  assert.equal(primaryCorrelationKey({ traceId: "t" }), "trace:t");
  assert.equal(primaryCorrelationKey({ model: "m", timestamp: "2026-12-13T00:00:00.000Z" }), null);
  assert.equal(primaryCorrelationKey(null), null);
});
