// Remaining-quota evidence adapters (#19): Keeper quota observation as the
// primary source, OpenCode Go /v1/usage for the opencode-go domain.
//
// Source shapes are verified from the pinned Keeper fork source
// (references/research/2026-12-08-cpa-usage-keeper-surfaces.md, fork
// cpa-usage-keeper@65449637):
//   POST /api/v1/quota/refresh {auth_indexes:[...]} -> {tasks:[{authIndex}], ...}
//   GET  /api/v1/quota/refresh/:auth_index -> RefreshTaskResponse
//     {authIndex, status:"queued|running|completed|failed", refreshed_at,
//      quota:{quota:[QuotaRow], subscription:{provider}}, observation:
//      SubscriptionObservation{provider, auth_index, observed_at, freshness,
//      status, windows:[QuotaWindowItem{key, used, remaining, limit, percent,
//      reset_at}]}}
//   QuotaRow carries {remaining, remainingFraction, usedPercent, allowed,
//   limitReached}; window percent fields are used-percent, so remaining on
//   the percent scale is 100 - usedPercent (arithmetic on emitted fields,
//   never a new measurement).
// OpenCode Go shape is the official usage contract recorded in
// references/research/2026-12-08-quota-window-semantics.md:
//   GET https://opencode.ai/inference/go/v1/usage ->
//   {rolling|weekly|monthly: {status, percent, resetsAt}} (percent used).
//
// Rules (no invented numbers): an absent env pair yields availability
// "absent" and NO evidence, so the selector quota gate stays unknown. A
// domain emits remaining>0 only when every emitted window carries a usable
// remaining value and none is exhausted; a partial window set emits nothing.
// Exhaustion is explicit only: remaining===0, limitReached/allowed===false,
// or a used-percent at 100. Fetchers never throw, are bounded by timeoutMs,
// and report HTTP status only (never headers or bodies).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { KEEPER_ENV } from "./telemetry-sources.mjs";
import { cacheDir } from "./state-paths.mjs";
import { withFileLock } from "./runtime-refresh.mjs";

export const KEEPER_QUOTA_INDEXES_ENV = "CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES";
export const KEEPER_EMBED_SESSION_ENV = "CPA_USAGE_KEEPER_EMBED_SESSION";
export const KEEPER_PASSWORD_ENV = "CPA_USAGE_KEEPER_PASSWORD";
export const OPENCODE_GO_KEY_ENV = "OPENCODE_API_KEY";
export const OPENCODE_GO_USAGE_URL = "https://opencode.ai/inference/go/v1/usage";

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v) => (typeof v === "string" && v ? v : null);

const PROVIDER_DOMAIN = {
  codex: "openai-codex",
  openai: "openai-codex",
  "openai-codex": "openai-codex",
  claude: "anthropic",
  anthropic: "anthropic",
  antigravity: "google-antigravity",
  "google-antigravity": "google-antigravity",
  gemini: "google-antigravity",
  google: "google-antigravity",
  "opencode-go": "opencode-go",
  opencode: "opencode-go",
};
export function domainForProvider(provider) {
  return PROVIDER_DOMAIN[String(provider ?? "").trim().toLowerCase()] ?? null;
}

function windowRemaining(w) {
  const remaining = num(w?.remaining);
  if (remaining !== null) return remaining;
  const fraction = num(w?.remainingFraction);
  if (fraction !== null) return fraction * 100;
  const percent = num(w?.percent);
  if (percent !== null) return 100 - percent;
  const usedPercent = num(w?.usedPercent);
  if (usedPercent !== null) return 100 - usedPercent;
  return null;
}
function windowExhausted(w) {
  // Conservative OR across every exhaustion signal: contradictory fields
  // (e.g. remaining>0 but percent=100) resolve to exhausted, never eligible.
  if (w?.limitReached === true || w?.allowed === false) return true;
  const remaining = num(w?.remaining);
  if (remaining !== null && remaining === 0) return true;
  const percent = num(w?.percent);
  if (percent !== null && percent >= 100) return true;
  const usedPercent = num(w?.usedPercent);
  if (usedPercent !== null && usedPercent >= 100) return true;
  const fraction = num(w?.remainingFraction);
  return fraction !== null && fraction <= 0;
}
// One normalized window (wave-3 B fix + GGA review): native unit is
// preserved, never collapsed across units. Percent-scale remaining is
// derived ONLY from percent fields (percent/usedPercent/remainingFraction);
// an explicit `remaining` with a `limit` is amount-scale and stays in
// `remaining`, never promoted into `remainingPercent`.
function windowPercentRemaining(w) {
  const fraction = num(w?.remainingFraction);
  if (fraction !== null) return fraction * 100;
  const percent = num(w?.percent);
  if (percent !== null) return 100 - percent;
  const usedPercent = num(w?.usedPercent);
  if (usedPercent !== null) return 100 - usedPercent;
  return null;
}
function normalizeWindow(w, i, provenance) {
  const rem = windowRemaining(w);
  const pct = windowPercentRemaining(w);
  const limit = num(w?.limit);
  const hasPercentField = pct !== null;
  const unit = hasPercentField ? "percent" : "amount";
  const remainingPercent = pct !== null && pct >= 0 && pct <= 100 ? pct : null;
  return {
    key: str(w?.key) ?? `window-${i}`,
    unit,
    limit,
    remaining: rem,
    remainingPercent,
    resetAt: str(w?.reset_at ?? w?.resetAt ?? w?.resetsAt ?? w?.resets_at),
    exhausted: windowExhausted(w),
    provenance,
  };
}
function overallRemainingPercent(windows, exhausted) {
  if (exhausted) return 0;
  if (!windows.length || windows.some((w) => w.remainingPercent === null)) return null;
  return Math.min(...windows.map((w) => w.remainingPercent));
}

