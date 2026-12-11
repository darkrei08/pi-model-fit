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
import { KEEPER_ENV } from "./telemetry-sources.mjs";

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
  if (w?.limitReached === true || w?.allowed === false) return true;
  const remaining = num(w?.remaining);
  if (remaining !== null) return remaining === 0;
  const percent = num(w?.percent);
  if (percent !== null) return percent >= 100;
  const usedPercent = num(w?.usedPercent);
  return usedPercent !== null && usedPercent >= 100;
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
  const windows = [
    ...(Array.isArray(observation?.windows) ? observation.windows : []),
    ...(Array.isArray(task.quota?.quota) ? task.quota.quota : []),
  ];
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
export function normalizeOpenCodeGoUsage(payload, { acquiredInThisOperation = false, observedAt = null } = {}) {
  if (!payload || typeof payload !== "object") return null;
  const present = OPENCODE_GO_WINDOW_KEYS.filter((k) => payload[k] && typeof payload[k] === "object");
  if (!present.length) return null;
  const windows = present.map((k) => ({ key: k, ...payload[k] }));
  const isExhausted = (w) => /exhaust|limit|exceed|block/i.test(String(w.status ?? "")) || (num(w.percent) !== null && num(w.percent) >= 100);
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
    billingPool: "opencode-go",
    observedAt: observedAt ?? str(payload.observedAt ?? payload.observed_at),
    acquiredInThisOperation: acquiredInThisOperation === true,
    windows: normWindows,
  };
}

async function boundedFetch(fetchImpl, url, options, timeoutMs) {
  return fetchImpl(url, { ...options, signal: AbortSignal.timeout(Math.min(Math.max(timeoutMs, 1), 15000)) });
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
// (wave-3 A fix): byCredential (authIndex -> entry, last wins per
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
    const credKey = n.entry.authIndex ?? `${n.domain}:${n.entry.billingPool ?? "pool"}`;
    byCredential[credKey] = n.entry;
    const poolKey = n.entry.billingPool ?? credKey;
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
    byBillingPool[pool] = { ...sag, billingPool: pool, domain, credentialCount: entries.length, credentials: entries.map((e) => e.authIndex ?? null), exhausted, remaining: exhausted ? 0 : remaining, unit: exhausted || remaining !== null ? "percent" : sag.unit };
    if (!byDomainPools.has(domain)) byDomainPools.set(domain, []);
    byDomainPools.get(domain).push(byBillingPool[pool]);
  }
  const evidence = {};
  for (const [domain, poolEntries] of byDomainPools) {
    const exhausted = poolEntries.some((p) => p.exhausted);
    const allPercent = poolEntries.every((p) => p.remaining !== null && p.remaining !== undefined);
    const remaining = exhausted ? 0 : allPercent ? Math.min(...poolEntries.map((p) => p.remaining)) : null;
    const base = poolEntries.find((p) => p.exhausted) ?? poolEntries[0];
    evidence[domain] = {
      ...base,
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
export async function fetchKeeperQuotaEvidence({ env = process.env, fetchImpl = globalThis.fetch, authIndexes = null, timeoutMs = 5000, pollMs = 250, maxPolls = 20 } = {}) {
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
      }, timeoutMs);
      const loginOk = typeof login?.status === "number" ? login.status >= 200 && login.status < 300 : login?.ok === true;
      if (!loginOk) return { availability: "unreachable", evidence: {}, reason: `keeper quota login returned HTTP ${login?.status ?? "unknown"}` };
      const cookie = keeperSessionCookie(login);
      if (!cookie) return { availability: "unreachable", evidence: {}, reason: "keeper quota login returned no session cookie" };
      headers = { ...headers, cookie };
    }
    const post = await boundedFetch(fetchImpl, new URL("/api/v1/quota/refresh", baseUrl).toString(), {
      method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ auth_indexes: indexes }),
    }, timeoutMs);
    if (!post.ok) return { availability: "unreachable", evidence: {}, reason: `keeper quota refresh returned HTTP ${post.status}` };
    const started = await post.json();
    const tasks = Array.isArray(started?.tasks) ? started.tasks.map((t) => str(t?.authIndex ?? t?.auth_index)).filter(Boolean) : [];
    const wanted = tasks.length ? tasks : indexes;
    const normalizedList = [];
    for (const authIndex of wanted) {
      let task = null;
      for (let attempt = 0; attempt < maxPolls; attempt += 1) {
        const res = await boundedFetch(fetchImpl, new URL(`/api/v1/quota/refresh/${encodeURIComponent(authIndex)}`, baseUrl).toString(), { headers }, timeoutMs);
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
    return { availability: present ? "present" : "unreachable", evidence: agg.evidence, byCredential: agg.byCredential, byBillingPool: agg.byBillingPool, reason: present ? null : "keeper quota tasks completed with no usable window set" };
  } catch (error) {
    return { availability: "unreachable", evidence: {}, reason: `keeper quota read failed: ${String(error?.name ?? error).split("\n")[0]}` };
  }
}

