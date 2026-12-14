#!/usr/bin/env node
// MI-E2E (#299): end-to-end evidence -> canonical owner -> normalized matrix
// -> selector -> recommendation -> report chain, driven through ACTUAL CLI
// handlers (command-registry runCommand: fit select / fit explain composed
// over spawn-fake matrix.mjs + quota.mjs delegates, deps seams pins /
// provenance / contextWindows / capabilitiesByRoute / quotaEvidenceByDomain),
// buildMatrixViews (the exported owner matrix.mjs --views consumes), the
// capacity-estimate owners, weekly-delta compareSnapshots and the
// weekly-refresh-outcome buildWeeklyDelta adapter. No test here calls
// selectRoute/explainFit directly: every scenario passes through at least
// one real handler/CLI-level entry point.
//
// Scenario map (ticket item -> test):
//   1  new model enters universe            -> "01 new model enters universe..."
//   2  announced deprecation distinct       -> "02 announced deprecation..."
//   3  verified retirement excluded         -> "03 verified retirement..."
//   4  lower price changes economics        -> "04 price field..."
//   5  allowance change affects capacity    -> "05 allowance 100 vs 50..."
//   6  reduced output limit                 -> "06 --min-output above maxOut..."
//   7  removed effort support               -> "07 effort below deep-reasoning..."
//   8  benchmark improvement flips selected -> "08 tb4/tps improvement..."
//   9  unavailable source not removal       -> "09 unavailable source..."
//   10 stale evidence does not authorize    -> "10 stale provenance..."
//   11 missing entitlement does not authorize -> "11 missing quota..."
//   12 cross-account isolation             -> "12 quota evidence for domain A..."
//   13 operator pin preserved               -> "13 operator pin..."
//   14 billingBoundary identical            -> "14 billingBoundariesByDomain..."
//   15 capacity never authorizes quota      -> "15 capacity estimate..."
//   16 no production writes                 -> "16 fit select without --apply..."
//
// HONEST GAPS / adaptations against current interfaces (never faked):
// - Items 2/3 (lifecycle, #299 closed): selector.mjs and explainFit now
//   share a lifecycle gate (classifier in fit-intents.mjs): verified-
//   retired rows fail and are excluded at BOTH fit select and fit explain
//   (a pin on a retired row is rejected, gate 'lifecycle'); announced
//   deprecations pass with the announced value as evidence. Item 2 proves
//   the announced row eligible at fit select with lifecycle-gate pass
//   evidence (plus actual-view passthrough and the weekly-delta class).
//   Item 3 proves pure lifecycle-only retirement (no flags marker)
//   excludes at fit select AND fit explain, with the identical row minus
//   lifecycle as negative control, a pin-on-retired rejection, and the
//   effective-date transition: the same fixture flips announced->retired
//   when deps.now crosses the effective date, at handler level.
// - Item 7 (effort support): there is no per-route supported-efforts gate
//   (contextWindows carry token counts, not efforts; capabilitiesByRoute
//   carries thinking/images booleans and the fit select handler exposes no
//   capability-demand flag). The deepest handler-level effort enforcement
//   is the deep-reasoning intent's effort-depth gate (effort >= high).
// - Item 8 (ranking): default priority is matrix order ("quality"), exposed
//   unchanged by the handlers. A benchmark improvement flips the selection
//   by making the earlier row PASS the capability gate, not by re-scoring.
// - Item 4 (price): row.price is passthrough evidence in explain/select
//   output; capacity repricing reads prices from the allowances ctx
//   (capacityFor -> pricesFromAllowanceEntry), never from row.price.
// - Item 9 (gitShow): buildWeeklyDelta's documented contract is "returns
//   file text or throws"; a throwing gitShow is the failed-refresh fake
//   (a null return parses as an empty snapshot instead). failedRefresh=true
//   with all-source-unavailable is asserted on compareSnapshots(prev, null).
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { COMMANDS, runCommand } from "./lib/command-registry.mjs";
import { buildMatrixViews } from "./matrix.mjs";
import { capacityForWindows, empiricalFromObserved } from "./capacity-estimate.mjs";
import { compareSnapshots } from "./weekly-delta.mjs";
import { buildWeeklyDelta } from "./lib/weekly-refresh-outcome.mjs";

