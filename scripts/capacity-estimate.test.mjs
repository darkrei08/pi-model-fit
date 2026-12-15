// Reporting-only capacity estimator tests (#295 / MI-R08).
// Estimates never authorize quota and must never feed quotaVerdict.
// Limits carried from MI-05: effort is unknown in the observed aggregate, and the
// sample is 2 sessions on one host, so the empirical figure is a local sample,
// not a population estimate.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  pricePerRequestUsd,
  empiricalFromObserved,
  capacityForWindows,
  coldCache,
  warmCache,
  highCache,
  multiAgent,
  longContext,
  complexReasoning,
  codingTestGeneration,
  findAllowanceEntry,
} from "./capacity-estimate.mjs";

const OBSERVED = { events: 943, sessions: 2, inputTokens: 2627753, cachedReadTokens: 170082176, outputTokens: 433192, costUsd: 1.164325 };
// Off-peak deepseek-v4.1-flash prices from references/plan-allowances.json.
const OFF_PEAK = { inputPer1M: 0.15, cachedReadPer1M: 0.003, cacheWritePer1M: 0, outputPer1M: 0.6 };
const PEAK = { inputPer1M: 0.3, cachedReadPer1M: 0.006, cacheWritePer1M: 0, outputPer1M: 1.2 };

test("findAllowanceEntry prefers the supplied billing domain and rejects ambiguous bare joins", () => {
  const allowances = { domains: {
    first: { models: { shared: { marker: "first" } } },
    second: { models: { shared: { marker: "second" } } },
  } };
  assert.equal(findAllowanceEntry(allowances, "shared", "second").entry.marker, "second");
  assert.equal(findAllowanceEntry(allowances, "shared"), null);
  assert.equal(findAllowanceEntry({ domains: { first: allowances.domains.first } }, "shared").entry.marker, "first");
});

test("MI-05 reproduction: exact repricing, cache ratio and requests per $100", () => {
  // Exact derivation: (2627753*0.15 + 170082176*0.003 + 433192*0.6) / 1e6 = 1.164324678,
  // which rounds to the recorded 1.164325 at 6 dp. Per-request cost is NOT rounded before
  // dividing the allowance: 100 / (1.164324678 / 943) = 80991.1546 requests.
  // MI-05 printed approx 80970 because it divided by a rounded per-request cost
  // (~$0.001235); the rounding delta is ~21 requests (~0.026%), documented here so the
  // exact figure is not mistaken for a disagreement.
  const result = empiricalFromObserved(OBSERVED, OFF_PEAK, 100);
  assert.equal(result.category, "EMPIRICAL_ESTIMATE");
  assert.equal(result.reportingOnly, true);
  const expectedCost = (2627753 * 0.15 + 170082176 * 0.003 + 433192 * 0.6) / 1e6;
  assert.ok(Math.abs(result.repricedCostUsd - expectedCost) < 1e-12);
  assert.ok(Math.abs(result.repricedCostUsd - 1.164325) < 1e-6);
  assert.equal(Math.round(result.repricedCostUsd * 1e6) / 1e6, 1.164325);
  assert.equal(result.crossCheck.matches, true);
  assert.equal(result.crossCheck.recordedCostUsd, 1.164325);
  assert.ok(Math.abs(result.cacheRatioPercent - 98.4785) < 1e-4);
  const expectedRequests = 100 / (expectedCost / 943);
  assert.ok(Math.abs(result.requestsPerAllowance - expectedRequests) / expectedRequests < 1e-6);
  assert.ok(Math.abs(result.requestsPerAllowance - 80991.1546) / 80991.1546 < 1e-6);
  assert.ok(result.requestsPerAllowance > 80990);
  assert.equal(result.units.requestsPerAllowance, "requests per allowanceUsd");
  assert.equal(result.perRequest.uncachedInputTokens, 2627753 / 943);
  assert.equal(result.perRequest.cachedInputTokens, 170082176 / 943);
  assert.equal(result.perRequest.outputTokens, 433192 / 943);
});

test("pricePerRequestUsd applies the per-request minimum and explicit units", () => {
  const tiny = pricePerRequestUsd({
    uncachedInput: 10, cachedInput: 0, cacheWriteTokens: 0, outputTokens: 5, billableReasoningTokens: 0,
    prices: OFF_PEAK, perRequestMinimumUsd: 0.01,
  });
  assert.equal(tiny.perRequestCostUsd, 0.01);
  assert.equal(tiny.appliedMinimumUsd, 0.01);
  assert.equal(tiny.units.perRequestCostUsd, "USD per request");
  assert.equal(tiny.units.prices, "USD per 1M tokens");
  const above = pricePerRequestUsd({
    uncachedInput: 1000000, cachedInput: 0, cacheWriteTokens: 0, outputTokens: 0, billableReasoningTokens: 0,
    prices: OFF_PEAK, perRequestMinimumUsd: 0.01,
  });
  assert.equal(above.perRequestCostUsd, 0.15);
  assert.equal(above.appliedMinimumUsd, null);
});

