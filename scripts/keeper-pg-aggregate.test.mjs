import assert from "node:assert/strict";
import test from "node:test";
import { aggregateRequests, buildAggregate, collapseRequests } from "./lib/keeper-pg-aggregate.mjs";
import { acquireRows, buildSql, main, parseArgs } from "./keeper-pg-aggregate.mjs";

// Cumulative stream chunks for one request: input grows with id.
const chunks = (requestId, values, extra = {}) => values.map((input, index) => ({
  id: (extra.baseId ?? 1) + index,
  request_id: requestId,
  provider: "codex",
  model: "gpt-5.6-luna",
  session_id: `session-${requestId}`,
  failed: false,
  cost_available: true,
  cost_usd: "0.01",
  latency_ms: "1000",
  ttft_ms: "200",
  input_tokens: String(input),
  output_tokens: String(10 * (index + 1)),
  reasoning_tokens: "0",
  cache_read_tokens: String(input - 100),
  cache_creation_tokens: "0",
  total_tokens: String(input + 10 * (index + 1)),
  timestamp: "2026-12-01T00:00:00Z",
  ...extra,
}));

test("cumulative chunk rows collapse to one request and do not inflate tokens", () => {
  const requests = collapseRequests(chunks("req-1", [100, 200, 300]));
  assert.equal(requests.length, 1);
  assert.equal(requests[0].input_tokens, 300);
  assert.equal(requests[0].output_tokens, 30);
  assert.equal(requests[0].chunks, 3);
  const [row] = aggregateRequests(requests);
  assert.equal(row.requests, 1);
  assert.equal(row.inputTokens, 300);
});

test("a non-monotonic request keeps only the terminal attempt", () => {
  const requests = collapseRequests(chunks("req-2", [500, 200, 300]));
  assert.equal(requests[0].input_tokens, 300);
  assert.equal(requests[0].nonMonotonic, true);
  assert.equal(requests[0].ambiguous, true);
  assert.equal(requests[0].output_tokens, 30);
});

test("a retry across credentials is flagged and never summed", () => {
  const rows = [
    ...chunks("req-7", [400], { auth_index: "cred-a" }),
    ...chunks("req-7", [700], { auth_index: "cred-b", baseId: 10 }),
  ];
  const [request] = collapseRequests(rows);
  assert.equal(request.input_tokens, 700);
  assert.equal(request.attempts, 2);
  assert.equal(request.ambiguous, true);
});

test("a failed terminal attempt claims no successful consumption", () => {
  const rows = [...chunks("req-8", [100, 900], { failed: true })];
  const [row] = aggregateRequests(collapseRequests(rows));
  assert.equal(row.requests, 1);
  assert.equal(row.successful, 0);
  assert.equal(row.failed, 1);
  assert.equal(row.inputTokens, 0);
});

test("ambiguous samples are counted separately from clean ones", () => {
  const rows = [
    ...chunks("clean", [100]),
    ...chunks("retried", [300], { baseId: 10, auth_index: "cred-a" }),
    ...chunks("retried", [200], { baseId: 20, auth_index: "cred-b" }),
  ];
  const agg = buildAggregate({ rows, maxId: 99 });
  assert.equal(agg.coverage.requests, 2);
  assert.equal(agg.coverage.ambiguousRequests, 1);
  assert.equal(agg.coverage.attempts, 3);
});

test("the same model name from two providers stays two rows", () => {
  const rows = [
    ...chunks("a", [100], { provider: "codex" }),
    ...chunks("b", [100], { provider: "openai-compatible-goat", baseId: 10 }),
  ];
  const models = aggregateRequests(collapseRequests(rows));
  assert.equal(models.length, 2);
  assert.deepEqual(models.map((row) => row.provider).sort(), ["codex", "openai-compatible-goat"]);
});

test("failed requests are counted apart and never inflate capacity", () => {
  const rows = [
    ...chunks("ok", [100]),
    ...chunks("bad", [900], { failed: true, baseId: 10 }),
  ];
  const [row] = aggregateRequests(collapseRequests(rows));
  assert.equal(row.requests, 2);
  assert.equal(row.successful, 1);
  assert.equal(row.failed, 1);
  assert.equal(row.inputTokens, 100);
});

test("subscription and billing pool stay explicit null when unknown", () => {
  const agg = buildAggregate({ rows: chunks("req-3", [100]), maxId: 99 });
  const [row] = agg.models;
  assert.equal(row.subscription, null);
  assert.equal(row.billingPool, null);
  assert.equal(row.route, null);
  assert.equal(row.domain, null);
});

test("snapshot pinning excludes rows above the recorded max id", () => {
  const rows = chunks("req-4", [100, 200]);
  const agg = buildAggregate({ rows, maxId: 1 });
  assert.equal(agg.coverage.pinnedRows, 1);
  assert.equal(agg.coverage.truncated, true);
  assert.equal(agg.models[0].inputTokens, 100);
});