const byName = (name) => COMMANDS.find((c) => c.name === name);
const collector = () => {
  const out = [];
  const err = [];
  return { out, err, deps: { writeOut: (t) => out.push(t), writeErr: (t) => err.push(t) } };
};

// Matrix-schema row passing every selector gate once health/quota/provenance
// seams are supplied (health marker is the documented gate-8 fixture field).
function row(overrides = {}) {
  return {
    role: "developer",
    route: "testdom/strong-model",
    effort: "high",
    domain: "testdom",
    plan: "pro",
    window5h: "—",
    week: "—",
    month: "—",
    price: "$1.00/$2.00",
    tps: 120,
    ttft: "—",
    coding: 80,
    tb4: "—",
    floor: "n/a",
    flags: "",
    health: "ok",
    maxOut: "128K",
    ...overrides,
  };
}

const FRESH_PROVENANCE = { reusableForRouting: true, state: "fresh" };
const FRESH_QUOTA = { testdom: { remaining: 10, fresh: true } };

// Fake execImpl routing by delegate script name, exactly like the existing
// MI-R03 / selector registry tests: matrix doc in, quota doc in.
function fakeExec(rows, quotaDoc = { capturedAt: "2026-12-12", domains: {}, roles: [] }) {
  const calls = [];
  const execImpl = (_file, argv) => {
    calls.push(argv);
    const doc = String(argv[0]).endsWith("quota.mjs")
      ? quotaDoc
      : { capturedAt: "2026-12-12T00:00:00.000Z", evidence: "fixture", rows };
    return { status: 0, stdout: JSON.stringify(doc) };
  };
  return { calls, execImpl };
}

// Hermetic fit select deps: every seam injected, so the handler never reads
// the live snapshot, profiles store, or quota adapters.
function selectDeps(execImpl, extra = {}) {
  return {
    execImpl,
    pins: {},
    provenance: FRESH_PROVENANCE,
    contextWindows: {},
    capabilitiesByRoute: {},
    quotaEvidenceByDomain: FRESH_QUOTA,
    getSnapshot: async () => ({ inventory: { modelsMetadata: {} } }),
    ...extra,
  };
}

async function runFitSelect(rows, { args = ["--intent", "balanced-development"], deps = {}, quotaDoc } = {}) {
  const fake = fakeExec(rows, quotaDoc);
  const c = collector();
  const code = await runCommand({
    command: byName("fit select"),
    args,
    json: true,
    deps: { ...c.deps, ...selectDeps(fake.execImpl, deps) },
  });
  return { code, parsed: JSON.parse(c.out.join("")), err: c.err.join(""), fake };
}

async function runFitExplain(rows, { args = ["--intent", "balanced-development"], deps = {}, quotaDoc } = {}) {
  const fake = fakeExec(rows, quotaDoc);
  const c = collector();
  const code = await runCommand({
    command: byName("fit explain"),
    args,
    json: true,
    deps: {
      ...c.deps,
      execImpl: fake.execImpl,
      pins: {},
      contextWindows: {},
      provenanceFreshness: FRESH_PROVENANCE,
      quotaEvidenceByDomain: FRESH_QUOTA,
      ...deps,
    },
  });
  return { code, parsed: JSON.parse(c.out.join("")), err: c.err.join(""), fake };
}

const gateOf = (candidate, name) => candidate.gates.find((g) => g.gate === name);

// buildMatrixViews ctx letting the selector pass for testdom rows.
const passingCtx = (extra = {}) => ({
  provenance: { fresh: true },
  quotaEvidenceByDomain: FRESH_QUOTA,
  allowances: {
    domains: {
      testdom: {
        billingBoundary: "one shared test pool",
        models: {
          "strong-model": { monthlyUsd: 100, price: { input: 1, output: 2, cachedRead: 0.1 } },
          "new-model": { monthlyUsd: 100, price: { input: 1, output: 2, cachedRead: 0.1 } },
        },
      },
    },
  },
  ...extra,
});

