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

// Normalize one completed Keeper refresh task (or cached quota item, same
// fields) into {domain, entry} for quotaEvidenceByDomain, or null when the
// task carries no complete, usable window set. Pure: no I/O.
export function normalizeKeeperQuotaTask(task, { acquiredInThisOperation = false } = {}) {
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
  const values = windows.map(windowRemaining);
  const exhausted = windows.some(windowExhausted);
  if (!exhausted && values.some((v) => v === null)) return null;
  const entry = {
    source: "keeper-quota-observation",
    provider,
    authIndex: str(task.authIndex ?? task.auth_index) ?? str(observation?.auth_index),
    acquiredAt: str(task.refreshed_at ?? task.refreshedAt) ?? str(observation?.observed_at) ?? str(observation?.observedAt),
    acquiredInThisOperation: acquiredInThisOperation === true,
    remaining: exhausted ? 0 : Math.min(...values),
    exhausted,
    unit: "source-percent-or-amount",
    windows: windows.map((w, i) => ({ key: str(w?.key) ?? `window-${i}`, remaining: values[i] })),
  };
  if (observation?.freshness != null && observation.freshness !== "fresh") entry.reusableForRouting = false;
  return { domain, entry };
}

// Normalize an OpenCode Go /v1/usage payload into an opencode-go quota entry.
export function normalizeOpenCodeGoUsage(payload, { acquiredInThisOperation = false } = {}) {
  if (!payload || typeof payload !== "object") return null;
  const windows = ["rolling", "weekly", "monthly"]
    .filter((k) => payload[k] && typeof payload[k] === "object")
    .map((k) => ({ key: k, ...payload[k] }));
  if (!windows.length) return null;
  const exhausted = windows.some((w) => /exhaust|limit|exceed|block/i.test(String(w.status ?? "")) || (num(w.percent) !== null && num(w.percent) >= 100));
  const percents = windows.map((w) => num(w.percent));
  if (!exhausted && percents.some((p) => p === null)) return null;
  return {
    remaining: exhausted ? 0 : 100 - Math.max(...percents),
    exhausted,
    source: "opencode-go-usage",
    unit: "percent",
    acquiredInThisOperation: acquiredInThisOperation === true,
    windows: windows.map((w) => ({ key: w.key, remaining: num(w.percent) === null ? null : 100 - num(w.percent) })),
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
    const evidence = {};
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
      if (normalized) evidence[normalized.domain] = normalized.entry;
    }
    return { availability: Object.keys(evidence).length ? "present" : "unreachable", evidence, reason: Object.keys(evidence).length ? null : "keeper quota tasks completed with no usable window set" };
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
      ? { availability: "present", evidence: { "opencode-go": entry }, reason: null }
      : { availability: "unreachable", evidence: {}, reason: "opencode-go usage payload carried no usable window set" };
  } catch (error) {
    return { availability: "unreachable", evidence: {}, reason: `opencode-go usage read failed: ${String(error?.name ?? error).split("\n")[0]}` };
  }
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
    sources: {
      keeper: { availability: keeper.availability, reason: keeper.reason },
      "opencode-go-usage": { availability: go.availability, reason: go.reason },
    },
  };
}