// Normalize one completed Keeper refresh task (or cached quota item, same
// fields) into {domain, entry} for quotaEvidenceByDomain, or null when the
// task carries no complete, usable window set. Pure: no I/O.
// Wave-3: entry preserves per-window unit/limit/reset/observed provenance;
// `remaining` is the percent-scale minimum ONLY when every window is
// percent-scale (else null — an amount is never Math.min-ed against a
// percent). `billingPool` groups credentials sharing one subscription so
// aggregation never double-counts them (authIndex is the credential key;
// a missing pool falls back to the credential id).
export function normalizeKeeperQuotaTask(task, { acquiredInThisOperation = false, now = undefined, maxObservationAgeMs = undefined } = {}) {
  if (!task || typeof task !== "object") return null;
  if (task.status != null && task.status !== "completed") return null;
  const observation = task.observation ?? null;
  if (observation?.status != null && observation.status === "failed") return null;
  const provider = str(observation?.provider) ?? str(task.quota?.subscription?.provider) ?? str(task.provider);
  const domain = domainForProvider(provider);
  if (!domain) return null;
  // Live Keeper shape (verified 2026-12-12): observation windows may carry
  // identity/reset only (key/label/unit/reset_at) while the remaining
  // values live in task.quota.quota rows under the SAME key. Concatenating
  // both sets made every such credential fail the strict incomplete-set
  // rule below. Merge by key: a quota row fills an observation window that
  // has no remaining fields; windows still lacking remaining after the
  // merge keep the strict rejection (never fabricated, never unlimited).
  const obsWindows = Array.isArray(observation?.windows) ? observation.windows : [];
  const quotaRows = Array.isArray(task.quota?.quota) ? task.quota.quota : [];
  const mergedWindows = obsWindows.map((w) => {
    const k = str(w?.key);
    const row = k ? quotaRows.find((r) => str(r?.key) === k) : undefined;
    // Fill from the quota row when the observation window lacks remaining,
    // and ALWAYS when the row carries exhaustion evidence: a row reporting
    // limitReached must never be discarded behind a stale obs remaining.
    return row && ((windowRemaining(w) === null && windowPercentRemaining(w) === null) || windowExhausted(row)) ? { ...w, ...row } : w;
  });
  const extraRows = quotaRows.filter((r) => { const k = str(r?.key); return !k || !obsWindows.some((o) => str(o?.key) === k); });
  const windows = [...mergedWindows, ...extraRows];
  if (!windows.length) return null;
  const observedAt = str(observation?.observed_at ?? observation?.observedAt);
  const normWindows = windows.map((w, i) => normalizeWindow(w, i, "keeper"));
  const values = normWindows.map((w) => w.remaining);
  const exhausted = normWindows.some((w) => w.exhausted);
  if (!exhausted && values.some((v) => v === null)) return null;
  const authIndex = str(task.authIndex ?? task.auth_index) ?? str(observation?.auth_index);
  const billingPool = str(task.billingPool ?? task.billing_pool ?? observation?.billing_pool ?? observation?.subscription_id ?? task.quota?.subscription?.id) ?? authIndex;
  const remainingPercent = overallRemainingPercent(normWindows, exhausted);
  for (const w of normWindows) w.observedAt = observedAt;
  const entry = {
    source: "keeper-quota-observation",
    provider,
    authIndex,
    billingPool,
    acquiredAt: str(task.refreshed_at ?? task.refreshedAt) ?? observedAt,
    observedAt,
    acquiredInThisOperation: acquiredInThisOperation === true,
    remaining: remainingPercent,
    exhausted,
    unit: remainingPercent !== null ? "percent" : "mixed-or-amount",
    windows: normWindows,
  };
  if (observation?.freshness != null && observation.freshness !== "fresh") entry.reusableForRouting = false;
  if (maxObservationAgeMs != null && observedAt && now != null) {
    const age = Date.parse(observedAt) - 0; const nowMs = typeof now === "number" ? now : Date.parse(now);
    if (Number.isFinite(nowMs) && Number.isFinite(age) && nowMs - age > maxObservationAgeMs) entry.reusableForRouting = false;
  }
  return { domain, entry };
}

