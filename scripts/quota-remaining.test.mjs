#!/usr/bin/env node
// Hermetic #19 tests: fake fetchers only, never live network. Env is always
// injected ({} = absent), tmp dirs hold models.json + decision records.
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  KEEPER_EMBED_SESSION_ENV,
  KEEPER_PASSWORD_ENV,
  fetchKeeperQuotaEvidence,
  fetchOpenCodeGoQuotaEvidence,
  normalizeKeeperQuotaTask,
  normalizeOpenCodeGoUsage,
  openCodeGoPoolId,
  openCodeGoCredentialId,
  resolveQuotaRemainingEvidence,
  resetQuotaEvidenceCacheForTests,
} from "./lib/quota-remaining.mjs";
import { COMMANDS, runCommand } from "./lib/command-registry.mjs";
import { buildHealthSnapshot, writeHealthArtifact } from "./health-probe.mjs";

const keeperTask = (over = {}) => ({
  authIndex: "idx-codex-1",
  status: "completed",
  refreshed_at: "2026-12-10T00:00:00.000Z",
  observation: {
    provider: "codex",
    auth_index: "idx-codex-1",
    observed_at: "2026-12-10T00:00:00.000Z",
    freshness: "fresh",
    status: "complete",
    windows: [
      { key: "5h", percent: 25 },
      { key: "weekly", percent: 40 },
    ],
  },
  ...over,
});

test("keeper normalize: percent windows emit min remaining on percent scale, fresh", () => {
  const n = normalizeKeeperQuotaTask(keeperTask(), { acquiredInThisOperation: true });
  assert.equal(n.domain, "openai-codex");
  assert.equal(n.entry.remaining, 60);
  assert.equal(n.entry.exhausted, false);
  assert.equal(n.entry.acquiredInThisOperation, true);
  assert.equal(n.entry.source, "keeper-quota-observation");
});

test("keeper normalize: any window at 100 percent or limitReached is explicit exhaustion", () => {
  const at100 = normalizeKeeperQuotaTask(keeperTask({
    observation: { provider: "claude", freshness: "fresh", status: "complete", windows: [{ key: "5h", percent: 100 }] },
  }));
  assert.equal(at100.domain, "anthropic");
  assert.equal(at100.entry.exhausted, true);
  assert.equal(at100.entry.remaining, 0);
  const rows = normalizeKeeperQuotaTask({
    status: "completed", refreshed_at: "2026-12-10T00:00:00.000Z",
    quota: { subscription: { provider: "antigravity" }, quota: [{ key: "bucket.a", remainingFraction: 0, limitReached: true }] },
  });
  assert.equal(rows.domain, "google-antigravity");
  assert.equal(rows.entry.exhausted, true);
});

test("keeper normalize: partial windows, failed tasks and stale freshness stay unknown-safe", () => {
  assert.equal(normalizeKeeperQuotaTask(keeperTask({
    observation: { provider: "codex", windows: [{ key: "5h", percent: 10 }, { key: "weekly" }] },
  })), null);
  assert.equal(normalizeKeeperQuotaTask(keeperTask({ status: "failed" })), null);
  assert.equal(normalizeKeeperQuotaTask(keeperTask({ status: "running" })), null);
  const stale = normalizeKeeperQuotaTask(keeperTask({
    observation: { provider: "codex", freshness: "stale", status: "complete", windows: [{ key: "5h", percent: 10 }] },
  }));
  assert.equal(stale.entry.reusableForRouting, false);
  assert.equal(normalizeKeeperQuotaTask({ status: "completed", quota: { quota: [{ key: "x", remaining: 5 }] } }), null);
});

test("keeper fetch: absent env performs zero fetches and emits no evidence", async () => {
  let calls = 0;
  const fetchImpl = async () => { calls += 1; throw new Error("must not be called"); };
  const r = await fetchKeeperQuotaEvidence({ env: {}, fetchImpl });
  assert.equal(r.availability, "absent");
  assert.deepEqual(r.evidence, {});
  assert.equal(calls, 0);
  const partial = await fetchKeeperQuotaEvidence({ env: { CPA_USAGE_KEEPER_URL: "http://127.0.0.1:9", CPA_USAGE_KEEPER_TOKEN: "t" }, fetchImpl });
  assert.equal(partial.availability, "absent");
  assert.equal(calls, 0);
});

test("keeper fetch: POST refresh then GET poll to completed, hermetic fake", async () => {
  const seen = [];
  const fetchImpl = async (url, options = {}) => {
    seen.push({ url: String(url), method: options.method ?? "GET" });
    if (String(url).endsWith("/quota/refresh")) {
      return { ok: true, status: 200, json: async () => ({ tasks: [{ authIndex: "idx-codex-1" }] }) };
    }
    return { ok: true, status: 200, json: async () => keeperTask() };
  };
  const r = await fetchKeeperQuotaEvidence({
    env: { CPA_USAGE_KEEPER_URL: "http://keeper.invalid", CPA_USAGE_KEEPER_TOKEN: "test-token", CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES: "idx-codex-1" },
    fetchImpl, pollMs: 0,
  });
  assert.equal(r.availability, "present");
  assert.equal(r.evidence["openai-codex"].remaining, 60);
  assert.equal(r.evidence["openai-codex"].acquiredInThisOperation, true);
  assert.equal(seen[0].method, "POST");
  assert.match(seen[1].url, /\/quota\/refresh\/idx-codex-1$/);
});

test("keeper fetch: HTTP failure is unreachable with status only, no throw", async () => {
  const fetchImpl = async () => ({ ok: false, status: 401, json: async () => ({}) });
  const r = await fetchKeeperQuotaEvidence({
    env: { CPA_USAGE_KEEPER_URL: "http://keeper.invalid", CPA_USAGE_KEEPER_TOKEN: "test-token", CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES: "idx-1" },
    fetchImpl, pollMs: 0,
  });
  assert.equal(r.availability, "unreachable");
  assert.match(r.reason, /HTTP 401/);
  assert.deepEqual(r.evidence, {});
});