test("output is deterministic across shuffled input", () => {
  const rows = [...chunks("a", [100]), ...chunks("b", [200], { baseId: 10, provider: "goat" })];
  const first = JSON.stringify(buildAggregate({ rows, maxId: 99, generatedAt: "X" }));
  const second = JSON.stringify(buildAggregate({ rows: [...rows].reverse(), maxId: 99, generatedAt: "X" }));
  assert.equal(first, second);
});

test("--help acquires nothing", () => {
  let called = false;
  const code = main(["--help"], { acquireRows: () => { called = true; return { rows: [], maxId: 0 }; } });
  assert.equal(code, 0);
  assert.equal(called, false);
});

test("secret-bearing fields never reach the output", () => {
  const rows = chunks("req-5", [100], { auth_index: "fbc1ce2107ca891f", api_key: "sk-secret", base_url: "http://user:pass@host" });
  const text = JSON.stringify(buildAggregate({ rows, maxId: 99 }));
  assert.ok(!text.includes("fbc1ce2107ca891f"));
  assert.ok(!text.includes("sk-secret"));
  assert.ok(!text.includes("user:pass"));
  assert.ok(!text.includes("req-5"));
});

test("cache ratio is null when there is no input at all", () => {
  const rows = chunks("req-6", [0]);
  const [row] = aggregateRequests(collapseRequests(rows));
  assert.equal(row.cacheRatio, null);
});

test("the SQL is read-only, bounded and parameterised from validated values", () => {
  const sql = buildSql({ since: "2026-12-01", providers: ["codex"] });
  assert.match(sql, /^begin transaction isolation level repeatable read read only;/);
  assert.match(sql, /set local statement_timeout = 30000;/);
  assert.match(sql, /timestamp >= '2026-12-01'::timestamptz/);
  assert.match(sql, /provider in \('codex'\)/);
  assert.match(sql, /commit;$/);
  assert.doesNotMatch(sql, /insert|update|delete|drop|alter/i);
});

test("--exec is required and must carry the sql placeholder", () => {
  assert.match(parseArgs(["--out", "x.json"]).error, /--exec is required/);
  assert.match(parseArgs(["--out", "x.json", "--exec", "psql -c"]).error, /placeholder/);
  assert.match(parseArgs(["--out", "x.json", "--since", "yesterday", "--exec", "psql {sql}"]).error, /ISO date/);
  assert.equal(parseArgs(["--out", "x.json", "--exec", "psql {sql}", "--provider", "codex"]).args.providers[0], "codex");
});

test("acquireRows parses the pinned id and pipe-separated rows", () => {
  // Column order is USAGE_COLUMNS: id, request_id, provider, model, auth_index,
  // session_id, reasoning_effort, reasoning_effort_sent, failed, latency_ms, ttft_ms,
  // input_tokens, output_tokens, reasoning_tokens, cache_read_tokens,
  // cache_creation_tokens, total_tokens, cost_usd, cost_available, timestamp.
  const stdout = ["BEGIN", "SET", "4242", "7|req|codex|gpt-5.6-luna|cred-a|s1|high||t|120|80|10|5|0|135|0|145|0.5|t|2026-12-01", "COMMIT"].join("\n");
  const acquired = acquireRows({ exec: "psql {sql}", sql: "select 1", run: () => stdout });
  assert.equal(acquired.maxId, 4242);
  assert.equal(acquired.rows.length, 1);
  assert.equal(acquired.rows[0].failed, true);
  assert.equal(acquired.rows[0].cost_available, true);
  assert.equal(acquired.rows[0].auth_index, "cred-a");
});

// A1: the production acquisition schema must carry auth_index, otherwise a
// cross-credential retry is invisible and every attempt looks like one request.
test("credential transitions are detectable through the real acquisition path", () => {
  const stdout = [
    "4243",
    "1|req-r|codex|gpt-5.6-luna|cred-a|s1|high||f|100|50|400|10|0|0|0|410|0.01|t|2026-12-01",
    "2|req-r|codex|gpt-5.6-luna|cred-b|s1|high||f|120|60|700|20|0|0|0|720|0.02|t|2026-12-01",
  ].join("\n");
  const acquired = acquireRows({ exec: "psql {sql}", sql: "select 1", run: () => stdout });
  const [request] = collapseRequests(acquired.rows);
  assert.equal(request.attempts, 2);
  assert.equal(request.ambiguous, true);
});

test("a failed acquisition writes nothing", () => {
  let written = false;
  const code = main(["--out", "x.json", "--exec", "psql {sql}"], {
    acquireRows: () => { throw new Error("acquisition failed: connection refused"); },
    writeFile: () => { written = true; },
  });
  assert.equal(code, 2);
  assert.equal(written, false);
});