// Normalize an OpenCode Go /v1/usage payload into an opencode-go quota entry.
// Wave-3 strict policy: the published contract carries rolling+weekly+
// monthly windows; an incomplete set is rejected (never treated as
// unlimited) unless a window is explicitly exhausted. Missing/!percent
// values are malformed under strict policy. resetsAt is preserved.
export const OPENCODE_GO_WINDOW_KEYS = ["rolling", "weekly", "monthly"];
// #252 identity model (corrected): a key fingerprint identifies a
// CREDENTIAL, never an independent billing pool. Official docs: Go and
// Go Plus cover the subscriber and the workspace's API keys (one shared
// allowance across all workspace keys); Go Teams gives each MEMBER a
// separate allowance; service accounts are not covered by Go Teams.
// GET /console/api/v2/me (any valid key) reports workspace id plus the
// credential kind and the member/service account it acts as. The billing
// pool is therefore resolved from workspace (+ member for Teams) when
// that identity evidence is supplied, and stays UNKNOWN (null) otherwise:
// several keys can share one workspace allowance, and credential rotation
// must not manufacture quota capacity.
export function openCodeGoCredentialId(key) {
  const k = str(key);
  return k ? createHash("sha256").update(k).digest("hex").slice(0, 8) : null;
}
// Legacy per-credential fingerprint id, kept for direct callers/tests.
// It is a credential placeholder, NOT an authoritative billing pool.
export function openCodeGoPoolId(key) {
  const fp = openCodeGoCredentialId(key);
  return fp ? `opencode-go:${fp}` : "opencode-go";
}
const GO_CREDENTIAL_KINDS = new Set(["service_key", "personal_key", "session"]);
function goIdentity({ credentialId = null, apiKey = null, workspaceId = null, principalId = null, credentialKind = null, entitlement = null, billingPool = null } = {}) {
  const valid = (v) => (typeof v === "string" && v ? v : null);
  const credId = valid(credentialId) ?? openCodeGoCredentialId(apiKey);
  const wsId = valid(workspaceId);
  const princId = valid(principalId);
  const kind = GO_CREDENTIAL_KINDS.has(credentialKind) ? credentialKind : null;
  const ent = valid(entitlement);
  const memberScoped = Boolean(wsId && princId && ent === "go-teams" && kind !== "service_key");
  const billingPoolId = wsId ? (memberScoped ? `workspace:${wsId}:member:${princId}` : `workspace:${wsId}`) : null;
  return {
    credentialId: credId,
    workspaceId: wsId,
    principalId: princId,
    credentialKind: kind,
    entitlement: ent,
    billingPoolId,
    identityVerified: Boolean(wsId),
    identityProvenance: wsId ? "console-me" : credId ? "credential-fingerprint" : "unknown",
    billingPool: billingPoolId ?? valid(billingPool) ?? (credId ? `opencode-go:unresolved:${credId}` : "opencode-go"),
  };
}

export function normalizeOpenCodeGoUsage(payload, { acquiredInThisOperation = false, observedAt = null, billingPool = null, credentialId = null, apiKey = null, workspaceId = null, principalId = null, credentialKind = null, entitlement = null } = {}) {
  if (!payload || typeof payload !== "object") return null;
  // Documented envelope: { usage: { rolling, weekly, monthly } }. The
  // historical flat top-level shape is retained only when unambiguous:
  // if both shapes carry a window they must agree (percent + status),
  // otherwise the payload is contradictory and rejected, never guessed.
  const wrapped = payload.usage && typeof payload.usage === "object" && !Array.isArray(payload.usage) ? payload.usage : null;
  const flatPresent = OPENCODE_GO_WINDOW_KEYS.filter((k) => payload[k] && typeof payload[k] === "object");
  const wrappedPresent = wrapped ? OPENCODE_GO_WINDOW_KEYS.filter((k) => wrapped[k] && typeof wrapped[k] === "object") : [];
  if (flatPresent.length && wrappedPresent.length) {
    for (const k of wrappedPresent) {
      if (!flatPresent.includes(k)) continue;
      if (num(payload[k].percent) !== num(wrapped[k].percent) || String(payload[k].status ?? "") !== String(wrapped[k].status ?? "")) return null;
    }
  }
  const src = wrappedPresent.length ? wrapped : payload;
  const present = OPENCODE_GO_WINDOW_KEYS.filter((k) => src[k] && typeof src[k] === "object");
  if (!present.length) return null;
  const windows = present.map((k) => ({ key: k, ...src[k] }));
  // Explicit exhaustion statuses only: a bare /limit/ also matches
  // "unlimited", which is the opposite of exhausted.
  const isExhausted = (w) => /(exhaust|exceed|blocked|limit[_\s-]?reach|rate[_\s-]?limit|over[_\s-]?limit)/i.test(String(w.status ?? "")) || (num(w.percent) !== null && num(w.percent) >= 100);
  const exhausted = windows.some(isExhausted);
  if (!exhausted && present.length < OPENCODE_GO_WINDOW_KEYS.length) return null;
  const percents = windows.map((w) => num(w.percent));
  if (!exhausted && percents.some((p) => p === null || p < 0 || p > 100)) return null;
  const normWindows = windows.map((w) => {
    const p = num(w.percent);
    const remPct = p === null ? null : Math.min(100, Math.max(0, 100 - p));
    return { key: w.key, unit: "percent", limit: 100, remaining: remPct, remainingPercent: remPct, resetAt: str(w.resetsAt ?? w.reset_at), observedAt: str(w.observedAt ?? w.observed_at) ?? observedAt, exhausted: isExhausted(w), provenance: "opencode-go-usage" };
  });
  return {
    remaining: overallRemainingPercent(normWindows, exhausted),
    exhausted,
    source: "opencode-go-usage",
    unit: "percent",
    ...goIdentity({ credentialId, apiKey, workspaceId, principalId, credentialKind, entitlement, billingPool }),
    observedAt: observedAt ?? str(payload.observedAt ?? payload.observed_at),
    acquiredInThisOperation: acquiredInThisOperation === true,
    windows: normWindows,
  };
}