test("keeper fetch: embed session replaces Bearer; absent/empty embed keeps Bearer (#19 embed transport)", async () => {
  assert.equal(KEEPER_EMBED_SESSION_ENV, "CPA_USAGE_KEEPER_EMBED_SESSION");
  const fake = () => {
    const seen = [];
    return {
      seen,
      fetchImpl: async (url, options = {}) => {
        seen.push({ url: String(url), method: options.method ?? "GET", headers: options.headers ?? {}, body: options.body ?? null });
        if (String(url).endsWith("/quota/refresh")) {
          return { ok: true, status: 200, json: async () => ({ tasks: [{ authIndex: "idx-codex-1" }] }) };
        }
        return { ok: true, status: 200, json: async () => keeperTask() };
      },
    };
  };
  const baseEnv = { CPA_USAGE_KEEPER_URL: "http://keeper.invalid", CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES: "idx-codex-1" };
  // (a) embed set (token also present): exactly the two embed headers, no
  // authorization; URL/body/poll flow unchanged.
  let f = fake();
  let r = await fetchKeeperQuotaEvidence({ env: { ...baseEnv, CPA_USAGE_KEEPER_TOKEN: "test-token", CPA_USAGE_KEEPER_EMBED_SESSION: "embed-session-1" }, fetchImpl: f.fetchImpl, pollMs: 0 });
  assert.equal(r.availability, "present");
  assert.equal(r.evidence["openai-codex"].remaining, 60);
  assert.equal(f.seen.length, 2);
  for (const req of f.seen) {
    assert.equal(req.headers.authorization, undefined);
    assert.equal(req.headers["x-cpa-usage-keeper-embed"], "cpamc");
    assert.equal(req.headers["x-cpa-usage-keeper-embed-session"], "embed-session-1");
  }
  assert.equal(f.seen[0].method, "POST");
  assert.match(f.seen[0].url, /http:\/\/keeper\.invalid\/api\/v1\/quota\/refresh$/);
  assert.deepEqual(JSON.parse(f.seen[0].body), { auth_indexes: ["idx-codex-1"] });
  assert.match(f.seen[1].url, /\/quota\/refresh\/idx-codex-1$/);
  // Embed session alone (no token) also satisfies the credential gate.
  f = fake();
  r = await fetchKeeperQuotaEvidence({ env: { ...baseEnv, CPA_USAGE_KEEPER_EMBED_SESSION: "embed-session-1" }, fetchImpl: f.fetchImpl, pollMs: 0 });
  assert.equal(r.availability, "present");
  assert.equal(f.seen[0].headers.authorization, undefined);
  assert.equal(f.seen[0].headers["x-cpa-usage-keeper-embed-session"], "embed-session-1");
  // (b) embed absent and (c) embed empty string: Bearer exactly as before,
  // no embed headers.
  for (const extra of [{ CPA_USAGE_KEEPER_TOKEN: "test-token" }, { CPA_USAGE_KEEPER_TOKEN: "test-token", CPA_USAGE_KEEPER_EMBED_SESSION: "" }]) {
    f = fake();
    r = await fetchKeeperQuotaEvidence({ env: { ...baseEnv, ...extra }, fetchImpl: f.fetchImpl, pollMs: 0 });
    assert.equal(r.availability, "present");
    for (const req of f.seen) {
      assert.equal(req.headers.authorization, "Bearer test-token");
      assert.equal(req.headers["x-cpa-usage-keeper-embed"], undefined);
      assert.equal(req.headers["x-cpa-usage-keeper-embed-session"], undefined);
    }
  }
  // Empty embed without a token is absent: zero fetches, honest unknown.
  f = fake();
  r = await fetchKeeperQuotaEvidence({ env: { ...baseEnv, CPA_USAGE_KEEPER_EMBED_SESSION: "" }, fetchImpl: f.fetchImpl });
  assert.equal(r.availability, "absent");
  assert.equal(f.seen.length, 0);
});

test("keeper fetch: password login leg carries cookie+intent, embed wins over password, bearer keeps intent (#19 cookie login)", async () => {
  assert.equal(KEEPER_PASSWORD_ENV, "CPA_USAGE_KEEPER_PASSWORD");
  const baseEnv = { CPA_USAGE_KEEPER_URL: "http://keeper.invalid", CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES: "idx-codex-1" };
  const fake = ({ loginStatus = 204, setCookie = ["keeper_session=abc123; Path=/; HttpOnly", "other=xyz; Path=/"] } = {}) => {
    const seen = [];
    return {
      seen,
      fetchImpl: async (url, options = {}) => {
        seen.push({ url: String(url), method: options.method ?? "GET", headers: options.headers ?? {}, body: options.body ?? null });
        if (String(url).endsWith("/auth/login")) {
          return { ok: loginStatus >= 200 && loginStatus < 300, status: loginStatus, headers: { getSetCookie: () => setCookie, get: () => null }, json: async () => ({}) };
        }
        if (String(url).endsWith("/quota/refresh") && options.method === "POST") {
          return { ok: true, status: 200, json: async () => ({ tasks: [{ authIndex: "idx-codex-1" }] }) };
        }
        return { ok: true, status: 200, json: async () => keeperTask() };
      },
    };
  };
  // (a) password-only happy path: login first (path/body/intent), then the
  // refresh POST and polls carry the stripped cookie, never authorization.
  let f = fake();
  let r = await fetchKeeperQuotaEvidence({ env: { ...baseEnv, CPA_USAGE_KEEPER_PASSWORD: "test-password" }, fetchImpl: f.fetchImpl, pollMs: 0 });
  assert.equal(r.availability, "present");
  assert.equal(r.evidence["openai-codex"].remaining, 60);
  assert.equal(f.seen.length, 3);
  assert.equal(f.seen[0].method, "POST");
  assert.match(f.seen[0].url, /http:\/\/keeper\.invalid\/api\/v1\/auth\/login$/);
  assert.deepEqual(JSON.parse(f.seen[0].body), { password: "test-password" });
  assert.equal(f.seen[0].headers["x-cpa-usage-keeper-request"], "fetch");
  assert.equal(f.seen[0].headers["content-type"], "application/json");
  assert.equal(f.seen[0].headers.authorization, undefined);
  assert.equal(f.seen[0].headers.cookie, undefined);
  assert.equal(f.seen[1].method, "POST");
  assert.match(f.seen[1].url, /\/api\/v1\/quota\/refresh$/);
  assert.equal(f.seen[1].headers.cookie, "keeper_session=abc123; other=xyz");
  assert.equal(f.seen[1].headers["x-cpa-usage-keeper-request"], "fetch");
  assert.equal(f.seen[1].headers.authorization, undefined);
  assert.equal(f.seen[2].method, "GET");
  assert.equal(f.seen[2].headers.cookie, "keeper_session=abc123; other=xyz");
  assert.ok(!JSON.stringify(r).includes("abc123") && !JSON.stringify(r).includes("test-password"), "cookie/password never leak into evidence");
  // (d) embed set AND password set: embed wins, zero login calls.
  f = fake();
  r = await fetchKeeperQuotaEvidence({ env: { ...baseEnv, CPA_USAGE_KEEPER_TOKEN: "test-token", CPA_USAGE_KEEPER_EMBED_SESSION: "embed-session-1", CPA_USAGE_KEEPER_PASSWORD: "test-password" }, fetchImpl: f.fetchImpl, pollMs: 0 });
  assert.equal(r.availability, "present");
  assert.equal(f.seen.filter((s) => s.url.includes("/auth/login")).length, 0);
  assert.equal(f.seen[0].headers["x-cpa-usage-keeper-embed-session"], "embed-session-1");
  assert.equal(f.seen[0].headers["x-cpa-usage-keeper-request"], "fetch");
  assert.equal(f.seen[0].headers.cookie, undefined);
  // (e) bearer-only legacy: intent header present, no login call.
  f = fake();
  r = await fetchKeeperQuotaEvidence({ env: { ...baseEnv, CPA_USAGE_KEEPER_TOKEN: "test-token" }, fetchImpl: f.fetchImpl, pollMs: 0 });
  assert.equal(r.availability, "present");
  assert.equal(f.seen.filter((s) => s.url.includes("/auth/login")).length, 0);
  for (const req of f.seen) assert.equal(req.headers["x-cpa-usage-keeper-request"], "fetch");
  assert.equal(f.seen[0].headers.authorization, "Bearer test-token");
  // (f) empty-string password treated absent: alone -> absent with zero
  // fetches; alongside a token -> Bearer leg, no login call.
  f = fake();
  r = await fetchKeeperQuotaEvidence({ env: { ...baseEnv, CPA_USAGE_KEEPER_PASSWORD: "" }, fetchImpl: f.fetchImpl });
  assert.equal(r.availability, "absent");
  assert.equal(f.seen.length, 0);
  f = fake();
  r = await fetchKeeperQuotaEvidence({ env: { ...baseEnv, CPA_USAGE_KEEPER_PASSWORD: "", CPA_USAGE_KEEPER_TOKEN: "test-token" }, fetchImpl: f.fetchImpl, pollMs: 0 });
  assert.equal(r.availability, "present");
  assert.equal(f.seen.filter((s) => s.url.includes("/auth/login")).length, 0);
  assert.equal(f.seen[0].headers.authorization, "Bearer test-token");
});

