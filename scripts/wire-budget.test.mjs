#!/usr/bin/env node
// CP-R03 (#213) + CP-R04 (#222): wire-level generation budgets over the ACTUAL
// installed pi-ai code — buildBaseOptions/clampMaxTokensToContext
// (api/simple-options) feeding the openai-completions and anthropic-messages
// serializers, captured through an injected fetch.
//
// Egress boundary (honest statement): capture happens ONLY through the
// injected fetch functions below (synthetic key, `http://mock.local` base URL
// that is never resolved because fetch is replaced). This proves the bytes
// pi-ai hands to fetch on the exercised serializer paths; it is NOT a general
// network block and says nothing about paths never exercised here. Ordinary
// `npm test` skips cleanly where no Pi install exists (CI hermeticity only),
// while PI_MODEL_FIT_REQUIRE_RUNTIME=1 makes a missing runtime a FAILURE
// (dedicated CI job in .github/workflows/ci.yml).
//
// Assertion taxonomy (CP-R04): CONTRACT = independent expected values;
// CONSISTENCY = expectation derived from clampMaxTokensToContext itself
// (serializer<->clamp agreement, not an independent oracle);
// OBSERVED-DEFECT pin = known malformed upstream behaviour recorded verbatim
// so a fix is detected as a change, never silently redefined as desired.
import assert from "node:assert/strict";
import test from "node:test";
import { gateRuntime, resolvePiRuntime } from "./lib/runtime-discovery.mjs";

const PI_INFO = resolvePiRuntime();
const PI_NM = PI_INFO.nm;
const NEEDED = [
  "@earendil-works/pi-ai/dist/api/openai-completions.js",
  "@earendil-works/pi-ai/dist/api/simple-options.js",
  "@earendil-works/pi-ai/dist/api/anthropic-messages.js",
];

async function loadApi(t) {
  if (!gateRuntime(t, PI_INFO, { needed: NEEDED, label: "wire-budget harness" })) return null;
  const api = await import(`file://${PI_NM}/@earendil-works/pi-ai/dist/api/openai-completions.js`);
  const anthropic = await import(`file://${PI_NM}/@earendil-works/pi-ai/dist/api/anthropic-messages.js`);
  const simple = await import(`file://${PI_NM}/@earendil-works/pi-ai/dist/api/simple-options.js`);
  return { api, anthropic, simple };
}

const baseModel = (over = {}) => ({
  id: "deepseek-v4.1-flash", provider: "openai", api: "openai-completions",
  baseUrl: "http://mock.local/v1", headers: {}, compat: {},
  contextWindow: 1048576, maxTokens: 393216,
  input: ["text"], reasoning: false,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  ...over,
});
const ctxWithChars = (chars) => ({ messages: [{ role: "user", content: "word ".repeat(Math.ceil(chars / 5)), timestamp: 1 }] });

async function captureWire(api, model, context, options = {}) {
  let captured = null;
  const fakeFetch = async (url, init) => {
    captured = { url: String(url), body: JSON.parse(init.body) };
    const chunk = (extra) => `data: ${JSON.stringify({ id: "x", object: "chat.completion.chunk", created: 0, model: model.id, choices: [{ index: 0, ...extra }] })}\n\n`;
    const sse = chunk({ delta: { role: "assistant", content: "ok" }, finish_reason: null })
      + chunk({ delta: {}, finish_reason: "stop", usage: { prompt_tokens: 10, completion_tokens: 1, total_tokens: 11 } })
      + "data: [DONE]\n\n";
    return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
  };
  const stream = api.streamSimple(model, context, { apiKey: "synthetic-test-key", fetch: fakeFetch, ...options });
  const final = await stream.result();
  assert.equal(final.stopReason, "stop", `mock stream completes (got ${final.stopReason}: ${final.errorMessage ?? ""})`);
  assert.ok(captured, "fetch was called");
  return captured;
}