async function boundedFetch(fetchImpl, url, options, timeoutMs, externalSignal = null) {
  const own = AbortSignal.timeout(Math.min(Math.max(timeoutMs, 1), 15000));
  const signal = externalSignal ? AbortSignal.any([own, externalSignal]) : own;
  return fetchImpl(url, { ...options, signal });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Keeper intent middleware: every non-GET /api/v1 request requires this
// header (login and quota refresh alike); GETs ignore it. Kept in the
// shared headers object so all legs carry it.
const KEEPER_INTENT_HEADER = { "x-cpa-usage-keeper-request": "fetch" };

// Session cookie from a login response, attributes stripped. Never logged
// or returned: the value only travels back to Keeper as a request header.
function keeperSessionCookie(response) {
  try {
    const setCookie = typeof response?.headers?.getSetCookie === "function" ? response.headers.getSetCookie() : null;
    const single = !Array.isArray(setCookie) || !setCookie.length ? response?.headers?.get?.("set-cookie") : null;
    const raw = Array.isArray(setCookie) && setCookie.length ? setCookie : single ? [single] : [];
    const pairs = raw.map((s) => String(s).split(";")[0].trim()).filter((p) => p.includes("="));
    return pairs.length ? pairs.join("; ") : null;
  } catch {
    return null;
  }
}

// Aggregate normalized entries ({domain, entry}) into the three views
// (wave-3 A fix): byCredential (domain+authIndex -> entry, last wins per
// credential only), byBillingPool (pool -> entries deduped by credential,
// so credentials sharing one subscription are never double-counted),
// and evidence (domain compatibility view). The domain view is
// order-independent: exhausted if ANY pool is exhausted (a pool-level
// exhaustion must close the domain for routes that may land on it);
// otherwise the minimum percent remaining across pools when every pool
// is percent-scale, else null. `multiPool`/`selectablePools` tell callers
// a gateway route must still resolve its actual pool before authorizing.
export function aggregateQuotaEntries(normalizedList) {
  const byCredential = {};
  const pools = new Map(); // domain\0pool -> {domain, pool, byCred: Map}
  for (const n of normalizedList ?? []) {
    if (!n?.domain || !n?.entry) continue;
    const authIndex = n.entry.authIndex;
    const credKey = authIndex ? `${n.domain}\u0000${authIndex}` : `${n.domain}:${n.entry.billingPool ?? "pool"}`;
    byCredential[credKey] = n.entry;
    const poolKey = n.entry.billingPool ?? authIndex ?? "pool";
    const k = `${n.domain}\u0000${poolKey}`;
    if (!pools.has(k)) pools.set(k, { domain: n.domain, pool: poolKey, byCred: new Map() });
    pools.get(k).byCred.set(credKey, n.entry);
  }
  const byBillingPool = {};
  const byDomainPools = new Map();
  for (const { domain, pool, byCred } of pools.values()) {
    const entries = [...byCred.values()];
    const exhausted = entries.some((e) => e.exhausted === true);
    const remaining = exhausted ? 0 : overallRemainingPercent(entries.flatMap((e) => e.windows ?? []), false);
    const sag = entries.find((e) => e.exhausted) ?? entries[0];
    const poolFresh = entries.every((e) => e.acquiredInThisOperation === true && e.reusableForRouting !== false && e.stale !== true);
    const poolEntry = { ...sag, billingPool: pool, domain, credentialCount: entries.length, credentials: entries.map((e) => e.authIndex ?? null), exhausted, remaining: exhausted ? 0 : remaining, unit: exhausted || remaining !== null ? "percent" : sag.unit, acquiredInThisOperation: poolFresh, reusableForRouting: poolFresh ? sag.reusableForRouting : false, stale: poolFresh ? sag.stale : true, freshCredentials: entries.filter((e) => e.acquiredInThisOperation === true).length, totalCredentials: entries.length };
    // W5 D: key by domain+pool so identical pool ids in different domains never collide/overwrite.
    byBillingPool[`${domain}\u0000${pool}`] = poolEntry;
    if (!byDomainPools.has(domain)) byDomainPools.set(domain, []);
    byDomainPools.get(domain).push(poolEntry);
  }
  const evidence = {};
  for (const [domain, poolEntries] of byDomainPools) {
    const exhausted = poolEntries.some((p) => p.exhausted);
    const allPercent = poolEntries.every((p) => p.remaining !== null && p.remaining !== undefined);
    const remaining = exhausted ? 0 : allPercent ? Math.min(...poolEntries.map((p) => p.remaining)) : null;
    const base = poolEntries.find((p) => p.exhausted) ?? poolEntries[0];
    const domainFresh = poolEntries.every((p) => p.acquiredInThisOperation === true && p.reusableForRouting !== false && p.stale !== true);
    evidence[domain] = {
      ...base,
      acquiredInThisOperation: domainFresh, reusableForRouting: domainFresh ? base.reusableForRouting : false, stale: domainFresh ? base.stale : true,
      exhausted,
      remaining,
      unit: remaining !== null ? "percent" : base.unit,
      multiPool: poolEntries.length > 1,
      billingPools: poolEntries.map((p) => p.billingPool),
      selectablePools: poolEntries.filter((p) => !p.exhausted).map((p) => p.billingPool),
      credentials: poolEntries.flatMap((p) => p.credentials ?? []),
    };
    if (poolEntries.length > 1 && !exhausted) evidence[domain].note = "multiple billing pools in domain; authorize against the pool the gateway actually selects (byBillingPool), not this domain minimum";
    if (poolEntries.length > 1 && exhausted) evidence[domain].note = "at least one billing pool exhausted; domain view is closed, per-pool verdicts in byBillingPool";
  }
  return { evidence, byCredential, byBillingPool };
}

// Keeper quota observation: POST one refresh for every configured
// auth_index, then poll each task to completion (bounded). Absent env
// (URL, a credential form, or auth indexes) -> "absent", zero fetches.
// Credential precedence: embed session > password login > Bearer token.
export async function fetchKeeperQuotaEvidence({ env = process.env, fetchImpl = globalThis.fetch, authIndexes = null, timeoutMs = 5000, pollMs = 250, maxPolls = 20, signal = null } = {}) {
  const baseUrl = str(env?.[KEEPER_ENV.url]);
  const token = str(env?.[KEEPER_ENV.token]);
  // Embed transport (#19 final item): current Keeper accepts header auth
  // only as embed mode, never Bearer for standard sessions. A non-empty
  // embed session replaces the Bearer header (never both) and satisfies
  // the credential gate in place of the token; absent/empty falls through
  // to the password leg, then Bearer.
  const embedSession = str(env?.[KEEPER_EMBED_SESSION_ENV]);
  const password = str(env?.[KEEPER_PASSWORD_ENV]);
  const indexes = authIndexes ?? String(env?.[KEEPER_QUOTA_INDEXES_ENV] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!baseUrl || (!token && !embedSession && !password) || !indexes.length) {
    return { availability: "absent", evidence: {}, reason: `requires ${KEEPER_ENV.url} + (${KEEPER_ENV.token} | ${KEEPER_EMBED_SESSION_ENV} | ${KEEPER_PASSWORD_ENV}) + ${KEEPER_QUOTA_INDEXES_ENV}` };
  }
  const usePasswordLogin = !embedSession && Boolean(password);
  let headers = embedSession
    ? { accept: "application/json", ...KEEPER_INTENT_HEADER, "x-cpa-usage-keeper-embed": "cpamc", "x-cpa-usage-keeper-embed-session": embedSession }
    : usePasswordLogin
      ? { accept: "application/json", ...KEEPER_INTENT_HEADER }
      : { accept: "application/json", ...KEEPER_INTENT_HEADER, authorization: `Bearer ${token}` };
  try {
    if (usePasswordLogin) {
      // Cookie-login leg: POST credentials first, then carry the session
      // cookie on the refresh POST and every poll. A failed or cookieless
      // login never reaches refresh (existing unreachable failure shape).
      const login = await boundedFetch(fetchImpl, new URL("/api/v1/auth/login", baseUrl).toString(), {
        method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ password }),
      }, timeoutMs, signal);
      const loginOk = typeof login?.status === "number" ? login.status >= 200 && login.status < 300 : login?.ok === true;
      if (!loginOk) return { availability: "unreachable", evidence: {}, reason: `keeper quota login returned HTTP ${login?.status ?? "unknown"}` };
      const cookie = keeperSessionCookie(login);
      if (!cookie) return { availability: "unreachable", evidence: {}, reason: "keeper quota login returned no session cookie" };
      headers = { ...headers, cookie };
    }
    const post = await boundedFetch(fetchImpl, new URL("/api/v1/quota/refresh", baseUrl).toString(), {
      method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ auth_indexes: indexes }),
    }, timeoutMs, signal);
    if (!post.ok) return { availability: "unreachable", evidence: {}, reason: `keeper quota refresh returned HTTP ${post.status}` };
    const started = await post.json();
    const tasks = Array.isArray(started?.tasks) ? started.tasks.map((t) => str(t?.authIndex ?? t?.auth_index)).filter(Boolean) : [];
    const wanted = tasks.length ? tasks : indexes;
    const normalizedList = [];
    for (const authIndex of wanted) {
      let task = null;
      for (let attempt = 0; attempt < maxPolls; attempt += 1) {
        if (signal?.aborted) break;
        const res = await boundedFetch(fetchImpl, new URL(`/api/v1/quota/refresh/${encodeURIComponent(authIndex)}`, baseUrl).toString(), { headers }, timeoutMs, signal);
        if (res.status === 404) { task = null; break; }
        if (!res.ok) { task = null; break; }
        task = await res.json();
        if (task?.status === "completed" || task?.status === "failed") break;
        if (pollMs > 0) await sleep(pollMs);
      }
      const normalized = normalizeKeeperQuotaTask(task, { acquiredInThisOperation: true });
      if (normalized) normalizedList.push(normalized);
    }
    const agg = aggregateQuotaEntries(normalizedList);
    const present = Object.keys(agg.evidence).length > 0;
    // Completeness is COVERAGE of the requested indexes, not a count and
    // not the tasks Keeper chose to return: duplicate/unexpected tasks
    // cannot mask a requested credential with no quota evidence.
    const covered = new Set(normalizedList.map((n) => n.entry.authIndex).filter(Boolean));
    const complete = present && indexes.every((i) => covered.has(i));
    if (present && !complete) {
      for (const map of [agg.evidence, agg.byBillingPool, agg.byCredential]) for (const e of Object.values(map)) { if (e && typeof e === "object") { e.acquiredInThisOperation = false; e.reusableForRouting = false; e.stale = true; e.partialRefresh = true; } }
      return { availability: "partial", evidence: agg.evidence, byCredential: agg.byCredential, byBillingPool: agg.byBillingPool, reason: `keeper quota refresh incomplete: ${covered.size}/${indexes.length} requested credentials covered (${tasks.length} tasks returned); evidence is diagnostics-only, not fresh authorization`, complete: false };
    }
    return { availability: present ? "present" : "unreachable", evidence: agg.evidence, byCredential: agg.byCredential, byBillingPool: agg.byBillingPool, reason: present ? null : "keeper quota tasks completed with no usable window set", complete: present };
  } catch (error) {
    return { availability: "unreachable", evidence: {}, reason: `keeper quota read failed: ${String(error?.name ?? error).split("\n")[0]}` };
  }
}