test("keeper fetch: password login 401/cookieless/network failure never reaches refresh and never throws", async () => {
  const baseEnv = { CPA_USAGE_KEEPER_URL: "http://keeper.invalid", CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES: "idx-codex-1", CPA_USAGE_KEEPER_PASSWORD: "test-password" };
  // (b) login 401: no refresh call, unreachable evidence.
  let seen = [];
  let r = await fetchKeeperQuotaEvidence({
    env: baseEnv, pollMs: 0,
    fetchImpl: async (url, options = {}) => { seen.push({ url: String(url), method: options.method ?? "GET" }); return { ok: false, status: 401, headers: { getSetCookie: () => [], get: () => null }, json: async () => ({}) }; },
  });
  assert.equal(r.availability, "unreachable");
  assert.match(r.reason, /login returned HTTP 401/);
  assert.deepEqual(r.evidence, {});
  assert.equal(seen.length, 1);
  assert.match(seen[0].url, /\/auth\/login$/);
  // 2xx without a session cookie is equally unreachable, no refresh.
  seen = [];
  r = await fetchKeeperQuotaEvidence({
    env: baseEnv, pollMs: 0,
    fetchImpl: async (url, options = {}) => { seen.push({ url: String(url), method: options.method ?? "GET" }); return { ok: true, status: 204, headers: { getSetCookie: () => [], get: () => null }, json: async () => ({}) }; },
  });
  assert.equal(r.availability, "unreachable");
  assert.match(r.reason, /no session cookie/);
  assert.equal(seen.length, 1);
  // (c) login network throw: unreachable, no refresh, no throw.
  seen = [];
  r = await fetchKeeperQuotaEvidence({
    env: baseEnv, pollMs: 0,
    fetchImpl: async (url, options = {}) => { seen.push({ url: String(url), method: options.method ?? "GET" }); throw new TypeError("fetch failed"); },
  });
  assert.equal(r.availability, "unreachable");
  assert.deepEqual(r.evidence, {});
  assert.equal(seen.length, 1);
  assert.match(seen[0].url, /\/auth\/login$/);
  assert.ok(!String(r.reason).includes("test-password"));
});

test("opencode-go: normalize usage payload, absent key performs zero fetches", async () => {
  const okPayload = { rolling: { percent: 80, status: "active", resetsAt: "2026-12-10T05:00:00Z" }, weekly: { percent: 30, status: "active", resetsAt: "2026-12-15T00:00:00Z" }, monthly: { percent: 10, status: "active", resetsAt: "2027-01-01T00:00:00Z" } };
  const entry = normalizeOpenCodeGoUsage(okPayload, { acquiredInThisOperation: true });
  assert.equal(entry.remaining, 20);
  assert.equal(entry.exhausted, false);
  const exhausted = normalizeOpenCodeGoUsage({ rolling: { percent: 100, status: "exhausted" } });
  assert.equal(exhausted.exhausted, true);
  assert.equal(exhausted.remaining, 0);
  assert.equal(normalizeOpenCodeGoUsage({ rolling: { status: "active" } }), null);
  let calls = 0;
  const absent = await fetchOpenCodeGoQuotaEvidence({ env: {}, fetchImpl: async () => { calls += 1; } });
  assert.equal(absent.availability, "absent");
  assert.equal(calls, 0);
});

test("#252 corrected: credential fingerprint is a credential id, never an authoritative billing pool", async () => {
  assert.equal(openCodeGoCredentialId("key-a"), openCodeGoCredentialId("key-a"));
  assert.notEqual(openCodeGoCredentialId("key-a"), openCodeGoCredentialId("key-b"));
  assert.match(openCodeGoCredentialId("key-a"), /^[0-9a-f]{8}$/);
  assert.equal(openCodeGoCredentialId(""), null);
  assert.equal(openCodeGoCredentialId(null), null);
  assert.ok(!openCodeGoCredentialId("key-a-secret").includes("secret"));
  // Legacy helper keeps its exact shape for existing callers.
  assert.equal(openCodeGoPoolId("key-a"), `opencode-go:${openCodeGoCredentialId("key-a")}`);
  assert.equal(openCodeGoPoolId(""), "opencode-go");
  const okPayload = { rolling: { percent: 80, status: "active" }, weekly: { percent: 30, status: "active" }, monthly: { percent: 10, status: "active" } };
  const viaFetch = (key) => fetchOpenCodeGoQuotaEvidence({
    env: { OPENCODE_API_KEY: key },
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => okPayload }),
  });
  const a = await viaFetch("key-a");
  const b = await viaFetch("key-b");
  assert.equal(a.availability, "present");
  // No /v2/me workspace evidence yet: pool UNKNOWN (null), unverified.
  // The compat billingPool string is a per-credential placeholder only.
  const ea = a.evidence["opencode-go"];
  assert.equal(ea.billingPoolId, null);
  assert.equal(ea.identityVerified, false);
  assert.equal(ea.identityProvenance, "credential-fingerprint");
  assert.equal(ea.credentialId, openCodeGoCredentialId("key-a"));
  assert.equal(ea.billingPool, `opencode-go:unresolved:${openCodeGoCredentialId("key-a")}`);
  assert.notEqual(b.evidence["opencode-go"].billingPool, ea.billingPool);
  // Direct normalize with no identity evidence: fully unknown.
  const bare = normalizeOpenCodeGoUsage(okPayload);
  assert.equal(bare.billingPool, "opencode-go");
  assert.equal(bare.billingPoolId, null);
  assert.equal(bare.credentialId, null);
  assert.equal(bare.identityProvenance, "unknown");
  assert.equal(bare.identityVerified, false);
  // Explicit legacy billingPool opt still passes through (unverified).
  assert.equal(normalizeOpenCodeGoUsage(okPayload, { billingPool: "opencode-go:deadbeef" }).billingPool, "opencode-go:deadbeef");
  assert.equal(normalizeOpenCodeGoUsage(okPayload, { billingPool: "opencode-go:deadbeef" }).identityVerified, false);
});

test("#252 corrected: workspace identity separates credential, principal and billing pool", () => {
  const okPayload = { rolling: { percent: 80, status: "active" }, weekly: { percent: 30, status: "active" }, monthly: { percent: 10, status: "active" } };
  const me = { workspaceId: "ws-1", principalId: "member-1", credentialKind: "personal_key" };
  // Two keys of one Go/Plus workspace share ONE allowance pool.
  const k1 = normalizeOpenCodeGoUsage(okPayload, { apiKey: "key-a", ...me });
  const k2 = normalizeOpenCodeGoUsage(okPayload, { apiKey: "key-b", ...me });
  assert.equal(k1.billingPoolId, "workspace:ws-1");
  assert.equal(k2.billingPoolId, "workspace:ws-1");
  assert.notEqual(k1.credentialId, k2.credentialId);
  assert.equal(k1.identityVerified, true);
  assert.equal(k1.identityProvenance, "console-me");
  assert.equal(k1.workspaceId, "ws-1");
  assert.equal(k1.principalId, "member-1");
  assert.equal(k1.credentialKind, "personal_key");
  assert.equal(k1.billingPool, "workspace:ws-1");
  // Key rotation inside the same workspace keeps the same pool.
  const rotated = normalizeOpenCodeGoUsage(okPayload, { apiKey: "key-rotated", ...me });
  assert.equal(rotated.billingPoolId, "workspace:ws-1");
  // Independent workspaces never share a pool.
  const other = normalizeOpenCodeGoUsage(okPayload, { apiKey: "key-a", ...me, workspaceId: "ws-2" });
  assert.notEqual(other.billingPoolId, k1.billingPoolId);
  // Go Teams: member-specific allowances scoped by principal.
  const teamA = normalizeOpenCodeGoUsage(okPayload, { apiKey: "key-a", ...me, entitlement: "go-teams" });
  const teamB = normalizeOpenCodeGoUsage(okPayload, { apiKey: "key-b", ...me, principalId: "member-2", entitlement: "go-teams" });
  assert.equal(teamA.billingPoolId, "workspace:ws-1:member:member-1");
  assert.notEqual(teamB.billingPoolId, teamA.billingPoolId);
  assert.equal(teamA.entitlement, "go-teams");
  // Service accounts are not covered by Go Teams member allowances.
  const svc = normalizeOpenCodeGoUsage(okPayload, { apiKey: "key-a", ...me, credentialKind: "service_key", entitlement: "go-teams" });
  assert.equal(svc.billingPoolId, "workspace:ws-1");
  // Malformed workspace evidence degrades to UNKNOWN, never verifies.
  const bad = normalizeOpenCodeGoUsage(okPayload, { apiKey: "key-a", workspaceId: 42, principalId: "" });
  assert.equal(bad.billingPoolId, null);
  assert.equal(bad.identityVerified, false);
  assert.equal(bad.identityProvenance, "credential-fingerprint");
  // Entitlement alone derives nothing.
  const entOnly = normalizeOpenCodeGoUsage(okPayload, { apiKey: "key-a", entitlement: "go-teams" });
  assert.equal(entOnly.billingPoolId, null);
});