async function captureAnthropicWire(anthropic, model, context, options = {}) {
  let captured = null;
  const fakeFetch = async (url, init) => {
    captured = { url: String(url), body: JSON.parse(init.body) };
    const ev = (type, data) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
    const sse = ev("message_start", { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: model.id, content: [], stop_reason: null, usage: { input_tokens: 10, output_tokens: 1 } } })
      + ev("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } })
      + ev("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "ok" } })
      + ev("content_block_stop", { type: "content_block_stop", index: 0 })
      + ev("message_delta", { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 1 } })
      + ev("message_stop", { type: "message_stop" });
    return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
  };
  const stream = anthropic.streamSimple(model, context, { apiKey: "synthetic-test-key", fetch: fakeFetch, ...options });
  const final = await stream.result();
  assert.equal(final.stopReason, "stop", `mock anthropic stream completes (got ${final.stopReason}: ${final.errorMessage ?? ""})`);
  assert.ok(captured, "anthropic fetch was called");
  return captured;
}

test("CP-R03 W1 CONTRACT: default budget reaches the wire as max_completion_tokens = model.maxTokens (small input)", async (t) => {
  const loaded = await loadApi(t); if (!loaded) return;
  const model = baseModel();
  const cap = await captureWire(loaded.api, model, ctxWithChars(100));
  assert.equal(cap.body.max_completion_tokens, 393216);
  assert.equal(cap.body.max_tokens, undefined);
  assert.equal(cap.body.stream, true);
});

test("CP-R04 W2 CONTRACT: explicit caller budget is clamped to remaining room only, NOT to model.maxTokens (independent bounds)", async (t) => {
  const loaded = await loadApi(t); if (!loaded) return;
  const model = baseModel();
  const cap = await captureWire(loaded.api, model, ctxWithChars(100), { maxTokens: 999999999 });
  // Independent oracle: window 1048576 minus a tiny (~100 char) input and the
  // fixed 4096 safety margin must land near the window top, above model cap.
  assert.ok(cap.body.max_completion_tokens > model.maxTokens, "explicit budget exceeds model.maxTokens: model cap is not re-applied after the caller value");
  assert.ok(cap.body.max_completion_tokens <= model.contextWindow - 4096, "within window minus the fixed safety margin");
  assert.ok(cap.body.max_completion_tokens > 1000000, "small input leaves essentially the whole window as room");
});

test("CP-R03 W2 CONSISTENCY: wire budget equals clampMaxTokensToContext(model, ctx, 999999999) (expectation derived from the clamp itself)", async (t) => {
  const loaded = await loadApi(t); if (!loaded) return;
  const model = baseModel();
  const ctx = ctxWithChars(100);
  const cap = await captureWire(loaded.api, model, ctx, { maxTokens: 999999999 });
  assert.equal(cap.body.max_completion_tokens, loaded.simple.clampMaxTokensToContext(model, ctx, 999999999));
});

test("CP-R04 W3 CONTRACT: near-window input clamps the wire budget to the floor of 1 (independent expected value)", async (t) => {
  const loaded = await loadApi(t); if (!loaded) return;
  const model = baseModel({ contextWindow: 272000, maxTokens: 16384 });
  const ctx = ctxWithChars(272000 * 4); // ~1.08M chars ≈ 270k estimated tokens > window
  const cap = await captureWire(loaded.api, model, ctx);
  assert.equal(cap.body.max_completion_tokens, 1, "input at/over the window leaves the minimum output budget of 1");
});

test("CP-R04 W4 CONTRACT+CONSISTENCY: maxTokens == contextWindow (grok-4.7-shaped row) clamps below the window", async (t) => {
  const loaded = await loadApi(t); if (!loaded) return;
  const model = baseModel({ id: "grok-4.7", contextWindow: 500000, maxTokens: 500000 });
  const ctx = ctxWithChars(1000);
  const cap = await captureWire(loaded.api, model, ctx);
  // Independent bounds: 500000 window, ~1000-char input, 4096 margin => ~495k.
  assert.ok(cap.body.max_completion_tokens < 500000, "below the window");
  assert.ok(cap.body.max_completion_tokens > 490000, "tiny input keeps almost the whole window");
  // Consistency (derived from clampMaxTokensToContext itself, not an oracle):
  assert.equal(cap.body.max_completion_tokens, loaded.simple.clampMaxTokensToContext(model, ctx, 500000));
});

