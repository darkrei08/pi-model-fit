import assert from "node:assert/strict";
import test from "node:test";
import { fetchKeeperObservations, normalizeObservation, resolveTelemetrySources } from "./lib/telemetry-sources.mjs";

const piEntry = (over = {}) => ({
  timestamp: "2026-12-10T10:00:00.000Z",
  message: {
    role: "assistant", provider: "opencode-go", model: "deepseek-v4.1-flash",
    thinkingLevel: "high", durationMs: 1234, stopReason: "stop",
    usage: { input: 100, output: 40, cacheRead: 900, cacheWrite: 0, reasoning: 5, totalTokens: 1045, cost: { input: 0.1, output: 0.2, cacheRead: 0, cacheWrite: 0, total: 0.3, totalFromProvider: false } },
    ...over,
  },
});

test("Pi JSONL normalizes literally emitted fields; cost stays api-equivalent", () => {
  const obs = normalizeObservation(piEntry(), { source: "pi-session-jsonl" });
  assert.equal(obs.provider, "opencode-go");
  assert.equal(obs.model, "deepseek-v4.1-flash");
  assert.equal(obs.effort, "high");
  assert.equal(obs.role, null);
  assert.equal(obs.timestamp, "2026-12-10T10:00:00.000Z");
  assert.equal(obs.durationMs, 1234);
  assert.equal(obs.inputUncached, 100);
  assert.equal(obs.outputTokens, 40);
  assert.equal(obs.cacheRead, 900);
  assert.equal(obs.cacheWrite, 0);
  assert.equal(obs.providerAccounted.tokens, 1045);
  assert.equal(obs.providerAccounted.costEquivUsd, 0.3);
  assert.equal(obs.pricingBasis, "api-equivalent");
  assert.equal(obs.ttftMs, null);
  assert.equal(obs.outputTps, null);
  assert.equal(obs.retries, null);
  assert.equal(obs.error, null);
  assert.ok(obs.missingFields.includes("role"));
  assert.ok(obs.missingFields.includes("ttftMs"));
  assert.ok(!obs.missingFields.includes("inputUncached"));
});

test("Pi provider-accounted cost keeps its literal basis; TPS is never derived", () => {
  const entry = piEntry();
  entry.message.usage.cost.totalFromProvider = true;
  const obs = normalizeObservation(entry, { source: "pi-session-jsonl" });
  assert.equal(obs.pricingBasis, "provider-accounted");
  assert.equal(obs.providerAccounted.costEquivUsd, 0.3);
  assert.equal(obs.outputTps, null);
});

test("Pi error stopReason becomes an error string, others stay null", () => {
  const entry = piEntry({ stopReason: "error", rawStopReason: "provider_error" });
  assert.equal(normalizeObservation(entry, { source: "pi-session-jsonl" }).error, "provider_error");
  assert.equal(normalizeObservation(piEntry({ stopReason: "toolUse" }), { source: "pi-session-jsonl" }).error, null);
});

test("Beacon event maps nested cache fields; input stays null (semantics unproven)", () => {
  const obs = normalizeObservation({
    timestamp: "2026-12-09T00:00:00.000Z", model: "gpt-x", harness: { name: "pi" }, session: { id: "s1" },
    gen_ai: { usage: { input_tokens: 100, output_tokens: 10, cache_read: { input_tokens: 5 }, cache_creation: { input_tokens: 2 }, cost_usd: 0.25, reasoning: { output_tokens: 3 } } },
  }, { source: "agent-beacon" });
  assert.equal(obs.provider, null);
  assert.equal(obs.model, "gpt-x");
  assert.equal(obs.inputUncached, null);
  assert.ok(obs.missingFields.includes("inputUncached"));
  assert.equal(obs.outputTokens, 10);
  assert.equal(obs.cacheRead, 5);
  assert.equal(obs.cacheWrite, 2);
  assert.equal(obs.providerAccounted.costEquivUsd, 0.25);
  assert.equal(obs.providerAccounted.tokens, undefined);
  assert.equal(obs.pricingBasis, "api-equivalent");
  assert.equal(obs.durationMs, null);
});