const OBSERVED = { events: 100, inputTokens: 100000, cachedReadTokens: 50000, outputTokens: 20000 };
const PRICES = { inputPer1M: 1, cachedReadPer1M: 0.1, outputPer1M: 2 };

test("01 new model enters universe: fit select + buildMatrixViews proposal include the new row", async () => {
  const rows = [
    row({ route: "testdom/old-model", coding: 20 }),
    row({ route: "testdom/new-model" }),
  ];
  const { code, parsed } = await runFitSelect(rows);
  assert.equal(code, 0);
  assert.deepEqual(parsed.eligible.map((e) => e.route), ["testdom/new-model"]);
  assert.equal(parsed.selected.route, "testdom/new-model");

  const views = buildMatrixViews(rows, passingCtx());
  assert.deepEqual(views.actual.map((r) => r.route), ["testdom/old-model", "testdom/new-model"]);
  assert.equal(views.proposal[0].selectedRoute, "testdom/new-model");
  assert.deepEqual(views.eligible.map((e) => e.route), ["testdom/new-model"]);
});

test("02 announced deprecation distinct: eligible at fit select with lifecycle pass evidence, passthrough, weekly-delta class", async () => {
  const rows = [row({ route: "testdom/fading-model", lifecycle: "deprecated effective 2027-06-01" })];
  const { code, parsed } = await runFitSelect(rows);
  assert.equal(code, 0);
  // Lifecycle gate (#299): announced deprecation passes with evidence and
  // the row stays selectable today (candidate + proposal pick).
  assert.deepEqual(parsed.candidates.map((c) => c.route), ["testdom/fading-model"]);
  assert.equal(parsed.selected.route, "testdom/fading-model");
  assert.deepEqual(parsed.eligible.map((e) => e.route), ["testdom/fading-model"]);
  const gate = gateOf(parsed.candidates[0], "lifecycle");
  assert.equal(gate.status, "pass");
  assert.match(gate.evidence, /announced deprecation: deprecated effective 2027-06-01/);

  const views = buildMatrixViews(rows, passingCtx());
  assert.equal(views.actual[0].lifecycle, "deprecated effective 2027-06-01");
  assert.equal(views.proposal[0].selectedRoute, "testdom/fading-model");

  const delta = compareSnapshots(
    { models: { "fading-model": { status: "active" } } },
    { models: { "fading-model": { status: "announced-deprecated" } } },
  );
  assert.equal(delta.changes.find((c) => c.id === "fading-model").class, "announced-deprecation");
  assert.equal(delta.summary["verified-retirement"], 0);
  assert.equal(delta.summary.removed, 0);
});

