// Sanitized historical aggregates from a deployed Keeper PostgreSQL.
//
// Keeper persists every Redis inbox message as its own usage_events row and does
// not deduplicate request_id/event_key (internal/repository/db.go, InsertUsageEvents).
// Several rows can therefore share one request_id: stream chunks, and attempts that
// may run on a different credential or provider. Summing them double counts, and
// merging them by maximum fabricates consumption, so each (request_id, model) is
// represented by its terminal row only and retries are reported as ambiguous samples.
// The exact cumulative-counter semantics of the CPA sent1 producer are NOT verified
// from its source in this repository; the aggregation therefore claims no more than
// what the persisted rows support. Token counters behave cumulatively within one
// attempt in the observed data (checked against the deployed Keeper database).

// Describes how one request is reduced from its rows.
export const TOKEN_RULE = "terminal-row per (request_id, model), no cross-attempt merge";

// Columns the aggregate reads. Anything else in the table is ignored.
export const USAGE_COLUMNS = [
  "id",
  "request_id",
  "provider",
  "model",
  "auth_index",
  "session_id",
  "reasoning_effort",
  "reasoning_effort_sent",
  "failed",
  "latency_ms",
  "ttft_ms",
  "input_tokens",
  "output_tokens",
  "reasoning_tokens",
  "cache_read_tokens",
  "cache_creation_tokens",
  "total_tokens",
  "cost_usd",
  "cost_available",
  "timestamp",
];

const TOKEN_FIELDS = ["input_tokens", "output_tokens", "reasoning_tokens", "cache_read_tokens", "cache_creation_tokens"];

const num = (value) => (value === null || value === undefined || value === "" ? null : Number(value));
// Token columns are always numbers in the output, whatever shape they arrived in.
const token = (value) => {
  const parsed = num(value);
  return parsed === null || !Number.isFinite(parsed) ? null : parsed;
};
const sum = (rows, field) => rows.reduce((total, row) => total + (num(row[field]) ?? 0), 0);
const str = (value) => (typeof value === "string" && value ? value : null);

// One entry per (request_id, model): the terminal attempt for that model. Keeper
// writes one row per stream chunk and a request may involve several attempts on
// different credentials or providers, so the rows of one request_id are not
// interchangeable:
// - within one model the last row is the terminal attempt; its tokens already
//   include the prompt, so earlier chunks must never be added or maximized into it;
// - a retry can make counters dip (the new attempt starts lower), which is why
//   non-monotonic rows are NOT proof of retry and are not merged here;
// - a request_id can also carry a second model (a side model such as an image
//   tool, or a different model after a retry). Collapsing by request_id alone
//   silently drops that model's consumption, so each model keeps its own terminal
//   row and the request is flagged as split.
// Failed attempts are returned too (failed: true) so aggregateRequests can
// account them separately instead of discarding them as zero consumption.
export function collapseRequests(rows = []) {
  const byRequestModel = new Map();
  for (const row of rows) {
    const requestId = str(row.request_id) ?? `row-${String(row.id)}`;
    const key = `${requestId}\u0000${str(row.model) ?? "unknown"}`;
    const group = byRequestModel.get(key) ?? [];
    group.push(row);
    byRequestModel.set(key, group);
  }
  const requestIds = new Map();
  const requests = [];
  for (const group of byRequestModel.values()) {
    group.sort((a, b) => Number(a.id) - Number(b.id));
    const last = group[group.length - 1];
    const nonMonotonic = group.some((row, index) => index > 0 && TOKEN_FIELDS.some((field) => {
      const current = token(row[field]);
      const previous = token(group[index - 1][field]);
      return current !== null && previous !== null && current < previous;
    }));
    const merged = { ...last };
    for (const field of TOKEN_FIELDS) merged[field] = token(last[field]);
    const requestId = str(last.request_id);
    const credentials = new Set(group.map((row) => str(row.auth_index)).filter(Boolean));
    merged.nonMonotonic = nonMonotonic;
    merged.chunks = group.length;
    merged.attempts = credentials.size || 1;
    // A request whose terminal row is a failure still consumed upstream resource:
    // it is kept, flagged, and never counted as successful work.
    merged.failed = last.failed === true;
    merged.requestId = requestId;
    const seen = requestIds.get(requestId) ?? { models: 0, credentials: new Set() };
    seen.models += 1;
    for (const credential of credentials) seen.credentials.add(credential);
    requestIds.set(requestId, seen);
    requests.push(merged);
  }
  for (const request of requests) {
    const seen = requestIds.get(request.requestId);
    request.splitRequest = seen ? seen.models > 1 : false;
    request.requestCredentials = seen ? seen.credentials.size : request.attempts;
    request.ambiguous = request.splitRequest || request.nonMonotonic || (seen ? seen.credentials.size > 1 : request.attempts > 1);
  }
  return requests;
}

const average = (values) => {
  const finite = values.filter((value) => Number.isFinite(value));
  return finite.length ? Math.round((finite.reduce((a, b) => a + b, 0) / finite.length) * 100) / 100 : null;
};

