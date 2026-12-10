import test from "node:test";
import assert from "node:assert/strict";
import { analyzeSessionEntries, stablePrefixFingerprint } from "./cache-audit.mjs";

const header = { type: "session", version: 3, id: "session-1", cwd: "/repo" };

function assistant(id, usage, extra = {}) {
  return { type: "message", id, parentId: null, timestamp: "2026-10-27T00:00:00.000Z", message: { role: "assistant", provider: "openai", model: "model-a", usage, ...extra } };
}

test("stable prefix fingerprint ignores object key order and changes for tool schema", () => {
  const first = stablePrefixFingerprint({ cwd: "/repo", provider: "openai", model: "model-a", sections: { system: "stable", tools: "declared" }, tools: { read: { name: "read", parameters: { type: "object" } } } });
  const reordered = stablePrefixFingerprint({ tools: { read: { parameters: { type: "object" }, name: "read" } }, sections: { tools: "declared", system: "stable" }, model: "model-a", provider: "openai", cwd: "/repo" });
  const changed = stablePrefixFingerprint({ cwd: "/repo", provider: "openai", model: "model-a", sections: { system: "stable", tools: "declared" }, tools: { read: { name: "read", parameters: { type: "object" } }, write: { name: "write" } } });
  assert.equal(first, reordered);
  assert.notEqual(first, changed);
});

test("repeated identical system patches do not create invalidations", () => {
  const result = analyzeSessionEntries([
    header,
    { type: "message", id: "s1", message: { role: "system", sections: { preamble: "stable" }, toolsAdded: [{ name: "read", parameters: {} }] } },
    assistant("a1", { input: 100, output: 10, cacheRead: 0, cacheWrite: 100, totalTokens: 210, cost: { total: 1 } }),
    { type: "message", id: "s2", message: { role: "system", sections: { preamble: "stable" }, toolsAdded: [{ name: "read", parameters: {} }] } },
    assistant("a2", { input: 20, output: 10, cacheRead: 80, cacheWrite: 0, totalTokens: 110, cost: { total: 0.2 } }),
  ]);
  assert.deepEqual(result.invalidations, [{ index: 1, type: "message", reason: "tools_changed" }]);
  assert.equal(result.requests[1].prefixChanged, false);
  assert.equal(JSON.stringify(result).includes("stable"), false);
});

test("system prompt and tool changes remain distinct invalidation reasons", () => {
  const result = analyzeSessionEntries([
    header,
    { type: "message", id: "s1", message: { role: "system", sections: { preamble: "stable" }, toolsAdded: [{ name: "read", parameters: {} }] } },
    assistant("a1", { input: 100, output: 10, cacheRead: 0, cacheWrite: 100, totalTokens: 210, cost: { total: 1 } }),
    { type: "message", id: "s2", message: { role: "system", sections: { preamble: "changed" } } },
    assistant("a2", { input: 100, output: 10, cacheRead: 80, cacheWrite: 0, totalTokens: 110, cost: { total: 0.2 } }),
  ]);
  assert.deepEqual(result.invalidations.map((entry) => entry.reason), ["tools_changed", "system_prompt_changed"]);
});

test("requests gain per-entry cache class, age, state and invalidation reason", () => {
  const entries = [
    header,
    assistant("a1", { input: 100, output: 10, cacheRead: 0, cacheWrite: 100, totalTokens: 210, cost: { total: 1 } }),
    { type: "model_change", id: "m1", provider: "anthropic", modelId: "model-b" },
    assistant("a2", { input: 100, output: 10, cacheRead: 80, cacheWrite: 0, totalTokens: 180, cost: { total: 0.2 } }),
  ];
  const now = Date.parse("2026-10-27T01:00:00.000Z");
  const result = analyzeSessionEntries(entries, { now });
  assert.equal(result.requests[0].class, "research-metadata");
  assert.equal(result.requests[0].ageMs, 3_600_000);
  assert.equal(result.requests[0].state, "fresh");
  assert.equal(result.requests[0].reusableForRouting, false);
  assert.equal(result.requests[0].invalidationReason, null);
  // The request after the model change had its prefix invalidated.
  assert.equal(result.requests[1].state, "stale");
  assert.equal(result.requests[1].invalidationReason, "invalidated-by-refresh");
  assert.equal(result.requests[1].reusableForRouting, false);
});

test("requests without timestamps report unknown age and are never reusable", () => {
  const bare = { type: "message", id: "a1", message: { role: "assistant", provider: "openai", model: "model-a", usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { total: 0 } } } };
  const result = analyzeSessionEntries([header, bare]);
  assert.equal(result.requests[0].ageMs, null);
  assert.equal(result.requests[0].state, "unknown");
  assert.equal(result.requests[0].reusableForRouting, false);
});

test("model, compaction, and context edits are explicit invalidation boundaries", () => {
  const result = analyzeSessionEntries([
    header,
    assistant("a1", { input: 100, output: 10, cacheRead: 0, cacheWrite: 100, totalTokens: 210, cost: { total: 1 } }),
    { type: "model_change", id: "m1", provider: "anthropic", modelId: "model-b" },
    assistant("a2", { input: 100, output: 10, cacheRead: 0, cacheWrite: 100, totalTokens: 210, cost: { total: 1 } }),
    { type: "compaction", id: "c1" },
    { type: "context_edit", id: "e1", targetId: "a1", replacement: null },
    { type: "usage", id: "u1", kind: "cache_warm", usage: { input: 0, output: 1, cacheRead: 10, cacheWrite: 0, totalTokens: 11, cost: { total: 0.1 } } },
    assistant("a3", { input: 50, output: 10, cacheRead: 20, cacheWrite: 0, totalTokens: 80, cost: { total: 0.5 } }),
  ]);
  assert.deepEqual(result.invalidations.map((entry) => entry.reason), ["model_changed", "context_compacted", "input_changed"]);
  assert.deepEqual(result.cache, { telemetry: "OBSERVED", cacheReadTokens: 30, cacheWriteTokens: 200, cachedInputShare: 30 / 280, reportedHitRequests: 1, reportedZeroReadRequests: 2 });
  assert.equal(result.usage.cost, 2.6);
});
