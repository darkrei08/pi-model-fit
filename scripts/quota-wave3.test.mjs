#!/usr/bin/env node
// Wave-3 hermetic tests: multi-account quota aggregation (A), window
// correctness (B), shared snapshot (C), financial pin safety (D).
// Fake fetchers only; process env is never read for secrets.
import assert from "node:assert/strict";
import test from "node:test";
import {
  aggregateQuotaEntries, fetchKeeperQuotaEvidence, normalizeKeeperQuotaTask,
  normalizeOpenCodeGoUsage, getQuotaEvidenceSnapshot, resetQuotaEvidenceCacheForTests,
} from "./lib/quota-remaining.mjs";
import { selectRoute } from "./lib/selector.mjs";
import { explainFit } from "./lib/fit-intents.mjs";
import { deriveLifecycle, deriveLifecycleDetailed } from "./lib/lifecycle.mjs";

const taskFor = (idx, remainingPercent, { pool = null, observedAt = "2026-12-11T00:00:00.000Z" } = {}) => ({
  authIndex: idx, status: "completed", refreshed_at: "2026-12-11T00:00:00.000Z",
  ...(pool ? { billingPool: pool } : {}),
  observation: { provider: "codex", auth_index: idx, observed_at: observedAt, freshness: "fresh", status: "complete",
    windows: [{ key: "5h", percent: 100 - remainingPercent, reset_at: "2026-12-12T00:00:00.000Z" }] },
});
const norm = (idx, rem, opts) => normalizeKeeperQuotaTask(taskFor(idx, rem, opts));

test("A: domain view is order-independent; per-credential and per-pool preserved", () => {
  const entries = [norm("a", 15), norm("b", 80), norm("c", 0)];
  const fwd = aggregateQuotaEntries(entries).evidence["openai-codex"];
  const rev = aggregateQuotaEntries([...entries].reverse()).evidence["openai-codex"];
  assert.equal(fwd.exhausted, true); assert.equal(rev.exhausted, true);
  assert.equal(fwd.remaining, 0); assert.equal(rev.remaining, 0);
  assert.deepEqual([...fwd.selectablePools].sort(), ["a", "b"]);
  const agg = aggregateQuotaEntries(entries);
  assert.equal(agg.byCredential[`openai-codex\u0000a`].remaining, 15);
  assert.equal(agg.byCredential[`openai-codex\u0000b`].remaining, 80);
  assert.equal(agg.byBillingPool["openai-codex\u0000c"].exhausted, true);
});

test("A: byCredential namespaces auth indexes by domain", () => {
  const codex = normalizeKeeperQuotaTask(taskFor("idx", 15));
  const claude = normalizeKeeperQuotaTask({ ...taskFor("idx", 80), observation: { ...taskFor("idx", 80).observation, provider: "anthropic" } });
  const byCredential = aggregateQuotaEntries([codex, claude]).byCredential;
  assert.equal(byCredential[`openai-codex\u0000idx`].remaining, 15);
  assert.equal(byCredential[`anthropic\u0000idx`].remaining, 80);
});

test("A: billing pool fallback uses plain auth index and never nests the domain key", () => {
  const agg = aggregateQuotaEntries([{ domain: "openai-codex", entry: { authIndex: "idx", remaining: 40, windows: [], acquiredInThisOperation: true } }]);
  assert.deepEqual(Object.keys(agg.byBillingPool), ["openai-codex\u0000idx"]);
  assert.equal(agg.byBillingPool["openai-codex\u0000idx"].billingPool, "idx");
  assert.equal(Object.keys(agg.byBillingPool).some((key) => key.includes("\u0000idx\u0000")), false);
  assert.equal(agg.evidence["openai-codex"].billingPools[0], "idx");
});

