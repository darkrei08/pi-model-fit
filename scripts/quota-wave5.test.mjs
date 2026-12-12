#!/usr/bin/env node
// Wave-5 W5-01 hermetic regressions: cross-process shared snapshot, stale
// propagation, config identity, reset/collision, strict opaque, deadline abort.
import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, statSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  aggregateQuotaEntries, normalizeKeeperQuotaTask, getQuotaEvidenceSnapshot, resetQuotaEvidenceCacheForTests,
} from "./lib/quota-remaining.mjs";
import { selectRoute } from "./lib/selector.mjs";
import { quotaEntryFresh } from "./lib/cache-policy.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const srow = (over = {}) => ({ role: "developer", route: "cliproxyapi/gpt-x", model: "gpt-x", effort: "high", domain: "openai-codex", plan: "plus", price: "$0 / $0", contextWindow: 100000, maxOutputTokens: 100000, health: "ok", ...over });
const taskFor = (idx, rem, pool = null, reset = "2027-01-01T00:00:00.000Z", provider = "codex") => ({
  authIndex: idx, status: "completed", refreshed_at: "2026-12-11T00:00:00.000Z", ...(pool ? { billingPool: pool } : {}),
  observation: { provider, auth_index: idx, observed_at: "2026-12-11T00:00:00.000Z", freshness: "fresh", status: "complete", windows: [{ key: "5h", percent: 100 - rem, reset_at: reset }] },
});

test("W5 B: stale fallback sanitizes acquiredInThisOperation; quotaEntryFresh never fresh", async () => {
  resetQuotaEvidenceCacheForTests();
  const r = { evidence: { "openai-codex": { remaining: 80, acquiredInThisOperation: true, windows: [{ resetAt: "2027-01-01T00:00:00.000Z" }] } }, sources: {} };
  await getQuotaEvidenceSnapshot({ env: {}, resolveImpl: async () => r, now: 1000, ttlMs: 10 });
  const stale = await getQuotaEvidenceSnapshot({ env: {}, resolveImpl: async () => { throw new Error("down"); }, now: 5000, ttlMs: 10 });
  assert.equal(stale.stale, true);
  const e = stale.evidence["openai-codex"];
  assert.equal(e.acquiredInThisOperation, false); assert.equal(e.reusableForRouting, false); assert.equal(e.stale, true);
  assert.equal(quotaEntryFresh(e, true), false); assert.equal(quotaEntryFresh(e, false), false);
  const sel = selectRoute({ rows: [srow()], requirements: { billing: "subscription" }, plans: { "openai-codex": "plus" }, provenance: { reusableForRouting: true }, quotaEvidenceByDomain: stale.evidence, quotaFreshThisOperation: true, now: 5000 });
  assert.equal(sel.candidates[0].gates.find((g) => g.gate === "quota-policy").status, "unknown");
});

test("W5 B: explicit entry.stale beats caller flag in quotaEntryFresh", () => {
  assert.equal(quotaEntryFresh({ remaining: 10, acquiredInThisOperation: true, stale: true }, true), false);
});

test("W5 C: different endpoint/credential/indexes never reuse cached snapshot", async () => {
  resetQuotaEvidenceCacheForTests();
  let calls = 0;
  const resolveImpl = async () => { calls += 1; return { evidence: { "openai-codex": { remaining: calls * 10, acquiredInThisOperation: true } }, sources: {} }; };
  const base = { CPA_USAGE_KEEPER_URL: "http://k1.invalid", CPA_USAGE_KEEPER_TOKEN: "tok-A", CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES: "a" };
  const a = await getQuotaEvidenceSnapshot({ env: base, resolveImpl, now: 1000, ttlMs: 999999 });
  const b = await getQuotaEvidenceSnapshot({ env: { ...base, CPA_USAGE_KEEPER_URL: "http://k2.invalid", CPA_USAGE_KEEPER_TOKEN: "tok-B", CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES: "b" }, resolveImpl, now: 2000, ttlMs: 999999 });
  assert.equal(calls, 2); assert.notEqual(a.evidence["openai-codex"].remaining, b.evidence["openai-codex"].remaining); assert.equal(b.fromCache, false);
});