// OpenCode Go leg: GET /v1/usage with the existing OPENCODE_API_KEY env
//(name documented in references/opencode-apis.md). Absent key -> "absent".
export async function fetchOpenCodeGoQuotaEvidence({ env = process.env, fetchImpl = globalThis.fetch, timeoutMs = 5000, usageUrl = OPENCODE_GO_USAGE_URL, signal = null } = {}) {
  const key = str(env?.[OPENCODE_GO_KEY_ENV]);
  if (!key) return { availability: "absent", evidence: {}, reason: `requires ${OPENCODE_GO_KEY_ENV}` };
  try {
    const res = await boundedFetch(fetchImpl, usageUrl, { headers: { accept: "application/json", authorization: `Bearer ${key}` } }, timeoutMs, signal);
    if (!res.ok) return { availability: "unreachable", evidence: {}, reason: `opencode-go usage returned HTTP ${res.status}` };
    const entry = normalizeOpenCodeGoUsage(await res.json(), { acquiredInThisOperation: true, credentialId: openCodeGoCredentialId(key) });
    return entry
      ? { availability: "present", evidence: { "opencode-go": entry }, byCredential: {}, byBillingPool: { [entry.billingPool]: entry }, reason: null }
      : { availability: "unreachable", evidence: {}, reason: "opencode-go usage payload carried no usable window set" };
  } catch (error) {
    return { availability: "unreachable", evidence: {}, reason: `opencode-go usage read failed: ${String(error?.name ?? error).split("\n")[0]}` };
  }
}