test("A: credentials sharing one billing pool are not double-counted", () => {
  const agg = aggregateQuotaEntries([norm("a", 40, { pool: "sub-1" }), norm("b", 40, { pool: "sub-1" }), norm("c", 90, { pool: "sub-2" })]);
  assert.equal(agg.byBillingPool["openai-codex\u0000sub-1"].credentialCount, 2);
  assert.equal(agg.evidence["openai-codex"].multiPool, true);
  assert.equal(agg.evidence["openai-codex"].remaining, 40);
});

test("A: non-exhausted multi-pool domain view = min pool remaining, flagged multiPool", () => {
  const agg = aggregateQuotaEntries([norm("a", 15), norm("b", 80)]);
  assert.equal(agg.evidence["openai-codex"].remaining, 15);
  assert.equal(agg.evidence["openai-codex"].multiPool, true);
});

test("A: fetch preserves all credentials regardless of poll order", async () => {
  const mk = (order) => async (url) => {
    if (String(url).endsWith("/quota/refresh")) return { ok: true, status: 200, json: async () => ({ tasks: order.map((x) => ({ authIndex: x })) }) };
    const idx = String(url).split("/").pop();
    const map = { a: taskFor("a", 15), b: taskFor("b", 80), c: taskFor("c", 0) };
    return { ok: true, status: 200, json: async () => map[idx] };
  };
  const env = { CPA_USAGE_KEEPER_URL: "http://k.invalid", CPA_USAGE_KEEPER_TOKEN: "t", CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES: "a,b,c" };
  const r1 = await fetchKeeperQuotaEvidence({ env, fetchImpl: mk(["a", "b", "c"]), pollMs: 0, maxPolls: 2 });
  const r2 = await fetchKeeperQuotaEvidence({ env, fetchImpl: mk(["c", "b", "a"]), pollMs: 0, maxPolls: 2 });
  assert.equal(r1.evidence["openai-codex"].exhausted, true);
  assert.equal(r2.evidence["openai-codex"].exhausted, true);
  assert.deepEqual(Object.keys(r1.byCredential).sort(), ["openai-codex\u0000a", "openai-codex\u0000b", "openai-codex\u0000c"]);
  assert.deepEqual(Object.keys(r2.byBillingPool).sort(), ["openai-codex\u0000a", "openai-codex\u0000b", "openai-codex\u0000c"]);
});

test("B: OpenCode Go incomplete window set rejected; full set preserves resets", () => {
  assert.equal(normalizeOpenCodeGoUsage({ rolling: { percent: 10, status: "active" } }), null);
  const full = normalizeOpenCodeGoUsage({
    rolling: { percent: 10, resetsAt: "2026-12-12T00:00:00Z" },
    weekly: { percent: 20, resetsAt: "2026-12-18T00:00:00Z" },
    monthly: { percent: 30, resetsAt: "2027-01-01T00:00:00Z" },
  });
  assert.equal(full.remaining, 70);
  assert.equal(full.windows[0].resetAt, "2026-12-12T00:00:00Z");
  assert.equal(full.windows[2].remainingPercent, 70);
});

test("B: explicitly exhausted Go window blocks even with incomplete set", () => {
  const e = normalizeOpenCodeGoUsage({ rolling: { percent: 100, status: "exhausted" } });
  assert.equal(e.exhausted, true); assert.equal(e.remaining, 0);
});

test("B: Keeper mixed units never Math.min across percent and amount", () => {
  const n = normalizeKeeperQuotaTask({
    authIndex: "a", status: "completed", refreshed_at: "2026-12-11T00:00:00Z",
    observation: { provider: "codex", freshness: "fresh", observed_at: "2026-12-11T00:00:00Z",
      windows: [{ key: "5h", percent: 10, limit: 100 }, { key: "reqs", remaining: 5, limit: 1000 }] },
  });
  assert.equal(n.entry.remaining, null);
  assert.equal(n.entry.unit, "mixed-or-amount");
  assert.equal(n.entry.windows[0].unit, "percent");
  assert.equal(n.entry.windows[1].unit, "amount");
  assert.equal(n.entry.windows[1].limit, 1000);
});

