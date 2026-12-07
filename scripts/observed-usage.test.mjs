import assert from "node:assert/strict";
import test from "node:test";
import { aggregate } from "./observed-usage.mjs";

const event = (model, usage, { at = "2026-12-07T10:00:00Z", session = "s1", harness = "pi_cli" } = {}) => ({
  timestamp: at,
  model,
  session: { id: session },
  harness: { name: harness },
  gen_ai: { usage },
});

test("usage is summed per model and sorted by cost", () => {
  const rows = aggregate([
    event("a", { input_tokens: 100, output_tokens: 10, cost_usd: 0.5 }),
    event("a", { input_tokens: 50, output_tokens: 5, cost_usd: 0.25 }, { session: "s2" }),
    event("b", { input_tokens: 10, output_tokens: 1, cost_usd: 0.9 }),
  ], 0);
  assert.deepEqual(rows.map((row) => row.model), ["b", "a"]);
  const a = rows.find((row) => row.model === "a");
  assert.equal(a.inputTokens, 150);
  assert.equal(a.outputTokens, 15);
  assert.equal(a.sessions, 2);
  assert.equal(a.costUsd, 0.75);
});

test("events outside the window, without a model, or without usage are ignored", () => {
  const rows = aggregate([
    event("old", { input_tokens: 1, cost_usd: 1 }, { at: "2026-01-01T00:00:00Z" }),
    { timestamp: "2026-12-07T10:00:00Z", gen_ai: { usage: { input_tokens: 5, cost_usd: 1 } } },
    event("nou", undefined),
    event("keep", { input_tokens: 2, output_tokens: 3, cost_usd: 0.1 }),
  ], Date.parse("2026-12-01T00:00:00Z"));
  assert.deepEqual(rows.map((row) => row.model), ["keep"]);
  assert.equal(rows[0].inputTokens, 2);
});