test("W5 D: same pool id in different domains never collides", () => {
  const c = normalizeKeeperQuotaTask(taskFor("a", 80, "shared"), { acquiredInThisOperation: true });
  const a = normalizeKeeperQuotaTask(taskFor("x", 0, "shared", "2027-01-01T00:00:00.000Z", "anthropic"), { acquiredInThisOperation: true });
  const agg = aggregateQuotaEntries([c, a]);
  assert.equal(Object.keys(agg.byBillingPool).length, 2);
  assert.equal(agg.byBillingPool["openai-codex\u0000shared"].exhausted, false);
  assert.equal(agg.byBillingPool["anthropic\u0000shared"].exhausted, true);
});

test("W5 D: reset of ANY window invalidates snapshot (any, not every)", async () => {
  resetQuotaEvidenceCacheForTests();
  let calls = 0;
  const resolveImpl = async () => { calls += 1; return { evidence: { d: { remaining: 5, windows: [{ resetAt: "2027-01-01T00:00:00.000Z" }, { resetAt: "2026-01-01T00:00:00.000Z" }] } }, sources: {} }; };
  await getQuotaEvidenceSnapshot({ env: {}, resolveImpl, now: Date.parse("2026-06-01T00:00:00.000Z") });
  await getQuotaEvidenceSnapshot({ env: {}, resolveImpl, now: Date.parse("2026-06-01T00:01:00.000Z") });
  assert.equal(calls, 2);
});

test("W5 E: opaque fresh without admission evidence is unknown (strict subscription)", () => {
  const opaque = { "openai-codex": { acquiredInThisOperation: true, source: "keeper-quota-observation" } };
  const sel = selectRoute({ rows: [srow()], requirements: { billing: "subscription" }, plans: { "openai-codex": "plus" }, provenance: { reusableForRouting: true }, quotaEvidenceByDomain: opaque, quotaFreshThisOperation: true, now: 1000 });
  assert.equal(sel.candidates[0].gates.find((g) => g.gate === "quota-policy").status, "unknown");
  const admitted = selectRoute({ rows: [srow()], requirements: { billing: "subscription" }, plans: { "openai-codex": "plus" }, provenance: { reusableForRouting: true }, quotaEvidenceByDomain: { "openai-codex": { acquiredInThisOperation: true, entitlementVerified: true } }, quotaFreshThisOperation: true, now: 1000 });
  assert.equal(admitted.candidates[0].gates.find((g) => g.gate === "quota-policy").status, "pass");
});

test("W5 F: deadline aborts underlying fetch via signal and stops polling", async () => {
  resetQuotaEvidenceCacheForTests();
  let polls = 0; let aborted = false;
  const fetchImpl = async (url, opts) => {
    if (String(url).endsWith("/quota/refresh")) return { ok: true, status: 200, json: async () => ({ tasks: [{ authIndex: "a" }] }) };
    polls += 1;
    return { ok: true, status: 200, json: async () => new Promise((_, rej) => { const keep = setTimeout(() => {}, 30000); opts.signal.addEventListener("abort", () => { aborted = true; clearTimeout(keep); rej(Object.assign(new Error("aborted"), { name: "AbortError" })); }, { once: true }); }) };
  };
  const env = { CPA_USAGE_KEEPER_URL: "http://k.invalid", CPA_USAGE_KEEPER_TOKEN: "t", CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES: "a" };
  const s = await getQuotaEvidenceSnapshot({ env, fetchImpl, pollMs: 10, maxPolls: 50, deadlineMs: 120, now: 1000 }).catch((e) => ({ availability: "err:" + e.message }));
  assert.equal(s.availability, "unreachable");
  assert.equal(aborted, true);
  const atReturn = polls;
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(polls, atReturn); // no orphaned polling after deadline
});