test("B: Keeper window preserves reset_at, observed_at, limit and provenance", () => {
  const n = norm("a", 50);
  assert.equal(n.entry.windows[0].resetAt, "2026-12-12T00:00:00.000Z");
  assert.equal(n.entry.observedAt, "2026-12-11T00:00:00.000Z");
  assert.equal(n.entry.windows[0].provenance, "keeper");
});

// GGA defect 5: amount-scale remaining must never be promoted to percent.
test("B: amount window with percent field keeps amount remaining separate", () => {
  const n = normalizeKeeperQuotaTask({
    authIndex: "a", status: "completed", refreshed_at: "2026-12-11T00:00:00Z",
    observation: { provider: "codex", freshness: "fresh", observed_at: "2026-12-11T00:00:00Z",
      windows: [{ key: "5h", remaining: 80, limit: 200, percent: 60, reset_at: "2026-12-12T00:00:00Z" }] },
  });
  assert.equal(n.entry.windows[0].remaining, 80);
  assert.equal(n.entry.windows[0].remainingPercent, 40); // 100 - percent(60), NOT 80
  assert.equal(n.entry.remaining, 40);
  const m = normalizeKeeperQuotaTask({
    authIndex: "a", status: "completed", refreshed_at: "2026-12-11T00:00:00Z",
    observation: { provider: "codex", freshness: "fresh", observed_at: "2026-12-11T00:00:00Z",
      windows: [{ key: "5h", remaining: 950, limit: 1000, percent: 5 }] },
  });
  assert.equal(m.entry.remaining, 95); // 100 - percent(5)
  assert.equal(m.entry.windows[0].remaining, 950);
});

// GGA defect 1: the deadline timer must not keep the process alive.
test("C: snapshot resolve does not leave a live deadline timer", async () => {
  resetQuotaEvidenceCacheForTests();
  const t0 = Date.now();
  const s = await getQuotaEvidenceSnapshot({ env: {}, deadlineMs: 60000, resolveImpl: async () => ({ evidence: {}, sources: {} }), now: 1000 });
  assert.equal(s.availability ?? "ok", "ok");
  assert.ok(Date.now() - t0 < 5000, "resolve returned promptly");
  // Timer cleared/unref'd: the test runner file would otherwise linger ~20s+.
});

// GGA defect 2: single-flight is keyed by env signature.
test("C: concurrent different-signature calls do not share one snapshot", async () => {
  resetQuotaEvidenceCacheForTests();
  let c1 = 0, c2 = 0;
  const p1 = getQuotaEvidenceSnapshot({ env: { OPENCODE_API_KEY: "k1" }, resolveImpl: async () => { c1 += 1; await new Promise((r) => setTimeout(r, 30)); return { evidence: { a: { remaining: 1 } }, sources: {} }; }, now: 1000 });
  const p2 = getQuotaEvidenceSnapshot({ env: {}, resolveImpl: async () => { c2 += 1; return { evidence: { b: { remaining: 2 } }, sources: {} }; }, now: 1000 });
  const [s1, s2] = await Promise.all([p1, p2]);
  assert.equal(c1, 1); assert.equal(c2, 1);
  assert.deepEqual(Object.keys(s1.evidence), ["a"]);
  assert.deepEqual(Object.keys(s2.evidence), ["b"]);
});