test("03 verified retirement: lifecycle-only retired row excluded at fit select AND fit explain even with best price/speed; pin rejected; date transition flips; negative control eligible", async () => {
  const retired = row({
    route: "testdom/retired-model",
    lifecycle: "retired",
    // Pure lifecycle retirement: NO flags/health marker. The lifecycle
    // gate (#299) alone excludes the row.
    price: "$0.10/$0.20",
    tps: 900,
    coding: 99,
  });
  const rows = [retired, row()];
  const { code, parsed } = await runFitSelect(rows);
  assert.equal(code, 0);
  assert.deepEqual(parsed.eligible.map((e) => e.route), ["testdom/strong-model"]);
  assert.equal(parsed.selected.route, "testdom/strong-model");
  const retiredCandidate = parsed.candidates.find((c) => c.route === "testdom/retired-model");
  assert.equal(gateOf(retiredCandidate, "lifecycle").status, "fail");
  assert.match(gateOf(retiredCandidate, "lifecycle").evidence, /lifecycle retired: retired/);
  assert.match(retiredCandidate.primaryReason, /^lifecycle: fail/);

  // Same fixture through fit explain: lifecycle gate fails there too.
  const explained = await runFitExplain(rows);
  const expCandidate = explained.parsed.candidates.find((c) => c.route === "testdom/retired-model");
  assert.equal(gateOf(expCandidate, "lifecycle").status, "fail");
  assert.equal(explained.parsed.selected.route, "testdom/strong-model");

  // Operator pin on the retired row: rejected at the lifecycle gate,
  // selection falls through to the eligible row (never selected-by-pin).
  const pinned = await runFitSelect(rows, { deps: { pins: { developer: "testdom/retired-model" } } });
  assert.equal(pinned.parsed.pinRejected.gate, "lifecycle");
  assert.match(pinned.parsed.pinRejected.reason, /lifecycle retired: retired/);
  assert.equal(pinned.parsed.selectedByPin, false);
  assert.equal(pinned.parsed.selected.route, "testdom/strong-model");

  // Date transition at handler level: same fixture announced before the
  // effective date, retired after it (deps.now crosses 2026-12-15).
  const dated = row({ route: "testdom/dated-model", lifecycle: "deprecated effective 2026-12-15" });
  const before = await runFitSelect([dated], { deps: { now: Date.parse("2026-12-01T00:00:00.000Z") } });
  assert.equal(before.parsed.selected.route, "testdom/dated-model");
  assert.equal(gateOf(before.parsed.candidates[0], "lifecycle").status, "pass");
  assert.match(gateOf(before.parsed.candidates[0], "lifecycle").evidence, /announced deprecation/);
  const after = await runFitSelect([dated], { deps: { now: Date.parse("2026-12-16T00:00:00.000Z") } });
  assert.equal(after.parsed.selected, null);
  assert.deepEqual(after.parsed.eligible, []);
  assert.equal(gateOf(after.parsed.candidates[0], "lifecycle").status, "fail");
  const afterExplain = await runFitExplain([dated], { deps: { now: Date.parse("2026-12-16T00:00:00.000Z") } });
  assert.equal(afterExplain.parsed.selected, null);
  assert.equal(gateOf(afterExplain.parsed.candidates[0], "lifecycle").status, "fail");

  // Weekly delta classifies the same id as verified-retirement (distinct
  // from announced-deprecation in test 02).
  const delta = compareSnapshots(
    { models: { "retired-model": { status: "active" } } },
    { models: { "retired-model": { status: "retired" } } },
  );
  assert.equal(delta.changes.find((c) => c.id === "retired-model").class, "verified-retirement");

  // Negative control: identical row without the retirement markers IS
  // eligible and, being first in matrix order, is selected.
  const control = { ...retired, flags: "" };
  delete control.lifecycle;
  const ok = await runFitSelect([control, row()]);
  assert.equal(ok.parsed.selected.route, "testdom/retired-model");
  assert.ok(ok.parsed.eligible.some((e) => e.route === "testdom/retired-model"));
});

test("04 price field: fit select/explain price output and capacity repricing change with price", async () => {
  const cheap = row({ price: "$1.00/$2.00" });
  const dear = row({ price: "$2.00/$4.00" });
  const a = await runFitSelect([cheap]);
  const b = await runFitSelect([dear]);
  assert.equal(a.parsed.selected.price, "$1.00/$2.00");
  assert.equal(b.parsed.selected.price, "$2.00/$4.00");
  const ea = await runFitExplain([cheap]);
  assert.equal(ea.parsed.candidates[0].price, "$1.00/$2.00");

  // Capacity repricing reads the allowances price (capacityFor owner), so
  // doubling that price halves requests per USD 100 exactly.
  const cap = (input, output, cachedRead) => buildMatrixViews([row()], passingCtx({
    observedByModel: { "strong-model": OBSERVED },
    allowances: { domains: { testdom: { billingBoundary: "one shared test pool", models: { "strong-model": { monthlyUsd: 100, price: { input, output, cachedRead } } } } } },
  })).eligible[0].capacity.requestsPerAllowanceUsd100;
  assert.equal(cap(2, 4, 0.2) * 2, cap(1, 2, 0.1));
});