test("CP-R04 W5 CONTRACT+CONSISTENCY: maxTokens > contextWindow is clamped to room by pi-ai (policy layer separately marks maxOut-capped)", async (t) => {
  const loaded = await loadApi(t); if (!loaded) return;
  const model = baseModel({ contextWindow: 500000, maxTokens: 900000 });
  const ctx = ctxWithChars(1000);
  const cap = await captureWire(loaded.api, model, ctx);
  assert.ok(cap.body.max_completion_tokens <= 500000 - 4096, "independent bound: window minus fixed safety margin");
  assert.ok(cap.body.max_completion_tokens > 490000, "independent bound: tiny input leaves ~room");
  assert.equal(cap.body.max_completion_tokens, loaded.simple.clampMaxTokensToContext(model, ctx, 900000), "consistency: wire equals clamp output");
});

test("CP-R04 W6 OBSERVED-DEFECT pin: negative registry maxTokens reaches the wire verbatim (openai-completions)", async (t) => {
  const loaded = await loadApi(t); if (!loaded) return;
  const negative = baseModel({ contextWindow: 500000, maxTokens: -5 });
  const capNeg = await captureWire(loaded.api, negative, ctxWithChars(100));
  assert.equal(capNeg.body.max_completion_tokens, -5, "OBSERVED-DEFECT: pi-ai does not sanitize negative maxTokens; context-policy derivation is the rejecting layer. A fix upstream must flip this pin deliberately.");
});

test("CP-R04 W6b PIN: zero registry maxTokens is OMITTED from the openai-completions wire body (actual capture)", async (t) => {
  const loaded = await loadApi(t); if (!loaded) return;
  const zero = baseModel({ contextWindow: 500000, maxTokens: 0 });
  // Options-layer pin (unchanged from CP-R03 W6):
  assert.equal(loaded.simple.buildBaseOptions(zero, ctxWithChars(100), {}, "k").maxTokens, 0, "zero stays zero at the options layer");
  // Wire-level pin (new in CP-R04): serializer guard is truthiness-based.
  const cap = await captureWire(loaded.api, zero, ctxWithChars(100));
  assert.equal("max_completion_tokens" in cap.body, false, "zero budget omitted on the wire (falsy guard in the serializer)");
  assert.equal("max_tokens" in cap.body, false);
});

test("CP-R04 W7 OBSERVED-DEFECT pin: NaN maxTokens propagates through the clamp and is omitted on the wire (openai-completions)", async (t) => {
  const loaded = await loadApi(t); if (!loaded) return;
  const nanModel = baseModel({ contextWindow: 500000, maxTokens: NaN });
  assert.ok(Number.isNaN(loaded.simple.clampMaxTokensToContext(nanModel, ctxWithChars(100), NaN)), "OBSERVED-DEFECT: clamp does not sanitize NaN (Math.min(NaN, room) === NaN)");
  assert.ok(Number.isNaN(loaded.simple.buildBaseOptions(nanModel, ctxWithChars(100), {}, "k").maxTokens), "NaN reaches buildBaseOptions output");
  const cap = await captureWire(loaded.api, nanModel, ctxWithChars(100));
  assert.equal("max_completion_tokens" in cap.body, false, "NaN is falsy: serializer omits the field on the wire");
  const explicit = await captureWire(loaded.api, baseModel(), ctxWithChars(100), { maxTokens: NaN });
  assert.equal("max_completion_tokens" in explicit.body, false, "explicit caller NaN likewise omitted (never reaches the wire as a number)");
});