test("Keeper row maps ttft/latency and reasoning_effort; cache-inclusive input never becomes uncached", () => {
  const obs = normalizeObservation({
    provider: "openai-codex", model: "gpt-x", reasoning_effort: "high", timestamp: "2026-12-10T09:00:00.000Z",
    ttft_ms: 250, latency_ms: 900, input_tokens: 1000, output_tokens: 50, cache_read_tokens: 800,
    cache_creation_tokens: 0, total_tokens: 1050, cost_usd: 1.5, cost_available: true, failed: false, status_code: 200,
  }, { source: "cpa-usage-keeper" });
  assert.equal(obs.effort, "high");
  assert.equal(obs.ttftMs, 250);
  assert.equal(obs.durationMs, 900);
  assert.equal(obs.inputUncached, null);
  assert.equal(obs.cacheRead, 800);
  assert.equal(obs.providerAccounted.tokens, 1050);
  assert.equal(obs.providerAccounted.costEquivUsd, 1.5);
  assert.equal(obs.pricingBasis, "api-equivalent");
  assert.equal(obs.error, null);
});

test("Keeper failed row surfaces a literal error; no invented quota anywhere", () => {
  const obs = normalizeObservation({ model: "m", failed: true, status_code: 429, timestamp: "2026-12-10T09:00:00.000Z" }, { source: "cpa-usage-keeper" });
  assert.equal(obs.error, "failed status_code=429");
  assert.equal(obs.providerAccounted, null);
  assert.equal(obs.pricingBasis, null);
  assert.ok(obs.missingFields.includes("providerAccounted"));
});

test("registry resolves availability from measured presence and env names only", () => {
  const absent = resolveTelemetrySources({ env: {}, availability: { beacon: "absent", pi: "absent" } });
  const keeper = absent.find((s) => s.id === "cpa-usage-keeper");
  assert.equal(keeper.availability, "absent");
  assert.match(keeper.reason, /CPA_USAGE_KEEPER_URL/);
  const gateway = absent.find((s) => s.id === "cliproxyapi-gateway");
  assert.equal(gateway.integrated, false);
  assert.ok(gateway.reason.includes("usage-queue"));
  const configured = resolveTelemetrySources({ env: { CPA_USAGE_KEEPER_URL: "http://127.0.0.1:8080", CPA_USAGE_KEEPER_TOKEN: "x" } });
  assert.equal(configured.find((s) => s.id === "cpa-usage-keeper").availability, "unknown");
  assert.equal(resolveTelemetrySources({ env: {} })[0].availability, "unknown");
});

test("keeper fetch without env degrades to absent and never calls fetch", async () => {
  let called = false;
  const result = await fetchKeeperObservations({ env: {}, fetchImpl: async () => { called = true; } });
  assert.equal(result.availability, "absent");
  assert.equal(called, false);
  assert.deepEqual(result.records, []);
});

test("keeper fetch normalizes rows from a fake transport and degrades on failure", async () => {
  const env = { CPA_USAGE_KEEPER_URL: "http://keeper.invalid", CPA_USAGE_KEEPER_TOKEN: "t" };
  const ok = await fetchKeeperObservations({
    env,
    fetchImpl: async (url, opts) => {
      assert.match(url, /\/api\/v1\/usage\/events/);
      assert.equal(opts.signal instanceof AbortSignal, true);
      return { ok: true, json: async () => ({ data: [{ provider: "p", model: "m", ttft_ms: 10, latency_ms: 20, output_tokens: 3, timestamp: "2026-12-10T00:00:00.000Z" }] }) };
    },
  });
  assert.equal(ok.availability, "present");
  assert.equal(ok.records[0].ttftMs, 10);
  const down = await fetchKeeperObservations({ env, fetchImpl: async () => { throw new Error("boom"); } });
  assert.equal(down.availability, "unreachable");
  assert.deepEqual(down.records, []);
  const http401 = await fetchKeeperObservations({ env, fetchImpl: async () => ({ ok: false, status: 401 }) });
  assert.equal(http401.availability, "unreachable");
  assert.match(http401.reason, /401/);
});