test("#252 usage contract: documented {usage:{...}} envelope, rate-limited exhaustion, contradictions rejected", async () => {
  const documented = { usage: { rolling: { status: "ok", percent: 30, resetsAt: "2026-11-21T15:00:00.000Z" }, weekly: { status: "rate-limited", percent: 100 }, monthly: { status: "ok", percent: 50 } } };
  const entry = normalizeOpenCodeGoUsage(documented);
  assert.ok(entry);
  assert.equal(entry.exhausted, true);
  assert.equal(entry.remaining, 0);
  assert.deepEqual(entry.windows.map((w) => w.key), ["rolling", "weekly", "monthly"]);
  assert.equal(entry.windows[0].resetAt, "2026-11-21T15:00:00.000Z");
  assert.equal(entry.windows[1].exhausted, true);
  // Non-exhausted documented envelope.
  const okEnv = { usage: { rolling: { status: "ok", percent: 30 }, weekly: { status: "ok", percent: 40 }, monthly: { status: "ok", percent: 50 } } };
  const okEntry = normalizeOpenCodeGoUsage(okEnv);
  assert.equal(okEntry.exhausted, false);
  assert.equal(okEntry.remaining, 50);
  // rate-limited below 100% is still provider exhaustion.
  const limited = normalizeOpenCodeGoUsage({ rolling: { status: "ok", percent: 10 }, weekly: { status: "rate-limited", percent: 40 }, monthly: { status: "ok", percent: 10 } });
  assert.equal(limited.exhausted, true);
  // Contradictory flat + wrapped envelopes are rejected, agreeing ones pass.
  const conflict = { ...documented, weekly: { status: "ok", percent: 10 } };
  assert.equal(normalizeOpenCodeGoUsage(conflict), null);
  const agree = { usage: okEnv.usage, weekly: { status: "ok", percent: 40 } };
  assert.ok(normalizeOpenCodeGoUsage(agree));
  // Strict completeness/percent validation survives the envelope.
  assert.equal(normalizeOpenCodeGoUsage({ usage: { rolling: { status: "ok", percent: 30 } } }), null);
  assert.equal(normalizeOpenCodeGoUsage({ usage: { rolling: { status: "ok", percent: "x" }, weekly: { status: "ok", percent: 1 }, monthly: { status: "ok", percent: 1 } } }), null);
  // Default CLI handler path with the documented envelope.
  const viaFetch = await fetchOpenCodeGoQuotaEvidence({
    env: { OPENCODE_API_KEY: "key-a" },
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => documented }),
  });
  assert.equal(viaFetch.availability, "present");
  assert.equal(viaFetch.evidence["opencode-go"].exhausted, true);
});

test("resolve merge: keeper primary, go leg owns opencode-go, absent both is empty", async () => {
  const empty = await resolveQuotaRemainingEvidence({ env: {}, fetchImpl: async () => { throw new Error("no fetch"); } });
  assert.deepEqual(empty.evidence, {});
  assert.equal(empty.sources.keeper.availability, "absent");
  assert.equal(empty.sources["opencode-go-usage"].availability, "absent");
});

// --- registry integration: fit select --apply quota move ---

const FRESH_LISTING = { reusableForRouting: true, state: "fresh" };
const NOW = Date.parse("2026-12-10T00:00:00.000Z");
const row = (over = {}) => ({
  role: "developer",
  route: "cliproxyapi/go/deepseek-v4.1-flash",
  effort: "high",
  domain: "opencode-go",
  plan: "go",
  price: "$0.15/$0.60",
  tps: 100,
  coding: 50,
  tb4: "10%",
  floor: "n/a",
  flags: "",
  health: "ok",
  ...over,
});
const fallbackRow = row({ route: "openai-codex/gpt-x", domain: "openai-codex", plan: "plus" });
const liveQuota = { capturedAt: "2026-12-10", domains: {}, roles: [] };
const exhaustedGo = { "opencode-go": { remaining: 0, exhausted: true, acquiredInThisOperation: true, source: "opencode-go-usage" } };
const freshCodex = { "openai-codex": { remaining: 75, exhausted: false, acquiredInThisOperation: true, source: "keeper-quota-observation" } };

function fakeExec(rows) {
  return (file, args) => {
    const script = String(args[0]);
    const doc = script.endsWith("quota.mjs") ? liveQuota : { evidence: "fixture", capturedAt: "2026-12-10", rows };
    return { status: 0, stdout: JSON.stringify(doc) };
  };
}
const collector = () => {
  const out = []; const err = [];
  return { out, err, deps: { writeOut: (t) => out.push(t), writeErr: (t) => err.push(t) } };
};
const fitSelect = () => COMMANDS.find((c) => c.name === "fit select");

function moveDeps(dir, extra = {}) {
  return {
    execImpl: fakeExec([row(), fallbackRow]),
    pins: {},
    provenance: FRESH_LISTING,
    contextWindows: {},
    capabilitiesByRoute: {},
    getSnapshot: async () => ({ inventory: { modelsMetadata: {} } }),
    env: {},
    configHome: dir,
    cwd: dir,
    quotaDecisionRecordsPath: join(dir, "reports", "quota-move-decisions.jsonl"),
    now: NOW,
    ...extra,
  };
}