// OpenCode Go leg: GET /v1/usage with the existing OPENCODE_API_KEY env
//(name documented in references/opencode-apis.md). Absent key -> "absent".
export async function fetchOpenCodeGoQuotaEvidence({ env = process.env, fetchImpl = globalThis.fetch, timeoutMs = 5000, usageUrl = OPENCODE_GO_USAGE_URL } = {}) {
  const key = str(env?.[OPENCODE_GO_KEY_ENV]);
  if (!key) return { availability: "absent", evidence: {}, reason: `requires ${OPENCODE_GO_KEY_ENV}` };
  try {
    const res = await boundedFetch(fetchImpl, usageUrl, { headers: { accept: "application/json", authorization: `Bearer ${key}` } }, timeoutMs);
    if (!res.ok) return { availability: "unreachable", evidence: {}, reason: `opencode-go usage returned HTTP ${res.status}` };
    const entry = normalizeOpenCodeGoUsage(await res.json(), { acquiredInThisOperation: true });
    return entry
      ? { availability: "present", evidence: { "opencode-go": entry }, byCredential: {}, byBillingPool: { "opencode-go": entry }, reason: null }
      : { availability: "unreachable", evidence: {}, reason: "opencode-go usage payload carried no usable window set" };
  } catch (error) {
    return { availability: "unreachable", evidence: {}, reason: `opencode-go usage read failed: ${String(error?.name ?? error).split("\n")[0]}` };
  }
}