test("CP-R04 W8 CONTRACT: Infinity maxTokens is clamped to finite remaining room (clamp level + wire)", async (t) => {
  const loaded = await loadApi(t); if (!loaded) return;
  const model = baseModel({ contextWindow: 1000000, maxTokens: Infinity });
  const clamped = loaded.simple.clampMaxTokensToContext(model, ctxWithChars(100), Infinity);
  assert.ok(Number.isFinite(clamped), "Infinity collapses to finite room via Math.min(Infinity, room)");
  assert.ok(clamped <= 1000000 - 4096 && clamped > 900000, `room within independent bounds (got ${clamped})`);
  const cap = await captureWire(loaded.api, model, ctxWithChars(100));
  assert.equal(cap.body.max_completion_tokens, clamped, "consistency: wire equals clamp output for Infinity input");
  assert.ok(Number.isFinite(cap.body.max_completion_tokens));
});

test("CP-R04 W9 CONTRACT: alternative serializer anthropic-messages carries max_tokens through injected fetch (default = model.maxTokens, explicit clamped to room)", async (t) => {
  const loaded = await loadApi(t); if (!loaded) return;
  const model = baseModel({ api: "anthropic-messages", contextWindow: 1000000 });
  const def = await captureAnthropicWire(loaded.anthropic, model, ctxWithChars(100));
  assert.equal(def.body.max_tokens, 393216, "default budget = model.maxTokens on the anthropic-messages wire");
  const huge = await captureAnthropicWire(loaded.anthropic, model, ctxWithChars(100), { maxTokens: 999999999 });
  assert.ok(huge.body.max_tokens > model.maxTokens, "explicit budget exceeds model cap (same contract as openai-completions)");
  assert.ok(huge.body.max_tokens <= 1000000 - 4096 && huge.body.max_tokens > 900000, "clamped to remaining room (independent bounds)");
});

test("CP-R04 W10 OBSERVED pin: anthropic-messages serializer divergence — zero maxTokens reaches its wire as max_tokens=0", async (t) => {
  const loaded = await loadApi(t); if (!loaded) return;
  // Contrast with W6b: openai-completions omits a zero budget (truthiness
  // guard), anthropic-messages emits `options.maxTokens ?? model.maxTokens`
  // so 0 survives to the wire. Recorded as observed serializer divergence;
  // a pi-ai fix on either side must flip this pin deliberately.
  const zero = baseModel({ api: "anthropic-messages", contextWindow: 500000, maxTokens: 0 });
  const cap = await captureAnthropicWire(loaded.anthropic, zero, ctxWithChars(100));
  assert.equal(cap.body.max_tokens, 0, "OBSERVED: anthropic-messages wire carries max_tokens=0 verbatim");
});

test("OI-08 W11 CONTRACT: explicit smaller task budgets (8000/16000/32768) reach the wire verbatim below model.maxTokens and below remaining room", async (t) => {
  const loaded = await loadApi(t); if (!loaded) return;
  // Pin for references/research/2026-12-13-generation-budgets.md: the pi-ai
  // seam honours a positive finite caller budget smaller than both the
  // registered model.maxTokens (393216 here) and the remaining room
  // (~window - 4096 at this tiny input). This proves the serializer/clamp
  // mechanism only; no caller in the cited evidence passes a role budget.
  const model = baseModel();
  for (const budget of [8000, 16000, 32768]) {
    const cap = await captureWire(loaded.api, model, ctxWithChars(100), { maxTokens: budget });
    assert.equal(cap.body.max_completion_tokens, budget, `openai-completions wire carries explicit budget ${budget} verbatim`);
    assert.ok(budget < model.maxTokens, "budget is smaller than the advertised model maximum");
  }
  const anthropicModel = baseModel({ api: "anthropic-messages" });
  const capA = await captureAnthropicWire(loaded.anthropic, anthropicModel, ctxWithChars(100), { maxTokens: 8000 });
  assert.equal(capA.body.max_tokens, 8000, "anthropic-messages wire carries explicit budget 8000 verbatim");
});