test("peak vs off-peak is selected only via the explicit prices parameter", () => {
  const shape = { uncachedInput: 2627753, cachedInput: 170082176, cacheWriteTokens: 0, outputTokens: 433192, billableReasoningTokens: 0 };
  const offPeak = pricePerRequestUsd({ ...shape, prices: OFF_PEAK });
  const peak = pricePerRequestUsd({ ...shape, prices: PEAK });
  assert.ok(Math.abs(peak.perRequestCostUsd - 2 * offPeak.perRequestCostUsd) < 1e-12);
});

test("billable reasoning tokens are additional output-rate tokens", () => {
  const result = pricePerRequestUsd({
    uncachedInput: 0, cachedInput: 0, cacheWriteTokens: 0, outputTokens: 100, billableReasoningTokens: 50,
    prices: { inputPer1M: 1, cachedReadPer1M: 1, cacheWritePer1M: 1, outputPer1M: 20 },
  });
  assert.equal(result.perRequestCostUsd, (150 * 20) / 1e6);
});

const SHAPE = { uncachedInput: 5000, cachedInput: 5000, cacheWriteTokens: 0, outputTokens: 100, billableReasoningTokens: 0 };
const PRICES = { inputPer1M: 10, cachedReadPer1M: 1, cacheWritePer1M: 5, outputPer1M: 20 };
const costOf = (s) => (s.uncachedInput * 10 + s.cachedInput * 1 + s.cacheWriteTokens * 5 + (s.outputTokens + s.billableReasoningTokens) * 20) / 1e6;

test("scenario transformations are deterministic and labeled SCENARIO_ESTIMATE", () => {
  const cold = coldCache(SHAPE, PRICES, 100);
  assert.equal(cold.category, "SCENARIO_ESTIMATE");
  assert.deepEqual([cold.transformed.uncachedInput, cold.transformed.cachedInput], [10000, 0]);
  assert.ok(Math.abs(cold.perRequestCostUsd - costOf(cold.transformed)) < 1e-15);
  assert.equal(cold.assumptions.cachedFractionOfInput, 0);

  const warm = warmCache(SHAPE, PRICES, 100);
  assert.deepEqual([warm.transformed.uncachedInput, warm.transformed.cachedInput], [1000, 9000]);
  assert.ok(Math.abs(warm.perRequestCostUsd - costOf(warm.transformed)) < 1e-15);
  assert.equal(warm.assumptions.cachedFractionOfInput, 0.9);

  const high = highCache(SHAPE, PRICES, 100);
  assert.deepEqual([high.transformed.uncachedInput, high.transformed.cachedInput], [100, 9900]);
  assert.ok(Math.abs(high.perRequestCostUsd - costOf(high.transformed)) < 1e-15);
  assert.equal(high.assumptions.cachedFractionOfInput, 0.99);

  const multi = multiAgent(SHAPE, PRICES, 100);
  assert.deepEqual(
    [multi.transformed.uncachedInput, multi.transformed.cachedInput, multi.transformed.outputTokens],
    [15000, 15000, 300],
  );
  assert.ok(Math.abs(multi.perRequestCostUsd - costOf(multi.transformed)) < 1e-15);
  assert.equal(multi.assumptions.agentCount, 3);

  const long = longContext(SHAPE, PRICES, 100);
  assert.deepEqual([long.transformed.uncachedInput, long.transformed.cachedInput, long.transformed.outputTokens], [20000, 20000, 100]);
  assert.ok(Math.abs(long.perRequestCostUsd - costOf(long.transformed)) < 1e-15);
  assert.equal(long.assumptions.inputScale, 4);

  const reasoning = complexReasoning(SHAPE, PRICES, 100);
  assert.equal(reasoning.transformed.billableReasoningTokens, 100);
  assert.ok(Math.abs(reasoning.perRequestCostUsd - costOf(reasoning.transformed)) < 1e-15);
  assert.equal(reasoning.assumptions.reasoningOutputMultiple, 1);

  const coding = codingTestGeneration(SHAPE, PRICES, 100);
  assert.deepEqual([coding.transformed.uncachedInput, coding.transformed.outputTokens], [7500, 200]);
  assert.ok(Math.abs(coding.perRequestCostUsd - costOf(coding.transformed)) < 1e-15);
  assert.equal(coding.assumptions.outputScale, 2);
  assert.equal(coding.assumptions.uncachedInputScale, 1.5);

  for (const result of [cold, warm, high, multi, long, reasoning, coding]) {
    assert.equal(result.reportingOnly, true);
    assert.equal(result.requestsPerAllowance, 100 / result.perRequestCostUsd);
  }
});