// GGA defect 4: explainFit judges a pool-named row on its own pool.
test("D: explain pool-named row judged on own pool, selector parity", () => {
  const domainEv = { "openai-codex": { remaining: 0, exhausted: true, multiPool: true, billingPools: ["pa", "pb"], acquiredInThisOperation: true, selectablePools: ["pa"] } };
  const pools = { pa: { remaining: 90, acquiredInThisOperation: true, exhausted: false }, pb: { remaining: 0, exhausted: true } };
  const row = srow({ billingPool: "pa" });
  const ex = explainFit({ rows: [row], role: "developer", intent: "subscription-only", pins: {}, plans: { "openai-codex": "plus" }, provenance: { reusableForRouting: true }, quotaEvidenceByDomain: domainEv, quotaByBillingPool: pools, quotaFreshThisOperation: true });
  assert.equal(ex.candidates[0].gates.find((g) => g.gate === "quota-evidence").status, "pass");
  assert.equal(ex.selected?.route, "cliproxyapi/gpt-x");
  const dead = explainFit({ rows: [srow({ billingPool: "pb" })], role: "developer", intent: "subscription-only", pins: {}, plans: { "openai-codex": "plus" }, provenance: { reusableForRouting: true }, quotaEvidenceByDomain: {}, quotaByBillingPool: pools, quotaFreshThisOperation: true });
  assert.equal(dead.candidates[0].gates.find((g) => g.gate === "quota-evidence").status, "fail");
});

test("C: snapshot single-flight + cache + env-signature isolation", async () => {
  resetQuotaEvidenceCacheForTests();
  let calls = 0;
  const resolveImpl = async () => { calls += 1; await new Promise((r) => setTimeout(r, 10)); return { evidence: { "openai-codex": { remaining: 42 } }, sources: {} }; };
  const env = { OPENCODE_API_KEY: "k" };
  const [s1, s2] = await Promise.all([
    getQuotaEvidenceSnapshot({ env, resolveImpl, now: 1000 }),
    getQuotaEvidenceSnapshot({ env, resolveImpl, now: 1000 }),
  ]);
  assert.equal(calls, 1);
  assert.equal(s1.evidence["openai-codex"].remaining, 42);
  const s3 = await getQuotaEvidenceSnapshot({ env, resolveImpl, now: 2000 });
  assert.equal(calls, 1); assert.equal(s3.fromCache, true);
  const s4 = await getQuotaEvidenceSnapshot({ env: {}, resolveImpl, now: 2000 });
  assert.equal(calls, 2); // different env signature -> refetch (absent legs still resolve via impl in tests)
});

test("C: snapshot reset-aware invalidation refetches after all windows reset", async () => {
  resetQuotaEvidenceCacheForTests();
  let calls = 0;
  const resolveImpl = async () => { calls += 1; return { evidence: { d: { remaining: 0, exhausted: true, windows: [{ resetAt: "2026-01-01T00:00:00.000Z" }] } }, sources: {} }; };
  const env = {};
  const t0 = Date.parse("2025-12-31T23:59:00.000Z");
  await getQuotaEvidenceSnapshot({ env, resolveImpl, now: t0 });
  // GGA defect 7: second now is WITHIN the 5-min TTL but after resetAt, so
  // only reset-aware invalidation (not TTL expiry) can explain a refetch.
  await getQuotaEvidenceSnapshot({ env, resolveImpl, now: t0 + 90_000 });
  assert.equal(calls, 2);
});

test("C: refresh:false on cold cache performs no fetch", async () => {
  resetQuotaEvidenceCacheForTests();
  let calls = 0;
  const s = await getQuotaEvidenceSnapshot({ env: {}, refresh: false, now: 1000, resolveImpl: async () => { calls += 1; return { evidence: {} }; } });
  assert.equal(calls, 0); assert.equal(s.availability, "cold");
});

// D: selector pin safety under strict subscription billing
const FRESH = { reusableForRouting: true };
const srow = (over = {}) => ({ role: "developer", route: "cliproxyapi/gpt-x", model: "gpt-x", effort: "high", domain: "openai-codex", plan: "plus", price: "$0 / $0", contextWindow: 100000, maxOutputTokens: 100000, health: "ok", ...over });
const sbase = (over = {}) => ({
  rows: [srow()], role: "developer", requirements: { billing: "subscription" },
  provenance: FRESH, plans: { "openai-codex": "plus" },
  quotaEvidenceByDomain: { "openai-codex": { remaining: 50, acquiredInThisOperation: true, exhausted: false } },
  pins: { developer: "cliproxyapi/gpt-x" }, ...over,
});