// Shared quota evidence snapshot (wave-5 W5-01): ONE acquisition path for
// status --view quota, fit select, fit explain. Persists atomically to
// <cacheDir>/quota-snapshot.json (0600 via withFileLock+atomicWriteJson) so separate CLI
// processes share evidence; in-process single-flight dedupes concurrent
// callers in one process. TTL-cached (default 5 min); reset-aware: ANY
// entry/window whose resetAt <= now invalidates that evidence (per-entry
// freshness is recomputed on read, never inherited from a representative).
// Bounded by an overall deadline wired as AbortSignal into fetch/poll; on
// deadline/error the previous snapshot (if any) is returned stale-marked
// with every entry sanitized stale (acquiredInThisOperation=false,
// reusableForRouting=false) — stale fallback is diagnostics only.
// refresh:false (status) reads memory/file only, zero network.
let quotaSnapshotCache = null; // { snapshot, expiresAtMs, sig, observedAtMs }
let quotaSnapshotInFlight = null; // { sig, path, ttlMs, promise }
export const QUOTA_SNAPSHOT_TTL_MS = 5 * 60 * 1000;
export const QUOTA_SNAPSHOT_SCHEMA = 1;
export function resetQuotaEvidenceCacheForTests() { quotaSnapshotCache = null; quotaSnapshotInFlight = null; }
function quotaSnapshotPath(env, explicit) {
  if (explicit) return explicit;
  const override = env?.PI_MODEL_FIT_QUOTA_SNAPSHOT;
  if (override) return override;
  return join(cacheDir({ env }), "quota-snapshot.json");
}
function snapshotExpiredByReset(snapshot, nowMs) {
  const entries = [
    ...Object.values(snapshot?.evidence ?? {}),
    ...Object.values(snapshot?.byBillingPool ?? {}),
    ...Object.values(snapshot?.byCredential ?? {}),
  ];
  if (!entries.length) return true;
  return entries.some((e) => (e.windows ?? []).some((w) => { const tt = Date.parse(w.resetAt ?? ""); return Number.isFinite(tt) && tt <= nowMs; }));
}
// W5 C: identity = SHA-256 over non-secret identity inputs (url, auth mode,
// indexes, credential *fingerprint*). Raw secrets never persisted/logged;
// only the digest (sig) is stored in the snapshot file to isolate configs.
function credentialFingerprint(value) {
  if (!value) return "";
  return createHash("sha256").update(String(value)).digest("hex").slice(0, 16);
}
function envIdentity(env, authIndexes) {
  const mode = str(env?.[KEEPER_EMBED_SESSION_ENV]) ? "embed" : str(env?.[KEEPER_PASSWORD_ENV]) ? "password" : str(env?.[KEEPER_ENV.token]) ? "bearer" : "none";
  const cred = mode === "embed" ? env?.[KEEPER_EMBED_SESSION_ENV] : mode === "password" ? env?.[KEEPER_PASSWORD_ENV] : env?.[KEEPER_ENV.token];
  const indexes = authIndexes ? String(authIndexes) : String(env?.[KEEPER_QUOTA_INDEXES_ENV] ?? "");
  return [str(env?.[KEEPER_ENV.url]) ?? "", mode, credentialFingerprint(cred), indexes, credentialFingerprint(env?.[OPENCODE_GO_KEY_ENV])].join("|");
}
function envSignature(env, authIndexes = null, usageUrl = undefined) { return credentialFingerprint(envIdentity(env, authIndexes) + "|" + str(usageUrl ?? OPENCODE_GO_USAGE_URL)); }
function sanitizeStaleSnapshot(snapshot) {
  const clean = (v) => {
    if (Array.isArray(v)) return v.map(clean);
    if (v && typeof v === "object") { const o = {}; for (const [k, val] of Object.entries(v)) o[k] = (k === "acquiredInThisOperation" || k === "sameOperation" || k === "reusableForRouting" || k === "fresh") ? false : clean(val); return o; }
    return v;
  };
  const s = clean(snapshot ?? {});
  for (const map of [s.evidence, s.byBillingPool, s.byCredential]) for (const e of Object.values(map ?? {})) { if (e && typeof e === "object") { e.acquiredInThisOperation = false; e.reusableForRouting = false; e.fresh = false; } }
  return s;
}
function markEntriesStale(snapshot, nowMs) {
  const s = sanitizeStaleSnapshot(snapshot);
  for (const map of [s.evidence, s.byBillingPool, s.byCredential]) for (const e of Object.values(map ?? {})) if (e && typeof e === "object") e.stale = true;
  return { ...s, stale: true, staleAt: new Date(nowMs).toISOString() };
}
function readPersistedSnapshot(path, sig) {
  try {
    if (!existsSync(path)) return null;
    const doc = JSON.parse(readFileSync(path, "utf8"));
    if (doc?.schema !== QUOTA_SNAPSHOT_SCHEMA || doc?.sig !== sig) return null;
    if (!doc.snapshot || typeof doc.snapshot !== "object") return null;
    return { snapshot: doc.snapshot, expiresAtMs: Number(doc.expiresAtMs), observedAtMs: Number(doc.observedAtMs) };
  } catch { return null; }
}
// #234 ordering key: completion-stamped observation time (content
// freshness), never request-start or persistence order. Legacy docs fall
// back to acquiredAt only; a doc with neither keys as 0 — expiresAtMs is
// observed+TTL inflated and must never order evidence.
function snapshotObservedMs(doc) {
  if (Number.isFinite(doc?.observedAtMs)) return doc.observedAtMs;
  const acq = Date.parse(doc?.snapshot?.acquiredAt ?? "");
  return Number.isFinite(acq) ? acq : 0;
}
function cacheObservedMs(cached) {
  return Number.isFinite(cached?.observedAtMs) ? cached.observedAtMs : snapshotObservedMs({ snapshot: cached?.snapshot, expiresAtMs: cached?.expiresAtMs });
}
// Tolerant under-lock read for snapshot commit: missing/corrupt persisted
// state is "no prior evidence", never a hard error (refresh overwrites it).
function readSnapshotDocOrEmpty(p) {
  try {
    if (!existsSync(p)) return {};
    const v = JSON.parse(readFileSync(p, "utf8"));
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch { return {}; }
}
export async function getQuotaEvidenceSnapshot({ env = process.env, fetchImpl = globalThis.fetch, authIndexes = null, timeoutMs, pollMs, maxPolls, usageUrl, ttlMs = QUOTA_SNAPSHOT_TTL_MS, now = Date.now(), refresh = true, deadlineMs = 20000, resolveImpl = null, snapshotPath = null } = {}) {
  const startWallMs = Date.now();
  const nowMs = typeof now === "number" ? now : Date.parse(now);
  const sig = envSignature(env, authIndexes, usageUrl);
  const path = quotaSnapshotPath(env, snapshotPath);
  let cached = quotaSnapshotCache && quotaSnapshotCache.sig === sig ? quotaSnapshotCache : null;
  // Injected resolveImpl is a hermetic test seam: memory-only, never touches the shared file.
  // SYS-02: on the real path the persisted snapshot is re-read on every call
  // and the NEWER observation wins, so stale in-memory evidence can never
  // override a newer snapshot another process persisted.
  if (!resolveImpl) {
    const persisted = readPersistedSnapshot(path, sig);
    if (persisted && Number.isFinite(persisted.expiresAtMs) && (!cached || snapshotObservedMs(persisted) > cacheObservedMs(cached))) cached = { ...persisted, sig };
  }
  // #234: the caller's TTL bounds the hit (now < observed + callerTtl) in
  // addition to the creator's expiresAtMs and the reset-aware check.
  const usable = cached && nowMs < cached.expiresAtMs && nowMs < cacheObservedMs(cached) + ttlMs && !snapshotExpiredByReset(cached.snapshot, nowMs);
  if (usable) return { ...sanitizeStaleSnapshot(cached.snapshot), stale: false, fromCache: true, cacheExpiresAt: new Date(cached.expiresAtMs).toISOString() };
  if (!refresh) return cached ? { ...markEntriesStale(cached.snapshot, nowMs), fromCache: true, cacheExpiresAt: Number.isFinite(cached.expiresAtMs) ? new Date(cached.expiresAtMs).toISOString() : null } : { evidence: {}, byCredential: {}, byBillingPool: {}, sources: {}, availability: "cold", fromCache: false };
  if (quotaSnapshotInFlight?.sig === sig && quotaSnapshotInFlight?.path === path && quotaSnapshotInFlight?.ttlMs === ttlMs) return quotaSnapshotInFlight.promise;
  const run = (async () => {
    const resolve = resolveImpl ?? resolveQuotaRemainingEvidence;
    const controller = new AbortController();
    let timer = null;
    const raced = Promise.race([
      resolve({ env, fetchImpl, authIndexes, timeoutMs, pollMs, maxPolls, usageUrl, signal: controller.signal }),
      new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error("quota snapshot deadline exceeded")); }, Math.max(1, deadlineMs)); timer.unref?.(); }),
    ]);
    try {
      const r = await raced;
      if (controller.signal.aborted) throw new Error("quota snapshot deadline exceeded");
      // #234 completion stamp: observedAtMs preserves injected-now
      // determinism while ordering by when the content actually completed;
      // expiresAtMs/acquiredAt derive from it, never from request start.
      const observedAtMs = nowMs + (Date.now() - startWallMs);
      const expiresAtMs = observedAtMs + ttlMs;
      const snapshot = { evidence: r?.evidence ?? {}, byCredential: r?.byCredential ?? {}, byBillingPool: r?.byBillingPool ?? {}, sources: r?.sources ?? {}, acquiredAt: new Date(observedAtMs).toISOString() };
      // SYS-02: a quota reset that already passed by commit time (real clock,
      // so delayed completions cannot revive reset windows) is never cached
      // or persisted as fresh; it returns stale-marked diagnostics only.
      const commitMs = Math.max(nowMs, Date.now());
      const hasEntries = Object.keys(snapshot.evidence).length + Object.keys(snapshot.byBillingPool).length + Object.keys(snapshot.byCredential).length > 0;
      if (hasEntries && snapshotExpiredByReset(snapshot, commitMs)) {
        return { ...markEntriesStale(snapshot, commitMs), fromCache: false, ...(resolveImpl ? {} : { persisted: false, persistError: "quota reset already passed at commit; snapshot not persisted or cached as fresh" }) };
      }
      if (!resolveImpl) {
        // SYS-02 commit contract: bounded lock -> re-read persisted doc under
        // lock -> reject if stored observation is newer (same identity) ->
        // atomic write. Lock/persist failures are reported (persisted:false
        // + persistError), never silently swallowed; the local candidate is
        // still returned. A superseded writer adopts the stored snapshot
        // into memory instead of republishing its stale candidate.
        let persisted = false; let persistError = null;
        try {
          mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
          const outcome = await withFileLock(path, (current) => {
            // #234 tie: first persisted wins (reject on >=, not >).
            if (current?.sig === sig && snapshotObservedMs(current) >= observedAtMs) return null;
            return { schema: QUOTA_SNAPSHOT_SCHEMA, sig, observedAtMs, expiresAtMs, snapshot };
          }, { read: readSnapshotDocOrEmpty, attempts: 40, waitMs: 25, staleMs: 30000, reclaimStaleDeadOwner: true });
          if (outcome && typeof outcome === "object") {
            persisted = true;
            // #234: publish the in-memory cache only after the commit
            // outcome is known (persisted here, superseded-adoption below);
            // a persist-failure candidate is returned uncached.
            quotaSnapshotCache = { snapshot, expiresAtMs, sig, observedAtMs };
          } else {
            const stored = readPersistedSnapshot(path, sig);
            if (stored && snapshotObservedMs(stored) >= observedAtMs) {
              // #234: adoption rechecks the stored snapshot at commit time;
              // expired-by-TTL or reset-passed stored evidence is returned
              // stale-marked, never fresh.
              // #244-5: caller TTL bounds adoption too, not only creator expiresAtMs.
              if (!(stored.expiresAtMs > commitMs && commitMs < snapshotObservedMs(stored) + ttlMs && !snapshotExpiredByReset(stored.snapshot, commitMs))) {
                return { ...markEntriesStale(stored.snapshot, commitMs), fromCache: true, persisted: false, supersededBy: snapshotObservedMs(stored) };
              }
              quotaSnapshotCache = { snapshot: stored.snapshot, expiresAtMs: stored.expiresAtMs, sig, observedAtMs: snapshotObservedMs(stored) };
              return { ...sanitizeStaleSnapshot(stored.snapshot), stale: false, fromCache: true, persisted: false, supersededBy: snapshotObservedMs(stored) };
            }
            persistError = "superseded at commit but stored snapshot unreadable";
          }
        } catch (error) { persistError = String(error?.message ?? error).split("\n")[0]; }
        return { ...snapshot, stale: false, fromCache: false, persisted, ...(persistError ? { persistError } : {}) };
      }
      // Memory-only test seam: its commit is the successful resolve above.
      quotaSnapshotCache = { snapshot, expiresAtMs, sig, observedAtMs };
      return { ...snapshot, stale: false, fromCache: false };
    } catch (error) {
      controller.abort();
      if (cached) return { ...markEntriesStale(cached.snapshot, nowMs), fromCache: true, refreshError: String(error?.message ?? error).split("\n")[0] };
      return { evidence: {}, byCredential: {}, byBillingPool: {}, sources: {}, availability: "unreachable", reason: String(error?.message ?? error).split("\n")[0], fromCache: false };
    } finally { if (timer) clearTimeout(timer); if (quotaSnapshotInFlight?.promise === run) quotaSnapshotInFlight = null; }
  })();
  quotaSnapshotInFlight = { sig, path, ttlMs, promise: run };
  return run;
}

// Merge both legs into one quotaEvidenceByDomain map. Keeper is primary;
// the Go leg owns opencode-go when it emits (research recommendation).
export async function resolveQuotaRemainingEvidence({ env = process.env, fetchImpl = globalThis.fetch, authIndexes = null, timeoutMs, pollMs, maxPolls, usageUrl, signal = null } = {}) {
  const keeper = await fetchKeeperQuotaEvidence({ env, fetchImpl, authIndexes, timeoutMs, pollMs, maxPolls, signal });
  const go = await fetchOpenCodeGoQuotaEvidence({ env, fetchImpl, timeoutMs, usageUrl, signal });
  const evidence = { ...keeper.evidence };
  if (go.evidence["opencode-go"]) evidence["opencode-go"] = go.evidence["opencode-go"];
  return {
    evidence,
    byCredential: keeper.byCredential ?? {},
    byBillingPool: { ...(keeper.byBillingPool ?? {}), ...(go.byBillingPool ?? {}) },
    sources: {
      keeper: { availability: keeper.availability, reason: keeper.reason },
      "opencode-go-usage": { availability: go.availability, reason: go.reason },
    },
  };
}