test("NOT_ESTIMABLE when prices are missing, plan is opaque, or shape/events are missing", () => {
  const missingPrice = pricePerRequestUsd({
    uncachedInput: 10, cachedInput: 0, cacheWriteTokens: 0, outputTokens: 1, billableReasoningTokens: 0,
    prices: { inputPer1M: null, cachedReadPer1M: 0.003, cacheWritePer1M: 0, outputPer1M: 0.6 },
  });
  assert.equal(missingPrice.category, "NOT_ESTIMABLE");
  assert.match(missingPrice.reason, /price/);
  assert.equal(missingPrice.perRequestCostUsd, null);

  const opaque = empiricalFromObserved(OBSERVED, OFF_PEAK, 100, { opaque: true });
  assert.equal(opaque.category, "NOT_ESTIMABLE");
  assert.match(opaque.reason, /opaque/);
  assert.equal(opaque.requestsPerAllowance, null);

  const noShape = empiricalFromObserved({ events: 943 }, OFF_PEAK, 100);
  assert.equal(noShape.category, "NOT_ESTIMABLE");
  assert.equal(noShape.requestsPerAllowance, null);

  const noEvents = empiricalFromObserved({ ...OBSERVED, events: 0 }, OFF_PEAK, 100);
  assert.equal(noEvents.category, "NOT_ESTIMABLE");

  const writeWithoutPrice = pricePerRequestUsd({
    uncachedInput: 0, cachedInput: 0, cacheWriteTokens: 100, outputTokens: 0, billableReasoningTokens: 0,
    prices: { inputPer1M: 0.15, cachedReadPer1M: 0.003, outputPer1M: 0.6 },
  });
  assert.equal(writeWithoutPrice.category, "NOT_ESTIMABLE");
  assert.match(writeWithoutPrice.reason, /cacheWrite/);

  const scenarioNoPrice = coldCache(SHAPE, { inputPer1M: null, cachedReadPer1M: 1, cacheWritePer1M: 5, outputPer1M: 20 }, 100);
  assert.equal(scenarioNoPrice.category, "NOT_ESTIMABLE");
  assert.equal(scenarioNoPrice.perRequestCostUsd, null);
});

test("single allowance only: an array of allowances is never summed", () => {
  const result = empiricalFromObserved(OBSERVED, OFF_PEAK, [100, 15]);
  assert.equal(result.category, "NOT_ESTIMABLE");
  assert.match(result.reason, /single allowance/);
});

test("cross-check flags a recorded cost that disagrees with repricing", () => {
  const result = empiricalFromObserved({ ...OBSERVED, costUsd: 2 }, OFF_PEAK, 100);
  assert.equal(result.crossCheck.matches, false);
  assert.ok(Math.abs(result.crossCheck.deltaUsd - (1.164324678 - 2)) < 1e-9);
});

test("windows are applied only when the caller supplies published windows", () => {
  const applied = capacityForWindows(1000, { "5h": 0.2, weekly: 0.5, monthly: 1 });
  assert.equal(applied.category, "OFFICIAL_LIMIT");
  assert.equal(applied.reportingOnly, true);
  assert.equal(applied.windows["5h"].requests, 200);
  assert.equal(applied.windows.weekly.requests, 500);
  assert.equal(applied.windows.monthly.requests, 1000);
  assert.equal(applied.windows["5h"].fraction, 0.2);

  const absent = capacityForWindows(1000);
  assert.equal(absent.category, "NOT_ESTIMABLE");
  assert.equal(absent.windows, null);
  assert.match(absent.reason, /published windows/);

  const invalid = capacityForWindows(1000, { monthly: 1.5 });
  assert.equal(invalid.category, "NOT_ESTIMABLE");
  assert.equal(invalid.windows, null);
});