test("D: unknown entitlement blocks strict pin", () => {
  const r = selectRoute(sbase({ rows: [srow({ plan: "unknown" })], plans: {} }));
  assert.equal(r.selectedByPin, false); assert.equal(r.pinRejected.gate, "entitlement");
});
test("D: unknown demanded capability blocks strict pin", () => {
  const r = selectRoute(sbase({ requirements: { billing: "subscription", capabilities: ["thinking"] } }));
  assert.equal(r.selectedByPin, false); assert.equal(r.pinRejected.gate, "capabilities");
});
test("D: failed runtime health blocks strict pin", () => {
  const r = selectRoute(sbase({ rows: [srow({ thinking: true })], requirements: { billing: "subscription", capabilities: ["thinking"] }, runtimeHealthByDomain: { "openai-codex": "dead" } }));
  assert.equal(r.selectedByPin, false); assert.equal(r.pinRejected.gate, "runtime-health");
});
test("D: stale explicit exhaustion blocks strict pin", () => {
  const r = selectRoute(sbase({ quotaEvidenceByDomain: { "openai-codex": { remaining: 0, exhausted: true, reusableForRouting: false } } }));
  assert.equal(r.selectedByPin, false); assert.equal(r.pinRejected.gate, "quota-policy");
});
test("D: unknown quota blocks strict pin", () => {
  const r = selectRoute(sbase({ quotaEvidenceByDomain: {} }));
  assert.equal(r.selectedByPin, false); assert.equal(r.pinRejected.gate, "quota-policy");
});
test("D: fully eligible strict pin still wins", () => {
  const r = selectRoute(sbase());
  assert.equal(r.status, "pinned"); assert.equal(r.selectedByPin, true);
});
test("D: multi-pool domain quota never authorizes a pool-less route under strict", () => {
  const r = selectRoute(sbase({ quotaEvidenceByDomain: { "openai-codex": { remaining: 80, exhausted: false, multiPool: true, billingPools: ["a", "b"], acquiredInThisOperation: true } } }));
  const q = r.candidates[0].gates.find((g) => g.gate === "quota-policy");
  assert.equal(q.status, "unknown");
  assert.equal(r.selectedByPin, false);
});
test("D: route naming its billing pool is judged on that pool only", () => {
  const ok = selectRoute(sbase({
    rows: [srow({ billingPool: "a" })],
    quotaByBillingPool: { a: { remaining: 30, acquiredInThisOperation: true, exhausted: false }, b: { remaining: 0, exhausted: true } },
    quotaEvidenceByDomain: { "openai-codex": { remaining: 0, exhausted: true, multiPool: true, billingPools: ["a", "b"] } },
  }));
  assert.equal(ok.candidates[0].gates.find((g) => g.gate === "quota-policy").status, "pass");
  const bad = selectRoute(sbase({
    rows: [srow({ billingPool: "b" })],
    quotaByBillingPool: { a: { remaining: 30, acquiredInThisOperation: true }, b: { remaining: 0, exhausted: true } },
    quotaEvidenceByDomain: {},
  }));
  assert.equal(bad.candidates[0].gates.find((g) => g.gate === "quota-policy").status, "fail");
});
test("D: fit explain subscription-only pin blocked on any non-pass gate", () => {
  const r = explainFit({
    rows: [srow({ plan: "unknown", price: "—" })], role: "developer", intent: "subscription-only",
    pins: { developer: "cliproxyapi/gpt-x" }, plans: {}, provenance: { reusableForRouting: true },
  });
  assert.equal(r.selectedByPin, false);
  assert.match(r.pinNotice, /financial safety/);
});