// Fake upstream honoring the pinned Keeper source contract (fork 65449637):
// envelope {events,total_count,page,page_size,total_pages,next_cursor,has_more},
// cursor_mode walk (cursor = last row id, ORDER timestamp DESC, id DESC),
// total_count only on the first cursor request (later pages report -1 upstream).
function keeperFake({ rows, overlap = 0, skip = 0, failAtRequest = null, pageMode = false, omitTotal = false, ignoreCursor = false, totalOverride = null, repeatCursor = false, hasMorePastTotalPages = false } = {}) {
  const seen = [];
  let requests = 0;
  const fetchImpl = async (url) => {
    requests += 1;
    const u = new URL(url);
    seen.push(u);
    if (failAtRequest === requests) return { ok: false, status: 500 };
    const pageSize = Number(u.searchParams.get("page_size") ?? "100");
    const cursor = pageMode || ignoreCursor ? null : u.searchParams.get("cursor");
    let start = 0;
    if (cursor) start = rows.findIndex((r) => r.id === cursor) + 1;
    else if (u.searchParams.get("page")) start = (Number(u.searchParams.get("page")) - 1) * pageSize;
    if (overlap > 0 && requests > 1) start = Math.max(0, start - overlap);
    if (skip > 0 && requests > 1) start += skip;
    const pageRows = rows.slice(start, start + pageSize);
    const hasMore = pageMode && hasMorePastTotalPages ? start + pageRows.length >= rows.length : start + pageRows.length < rows.length;
    const totalCount = omitTotal ? undefined : totalOverride ?? (pageMode || ignoreCursor || requests === 1 ? rows.length : -1);
    return { ok: true, status: 200, json: async () => ({
      events: pageRows,
      total_count: totalCount,
      page: cursor ? 1 : Number(u.searchParams.get("page") ?? "1"),
      page_size: pageSize,
      total_pages: totalCount > 0 ? Math.ceil(rows.length / pageSize) : 0,
      ...(hasMore && pageRows.length && !pageMode ? { next_cursor: repeatCursor ? rows[Math.min(pageSize, rows.length) - 1].id : pageRows[pageRows.length - 1].id } : {}),
      has_more: pageMode ? (hasMorePastTotalPages ? hasMore : false) : ignoreCursor ? false : hasMore,
    }) };
  };
  return { fetchImpl, seen, requests: () => requests };
}
const keeperRows = (n) => Array.from({ length: n }, (_, i) => ({
  id: String(n - i), provider: "p", model: "m", output_tokens: n - i,
  timestamp: new Date(Date.UTC(2026, 11, 12) - i * 1000).toISOString(),
}));
const keeperEnv = { CPA_USAGE_KEEPER_URL: "http://keeper.invalid", CPA_USAGE_KEEPER_TOKEN: "t" };

test("keeper pagination: cursor walk returns every row when the window fits the limit", async () => {
  const fake = keeperFake({ rows: keeperRows(250) });
  const r = await fetchKeeperObservations({ env: keeperEnv, fetchImpl: fake.fetchImpl });
  assert.equal(r.availability, "present");
  assert.equal(r.records.length, 250);
  assert.equal(r.total, 250);
  assert.equal(r.truncated, false);
  assert.equal(fake.requests(), 3);
  assert.equal(fake.seen[0].searchParams.get("cursor_mode"), "true");
  assert.ok(fake.seen[1].searchParams.get("cursor"));
  assert.equal(fake.seen[1].searchParams.get("cursor_mode"), "true");
  assert.deepEqual(r.records.map((o) => o.outputTokens), Array.from({ length: 250 }, (_, i) => 250 - i));
});

test("keeper pagination: stops at the record limit and surfaces upstream total + truncated", async () => {
  const fake = keeperFake({ rows: keeperRows(1200) });
  const r = await fetchKeeperObservations({ env: keeperEnv, fetchImpl: fake.fetchImpl });
  assert.equal(r.availability, "present");
  assert.equal(r.records.length, 500);
  assert.equal(r.total, 1200);
  assert.equal(r.truncated, true);
  assert.equal(r.truncationKind, "bound", "#244-6 record-limit stop is tagged bound");
  assert.match(r.reason, /limit/);
  assert.equal(fake.requests(), 5);
});