// B1 RED: an explicit domain must never borrow a sole observation that is
// explicitly attributed to another domain (row.domain or route prefix).
// Only a legacy unqualified row whose model is unique to the requested
// domain in the allowances may be borrowed.
function runCapacityCli({ allowances, observed, domain = null }) {
  const dir = mkdtempSync(join(tmpdir(), "capacity-b1-"));
  try {
    const allowancesPath = join(dir, "allowances.json");
    const observedPath = join(dir, "observed.json");
    writeFileSync(allowancesPath, JSON.stringify(allowances));
    writeFileSync(observedPath, JSON.stringify(observed));
    const argv = ["scripts/capacity-estimate.mjs", "--observed", observedPath, "--model", "shared-model", "--allowance-usd", "100", "--plan-allowances", allowancesPath];
    if (domain) argv.push("--domain", domain);
    const run = spawnSync(process.execPath, argv, { encoding: "utf8" });
    return JSON.parse(run.stdout);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const priceEntry = { price: { input: 1, cachedRead: 0.1, output: 2 } };
const observedRow = (over = {}) => ({ model: "shared-model", events: 10, sessions: 1, inputTokens: 1000, cacheReadTokens: 100, outputTokens: 100, ...over });

test("B1: explicit domain A + sole observation domain B is NOT_ESTIMABLE", () => {
  const allowances = { domains: { "domain-a": { models: { "shared-model": priceEntry } }, "domain-b": { models: { "shared-model": priceEntry } } } };
  const out = runCapacityCli({ allowances, observed: { models: [observedRow({ domain: "domain-b" })] }, domain: "domain-a" });
  assert.equal(out.category, "NOT_ESTIMABLE");
});

test("B1: explicit domain A + sole observation route of domain B is NOT_ESTIMABLE", () => {
  const allowances = { domains: { "domain-a": { models: { "shared-model": priceEntry } }, "domain-b": { models: { "shared-model": priceEntry } } } };
  const out = runCapacityCli({ allowances, observed: { models: [observedRow({ route: "domain-b/shared-model" })] }, domain: "domain-a" });
  assert.equal(out.category, "NOT_ESTIMABLE");
});

test("B1: explicit domain A + sole unqualified legacy row + model unique to A is estimable", () => {
  const allowances = { domains: { "domain-a": { models: { "shared-model": priceEntry } } } };
  const out = runCapacityCli({ allowances, observed: { models: [observedRow()] }, domain: "domain-a" });
  assert.equal(out.category, "EMPIRICAL_ESTIMATE");
});

test("B1: explicit domain A + sole unqualified row + model in 2 allowance domains is NOT_ESTIMABLE", () => {
  const allowances = { domains: { "domain-a": { models: { "shared-model": priceEntry } }, "domain-b": { models: { "shared-model": priceEntry } } } };
  const out = runCapacityCli({ allowances, observed: { models: [observedRow()] }, domain: "domain-a" });
  assert.equal(out.category, "NOT_ESTIMABLE");
});

test("B1: explicit domain A + observation with conflicting domain/route fields is NOT_ESTIMABLE", () => {
  const allowances = { domains: { "domain-a": { models: { "shared-model": priceEntry } }, "domain-b": { models: { "shared-model": priceEntry } } } };
  const conflict1 = runCapacityCli({ allowances, observed: { models: [observedRow({ domain: "domain-b", route: "domain-a/shared-model" })] }, domain: "domain-a" });
  assert.equal(conflict1.category, "NOT_ESTIMABLE");
  const conflict2 = runCapacityCli({ allowances, observed: { models: [observedRow({ domain: "domain-a", route: "domain-b/shared-model" })] }, domain: "domain-a" });
  assert.equal(conflict2.category, "NOT_ESTIMABLE");
});

test("B1: without explicit domain the unique sole match is kept", () => {
  const allowances = { domains: { "domain-b": { models: { "shared-model": priceEntry } } } };
  const out = runCapacityCli({ allowances, observed: { models: [observedRow({ domain: "domain-b" })] } });
  assert.equal(out.category, "EMPIRICAL_ESTIMATE");
});

test("unknown-effort flag is echoed but does not change arithmetic", () => {
  const plain = empiricalFromObserved(OBSERVED, OFF_PEAK, 100);
  const unknown = empiricalFromObserved(OBSERVED, OFF_PEAK, 100, { effortUnknown: true, effort: "unknown" });
  assert.equal(unknown.requestsPerAllowance, plain.requestsPerAllowance);
  assert.equal(unknown.repricedCostUsd, plain.repricedCostUsd);
  assert.equal(unknown.inputs.effortUnknown, true);
  assert.equal(unknown.inputs.effort, "unknown");
  assert.equal(plain.inputs.effortUnknown, false);

  const priced = pricePerRequestUsd({
    uncachedInput: 100, cachedInput: 0, cacheWriteTokens: 0, outputTokens: 10, billableReasoningTokens: 0,
    prices: OFF_PEAK, effortUnknown: true,
  });
  assert.equal(priced.effortUnknown, true);
  assert.ok(Math.abs(priced.perRequestCostUsd - (100 * 0.15 + 10 * 0.6) / 1e6) < 1e-15);
});