test("fit select without --apply: exhausted primary selects fallback, writes nothing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-move-"));
  try {
    const modelsPath = join(dir, "models.json");
    writeFileSync(modelsPath, `${JSON.stringify({ "gentle-ai-worker": { model: "cliproxyapi/go/deepseek-v4.1-flash" } }, null, 2)}\n`);
    const c = collector();
    const code = await runCommand({
      command: fitSelect(), args: ["--role", "developer"], json: true, apply: false,
      deps: { ...c.deps, ...moveDeps(dir, { quotaEvidenceByDomain: { ...exhaustedGo, ...freshCodex } }) },
    });
    assert.equal(code, 0);
    const parsed = JSON.parse(c.out.join(""));
    assert.equal(parsed.status, "selected");
    assert.equal(parsed.selected.route, "openai-codex/gpt-x");
    assert.equal(parsed.quotaMove, undefined);
    assert.match(readFileSync(modelsPath, "utf8"), /deepseek/);
    assert.equal(existsSync(join(dir, "reports", "quota-move-decisions.jsonl")), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("fit select --apply: quota-exhausted primary moves via agent-routing owner with dated record and backup", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-move-"));
  try {
    const modelsPath = join(dir, "models.json");
    writeFileSync(modelsPath, `${JSON.stringify({ "gentle-ai-worker": { model: "cliproxyapi/go/deepseek-v4.1-flash" }, untouched: { model: "keep/me" } }, null, 2)}\n`);
    const c = collector();
    const code = await runCommand({
      command: fitSelect(), args: ["--role", "developer"], json: true, apply: true,
      deps: { ...c.deps, ...moveDeps(dir, { quotaEvidenceByDomain: { ...exhaustedGo, ...freshCodex } }) },
    });
    assert.equal(code, 0);
    const parsed = JSON.parse(c.out.join(""));
    assert.equal(parsed.quotaMove.action, "move");
    assert.equal(parsed.quotaMove.from, "cliproxyapi/go/deepseek-v4.1-flash");
    assert.equal(parsed.quotaMove.to, "openai-codex/gpt-x");
    const saved = JSON.parse(readFileSync(modelsPath, "utf8"));
    assert.equal(saved["gentle-ai-worker"].model, "openai-codex/gpt-x");
    assert.equal(saved["gentle-ai-worker"].thinking, "high");
    assert.equal(saved.untouched.model, "keep/me");
    const records = readFileSync(join(dir, "reports", "quota-move-decisions.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(records.length, 1);
    assert.equal(records[0].action, "move");
    assert.equal(records[0].date, "2026-12-10");
    assert.equal(records[0].family, "opencode-go");
    assert.equal(records[0].why.quotaEvidence.remaining, 0);
    assert.equal(records[0].cooldown.maxMovesPerFamilyPerOperation, 1);
    assert.equal(records[0].cooldown.movesThisOperation, 1);
    assert.ok(records[0].gateResults.some((g) => g.gate === "quota-policy" && g.status === "pass"));
    assert.ok(existsSync(records[0].backup));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("fit select --apply: stale exhausted evidence never moves (unknown stays unknown)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-move-"));
  try {
    const modelsPath = join(dir, "models.json");
    const before = `${JSON.stringify({ "gentle-ai-worker": { model: "cliproxyapi/go/deepseek-v4.1-flash" } }, null, 2)}\n`;
    writeFileSync(modelsPath, before);
    const c = collector();
    const code = await runCommand({
      command: fitSelect(), args: ["--role", "developer"], json: true, apply: true,
      deps: { ...c.deps, ...moveDeps(dir, {
        quotaFreshThisOperation: false,
        quotaEvidenceByDomain: { "opencode-go": { remaining: 0, exhausted: true, reusableForRouting: false, source: "stale-fixture" }, ...freshCodex },
      }) },
    });
    // Selector still reports quota-exhausted (fail precedes freshness), but
    // the move gate requires fresh evidence, so nothing is written.
    assert.equal(code, 0);
    const parsed = JSON.parse(c.out.join(""));
    assert.match(parsed.quotaMove.reason, /not fresh/);
    assert.equal(readFileSync(modelsPath, "utf8"), before);
    assert.equal(existsSync(join(dir, "reports", "quota-move-decisions.jsonl")), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("fit select --apply without --role evaluates each family primary and moves only exhausted ones (#19 C10)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-move-"));
  try {
    const modelsPath = join(dir, "models.json");
    writeFileSync(modelsPath, `${JSON.stringify({ "gentle-ai-worker": { model: "cliproxyapi/go/deepseek-v4.1-flash" } }, null, 2)}\n`);
    const c = collector();
    const code = await runCommand({
      command: fitSelect(), args: [], json: true, apply: true,
      deps: { ...c.deps, ...moveDeps(dir, { quotaEvidenceByDomain: { ...exhaustedGo, ...freshCodex } }) },
    });
    assert.equal(code, 0);
    const parsed = JSON.parse(c.out.join(""));
    assert.equal(parsed.quotaMoves.length, 1);
    assert.equal(parsed.quotaMove.action, "move");
    assert.equal(parsed.quotaMoves[0].from, "cliproxyapi/go/deepseek-v4.1-flash");
    assert.equal(JSON.parse(readFileSync(modelsPath, "utf8"))["gentle-ai-worker"].model, "openai-codex/gpt-x");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("fit select --apply without --role moves each exhausted family primary in one operation (#19 C10)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-move-"));
  try {
    const modelsPath = join(dir, "models.json");
    writeFileSync(modelsPath, `${JSON.stringify({ "gentle-ai-worker": { model: "cliproxyapi/go/deepseek-v4.1-flash" }, "gentle-ai-explore": { model: "anthropic/claude-x" } }, null, 2)}\n`);
    const rows = [
      row(), fallbackRow,
      row({ role: "scout", route: "anthropic/claude-x", domain: "anthropic", plan: "max" }),
      row({ role: "scout", route: "openai-codex/gpt-x", domain: "openai-codex", plan: "plus" }),
    ];
    const c = collector();
    const code = await runCommand({
      command: fitSelect(), args: [], json: true, apply: true,
      deps: { ...c.deps, ...moveDeps(dir, { execImpl: fakeExec(rows), quotaEvidenceByDomain: { ...exhaustedGo, "anthropic": { remaining: 0, exhausted: true, acquiredInThisOperation: true, source: "keeper-quota-observation" }, ...freshCodex } }) },
    });
    assert.equal(code, 0);
    const parsed = JSON.parse(c.out.join(""));
    assert.deepEqual(parsed.quotaMoves.map((m) => [m.role, m.action]), [["developer", "move"], ["scout", "move"]]);
    const saved = JSON.parse(readFileSync(modelsPath, "utf8"));
    assert.equal(saved["gentle-ai-worker"].model, "openai-codex/gpt-x");
    assert.equal(saved["gentle-ai-explore"].model, "openai-codex/gpt-x");
    const records = readFileSync(join(dir, "reports", "quota-move-decisions.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(records.filter((r) => r.action === "move").length, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("fit select --apply: restored primary executes the return write-back (#19 C11)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-move-"));
  try {
    const modelsPath = join(dir, "models.json");
    writeFileSync(modelsPath, `${JSON.stringify({ "gentle-ai-worker": { model: "openai-codex/gpt-x" } }, null, 2)}\n`);
    const recordsPath = join(dir, "reports", "quota-move-decisions.jsonl");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(join(dir, "reports"), { recursive: true });
    writeFileSync(recordsPath, `${JSON.stringify({ recordedAt: "2026-12-09T00:00:00.000Z", date: "2026-12-09", action: "move", role: "developer", family: "opencode-go", from: "cliproxyapi/go/deepseek-v4.1-flash", to: "openai-codex/gpt-x" })}\n`);
    const restored = { "opencode-go": { remaining: 55, exhausted: false, acquiredInThisOperation: true, source: "opencode-go-usage", billingPool: "workspace:ws-test", billingPoolId: "workspace:ws-test", identityVerified: true }, ...freshCodex };
    const c = collector();
    const code = await runCommand({
      command: fitSelect(), args: ["--role", "developer"], json: true, apply: true,
      deps: { ...c.deps, ...moveDeps(dir, { quotaEvidenceByDomain: restored }) },
    });
    assert.equal(code, 0);
    const parsed = JSON.parse(c.out.join(""));
    assert.equal(parsed.quotaMove.action, "return");
    assert.equal(parsed.quotaMove.to, "cliproxyapi/go/deepseek-v4.1-flash");
    assert.equal(parsed.quotaMove.cooldown.lastMoveAt, "2026-12-09T00:00:00.000Z");
    const saved = JSON.parse(readFileSync(modelsPath, "utf8"))["gentle-ai-worker"];
    assert.equal(saved.model, "cliproxyapi/go/deepseek-v4.1-flash");
    assert.equal(saved.thinking, "high");
    const records = readFileSync(recordsPath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(records.at(-1).action, "return");
    assert.ok(existsSync(records.at(-1).backup));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("fit select --apply: restored primary without decision records never returns (#19 C11)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-move-"));
  try {
    const modelsPath = join(dir, "models.json");
    const before = `${JSON.stringify({ "gentle-ai-worker": { model: "openai-codex/gpt-x" } }, null, 2)}\n`;
    writeFileSync(modelsPath, before);
    const restored = { "opencode-go": { remaining: 55, exhausted: false, acquiredInThisOperation: true, source: "opencode-go-usage", billingPool: "workspace:ws-test", billingPoolId: "workspace:ws-test", identityVerified: true }, ...freshCodex };
    const c = collector();
    const code = await runCommand({
      command: fitSelect(), args: ["--role", "developer"], json: true, apply: true,
      deps: { ...c.deps, ...moveDeps(dir, { quotaEvidenceByDomain: restored }) },
    });
    assert.equal(code, 0);
    const parsed = JSON.parse(c.out.join(""));
    assert.equal(parsed.quotaMove.action, "none");
    assert.match(parsed.quotaMove.reason, /no prior move record/);
    assert.equal(readFileSync(modelsPath, "utf8"), before);
    assert.equal(existsSync(join(dir, "reports", "quota-move-decisions.jsonl")), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("fit select --apply: three recorded alternations block the return (hysteresis, #19 C11)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-move-"));
  try {
    const modelsPath = join(dir, "models.json");
    const before = `${JSON.stringify({ "gentle-ai-worker": { model: "openai-codex/gpt-x" } }, null, 2)}\n`;
    writeFileSync(modelsPath, before);
    const recordsPath = join(dir, "reports", "quota-move-decisions.jsonl");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(join(dir, "reports"), { recursive: true });
    const sw = (recordedAt, action, from, to) => JSON.stringify({ recordedAt, date: recordedAt.slice(0, 10), action, role: "developer", family: "opencode-go", from, to });
    writeFileSync(recordsPath, [
      sw("2026-12-07T00:00:00.000Z", "move", "cliproxyapi/go/deepseek-v4.1-flash", "openai-codex/gpt-x"),
      sw("2026-12-08T00:00:00.000Z", "return", "openai-codex/gpt-x", "cliproxyapi/go/deepseek-v4.1-flash"),
      sw("2026-12-09T00:00:00.000Z", "move", "cliproxyapi/go/deepseek-v4.1-flash", "openai-codex/gpt-x"),
    ].join("\n") + "\n");
    const restored = { "opencode-go": { remaining: 55, exhausted: false, acquiredInThisOperation: true, source: "opencode-go-usage", billingPool: "workspace:ws-test", billingPoolId: "workspace:ws-test", identityVerified: true }, ...freshCodex };
    const c = collector();
    const code = await runCommand({
      command: fitSelect(), args: ["--role", "developer"], json: true, apply: true,
      deps: { ...c.deps, ...moveDeps(dir, { quotaEvidenceByDomain: restored }) },
    });
    assert.equal(code, 0);
    const parsed = JSON.parse(c.out.join(""));
    assert.equal(parsed.quotaMove.action, "none");
    assert.match(parsed.quotaMove.reason, /alternations/);
    assert.equal(readFileSync(modelsPath, "utf8"), before);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("fit select: health snapshot ctx evidence feeds gate 8, dead family fails (#19 C8)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-move-"));
  try {
    const c = collector();
    const code = await runCommand({
      command: fitSelect(), args: ["--role", "developer"], json: true,
      deps: { ...c.deps, ...moveDeps(dir, {
        quotaEvidenceByDomain: { "opencode-go": { remaining: 55, acquiredInThisOperation: true }, ...freshCodex },
        healthProbeSnapshot: { families: { "opencode-go": { state: "dead" }, "openai-codex": { state: "healthy" } }, routes: [] },
      }) },
    });
    assert.equal(code, 0);
    const parsed = JSON.parse(c.out.join(""));
    const primary = parsed.candidates.find((x) => x.route === "cliproxyapi/go/deepseek-v4.1-flash");
    assert.equal(primary.gates.find((g) => g.gate === "runtime-health").status, "fail");
    assert.equal(parsed.selected.route, "openai-codex/gpt-x");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("fit select: fresh artifact verdict feeds gate 8; stale artifact snapshot stays unknown (#19 C8)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-health-fresh-"));
  try {
    const snapshotPath = join(dir, "health-snapshot.json");
    const now = Date.parse("2026-12-10T00:10:00.000Z");
    const evidence = { "opencode-go": { remaining: 55, acquiredInThisOperation: true }, ...freshCodex };
    // Fresh artifact shape {families:{verdict}} within the 15-min TTL: dead fails.
    writeFileSync(snapshotPath, JSON.stringify({ schemaVersion: 1, generatedAt: "2026-12-10T00:00:00.000Z", families: { "opencode-go": { verdict: "dead" }, "openai-codex": { verdict: "alive" } }, routes: [{ route: "openai-codex/gpt-x", verdict: "alive" }] }));
    let c = collector();
    let code = await runCommand({
      command: fitSelect(), args: ["--role", "developer"], json: true,
      deps: { ...c.deps, ...moveDeps(dir, { quotaEvidenceByDomain: evidence, healthProbeSnapshotPath: snapshotPath, now }) },
    });
    assert.equal(code, 0);
    let parsed = JSON.parse(c.out.join(""));
    assert.equal(parsed.candidates.find((x) => x.route === "cliproxyapi/go/deepseek-v4.1-flash").gates.find((g) => g.gate === "runtime-health").status, "fail");
    assert.equal(parsed.candidates.find((x) => x.route === "openai-codex/gpt-x").gates.find((g) => g.gate === "runtime-health").status, "pass");
    // Stale artifact (generatedAt 1h before now, TTL 15min): ctx evidence
    // dropped, so the dead verdicts do NOT fail the gate (rows fall back to
    // their own health=ok marker and pass; never fail on stale evidence).
    writeFileSync(snapshotPath, JSON.stringify({ schemaVersion: 1, generatedAt: "2026-12-09T23:10:00.000Z", families: { "opencode-go": { verdict: "dead" }, "openai-codex": { verdict: "dead" } } }));
    c = collector();
    code = await runCommand({
      command: fitSelect(), args: ["--role", "developer"], json: true,
      deps: { ...c.deps, ...moveDeps(dir, { quotaEvidenceByDomain: evidence, healthProbeSnapshotPath: snapshotPath, now }) },
    });
    assert.equal(code, 0);
    parsed = JSON.parse(c.out.join(""));
    assert.equal(parsed.candidates.find((x) => x.route === "cliproxyapi/go/deepseek-v4.1-flash").gates.find((g) => g.gate === "runtime-health").status, "pass");
    assert.equal(parsed.candidates.find((x) => x.route === "openai-codex/gpt-x").gates.find((g) => g.gate === "runtime-health").status, "pass");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("fit select: health-probe artifact round-trip feeds gate 8 per-route alive (#19 C8)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-health-roundtrip-"));
  try {
    const snapshotPath = join(dir, "health-snapshot.json");
    const now = Date.parse("2026-12-10T00:10:00.000Z");
    const evidence = { "opencode-go": { remaining: 55, acquiredInThisOperation: true }, ...freshCodex };
    const assistantEvent = (text, model) => JSON.stringify({ type: "message_end", message: { role: "assistant", content: [{ type: "text", text }], model, thinkingLevel: "high", stopReason: "stop", usage: { totalTokens: 1 } } });
    const routes = [
      { route: "cliproxyapi/go/deepseek-v4.1-flash:high", id: "cliproxyapi/go/deepseek-v4.1-flash", model: "go/deepseek-v4.1-flash", effort: "high", family: "opencode-go" },
      { route: "openai-codex/gpt-x:high", id: "openai-codex/gpt-x", model: "gpt-x", effort: "high", family: "openai-codex" },
    ];
    const runner = ({ route }) => route.family === "openai-codex"
      ? { exitCode: 0, stdout: assistantEvent("PING-123", "gpt-x"), stderr: "" }
      : { exitCode: 1, stdout: "", stderr: "429 quota exceeded" };
    const gateOf = (parsed, route) => parsed.candidates.find((x) => x.route === route).gates.find((g) => g.gate === "runtime-health");
    // Fresh producer artifact: probed gpt-x alive via its route/id entry
    // (family alive alone never feeds byRoute), opencode-go family dead fails.
    writeHealthArtifact(buildHealthSnapshot({ routes, runner, nonce: "PING-123", now: "2026-12-10T00:00:00.000Z" }), snapshotPath);
    let c = collector();
    let code = await runCommand({
      command: fitSelect(), args: ["--role", "developer"], json: true,
      deps: { ...c.deps, ...moveDeps(dir, { quotaEvidenceByDomain: evidence, healthProbeSnapshotPath: snapshotPath, now }) },
    });
    assert.equal(code, 0);
    let parsed = JSON.parse(c.out.join(""));
    assert.equal(gateOf(parsed, "cliproxyapi/go/deepseek-v4.1-flash").status, "fail");
    assert.equal(gateOf(parsed, "openai-codex/gpt-x").status, "pass");
    assert.match(gateOf(parsed, "openai-codex/gpt-x").evidence, /ctx evidence: alive/);
    // Stale artifact: no ctx evidence at all (row health=ok fallback only).
    writeHealthArtifact(buildHealthSnapshot({ routes, runner, nonce: "PING-123", now: "2026-12-09T23:10:00.000Z" }), snapshotPath);
    c = collector();
    code = await runCommand({
      command: fitSelect(), args: ["--role", "developer"], json: true,
      deps: { ...c.deps, ...moveDeps(dir, { quotaEvidenceByDomain: evidence, healthProbeSnapshotPath: snapshotPath, now }) },
    });
    assert.equal(code, 0);
    parsed = JSON.parse(c.out.join(""));
    assert.equal(gateOf(parsed, "cliproxyapi/go/deepseek-v4.1-flash").status, "pass");
    assert.doesNotMatch(gateOf(parsed, "openai-codex/gpt-x").evidence, /ctx evidence/);
    assert.doesNotMatch(gateOf(parsed, "cliproxyapi/go/deepseek-v4.1-flash").evidence, /ctx evidence/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("fit select --apply: return targets the last move record's from-route even when saved routing pins the replacement (#19 C11)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-move-"));
  try {
    const modelsPath = join(dir, "models.json");
    writeFileSync(modelsPath, `${JSON.stringify({ "gentle-ai-worker": { model: "openai-codex/gpt-x" } }, null, 2)}\n`);
    const recordsPath = join(dir, "reports", "quota-move-decisions.jsonl");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(join(dir, "reports"), { recursive: true });
    writeFileSync(recordsPath, `${JSON.stringify({ recordedAt: "2026-12-09T00:00:00.000Z", date: "2026-12-09", action: "move", role: "developer", family: "opencode-go", from: "cliproxyapi/go/deepseek-v4.1-flash", to: "openai-codex/gpt-x" })}\n`);
    const restored = { "opencode-go": { remaining: 55, exhausted: false, acquiredInThisOperation: true, source: "opencode-go-usage", billingPool: "workspace:ws-test", billingPoolId: "workspace:ws-test", identityVerified: true }, ...freshCodex };
    const c = collector();
    const code = await runCommand({
      command: fitSelect(), args: ["--role", "developer"], json: true, apply: true,
      // Post-move state: deriveFitPins would read saved models.json and pin the replacement.
      deps: { ...c.deps, ...moveDeps(dir, { pins: { developer: "openai-codex/gpt-x" }, quotaEvidenceByDomain: restored }) },
    });
    assert.equal(code, 0);
    const parsed = JSON.parse(c.out.join(""));
    assert.equal(parsed.quotaMove.action, "return");
    assert.equal(parsed.quotaMove.from, "openai-codex/gpt-x");
    assert.equal(parsed.quotaMove.to, "cliproxyapi/go/deepseek-v4.1-flash");
    assert.equal(JSON.parse(readFileSync(modelsPath, "utf8"))["gentle-ai-worker"].model, "cliproxyapi/go/deepseek-v4.1-flash");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("fit select --apply: recovery is blocked when the former primary fails another gate (#19 C11 all-gates)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-move-"));
  try {
    const modelsPath = join(dir, "models.json");
    writeFileSync(modelsPath, `${JSON.stringify({ "gentle-ai-worker": { model: "openai-codex/gpt-x" } }, null, 2)}\n`);
    const recordsPath = join(dir, "reports", "quota-move-decisions.jsonl");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(join(dir, "reports"), { recursive: true });
    writeFileSync(recordsPath, `${JSON.stringify({ recordedAt: "2026-12-09T00:00:00.000Z", date: "2026-12-09", action: "move", role: "developer", family: "opencode-go", from: "cliproxyapi/go/deepseek-v4.1-flash", to: "openai-codex/gpt-x" })}\n`);
    const restored = { "opencode-go": { remaining: 55, exhausted: false, acquiredInThisOperation: true, source: "opencode-go-usage", billingPool: "workspace:ws-test", billingPoolId: "workspace:ws-test", identityVerified: true }, ...freshCodex };
    const c = collector();
    const code = await runCommand({
      command: fitSelect(), args: ["--role", "developer"], json: true, apply: true,
      deps: { ...c.deps, ...moveDeps(dir, { pins: { developer: "openai-codex/gpt-x" }, quotaEvidenceByDomain: restored, healthProbeSnapshot: { families: { "opencode-go": { state: "dead" } }, routes: [] } }) },
    });
    assert.equal(code, 0);
    const parsed = JSON.parse(c.out.join(""));
    assert.equal(parsed.quotaMove.action, "none");
    assert.match(parsed.quotaMove.reason, /all eligibility gates/);
    assert.equal(JSON.parse(readFileSync(modelsPath, "utf8"))["gentle-ai-worker"].model, "openai-codex/gpt-x");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("fit select --apply: decision-record append failure rolls the routing change back (#19 C9 transaction)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-move-"));
  try {
    const modelsPath = join(dir, "models.json");
    const before = `${JSON.stringify({ "gentle-ai-worker": { model: "cliproxyapi/go/deepseek-v4.1-flash" } }, null, 2)}\n`;
    writeFileSync(modelsPath, before);
    // Records parent path is a regular file: the append must fail after the
    // atomic publish, and the move must be rolled back from the backup.
    writeFileSync(join(dir, "reports"), "not a directory\n");
    const c = collector();
    const code = await runCommand({
      command: fitSelect(), args: ["--role", "developer"], json: true, apply: true,
      deps: { ...c.deps, ...moveDeps(dir, { quotaEvidenceByDomain: { ...exhaustedGo, ...freshCodex } }) },
    });
    assert.equal(code, 1);
    const parsed = JSON.parse(c.out.join(""));
    assert.equal(parsed.quotaMove.action, "blocked");
    assert.match(parsed.quotaMove.reason, /rolled back/);
    assert.equal(readFileSync(modelsPath, "utf8"), before);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("fit select --apply without --role: two roles on one exhausted family both move (#19 C10)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-move-"));
  try {
    const modelsPath = join(dir, "models.json");
    writeFileSync(modelsPath, `${JSON.stringify({ "gentle-ai-worker": { model: "cliproxyapi/go/deepseek-v4.1-flash" }, "gentle-ai-explore": { model: "cliproxyapi/go/other" } }, null, 2)}\n`);
    const rows = [
      row(), fallbackRow,
      row({ role: "scout", route: "cliproxyapi/go/other" }),
      row({ role: "scout", route: "openai-codex/gpt-x", domain: "openai-codex", plan: "plus" }),
    ];
    const c = collector();
    const code = await runCommand({
      command: fitSelect(), args: [], json: true, apply: true,
      deps: { ...c.deps, ...moveDeps(dir, { execImpl: fakeExec(rows), quotaEvidenceByDomain: { ...exhaustedGo, ...freshCodex } }) },
    });
    assert.equal(code, 0);
    const parsed = JSON.parse(c.out.join(""));
    assert.deepEqual(parsed.quotaMoves.map((m) => [m.role, m.action]), [["developer", "move"], ["scout", "move"]]);
    const saved = JSON.parse(readFileSync(modelsPath, "utf8"));
    assert.equal(saved["gentle-ai-worker"].model, "openai-codex/gpt-x");
    assert.equal(saved["gentle-ai-explore"].model, "openai-codex/gpt-x");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("fit select --apply: exhausted evidence without entry-level freshness markers never moves (#19 C12)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-move-"));
  try {
    const modelsPath = join(dir, "models.json");
    const before = `${JSON.stringify({ "gentle-ai-worker": { model: "cliproxyapi/go/deepseek-v4.1-flash" } }, null, 2)}\n`;
    writeFileSync(modelsPath, before);
    const c = collector();
    const code = await runCommand({
      command: fitSelect(), args: ["--role", "developer"], json: true, apply: true,
      deps: { ...c.deps, ...moveDeps(dir, { quotaEvidenceByDomain: { "opencode-go": { remaining: 0, exhausted: true, capturedAt: "2026-11-22", source: "old-capture" }, ...freshCodex } }) },
    });
    assert.equal(code, 0);
    const parsed = JSON.parse(c.out.join(""));
    assert.match(parsed.quotaMove.reason, /not fresh/);
    assert.equal(readFileSync(modelsPath, "utf8"), before);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("fit select --apply: malformed models.json blocks the move and is never overwritten", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-move-"));
  try {
    const modelsPath = join(dir, "models.json");
    writeFileSync(modelsPath, "{not json\n");
    const c = collector();
    const code = await runCommand({
      command: fitSelect(), args: ["--role", "developer"], json: true, apply: true,
      deps: { ...c.deps, ...moveDeps(dir, { quotaEvidenceByDomain: { ...exhaustedGo, ...freshCodex } }) },
    });
    assert.equal(code, 1);
    const parsed = JSON.parse(c.out.join(""));
    assert.equal(parsed.quotaMove.action, "blocked");
    assert.match(parsed.quotaMove.reason, /not valid JSON/);
    assert.equal(readFileSync(modelsPath, "utf8"), "{not json\n");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("fit select wires the remaining adapter: fake go fetch feeds quota gate, absent env stays unknown", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-move-"));
  try {
    const fakeFetch = async () => ({
      ok: true, status: 200,
      json: async () => ({ rolling: { percent: 10, status: "active" }, weekly: { percent: 20, status: "active" }, monthly: { percent: 5, status: "active" } }),
    });
    const c1 = collector();
    const code1 = await runCommand({
      command: fitSelect(), args: ["--role", "developer"], json: true,
      deps: { ...c1.deps, ...moveDeps(dir), env: { OPENCODE_API_KEY: "test-key" }, fetchImpl: fakeFetch, quotaEvidenceByDomain: undefined },
    });
    assert.equal(code1, 0);
    const p1 = JSON.parse(c1.out.join(""));
    assert.equal(p1.quotaEvidenceByDomain["opencode-go"].remaining, 80);
    assert.equal(p1.quotaEvidenceByDomain["opencode-go"].billingPoolId, null);
    assert.equal(p1.candidates[0].gates.find((g) => g.gate === "quota-policy").status, "unknown");
    const c2 = collector();
    const code2 = await runCommand({
      command: fitSelect(), args: ["--role", "developer"], json: true,
      deps: { ...c2.deps, ...moveDeps(dir), env: {}, fetchImpl: async () => { throw new Error("must not fetch"); } },
    });
    assert.equal(code2, 0);
    const p2 = JSON.parse(c2.out.join(""));
    assert.equal(p2.quotaRemainingSources["opencode-go-usage"].availability, "absent");
    assert.equal(p2.candidates[0].gates.find((g) => g.gate === "quota-policy").status, "unknown");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("#244-4 fit select handler: deps-injected unmarked evidence defaults quotaFreshThisOperation false", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-244-4-"));
  try {
    const run = async (deps) => {
      const c = collector();
      const code = await runCommand({ command: fitSelect(), args: ["--role", "developer"], json: true, deps: { ...c.deps, ...moveDeps(dir, { quotaEvidenceByDomain: { "opencode-go": { remaining: 40, billingPool: "pool-a", billingPoolId: "pool-a", identityVerified: true } }, ...deps }) } });
      assert.equal(code, 0);
      return JSON.parse(c.out.join("")).candidates[0].gates.find((g) => g.gate === "quota-policy").status;
    };
    assert.equal(await run({}), "unknown", "unmarked injected evidence is not same-operation fresh by default");
    assert.equal(await run({ quotaFreshThisOperation: true }), "pass", "explicit flag still honored");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("#244-3 fit select forwards deps.quotaByBillingPool independently of injected domain evidence", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-244-3-"));
  try {
    const c = collector();
    const poolEntry = { remaining: 40, domain: "opencode-go", acquiredInThisOperation: true };
    const code = await runCommand({
      command: fitSelect(), args: ["--role", "developer"], json: true,
      deps: {
        ...c.deps, ...moveDeps(dir, {
          execImpl: fakeExec([row({ billingPool: "pool-a" })]),
          quotaEvidenceByDomain: { "opencode-go": { remaining: 40, acquiredInThisOperation: true } },
          quotaByBillingPool: { "pool-b": poolEntry },
        }),
      },
    });
    assert.equal(code, 0);
    const parsed = JSON.parse(c.out.join(""));
    assert.deepEqual(parsed.quotaByBillingPool, { "pool-b": poolEntry }, "injected pool map surfaced, not dropped");
    assert.equal(parsed.candidates[0].gates.find((g) => g.gate === "quota-policy").status, "unknown", "pool mismatch verdict used, not domain pass");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("#244-1 default fit select wiring persists snapshot through runCommand (fake fetch, no injected resolver)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-244snap-"));
  try {
    resetQuotaEvidenceCacheForTests();
    const snap = join(dir, "quota-snapshot.json");
    let fetches = 0;
    const fakeFetch = async () => {
      fetches += 1;
      return {
        ok: true, status: 200,
        json: async () => ({ rolling: { percent: 10, status: "active" }, weekly: { percent: 20, status: "active" }, monthly: { percent: 5, status: "active" } }),
      };
    };
    const depsFor = () => ({
      ...moveDeps(dir),
      env: { OPENCODE_API_KEY: "test-key-244-1", XDG_CACHE_HOME: dir },
      fetchImpl: fakeFetch,
      snapshotPath: snap,
      quotaEvidenceByDomain: undefined,
    });
    const c1 = collector();
    const code1 = await runCommand({ command: fitSelect(), args: ["--role", "developer"], json: true, deps: { ...c1.deps, ...depsFor() } });
    assert.equal(code1, 0);
    const p1 = JSON.parse(c1.out.join(""));
    assert.equal(p1.quotaEvidenceByDomain["opencode-go"].remaining, 80);
    assert.equal(p1.persisted, true, `default wiring must persist: persisted=${p1.persisted} err=${p1.persistError}`);
    assert.equal(existsSync(snap), true, "snapshot file written by the default CLI path");
    assert.equal(fetches, 1);
    // Second call reads the persisted/cached evidence without refetching.
    const c2 = collector();
    const code2 = await runCommand({ command: fitSelect(), args: ["--role", "developer"], json: true, deps: { ...c2.deps, ...depsFor() } });
    assert.equal(code2, 0);
    const p2 = JSON.parse(c2.out.join(""));
    assert.equal(fetches, 1, "second call served from snapshot, no refetch");
    assert.equal(p2.quotaEvidenceByDomain["opencode-go"].remaining, 80);
  } finally { resetQuotaEvidenceCacheForTests(); rmSync(dir, { recursive: true, force: true }); }
});