test("keeper pagination: overlapping pages are deduped by id, order preserved", async () => {
  const fake = keeperFake({ rows: keeperRows(250), overlap: 20 });
  const r = await fetchKeeperObservations({ env: keeperEnv, fetchImpl: fake.fetchImpl, limit: 500 });
  assert.equal(r.availability, "present");
  assert.equal(r.records.length, 250);
  assert.equal(new Set(r.records.map((o) => o.outputTokens)).size, 250);
  assert.deepEqual(r.records.map((o) => o.outputTokens), Array.from({ length: 250 }, (_, i) => 250 - i));
});

test("keeper pagination: failure on a later page is a loud unreachable, never a silent partial", async () => {
  const fake = keeperFake({ rows: keeperRows(250), failAtRequest: 2 });
  const r = await fetchKeeperObservations({ env: keeperEnv, fetchImpl: fake.fetchImpl });
  assert.equal(r.availability, "unreachable");
  assert.deepEqual(r.records, []);
  assert.match(r.reason, /page 2/);
  assert.match(r.reason, /500/);
});

test("keeper pagination: hard page cap stops the walk and surfaces truncation", async () => {
  const fake = keeperFake({ rows: keeperRows(1200) });
  const r = await fetchKeeperObservations({ env: keeperEnv, fetchImpl: fake.fetchImpl, limit: 5000, maxPages: 2 });
  assert.equal(r.availability, "present");
  assert.equal(r.records.length, 200);
  assert.equal(r.total, 1200);
  assert.equal(r.truncated, true);
  assert.match(r.reason, /page cap/);
  assert.equal(fake.requests(), 2);
});

test("keeper pagination: bound stop without an upstream total still reports truncated", async () => {
  const fake = keeperFake({ rows: keeperRows(1200), omitTotal: true });
  const r = await fetchKeeperObservations({ env: keeperEnv, fetchImpl: fake.fetchImpl });
  assert.equal(r.availability, "present");
  assert.equal(r.records.length, 500);
  assert.equal(r.truncated, true);
  assert.match(r.reason, /limit/);
});

test("keeper pagination: page-mode server (no cursor support) still walks via total_pages", async () => {
  const fake = keeperFake({ rows: keeperRows(250), pageMode: true });
  const r = await fetchKeeperObservations({ env: keeperEnv, fetchImpl: fake.fetchImpl });
  assert.equal(r.availability, "present");
  assert.equal(r.records.length, 250);
  assert.equal(r.total, 250);
  assert.equal(r.truncated, false);
  assert.equal(fake.requests(), 3);
  assert.equal(fake.seen[1].searchParams.get("page"), "2");
});

test("keeper pagination: repeated next_cursor is a loud unreachable, never a fallback sample", async () => {
  const fake = keeperFake({ rows: keeperRows(250), repeatCursor: true });
  const r = await fetchKeeperObservations({ env: keeperEnv, fetchImpl: fake.fetchImpl });
  assert.equal(r.availability, "unreachable");
  assert.deepEqual(r.records, []);
  assert.match(r.reason, /page 2/);
  assert.match(r.reason, /next_cursor did not advance/);
});

test("keeper pagination: page-mode server emitting next_cursor latches page fallback and never follows it", async () => {
  const fake = keeperFake({ rows: keeperRows(250), ignoreCursor: true });
  const r = await fetchKeeperObservations({ env: keeperEnv, fetchImpl: fake.fetchImpl });
  assert.equal(r.availability, "present");
  assert.equal(r.records.length, 250);
  assert.equal(r.total, 250);
  assert.equal(r.truncated, false);
  assert.equal(fake.requests(), 3);
  assert.ok(fake.seen.some((u) => u.searchParams.get("page") === "2"));
  for (const [i, u] of fake.seen.slice(1).entries()) {
    assert.equal(u.searchParams.get("page"), String(i + 2));
    assert.equal(u.searchParams.get("cursor_mode"), null);
    assert.equal(u.searchParams.get("cursor"), null);
  }
});

