#!/usr/bin/env node
// CP-R03 (#213): wire-level generation budgets over the ACTUAL installed
// pi-ai code — buildBaseOptions/clampMaxTokensToContext (api/simple-options)
// feeding the openai-completions serializer, captured through an injected
// fetch (no network, no provider egress, synthetic key). Pins: default
// budget = model.maxTokens clamped to remaining room; explicit caller
// budget is clamped to room only (NOT to model.maxTokens); malformed
// registry maxTokens (0/negative/>=window) flows through the clamp
// unsanitized — Model Fit's policy layer rejects those rows, pi-ai does not.
// Skips cleanly where no Pi install exists (CI hermeticity only).
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const HOME = homedir();
function resolvePiNm() {
  if (process.env.PI_RUNTIME_NM) return process.env.PI_RUNTIME_NM;
  const releases = join(HOME, ".pi/agent/install/releases");
  if (!existsSync(releases)) return null;
  const candidates = readdirSync(releases)
    .map((v) => join(releases, v, "node_modules"))
    .filter((nm) => existsSync(join(nm, "@earendil-works/pi-ai/dist/api/openai-completions.js")))
    .sort();
  return candidates.at(-1) ?? null;
}
const PI_NM = resolvePiNm();

async function loadApi(t) {
  if (!PI_NM) { t.skip("installed Pi runtime not found (set PI_RUNTIME_NM or run on the operator host)"); return null; }
  const api = await import(`file://${PI_NM}/@earendil-works/pi-ai/dist/api/openai-completions.js`);
  const simple = await import(`file://${PI_NM}/@earendil-works/pi-ai/dist/api/simple-options.js`);
  return { api, simple };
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

test("CP-R03 W1: default budget reaches the wire as max_completion_tokens = model.maxTokens (small input)", async (t) => {
  const loaded = await loadApi(t); if (!loaded) return;
  const model = baseModel();
  const cap = await captureWire(loaded.api, model, ctxWithChars(100));
  assert.equal(cap.body.max_completion_tokens, 393216);
  assert.equal(cap.body.max_tokens, undefined);
  assert.equal(cap.body.stream, true);
});

test("CP-R03 W2: explicit caller budget is clamped to remaining room only, NOT to model.maxTokens", async (t) => {
  const loaded = await loadApi(t); if (!loaded) return;
  const model = baseModel();
  const ctx = ctxWithChars(100);
  const cap = await captureWire(loaded.api, model, ctx, { maxTokens: 999999999 });
  const room = loaded.simple.clampMaxTokensToContext(model, ctx, 999999999);
  assert.equal(cap.body.max_completion_tokens, room);
  assert.ok(cap.body.max_completion_tokens > model.maxTokens, "explicit budget exceeds model.maxTokens: model cap is not re-applied after the caller value");
  assert.ok(cap.body.max_completion_tokens <= model.contextWindow - 4096, "within window minus the fixed safety margin");
});

test("CP-R03 W3: near-window input clamps the wire budget to the remaining room (floor at 1)", async (t) => {
  const loaded = await loadApi(t); if (!loaded) return;
  const model = baseModel({ contextWindow: 272000, maxTokens: 16384 });
  const ctx = ctxWithChars(272000 * 4); // ~1.08M chars ≈ 270k estimated tokens > window
  const expected = loaded.simple.clampMaxTokensToContext(model, ctx, 16384);
  const cap = await captureWire(loaded.api, model, ctx);
  assert.equal(cap.body.max_completion_tokens, expected);
  assert.ok(cap.body.max_completion_tokens >= 1);
  assert.ok(cap.body.max_completion_tokens < 16384, "budget shrinks as input fills the window");
});

test("CP-R03 W4: maxTokens == contextWindow (grok-4.7-shaped registry row) still clamps below the window", async (t) => {
  const loaded = await loadApi(t); if (!loaded) return;
  const model = baseModel({ id: "grok-4.7", contextWindow: 500000, maxTokens: 500000 });
  const ctx = ctxWithChars(1000);
  const cap = await captureWire(loaded.api, model, ctx);
  assert.equal(cap.body.max_completion_tokens, loaded.simple.clampMaxTokensToContext(model, ctx, 500000));
  assert.ok(cap.body.max_completion_tokens < 500000);
});

test("CP-R03 W5: maxTokens > contextWindow is clamped to room by pi-ai (policy layer separately marks maxOut-capped)", async (t) => {
  const loaded = await loadApi(t); if (!loaded) return;
  const model = baseModel({ contextWindow: 500000, maxTokens: 900000 });
  const ctx = ctxWithChars(1000);
  const cap = await captureWire(loaded.api, model, ctx);
  assert.equal(cap.body.max_completion_tokens, loaded.simple.clampMaxTokensToContext(model, ctx, 900000));
  assert.ok(cap.body.max_completion_tokens <= 500000);
});

test("CP-R03 W6: zero/negative registry maxTokens flows through unsanitized (negative reaches the wire verbatim)", async (t) => {
  const loaded = await loadApi(t); if (!loaded) return;
  const negative = baseModel({ contextWindow: 500000, maxTokens: -5 });
  const capNeg = await captureWire(loaded.api, negative, ctxWithChars(100));
  assert.equal(capNeg.body.max_completion_tokens, -5, "pi-ai does not sanitize negative maxTokens; context-policy derivation is the rejecting layer");

  const zero = baseModel({ contextWindow: 500000, maxTokens: 0 });
  const withZero = loaded.simple.buildBaseOptions(zero, ctxWithChars(100), {}, "k");
  assert.equal(withZero.maxTokens, 0, "zero stays zero at the options layer (serializer then omits the field: falsy)");
});