// Track 4: lifecycle conditions
test("T4: pricing alone never qualifies when capableIds supplied", () => {
  const s = deriveLifecycle({ previous: [{ id: "m" }], current: [{ id: "m" }], indexedIds: new Set(["m"]), pricedIds: new Set(["m"]), capableIds: new Set(), benchmarkedIds: new Set(["m"]) });
  assert.equal(s.m, "enriched");
});
test("T4: assignment alone never validates when validatedIds supplied", () => {
  const s = deriveLifecycle({ previous: [{ id: "m" }], current: [{ id: "m", assigned: true, routed: true }], indexedIds: new Set(["m"]), pricedIds: new Set(["m"]), capableIds: new Set(["m"]), benchmarkedIds: new Set(["m"]), validatedIds: new Set() });
  assert.equal(s.m, "candidate");
});
test("T4: validated requires replay evidence; active requires approved promotion", () => {
  const base = { previous: [{ id: "m" }], indexedIds: new Set(["m"]), pricedIds: new Set(["m"]), capableIds: new Set(["m"]), benchmarkedIds: new Set(["m"]), validatedIds: new Set(["m"]) };
  assert.equal(deriveLifecycle({ ...base, current: [{ id: "m", routed: true }], approvedIds: new Set() }).m, "validated");
  assert.equal(deriveLifecycle({ ...base, current: [{ id: "m", routed: true }], approvedIds: new Set(["m"]) }).m, "active");
});
test("T4: transient catalog absence never retires when confirmedRemovedIds supplied", () => {
  const s = deriveLifecycle({ previous: [{ id: "gone" }, { id: "dead" }], current: [], confirmedRemovedIds: new Set(["dead"]) });
  assert.equal(s.dead, "retired"); assert.equal(s.gone, undefined);
});
test("T4: detailed derivation carries reason and provenance", () => {
  const d = deriveLifecycleDetailed({ previous: [{ id: "m" }], current: [{ id: "m" }], indexedIds: new Set(["m"]), pricedIds: new Set(["m"]), capableIds: new Set() });
  assert.equal(d.m.state, "enriched"); assert.match(d.m.reason, /pricing alone never qualifies/); assert.equal(d.m.provenance.capable, false);
});

// Track 5: adaptive balancing fixtures (deterministic, no weighted scores).
// Selector already ranks multi-pool domains deterministically: pool-less
// routes in a multi-pool domain are unknown (not authorized by another
// pool), and time-to-reset ordering comes from quotaPreservation on the
// route's own pool entry. Fixtures pin that behaviour before any live use.
test("T5: quotaPreservation ranks by the route's own pool remaining, deterministically", () => {
  const rows = [srow({ route: "cliproxyapi/a", model: "a", billingPool: "pa" }), srow({ route: "cliproxyapi/b", model: "b", billingPool: "pb" })];
  const args = { rows, role: "developer", requirements: { billing: "subscription" }, provenance: FRESH, plans: { "openai-codex": "plus" }, priority: ["quotaPreservation"], quotaByBillingPool: { pa: { remaining: 10, acquiredInThisOperation: true }, pb: { remaining: 90, acquiredInThisOperation: true } }, quotaEvidenceByDomain: {} };
  const r1 = selectRoute(args); const r2 = selectRoute({ ...args, rows: [...rows].reverse() });
  assert.equal(r1.selected.route, "cliproxyapi/b");
  assert.equal(r2.selected.route, "cliproxyapi/b");
});
test("T5: exhausted own-pool route is ineligible while sibling pool stays eligible", () => {
  const rows = [srow({ route: "cliproxyapi/a", model: "a", billingPool: "pa" }), srow({ route: "cliproxyapi/b", model: "b", billingPool: "pb" })];
  const r = selectRoute({ rows, role: "developer", requirements: { billing: "subscription" }, provenance: FRESH, plans: { "openai-codex": "plus" }, quotaByBillingPool: { pa: { remaining: 0, exhausted: true }, pb: { remaining: 50, acquiredInThisOperation: true } }, quotaEvidenceByDomain: {} });
  assert.equal(r.selected.route, "cliproxyapi/b");
  assert.equal(r.candidates.find((c) => c.route.endsWith("/a")).passes, false);
});