test("05 allowance change affects capacity: 100 vs 50 halve exactly; windows only when published", () => {
  const at100 = empiricalFromObserved(OBSERVED, PRICES, 100);
  const at50 = empiricalFromObserved(OBSERVED, PRICES, 50);
  assert.equal(at100.category, "EMPIRICAL_ESTIMATE");
  assert.equal(at100.requestsPerAllowance, at50.requestsPerAllowance * 2);

  // Handler level: buildMatrixViews capacity is the same owner at USD 100.
  const views = buildMatrixViews([row()], passingCtx({ observedByModel: { "strong-model": OBSERVED } }));
  assert.equal(views.eligible[0].capacity.category, "EMPIRICAL_ESTIMATE");
  assert.equal(views.eligible[0].capacity.requestsPerAllowanceUsd100, at100.requestsPerAllowance);

  const withWindows = capacityForWindows(at100.requestsPerAllowance, { window5h: 0.5 });
  assert.equal(withWindows.category, "OFFICIAL_LIMIT");
  assert.equal(withWindows.windows.window5h.requests, at100.requestsPerAllowance / 2);
  const without = capacityForWindows(at100.requestsPerAllowance, undefined);
  assert.equal(without.category, "NOT_ESTIMABLE");
  assert.equal(without.windows, null);
});

test("06 reduced output limit: fit select --min-output above maxOut rejects with the floors gate", async () => {
  const rows = [row({ maxOut: "128K" })];
  const ok = await runFitSelect(rows);
  assert.equal(ok.parsed.selected.route, "testdom/strong-model");

  const { code, parsed } = await runFitSelect(rows, { args: ["--intent", "balanced-development", "--min-output", "200000"] });
  assert.equal(code, 0);
  assert.equal(parsed.selected, null);
  assert.deepEqual(parsed.eligible, []);
  const gate = gateOf(parsed.candidates[0], "context-output-floors");
  assert.equal(gate.status, "fail");
  assert.match(gate.evidence, /output 128000 < 200000/);
  assert.match(parsed.rejected[0].primaryReason, /context-output-floors: fail/);
});

test("07 removed effort support: effort below the deep-reasoning floor is ineligible at handler level", async () => {
  const low = row({ effort: "low", coding: 80, tb4: "50%" });
  const { parsed } = await runFitSelect([low], { args: ["--intent", "deep-reasoning"] });
  assert.equal(parsed.selected, null);
  assert.deepEqual(parsed.eligible, []);
  const gate = gateOf(parsed.candidates[0], "effort-depth");
  assert.equal(gate.status, "fail");
  assert.match(gate.evidence, /below high/);

  const ok = await runFitSelect([{ ...low, effort: "high" }], { args: ["--intent", "deep-reasoning"] });
  assert.equal(ok.parsed.selected.route, "testdom/strong-model");

  // Same verdict through the canonical views owner (Complex -> deep-reasoning).
  const views = buildMatrixViews([low], passingCtx({ taskClass: "Complex" }));
  assert.deepEqual(views.eligible, []);
  assert.equal(views.proposal[0].selectedRoute, null);
  assert.match(views.proposal[0].blockingReason, /effort-depth/);
});

test("08 benchmark improvement flips selection: tb4/tps improvement makes the earlier row pass", async () => {
  const weak = row({ route: "testdom/rising-model", coding: 20, tb4: "—", tps: 40 });
  const strong = row({ route: "testdom/strong-model", coding: 80, tb4: "55%", tps: 120 });
  const args = ["--intent", "deep-reasoning"];
  const before = await runFitSelect([weak, strong], { args });
  assert.equal(before.parsed.selected.route, "testdom/strong-model");
  assert.equal(gateOf(before.parsed.candidates[0], "capability-evidence").status, "fail");

  // Identical rows except tb4/tps improved on the weaker candidate.
  const improved = { ...weak, tb4: "62%", tps: 210 };
  const after = await runFitSelect([improved, strong], { args });
  assert.equal(gateOf(after.parsed.candidates[0], "capability-evidence").status, "pass");
  assert.equal(after.parsed.selected.route, "testdom/rising-model");
});

