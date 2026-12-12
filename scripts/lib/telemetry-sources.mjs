// Normalized telemetry view over EXISTING measurement owners (MF-12, #135).
// No new collector, no daemon, no invented fields: every normalized field is
// either copied from a field the source literally emits, or null (and listed
// in missingFields). Pricing emitted by a source is API-equivalent pricing,
// never spend, unless the source itself marks the figure provider-accounted.
import { existsSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const KEEPER_ENV = { url: "CPA_USAGE_KEEPER_URL", token: "CPA_USAGE_KEEPER_TOKEN", embedSession: "CPA_USAGE_KEEPER_EMBED_SESSION", password: "CPA_USAGE_KEEPER_PASSWORD" };
// W5-02: ONE Keeper configuration for quota + telemetry. Precedence mirrors
// quota-remaining (embed > password-cookie > Bearer). Returns null when no
// credential leg is configured; callers needing a cookie login (quota
// refresh POST) perform it themselves — GET telemetry either sends the
// embed/Bearer headers directly or, for password-only config, reports
// absent here and lets the quota leg own login. Never logs values.
export function keeperAuthHeaders(env = process.env) {
  const embed = typeof env?.[KEEPER_ENV.embedSession] === "string" && env[KEEPER_ENV.embedSession] ? env[KEEPER_ENV.embedSession] : null;
  if (embed) return { "x-cpa-usage-keeper-embed": "cpamc", "x-cpa-usage-keeper-embed-session": embed };
  const token = typeof env?.[KEEPER_ENV.token] === "string" && env[KEEPER_ENV.token] ? env[KEEPER_ENV.token] : null;
  if (token) return { authorization: `Bearer ${token}` };
  return null;
}
export function keeperConfigured(env = process.env) {
  const hasUrl = typeof env?.[KEEPER_ENV.url] === "string" && !!env[KEEPER_ENV.url];
  return hasUrl && keeperAuthHeaders(env) !== null;
}
export const OBSERVATIONS_CAP = 5000;

// Field names below are the actual names observed in source output on
// 2026-12-10 (Pi session JSONL, Beacon runtime log, Keeper usage-event
// record in references/research/2026-12-08-cpa-usage-keeper-surfaces.md).
export const TELEMETRY_SOURCES = [
  {
    id: "pi-session-jsonl",
    owner: "Pi session logs, scanned by scripts/usage.mjs (collectUsage/collectSessionObservations)",
    transport: "jsonl",
    envVars: ["PI_CODING_AGENT_DIR"],
    integrated: true,
    fields: ["message.provider", "message.model", "message.thinkingLevel", "message.durationMs", "message.stopReason", "message.timestamp", "usage.input", "usage.output", "usage.cacheRead", "usage.cacheWrite", "usage.reasoning", "usage.totalTokens", "usage.cost.total", "usage.cost.totalFromProvider"],
  },
  {
    id: "agent-beacon",
    owner: "Agent Beacon endpoint runtime log, read by scripts/observed-usage.mjs (readEvents/aggregate)",
    transport: "jsonl",
    envVars: [],
    integrated: true,
    fields: ["timestamp", "model", "harness.name", "session.id", "gen_ai.usage.input_tokens", "gen_ai.usage.output_tokens", "gen_ai.usage.cache_read.input_tokens", "gen_ai.usage.cache_creation.input_tokens", "gen_ai.usage.cost_usd", "gen_ai.usage.reasoning.output_tokens"],
  },
  {
    id: "cpa-usage-keeper",
    owner: "CPA Usage Keeper HTTP API (GET /api/v1/usage/events)",
    transport: "http",
    envVars: [KEEPER_ENV.url, KEEPER_ENV.token],
    integrated: true,
    fields: ["provider", "model", "reasoning_effort", "timestamp", "ttft_ms", "latency_ms", "input_tokens", "output_tokens", "cache_read_tokens", "cache_creation_tokens", "total_tokens", "cost_usd", "cost_available", "failed", "status_code"],
  },
  {
    id: "cliproxyapi-gateway",
    owner: "CLIProxyAPI gateway (management/catalog surfaces in scripts/cliproxyapi-catalog.mjs)",
    transport: "http",
    envVars: ["CLIPROXYAPI_MODELS_URL", "CLIPROXYAPI_TOKEN"],
    integrated: false,
    fields: [],
    reason: "unauthenticated /v1/models returned 401 on this host and no CLIPROXYAPI_* env is configured; the only usage surface, GET /v0/management/usage-queue, pops records (destructive), so there is no safe read path",
  },
  {
    id: "engram",
    owner: "Engram memory store (engram CLI / MCP)",
    transport: "cli",
    envVars: ["ENGRAM_TOKEN"],
    integrated: false,
    fields: [],
    reason: "memory store: records observations/sessions, emits no provider/model token, latency or cost measurements",
  },
  {
    id: "research-benchmark-artifacts",
    owner: "references/benchmarks and reports/ artifacts (scripts/ingest-benchmarks.mjs)",
    transport: "file",
    envVars: [],
    integrated: false,
    fields: [],
    reason: "dated benchmark summaries, not per-request observations; rows are task aggregates with their own schema (see references/research/2026-12-10-workflow-telemetry-audit.md)",
  },
];

const str = (v) => (typeof v === "string" && v ? v : null);
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const firstNum = (...vs) => { for (const v of vs) { const n = num(v); if (n !== null) return n; } return null; };
const firstStr = (...vs) => { for (const v of vs) { const s = str(v); if (s) return s; } return null; };

function isoTimestamp(value) {
  if (typeof value === "number" && Number.isFinite(value)) return new Date(value).toISOString();
  if (str(value) && Number.isFinite(Date.parse(value))) return new Date(value).toISOString();
  return null;
}

// availability: 'present' | 'absent' | 'unreachable' | 'unknown'. Callers pass
// measured presence (file exists / env configured); nothing here probes the
// network, so an unmeasured source stays 'unknown', never guessed present.
export function resolveTelemetrySources({ env = process.env, availability = {} } = {}) {
  const isKeeperConfigured = keeperConfigured(env);
  const measured = {
    "pi-session-jsonl": availability.pi ?? "unknown",
    "agent-beacon": availability.beacon ?? "unknown",
    "cpa-usage-keeper": availability.keeper ?? (isKeeperConfigured ? "unknown" : "absent"),
    "cliproxyapi-gateway": availability.gateway ?? "unknown",
    engram: availability.engram ?? "unknown",
    "research-benchmark-artifacts": availability.artifacts ?? "unknown",
  };
  return TELEMETRY_SOURCES.map((source) => ({
    id: source.id,
    owner: source.owner,
    transport: source.transport,
    availability: measured[source.id] ?? "unknown",
    fields: source.fields,
    envVars: source.envVars,
    integrated: source.integrated,
    ...(source.reason ? { reason: source.reason } : {}),
    ...(source.id === "cpa-usage-keeper" && !isKeeperConfigured
      ? { reason: `requires ${KEEPER_ENV.url} + ${KEEPER_ENV.token}; unauthenticated GET /api/v1/usage/events returned 401 on this host (2026-12-10 probe)` }
      : {}),
  }));
}

export function defaultBeaconPresent(paths) {
  return paths.some((p) => { try { return existsSync(p); } catch { return false; } });
}

export function defaultPiSessionsPresent(sessionsDir) {
  const dir = sessionsDir ?? join(process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent"), "sessions");
  try { return statSync(dir).isDirectory(); } catch { return false; }
}

// One normalized observation. `source` selects the raw-shape mapping:
// pi-session-jsonl entries wrap the message ({timestamp, message:{...}}),
// agent-beacon events carry gen_ai.usage, keeper/gateway rows are flat.
// Fields a source does not literally emit stay null and land in
// missingFields. outputTps is never derived from output/duration.
export function normalizeObservation(raw, { source } = {}) {
  if (!raw || typeof raw !== "object") return null;
  const message = raw.message && typeof raw.message === "object" ? raw.message : {};
  const isPi = source === "pi-session-jsonl" || (message.role === "assistant" && message.usage && typeof message.usage === "object");
  const usage = isPi ? (message.usage ?? {}) : (raw.gen_ai?.usage ?? raw.usage ?? raw);
  const cost = usage.cost && typeof usage.cost === "object" ? usage.cost : {};
  const provider = isPi ? str(message.provider) : (str(raw.provider) ?? null);
  const model = isPi ? str(message.model) : str(raw.model);
  const effort = isPi
    ? firstStr(message.thinkingLevel, message.reasoning_effort, message.reasoningEffort, raw.reasoning_effort)
    : firstStr(raw.reasoning_effort, raw.reasoningEffort, raw.effort, raw.thinkingLevel);
  const role = firstStr(raw.role, message.role === "assistant" ? null : message.role);
  const timestamp = isoTimestamp(raw.timestamp ?? message.timestamp ?? raw.ts);

  // Pi usage.input is uncached input (cacheRead separate; CP-07 audit).
  // Keeper input_tokens INCLUDES cached tokens, so it never maps here.
  // Beacon input_tokens semantics are "as reported" and unproven (CP-07),
  // so it stays null instead of being relabelled uncached.
  const inputUncached = isPi ? num(usage.input) : null;
  const outputTokens = num(usage.output ?? usage.output_tokens);
  const cacheRead = firstNum(usage.cacheRead, usage.cache_read_tokens, usage.cache_read?.input_tokens, usage.cacheReadTokens);
  const cacheWrite = firstNum(usage.cacheWrite, usage.cache_creation_tokens, usage.cache_creation?.input_tokens, usage.cacheWriteTokens, usage.cache_creation_input_tokens);
  // Duration: Pi emits durationMs per assistant message; Keeper latency_ms
  // is per-request gateway latency (CP-07), mapped only for keeper rows.
  const durationMs = firstNum(message.durationMs, raw.durationMs, source === "cpa-usage-keeper" ? raw.latency_ms : null);
  const ttftMs = firstNum(raw.ttft_ms, raw.ttftMs);
  const outputTps = firstNum(raw.output_tps, raw.outputTps, raw.tokens_per_second);
  const retries = firstNum(raw.retries, raw.retry_count, raw.retryCount);

  let error = null;
  if (typeof raw.error === "string" && raw.error) error = raw.error;
  else if (typeof message.errorMessage === "string" && message.errorMessage) error = message.errorMessage;
  else if (raw.failed === true) error = num(raw.status_code) !== null ? `failed status_code=${raw.status_code}` : "failed";
  else if (isPi && message.stopReason === "error") error = firstStr(message.rawStopReason, message.stopReason);
  else if (num(raw.status_code) !== null && raw.status_code >= 400) error = `status_code=${raw.status_code}`;

  const costValue = firstNum(cost.total, usage.cost_usd, raw.cost_usd);
  const providerAccountedTokens = firstNum(usage.totalTokens, usage.total_tokens, raw.total_tokens);
  const providerAccounted = {};
  if (providerAccountedTokens !== null) providerAccounted.tokens = providerAccountedTokens;
  if (costValue !== null) providerAccounted.costEquivUsd = costValue;
  // Pi marks provider-billed cost with cost.totalFromProvider === true;
  // every other emitted cost is price-rule/API-equivalent accounting.
  const pricingBasis = costValue === null ? null
    : (isPi && cost.totalFromProvider === true ? "provider-accounted" : "api-equivalent");

  const observation = {
    source: source ?? (isPi ? "pi-session-jsonl" : "agent-beacon"),
    provider,
    model,
    effort,
    role,
    timestamp,
    ttftMs,
    outputTps,
    durationMs,
    inputUncached,
    outputTokens,
    cacheRead,
    cacheWrite,
    retries,
    error,
    providerAccounted: Object.keys(providerAccounted).length ? providerAccounted : null,
    pricingBasis,
    missingFields: [],
  };
  observation.missingFields = [
    "provider", "model", "effort", "role", "timestamp", "ttftMs", "outputTps",
    "durationMs", "inputUncached", "outputTokens", "cacheRead", "cacheWrite",
    "retries", "providerAccounted", "pricingBasis",
  ].filter((k) => observation[k] === null);
  return observation;
}

// Bound a raw list into normalized records. `total` counts every input row;
// records stop at the cap and truncated flags it explicitly.
export function normalizeObservations(rawList = [], { source, since = null, limit = OBSERVATIONS_CAP } = {}) {
  const records = [];
  let total = 0;
  for (const raw of rawList) {
    const ts = Date.parse(raw?.timestamp ?? raw?.message?.timestamp ?? "");
    if (since !== null && (!Number.isFinite(ts) || ts < since)) continue;
    total += 1;
    if (records.length >= limit) continue;
    const normalized = normalizeObservation(raw, { source });
    if (normalized) records.push(normalized);
  }
  return { records, total, truncated: total > records.length, limit };
}

// Keeper read path: only when BOTH env vars are configured, bounded <=5s,
// never throws. Absent env -> availability 'absent', zero records; any
// transport failure -> 'unreachable'. Records are normalized keeper rows.
// Keeper events contract (verified live 2026-12-12): range is REQUIRED
// (today|7d|30d; "all"/"week" rejected) and page_size must be one of
// 20|50|100 (5/10/500 -> 400 invalid page_size). The old limit-only query
// therefore always failed live with 400.
export const KEEPER_EVENT_RANGES = ["today", "7d", "30d"];
export function keeperPageSize(limit) {
  const n = Number(limit);
  if (Number.isFinite(n) && n >= 100) return 100;
  if (Number.isFinite(n) && n >= 50) return 50;
  return 20;
}
export async function fetchKeeperObservations({ env = process.env, fetchImpl = globalThis.fetch, timeoutMs = 5000, limit = 500, range = "30d" } = {}) {
  const baseUrl = str(env[KEEPER_ENV.url]);
  const auth = keeperAuthHeaders(env);
  if (!baseUrl || !auth) return { availability: "absent", records: [], total: 0, truncated: false, reason: `requires ${KEEPER_ENV.url} + (${KEEPER_ENV.token} | ${KEEPER_ENV.embedSession})` };
  const bounded = Math.min(Math.max(timeoutMs, 1), 5000);
  try {
    const url = new URL("/api/v1/usage/events", baseUrl);
    url.searchParams.set("range", KEEPER_EVENT_RANGES.includes(range) ? range : "30d");
    // shortcut: first page only (same scope as the previous limit fetch);
    // upgrade to page iteration when the usage audit needs a full window.
    url.searchParams.set("page_size", String(keeperPageSize(limit)));
    const response = await fetchImpl(url.toString(), {
      headers: { accept: "application/json", ...auth },
      signal: AbortSignal.timeout(bounded),
    });
    if (!response.ok) return { availability: "unreachable", records: [], total: 0, truncated: false, reason: `keeper returned HTTP ${response.status}` };
    const payload = await response.json();
    const rows = Array.isArray(payload) ? payload : (Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.events) ? payload.events : []);
    const { records, total, truncated } = normalizeObservations(rows, { source: "cpa-usage-keeper", limit: OBSERVATIONS_CAP });
    return { availability: "present", records, total, truncated, reason: null };
  } catch (error) {
    return { availability: "unreachable", records: [], total: 0, truncated: false, reason: `keeper read failed: ${String(error?.name ?? error).split("\n")[0]}` };
  }
}