// Aggregate the collapsed requests by the canonical attribution key.
// provider and model are the only verified dimensions available in the table;
// route, domain, subscription and billingPool stay explicit null (unknown).
export function aggregateRequests(requests = []) {
  const groups = new Map();
  for (const request of requests) {
    const provider = str(request.provider);
    const model = str(request.model);
    const key = `${provider ?? "unknown"}\u0000${model ?? "unknown"}`;
    const group = groups.get(key) ?? { provider, model, requests: [] };
    group.requests.push(request);
    groups.set(key, group);
  }
  const models = [];
  for (const { provider, model, requests: group } of groups.values()) {
    const successful = group.filter((request) => request.failed !== true);
    const failed = group.length - successful.length;
    const sessions = new Set(group.map((request) => str(request.session_id)).filter(Boolean));
    const inputTokens = sum(successful, "input_tokens");
    const cacheReadTokens = sum(successful, "cache_read_tokens");
    const costRows = successful.filter((request) => request.cost_available === true || num(request.cost_usd) !== null);
    const failedGroup = group.filter((request) => request.failed === true);
    const failedCostRows = failedGroup.filter((request) => request.cost_available === true || num(request.cost_usd) !== null);
    const inputTotal = inputTokens + cacheReadTokens;
    models.push({
      model,
      provider,
      domain: null,
      route: null,
      subscription: null,
      billingPool: null,
      sessions: sessions.size,
      requests: group.length,
      events: group.length,
      successful: successful.length,
      failed,
      inputTokens,
      outputTokens: sum(successful, "output_tokens"),
      reasoningTokens: sum(successful, "reasoning_tokens"),
      cacheReadTokens,
      cacheWriteTokens: sum(successful, "cache_creation_tokens"),
      totalTokens: sum(successful, "total_tokens"),
      costUsd: costRows.length ? Math.round(sum(costRows, "cost_usd") * 1e6) / 1e6 : null,
      costAvailable: costRows.length > 0,
      // Failed attempts are not part of the successful workload, but their tokens
      // and recorded cost were really consumed upstream. They are reported apart
      // so retry overhead is never silently treated as zero.
      failedInputTokens: sum(failedGroup, "input_tokens"),
      failedOutputTokens: sum(failedGroup, "output_tokens"),
      failedCostUsd: failedCostRows.length ? Math.round(sum(failedCostRows, "cost_usd") * 1e6) / 1e6 : null,
      failedCostAvailable: failedCostRows.length > 0,
      ttftMsAvg: average(successful.map((request) => num(request.ttft_ms))),
      latencyMsAvg: average(successful.map((request) => num(request.latency_ms))),
      cacheRatio: inputTotal > 0 ? Math.round((cacheReadTokens / inputTotal) * 1e4) / 1e4 : null,
      nonMonotonicRequests: group.filter((request) => request.nonMonotonic === true).length,
      ambiguousRequests: group.filter((request) => request.ambiguous === true).length,
      splitRequests: group.filter((request) => request.splitRequest === true).length,
      attempts: group.reduce((total, request) => total + (request.attempts ?? 1), 0),
    });
  }
  return models.sort((a, b) => (b.requests - a.requests) || String(a.provider).localeCompare(String(b.provider)) || String(a.model).localeCompare(String(b.model)));
}

export function buildAggregate({ rows = [], maxId = null, takenAt = null, generatedAt = new Date().toISOString(), since = null, until = null, source = [] } = {}) {
  const pinned = maxId === null ? rows : rows.filter((row) => Number(row.id) <= Number(maxId));
  const requests = collapseRequests(pinned);
  const models = aggregateRequests(requests);
  const first = pinned.map((row) => Date.parse(row.timestamp ?? "")).filter(Number.isFinite);
  const observation = {
    since: since ?? (first.length ? new Date(Math.min(...first)).toISOString() : null),
    until: until ?? (first.length ? new Date(Math.max(...first)).toISOString() : null),
  };
  const windowDays = observation.since && observation.until
    ? Math.max(1, Math.round((Date.parse(observation.until) - Date.parse(observation.since)) / 86400000))
    : null;
  return {
    generatedAt,
    windowDays,
    source,
    note: "Sanitized aggregate from Keeper PostgreSQL usage_events. One sample per (request_id, model) terminal attempt (stream chunks collapsed, failed attempts reported apart); no per-event rows, prompts, responses or credential identifiers.",
    tokenRule: TOKEN_RULE,
    snapshot: { maxId, takenAt },
    observation,
    coverage: {
      rawRows: rows.length,
      pinnedRows: pinned.length,
      requests: requests.length,
      providers: new Set(models.map((row) => row.provider)).size,
      models: models.length,
      nonMonotonicRequests: models.reduce((total, row) => total + row.nonMonotonicRequests, 0),
      ambiguousRequests: models.reduce((total, row) => total + row.ambiguousRequests, 0),
      splitRequests: models.reduce((total, row) => total + row.splitRequests, 0),
      failedInputTokens: models.reduce((total, row) => total + row.failedInputTokens, 0),
      failedCostUsd: models.every((row) => row.failedCostUsd === null) ? null : Math.round(models.reduce((total, row) => total + (row.failedCostUsd ?? 0), 0) * 1e6) / 1e6,
      attempts: models.reduce((total, row) => total + row.attempts, 0),
      truncated: maxId === null ? false : rows.length > pinned.length,
    },
    models,
  };
}