test("09 unavailable source not removal: failed refresh yields zero removed, all source-unavailable", () => {
  const prev = { allowances: { testdom: { status: "active" } }, sources: { "src-a": { status: "ok" } } };
  const failed = compareSnapshots(prev, null);
  assert.equal(failed.failedRefresh, true);
  assert.equal(failed.summary.removed, 0);
  assert.equal(failed.summary["verified-retirement"], 0);
  assert.ok(failed.changes.length > 0);
  assert.ok(failed.changes.every((c) => c.class === "source-unavailable"));

  // Through the weekly-refresh delta adapter: a throwing gitShow (the
  // documented failed-read contract) degrades visibly, never removes.
  const built = buildWeeklyDelta({
    gitShow: () => { throw new Error("fatal: path does not exist"); },
    currentAllowances: { domains: { testdom: { status: "active" } } },
    currentSources: { sources: [{ id: "src-a", url: "https://example.test", verification: { status: "ok", checkedAt: "2026-12-12T00:00:00.000Z" } }] },
    now: new Date("2026-12-12T00:00:00.000Z"),
  });
  assert.equal(built.delta.previousUnavailable, true);
  assert.ok(built.degraded.length > 0);
  assert.equal(built.delta.summary.removed, 0);
  assert.ok(built.delta.changes.every((c) => c.class !== "removed"));
});

test("10 stale evidence does not authorize: stale provenance + pin leaves selected null, pinRejected", async () => {
  const rows = [row()];
  const { code, parsed } = await runFitSelect(rows, {
    deps: {
      provenance: { reusableForRouting: false, state: "stale" },
      pins: { developer: "testdom/strong-model" },
    },
  });
  assert.equal(code, 0);
  assert.equal(parsed.selected, null);
  assert.equal(parsed.status, "unknown");
  assert.deepEqual(parsed.eligible, []);
  assert.equal(gateOf(parsed.candidates[0], "runtime-listing").status, "unknown");
  assert.equal(parsed.pinRejected.gate, "runtime-listing");
});

test("11 missing entitlement does not authorize: no quota evidence + unknown provenance -> unknown gates, empty eligible", async () => {
  const { parsed } = await runFitSelect([row()], {
    args: ["--intent", "balanced-development", "--role", "developer", "--billing", "subscription"],
    deps: { provenance: { state: "unknown" }, quotaEvidenceByDomain: {} },
  });
  assert.equal(parsed.selected, null);
  assert.deepEqual(parsed.eligible, []);
  assert.equal(gateOf(parsed.candidates[0], "runtime-listing").status, "unknown");
  assert.equal(gateOf(parsed.candidates[0], "quota-policy").status, "unknown");
});

test("12 cross-account isolation: domain A quota evidence never authorizes the domain B route", async () => {
  const rows = [
    row({ route: "doma/model-a", domain: "doma" }),
    row({ route: "domb/model-b", domain: "domb" }),
  ];
  const { parsed } = await runFitSelect(rows, {
    deps: { quotaEvidenceByDomain: { doma: { remaining: 10, fresh: true } } },
  });
  assert.deepEqual(parsed.eligible.map((e) => e.route), ["doma/model-a"]);
  const b = parsed.candidates.find((c) => c.route === "domb/model-b");
  assert.equal(gateOf(b, "quota-policy").status, "unknown");
  assert.match(gateOf(b, "quota-policy").evidence, /no quota evidence/);
});