// Shared quota evidence snapshot (wave-3 C): ONE acquisition path for
// status --view quota, fit select, fit explain (doctor/dashboard read
// the same resolved map when composed). In-process single-flight: concurrent
// callers share one refresh. TTL-cached (default 5 min); reset-aware: an
// entry whose windows have ALL reset by `now` is invalidated and refetched.
// Bounded by an overall deadline; on deadline the previous snapshot (if
// any) is returned stale-marked, never a fabricated fresh verdict.
// Normal model selection does NOT force a synchronous upstream refresh:
// callers pass { refresh: false } to reuse the cached snapshot, and a cold
// cache with refresh disabled returns { availability: "cold" } with no fetch.
let quotaSnapshotCache = null; // { snapshot, expiresAtMs, sig }
let quotaSnapshotInFlight = null; // { sig, promise } - keyed by env signature (GGA defect 2)
export const QUOTA_SNAPSHOT_TTL_MS = 5 * 60 * 1000;
export function resetQuotaEvidenceCacheForTests() { quotaSnapshotCache = null; quotaSnapshotInFlight = null; }
function snapshotExpiredByReset(snapshot, nowMs) {
  const entries = Object.values(snapshot?.evidence ?? {});
  if (!entries.length) return true;
  return entries.every((e) => {
    const resets = (e.windows ?? []).map((w) => Date.parse(w.resetAt ?? "")).filter(Number.isFinite);
    return resets.length > 0 && Math.min(...resets) <= nowMs;
  });
}
function envSignature(env) {
  // Presence booleans only (never values): a different configured-leg set
  // must not reuse another configuration's cached snapshot.
  return [
    str(env?.[KEEPER_ENV.url]) ? "keeper-url" : "",
    str(env?.[KEEPER_ENV.token]) || str(env?.[KEEPER_EMBED_SESSION_ENV]) || str(env?.[KEEPER_PASSWORD_ENV]) ? "keeper-cred" : "",
    String(env?.[KEEPER_QUOTA_INDEXES_ENV] ?? "") ? "keeper-idx" : "",
    str(env?.[OPENCODE_GO_KEY_ENV]) ? "go-key" : "",
  ].join("|");
}
export async function getQuotaEvidenceSnapshot({ env = process.env, fetchImpl = globalThis.fetch, authIndexes = null, timeoutMs, pollMs, maxPolls, usageUrl, ttlMs = QUOTA_SNAPSHOT_TTL_MS, now = Date.now(), refresh = true, deadlineMs = 20000, resolveImpl = null } = {}) {
  const nowMs = typeof now === "number" ? now : Date.parse(now);
  const sig = envSignature(env) + "|" + (authIndexes ? String(authIndexes) : "");
  const cached = quotaSnapshotCache && quotaSnapshotCache.sig === sig ? quotaSnapshotCache : null;
  const usable = cached && nowMs < cached.expiresAtMs && !snapshotExpiredByReset(cached.snapshot, nowMs);
  if (usable) return { ...cached.snapshot, fromCache: true, cacheExpiresAt: new Date(cached.expiresAtMs).toISOString() };
  if (!refresh) return cached ? { ...cached.snapshot, fromCache: true, stale: true, cacheExpiresAt: new Date(cached.expiresAtMs).toISOString() } : { evidence: {}, byCredential: {}, byBillingPool: {}, sources: {}, availability: "cold", fromCache: false };
  if (quotaSnapshotInFlight?.sig === sig) return quotaSnapshotInFlight.promise;
  const run = (async () => {
    const resolve = resolveImpl ?? resolveQuotaRemainingEvidence;
    let timer = null;
    const raced = Promise.race([
      resolve({ env, fetchImpl, authIndexes, timeoutMs, pollMs, maxPolls, usageUrl }).finally(() => { if (timer) clearTimeout(timer); }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("quota snapshot deadline exceeded")), Math.max(1, deadlineMs)); timer.unref?.(); }),
    ]);
    try {
      const r = await raced;
      const snapshot = { evidence: r?.evidence ?? {}, byCredential: r?.byCredential ?? {}, byBillingPool: r?.byBillingPool ?? {}, sources: r?.sources ?? {}, acquiredAt: new Date(nowMs).toISOString() };
      quotaSnapshotCache = { snapshot, expiresAtMs: nowMs + ttlMs, sig };
      return { ...snapshot, fromCache: false };
    } catch (error) {
      if (cached) return { ...cached.snapshot, fromCache: true, stale: true, refreshError: String(error?.message ?? error).split("\n")[0] };
      return { evidence: {}, byCredential: {}, byBillingPool: {}, sources: {}, availability: "unreachable", reason: String(error?.message ?? error).split("\n")[0], fromCache: false };
    } finally { if (quotaSnapshotInFlight?.promise === run) quotaSnapshotInFlight = null; }
  })();
  quotaSnapshotInFlight = { sig, promise: run };
  return run;
}

// Merge both legs into one quotaEvidenceByDomain map. Keeper is primary;
// the Go leg owns opencode-go when it emits (research recommendation).
export async function resolveQuotaRemainingEvidence({ env = process.env, fetchImpl = globalThis.fetch, authIndexes = null, timeoutMs, pollMs, maxPolls, usageUrl } = {}) {
  const keeper = await fetchKeeperQuotaEvidence({ env, fetchImpl, authIndexes, timeoutMs, pollMs, maxPolls });
  const go = await fetchOpenCodeGoQuotaEvidence({ env, fetchImpl, timeoutMs, usageUrl });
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