test("W5 A: separate processes share snapshot file; refresh:false in proc B sees proc A evidence, zero network", () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-quota-"));
  const snap = join(dir, "quota-snapshot.json");
  const env = { ...process.env, PI_MODEL_FIT_QUOTA_SNAPSHOT: snap, CPA_USAGE_KEEPER_URL: "http://k.invalid", CPA_USAGE_KEEPER_TOKEN: "t", CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES: "a" };
  const childA = `import { getQuotaEvidenceSnapshot } from ${JSON.stringify(join(ROOT, "scripts/lib/quota-remaining.mjs"))};
const fetchImpl = async (u) => String(u).endsWith("/quota/refresh") ? { ok: true, status: 200, json: async () => ({ tasks: [{ authIndex: "a" }] }) } : { ok: true, status: 200, json: async () => ({ authIndex: "a", status: "completed", refreshed_at: "2026-12-11T00:00:00.000Z", observation: { provider: "codex", auth_index: "a", observed_at: "2026-12-11T00:00:00.000Z", freshness: "fresh", windows: [{ key: "5h", percent: 20, reset_at: "2027-01-01T00:00:00.000Z" }] } }) };
const s = await getQuotaEvidenceSnapshot({ fetchImpl, pollMs: 0, maxPolls: 2, now: 1000, ttlMs: 999999 });
console.log(JSON.stringify({ remaining: s.evidence?.["openai-codex"]?.remaining ?? null }));`;
  const childB = `import { getQuotaEvidenceSnapshot } from ${JSON.stringify(join(ROOT, "scripts/lib/quota-remaining.mjs"))};
const s = await getQuotaEvidenceSnapshot({ refresh: false, now: 2000 });
console.log(JSON.stringify({ remaining: s.evidence?.["openai-codex"]?.remaining ?? null, fromCache: s.fromCache ?? null, availability: s.availability ?? null }));`;
  try {
    const outA = execFileSync(process.execPath, ["--input-type=module", "-e", childA], { env, encoding: "utf8" });
    assert.equal(JSON.parse(outA).remaining, 80);
    assert.equal(existsSync(snap), true);
    assert.equal(statSync(snap).mode & 0o777, 0o600);
    assert.equal(readFileSync(snap, "utf8").includes("Bearer"), false);
    const outB = execFileSync(process.execPath, ["--input-type=module", "-e", childB], { env, encoding: "utf8" });
    const b = JSON.parse(outB);
    assert.equal(b.remaining, 80); assert.equal(b.fromCache, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("GGA1: usable cached snapshot never carries acquiredInThisOperation across reuse", async () => {
  resetQuotaEvidenceCacheForTests();
  const r = { evidence: { "openai-codex": { remaining: 50, acquiredInThisOperation: true, windows: [{ resetAt: "2027-01-01T00:00:00.000Z" }] } }, sources: {} };
  const first = await getQuotaEvidenceSnapshot({ env: {}, resolveImpl: async () => r, now: 1000, ttlMs: 999999 });
  assert.equal(first.evidence["openai-codex"].acquiredInThisOperation, true);
  const second = await getQuotaEvidenceSnapshot({ env: {}, resolveImpl: async () => { throw new Error("must not refetch"); }, now: 2000, ttlMs: 999999 });
  assert.equal(second.fromCache, true);
  assert.equal(second.evidence["openai-codex"].acquiredInThisOperation, false);
  assert.equal(quotaEntryFresh(second.evidence["openai-codex"], false), false);
});

test("GGA3: reset in non-representative pool/credential invalidates snapshot", async () => {
  resetQuotaEvidenceCacheForTests();
  let calls = 0;
  const resolveImpl = async () => { calls += 1; return {
    evidence: { "openai-codex": { remaining: 9, windows: [{ resetAt: "2027-01-01T00:00:00.000Z" }] } },
    byBillingPool: { "openai-codex\u0000pb": { remaining: 9, windows: [{ resetAt: "2026-01-01T00:00:00.000Z" }] } },
    byCredential: {}, sources: {} }; };
  await getQuotaEvidenceSnapshot({ env: {}, resolveImpl, now: Date.parse("2026-06-01T00:00:00.000Z") });
  await getQuotaEvidenceSnapshot({ env: {}, resolveImpl, now: Date.parse("2026-06-01T00:01:00.000Z") });
  assert.equal(calls, 2);
});

test("GGA2: pin rejected on fresh pool exhaustion even when domain evidence absent", () => {
  const sel = selectRoute({
    rows: [srow({ billingPool: "pb" })],
    requirements: { billing: "any" },
    plans: { "openai-codex": "plus" },
    provenance: { reusableForRouting: true },
    quotaEvidenceByDomain: {},
    quotaByBillingPool: { pb: { remaining: 0, exhausted: true, acquiredInThisOperation: true, domain: "openai-codex" } },
    quotaFreshThisOperation: true,
    pins: { developer: "cliproxyapi/gpt-x" },
    now: 1000,
  });
  assert.equal(sel.selectedByPin, false);
  assert.equal(sel.pinRejected?.gate, "quota-policy");
});

test("GGA round2: pool/domain freshness is AND of credentials/pools, never sag inheritance", () => {
  const fresh = normalizeKeeperQuotaTask(taskFor("a", 50, "pool1"), { acquiredInThisOperation: true });
  const staleCred = normalizeKeeperQuotaTask(taskFor("b", 50, "pool1"), { acquiredInThisOperation: false });
  const agg = aggregateQuotaEntries([fresh, staleCred]);
  const pool = agg.byBillingPool["openai-codex\u0000pool1"];
  assert.equal(pool.acquiredInThisOperation, false);
  assert.equal(pool.stale, true);
  assert.equal(agg.evidence["openai-codex"].acquiredInThisOperation, false);
});

test("GGA round2: partial Keeper refresh is diagnostics-only (availability partial, entries stale)", async () => {
  const fetchImpl = async (url) => {
    if (String(url).endsWith("/quota/refresh")) return { ok: true, status: 200, json: async () => ({ tasks: [{ authIndex: "a" }, { authIndex: "b" }] }) };
    const idx = String(url).split("/").pop();
    if (idx === "b") return { ok: true, status: 200, json: async () => ({ authIndex: "b", status: "failed" }) };
    return { ok: true, status: 200, json: async () => taskFor("a", 60) };
  };
  const env = { CPA_USAGE_KEEPER_URL: "http://k.invalid", CPA_USAGE_KEEPER_TOKEN: "t", CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES: "a,b" };
  const { fetchKeeperQuotaEvidence } = await import("./lib/quota-remaining.mjs");
  const r = await fetchKeeperQuotaEvidence({ env, fetchImpl, pollMs: 0, maxPolls: 2 });
  assert.equal(r.availability, "partial");
  assert.equal(r.complete, false);
  assert.equal(r.evidence["openai-codex"].acquiredInThisOperation, false);
  assert.equal(quotaEntryFresh(r.evidence["openai-codex"], true), false);
});

test("W5-02 live shape: antigravity observation windows without remaining merge with quota rows by key", () => {
  const task = {
    authIndex: "idx-ag", status: "completed", refreshed_at: "2026-12-12T08:00:00Z",
    observation: {
      provider: "antigravity", status: "complete", freshness: "fresh",
      observed_at: "2026-12-12T08:00:00Z", auth_index: "idx-ag",
      windows: [{ key: "bucket.gemini-weekly", label: "Weekly", unit: "weekly", reset_at: "2026-12-19T08:00:00Z", reset_semantics: "absolute" }],
    },
    quota: {
      subscription: { provider: "antigravity" },
      quota: [{ key: "bucket.gemini-weekly", label: "Weekly", remainingFraction: 0.4, resetAt: "2026-12-19T08:00:00Z" }],
    },
  };
  const n = normalizeKeeperQuotaTask(task, { acquiredInThisOperation: true });
  assert.ok(n, "antigravity task must normalize from quota rows");
  assert.equal(n.domain, "google-antigravity");
  assert.equal(n.entry.remaining, 40);
  assert.equal(n.entry.windows.length, 1);
  assert.equal(n.entry.windows[0].remainingPercent, 40);
});

test("W5-02: window still lacking remaining after merge stays strictly rejected", () => {
  const task = {
    authIndex: "idx-x", status: "completed",
    observation: { provider: "antigravity", status: "complete", windows: [{ key: "bucket.gemini-weekly", label: "Weekly", reset_at: "2026-12-19T08:00:00Z" }] },
    quota: { subscription: { provider: "antigravity" }, quota: [] },
  };
  assert.equal(normalizeKeeperQuotaTask(task), null);
});

test("GGA: Keeper returning fewer tasks than requested indexes stays partial", async () => {
  const fetchImpl = async (url) => {
    if (String(url).endsWith("/quota/refresh")) return { ok: true, status: 200, json: async () => ({ tasks: [{ authIndex: "a" }] }) };
    return { ok: true, status: 200, json: async () => taskFor("a", 60) };
  };
  const env = { CPA_USAGE_KEEPER_URL: "http://k.invalid", CPA_USAGE_KEEPER_TOKEN: "t", CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES: "a,b" };
  const { fetchKeeperQuotaEvidence } = await import("./lib/quota-remaining.mjs");
  const r = await fetchKeeperQuotaEvidence({ env, fetchImpl, pollMs: 0, maxPolls: 2 });
  assert.equal(r.availability, "partial");
  assert.equal(r.complete, false);
});

test("GGA: OpenCode Go status 'unlimited' is not exhaustion", async () => {
  const { normalizeOpenCodeGoUsage } = await import("./lib/quota-remaining.mjs");
  const n = normalizeOpenCodeGoUsage({ rolling: { percent: 10, status: "unlimited" }, weekly: { percent: 20, status: "active" }, monthly: { percent: 5, status: "active" } });
  assert.ok(n);
  assert.equal(n.exhausted, false);
  const ex = normalizeOpenCodeGoUsage({ rolling: { percent: 10, status: "limit_reached" }, weekly: { percent: 20, status: "active" }, monthly: { percent: 5, status: "active" } });
  assert.equal(ex.exhausted, true);
});

test("GGA: duplicate tasks cannot fake completeness coverage", async () => {
  const fetchImpl = async (url) => {
    if (String(url).endsWith("/quota/refresh")) return { ok: true, status: 200, json: async () => ({ tasks: [{ authIndex: "a" }, { authIndex: "a" }] }) };
    return { ok: true, status: 200, json: async () => taskFor("a", 60) };
  };
  const env = { CPA_USAGE_KEEPER_URL: "http://k.invalid", CPA_USAGE_KEEPER_TOKEN: "t", CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES: "a,b" };
  const { fetchKeeperQuotaEvidence } = await import("./lib/quota-remaining.mjs");
  const r = await fetchKeeperQuotaEvidence({ env, fetchImpl, pollMs: 0, maxPolls: 2 });
  assert.equal(r.availability, "partial");
  assert.equal(r.complete, false);
});

test("GGA: different OpenCode Go usageUrl never reuses the same snapshot signature", async () => {
  resetQuotaEvidenceCacheForTests();
  let calls = 0;
  const resolveImpl = async () => { calls += 1; return { evidence: { "opencode-go": { remaining: 10, windows: [] } }, sources: {} }; };
  await getQuotaEvidenceSnapshot({ env: {}, resolveImpl, usageUrl: "https://example.invalid/usage-a", now: 1000, ttlMs: 999999 });
  await getQuotaEvidenceSnapshot({ env: {}, resolveImpl, usageUrl: "https://example.invalid/usage-b", now: 2000, ttlMs: 999999 });
  assert.equal(calls, 2);
});

test("GGA: remainingFraction 0 window is exhausted, pool not selectable", () => {
  const task = {
    authIndex: "idx-zero", status: "completed",
    observation: { provider: "antigravity", status: "complete", freshness: "fresh", observed_at: "2026-12-12T08:00:00Z", auth_index: "idx-zero",
      windows: [{ key: "bucket.gemini-weekly", label: "Weekly", reset_at: "2026-12-19T08:00:00Z" }] },
    quota: { subscription: { provider: "antigravity" },
      quota: [{ key: "bucket.gemini-weekly", label: "Weekly", remainingFraction: 0, resetAt: "2026-12-19T08:00:00Z" }] },
  };
  const n = normalizeKeeperQuotaTask(task, { acquiredInThisOperation: true });
  assert.ok(n);
  assert.equal(n.entry.exhausted, true);
  assert.equal(n.entry.remaining, 0);
});

test("GGA: quota-row exhaustion wins over observation remaining in merge-by-key", () => {
  const task = {
    authIndex: "idx-m", status: "completed",
    observation: { provider: "codex", status: "complete", freshness: "fresh", observed_at: "2026-12-12T08:00:00Z", auth_index: "idx-m",
      windows: [{ key: "w1", remainingFraction: 0.8, reset_at: "2026-12-19T08:00:00Z" }] },
    quota: { subscription: { provider: "codex" },
      quota: [{ key: "w1", remainingFraction: 0.8, limitReached: true, resetAt: "2026-12-19T08:00:00Z" }] },
  };
  const n = normalizeKeeperQuotaTask(task, { acquiredInThisOperation: true });
  assert.ok(n);
  assert.equal(n.entry.exhausted, true);
});

test("GGA: contradictory window fields resolve to exhausted (percent=100 beats remaining>0)", () => {
  const task = {
    authIndex: "idx-c", status: "completed",
    observation: { provider: "codex", status: "complete", windows: [{ key: "w1", remaining: 5, percent: 100, reset_at: "2026-12-19T08:00:00Z" }] },
    quota: { subscription: { provider: "codex" }, quota: [] },
  };
  const n = normalizeKeeperQuotaTask(task, { acquiredInThisOperation: true });
  assert.ok(n);
  assert.equal(n.entry.windows[0].exhausted, true);
  assert.equal(n.entry.exhausted, true);
});