test("13 operator pin preserved: pinned weaker row selected by pin, actual view unchanged", async () => {
  const rows = [
    row({ route: "testdom/weak-model", coding: 20 }),
    row(),
  ];
  const { parsed } = await runFitSelect(rows, { deps: { pins: { developer: "testdom/weak-model" } } });
  assert.equal(parsed.selected.route, "testdom/weak-model");
  assert.equal(parsed.selectedByPin, true);
  assert.equal(parsed.status, "pinned");

  const before = structuredClone(rows);
  const views = buildMatrixViews(rows, passingCtx({ pins: { developer: "testdom/weak-model" } }));
  assert.equal(views.proposal[0].selectedRoute, "testdom/weak-model");
  // Actual view: same order, same row fields (only view/operatorDecision added).
  assert.deepEqual(views.actual.map((r) => r.route), before.map((r) => r.route));
  for (const [i, r] of views.actual.entries()) {
    const { view: _v, operatorDecision: _o, ...rest } = r;
    assert.deepEqual(rest, before[i]);
  }
  assert.deepEqual(rows, before);
});

test("14 billingBoundary identical: fit select + fit explain project the quota doc boundaries", async () => {
  const quotaDoc = {
    capturedAt: "2026-12-12",
    domains: {
      testdom: { billingBoundary: "one shared test pool", kind: "opaque" },
      "other-dom": { billingBoundary: "per-account pool" },
      "no-boundary": { plan: "plus" },
      "non-string": { billingBoundary: 42 },
    },
    roles: [],
  };
  const expected = { testdom: "one shared test pool", "other-dom": "per-account pool" };
  const sel = await runFitSelect([row()], { quotaDoc });
  assert.deepEqual(sel.parsed.billingBoundariesByDomain, expected);
  const exp = await runFitExplain([row()], { quotaDoc });
  assert.deepEqual(exp.parsed.billingBoundariesByDomain, expected);
  assert.deepEqual(sel.parsed.billingBoundariesByDomain, exp.parsed.billingBoundariesByDomain);
});

test("15 capacity never authorizes quota: computed estimate leaves the quota gate unknown and ineligible", async () => {
  const estimate = empiricalFromObserved(OBSERVED, PRICES, 100);
  assert.equal(estimate.category, "EMPIRICAL_ESTIMATE");
  assert.equal(estimate.neverAuthorizesQuota, true);
  assert.ok(estimate.requestsPerAllowance > 0);

  const { parsed } = await runFitSelect([row()], { deps: { quotaEvidenceByDomain: {} } });
  assert.equal(gateOf(parsed.candidates[0], "quota-policy").status, "unknown");
  assert.deepEqual(parsed.eligible, []);
  assert.equal(parsed.selected, null);

  // Views level: capacity computed for the candidate, still not eligible.
  const views = buildMatrixViews([row()], passingCtx({
    quotaEvidenceByDomain: {},
    observedByModel: { "strong-model": OBSERVED },
  }));
  assert.deepEqual(views.eligible, []);
  // RC-02: proposal is informational - the candidate is shown with quota
  // unknown, but operationallyEligible stays false and eligible stays empty.
  assert.equal(views.proposal[0].proposedRoute, "testdom/strong-model");
  assert.equal(views.proposal[0].operationallyEligible, false);
  assert.equal(views.proposal[0].quotaStatus, "unknown");
});

test("16 no production writes: fit select without --apply leaves the settings fixture byte-identical", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-mi-e2e-"));
  try {
    const settingsPath = join(dir, "models.json");
    const before = `${JSON.stringify({ developer: "testdom/strong-model" }, null, 2)}\n`;
    writeFileSync(settingsPath, before);
    // Full deps injection: the handler spawns only the fake matrix/quota
    // delegates and never resolves adapters/snapshots (would-be writers).
    const { code, parsed, fake } = await runFitSelect([row()], {
      deps: { settingsPath },
    });
    assert.equal(code, 0);
    assert.equal(readFileSync(settingsPath, "utf8"), before);
    assert.equal(parsed.quotaMove, undefined);
    assert.ok(!("quotaMoves" in parsed));
    assert.equal(fake.calls.length, 2);
    assert.ok(fake.calls.every((argv) => /matrix\.mjs|quota\.mjs/.test(String(argv[0]))));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