test("keeper pagination: has_more=false ends a cursor walk even when an earlier total was larger", async () => {
  const fake = keeperFake({ rows: keeperRows(250), totalOverride: 9999 });
  const r = await fetchKeeperObservations({ env: keeperEnv, fetchImpl: fake.fetchImpl });
  assert.equal(r.availability, "present");
  assert.equal(r.records.length, 250);
  assert.equal(fake.requests(), 3);
});

test("keeper pagination: final page overshooting the record cap still names the limit", async () => {
  const fake = keeperFake({ rows: keeperRows(600) });
  const r = await fetchKeeperObservations({ env: keeperEnv, fetchImpl: fake.fetchImpl, limit: 550 });
  assert.equal(r.availability, "present");
  assert.equal(r.records.length, 550);
  assert.equal(r.total, 600);
  assert.equal(r.truncated, true);
  assert.match(r.reason, /record limit \(550\)/);
});

test("keeper pagination: page fallback does not page past total_pages when drift leaves unique<total", async () => {
  const fake = keeperFake({ rows: keeperRows(250), pageMode: true, skip: 20 });
  const r = await fetchKeeperObservations({ env: keeperEnv, fetchImpl: fake.fetchImpl });
  assert.equal(r.availability, "present");
  assert.equal(r.records.length, 230);
  assert.equal(r.total, 250);
  assert.equal(r.truncated, true);
  assert.match(r.reason, /upstream total_count 250 exceeds 230 fetched records \(complete walk\)/);
  assert.equal(r.truncationKind, "incoherent", "#244-6 complete-walk incoherent total is tagged incoherent");
  assert.equal(fake.requests(), 3);
});

test("keeper pagination: page-fallback has_more past total_pages does not extend the walk (LOW-1)", async () => {
  const fake = keeperFake({ rows: keeperRows(250), pageMode: true, hasMorePastTotalPages: true, totalOverride: 300 });
  const r = await fetchKeeperObservations({ env: keeperEnv, fetchImpl: fake.fetchImpl });
  assert.equal(r.availability, "present");
  assert.equal(r.records.length, 250);
  assert.equal(r.total, 300);
  assert.equal(r.truncated, true);
  assert.equal(fake.requests(), 3);
  assert.match(r.reason, /upstream total_count 300 exceeds 250 fetched records \(complete walk\)/);
});

test("keeper pagination: legacy envelope-free payload stays a single complete page", async () => {
  let calls = 0;
  const r = await fetchKeeperObservations({
    env: keeperEnv,
    fetchImpl: async () => { calls += 1; return { ok: true, json: async () => ({ events: [{ provider: "p", model: "m", output_tokens: 3, timestamp: "2026-12-12T00:00:00.000Z" }] }) }; },
  });
  assert.equal(r.availability, "present");
  assert.equal(r.records.length, 1);
  assert.equal(r.total, 1);
  assert.equal(r.truncated, false);
  assert.equal(calls, 1);
});

test("keeper events live contract: range required, page_size in {20,50,100}", async () => {
  const env = { CPA_USAGE_KEEPER_URL: "http://keeper.invalid", CPA_USAGE_KEEPER_TOKEN: "t" };
  const seen = [];
  const fetchImpl = async (url) => { seen.push(new URL(url)); return { ok: true, json: async () => ({ events: [] }) }; };
  await fetchKeeperObservations({ env, fetchImpl });
  assert.equal(seen[0].searchParams.get("range"), "30d");
  assert.equal(seen[0].searchParams.get("page_size"), "100");
  assert.equal(seen[0].searchParams.get("limit"), null);
  await fetchKeeperObservations({ env, fetchImpl, limit: 10, range: "today" });
  assert.equal(seen[1].searchParams.get("page_size"), "20");
  assert.equal(seen[1].searchParams.get("range"), "today");
  await fetchKeeperObservations({ env, fetchImpl, limit: 60, range: "bogus" });
  assert.equal(seen[2].searchParams.get("page_size"), "50");
  assert.equal(seen[2].searchParams.get("range"), "30d");
});
