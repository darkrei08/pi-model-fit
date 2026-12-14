#!/usr/bin/env node
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { buildMatrixViews, TASK_CLASS_INTENTS } from "./matrix.mjs";

// Fixture rows follow the real buildMatrixRows shape (role/route/effort/domain/
// plan/window5h/week/month/price/tps/ttft/coding/tb4/floor/flags). Extra fields
// (pin, selectedByPin, health, thinking, sentEffort...) are added only where a
// test exercises their passthrough; they are never assumed to exist.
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
    // health marker so selector gate 8 can pass; matrix rows do not carry one.
    health: "ok",
    ...overrides,
  };
}

// ctx that lets the existing selector pass gates 1-9 for the Standard intent
// (balanced-development: coding >= 50 + measured speed). Provenance fresh
// (gate 2), quota entry fresh with remaining > 0 (gate 7).
const passingCtx = (extra = {}) => ({
  provenance: { fresh: true },
  quotaEvidenceByDomain: { testdom: { remaining: 10, fresh: true } },
  allowances: {
    domains: {
      testdom: {
        billingBoundary: "one shared test pool",
        models: {
          "strong-model": { monthlyUsd: 100, price: { input: 1, output: 2, cachedRead: 0.1 } },
        },
      },
    },
  },
  ...extra,
});

test("TASK_CLASS_INTENTS maps all four task classes to existing intents", () => {
  assert.deepEqual({ ...TASK_CLASS_INTENTS }, {
    Light: "fast-routine",
    Standard: "balanced-development",
    Complex: "deep-reasoning",
    Exceptional: "long-context-research",
  });
});

test("unknown task class throws in the builder", () => {
  assert.throws(() => buildMatrixViews([row()], { taskClass: "Extreme" }), /unknown task class/);
});

test("actual view passes rows through unchanged and never invents a pin", () => {
  const rows = [row({ route: "testdom/weak-model", coding: 20, pin: "testdom/weak-model", selectedByPin: true }), row()];
  const views = buildMatrixViews(rows, passingCtx());
  assert.equal(views.taskClass, "Standard");
  assert.equal(views.intent, "balanced-development");
  assert.equal(views.actual.length, 2);
  assert.equal(views.actual[0].view, "actual");
  assert.equal(views.actual[0].route, "testdom/weak-model");
  assert.equal(views.actual[0].operatorDecision, "testdom/weak-model");
  // No pin fields on the second row -> null, never invented.
  assert.equal(views.actual[1].operatorDecision, null);
  // Input rows are not mutated.
  assert.equal(rows[0].view, undefined);
  assert.equal(rows[0].operatorDecision, undefined);
});

test("pin preservation: selectedByPin-only marker passes through, and ctx pin selects by pin", () => {
  const rows = [row({ route: "testdom/weak-model", coding: 20, selectedByPin: true }), row()];
  const views = buildMatrixViews(rows, passingCtx({ pins: { developer: "testdom/weak-model" } }));
  assert.equal(views.actual[0].operatorDecision, true);
  // Selector pin precedence: the pinned weaker route is proposed, reported as such.
  assert.equal(views.proposal[0].selectedRoute, "testdom/weak-model");
});

test("proposal can differ from actual while actual stays unchanged", () => {
  const rows = [row({ route: "testdom/weak-model", coding: 20, pin: "testdom/weak-model" }), row()];
  const views = buildMatrixViews(rows, passingCtx());
  assert.equal(views.proposal.length, 1);
  assert.equal(views.proposal[0].role, "developer");
  assert.equal(views.proposal[0].selectedRoute, "testdom/strong-model");
  assert.equal(views.proposal[0].selectedEffort, "high");
  assert.equal(views.proposal[0].differsFromActual, true);
  // Actual view still shows the configured weaker route first, untouched.
  assert.equal(views.actual[0].route, "testdom/weak-model");
  assert.equal(views.actual[0].operatorDecision, "testdom/weak-model");
});

test("eligible excludes candidates failing gates, incl. unknown provenance", () => {
  const rows = [row({ route: "testdom/weak-model", coding: 20 }), row()];
  const views = buildMatrixViews(rows, passingCtx());
  assert.deepEqual(views.eligible.map((e) => e.route), ["testdom/strong-model"]);
  assert.equal(views.eligible[0].billingDomain, "testdom");
  assert.equal(views.eligible[0].billingBoundary, "one shared test pool");
  assert.equal(views.eligible[0].billingPool, null);
  // No freshness provenance -> gate 2 unknown for every row -> nothing eligible,
  // and the proposal reports a blocking reason instead of inventing a route.
  const blind = buildMatrixViews(rows, { quotaEvidenceByDomain: { testdom: { remaining: 10, fresh: true } } });
  assert.deepEqual(blind.eligible, []);
  assert.equal(blind.proposal[0].selectedRoute, null);
  assert.match(blind.proposal[0].blockingReason, /runtime-listing/);
});

test("eligible effort fields are never manufactured", () => {
  const rows = [row({ thinking: ["low", "high"] })];
  const views = buildMatrixViews(rows, passingCtx());
  const [e] = views.eligible;
  assert.deepEqual(e.supportedEfforts, ["low", "high"]);
  assert.equal(e.requestedEffort, "high");
  assert.equal(e.sentEffort, null);
  assert.equal(e.verifiedAppliedEffort, null);
  assert.equal(e.provenance, "unavailable");
});

test("capacity is NOT_ESTIMABLE by default and empirical when ctx supplies observed+prices", () => {
  const rows = [row()];
  const none = buildMatrixViews(rows, passingCtx());
  assert.deepEqual(none.eligible[0].capacity, {
    category: "NOT_ESTIMABLE",
    reason: "no attributable telemetry for this route in matrix context",
  });
  const withObserved = buildMatrixViews(rows, passingCtx({
    observedByModel: {
      "strong-model": { events: 100, inputTokens: 100000, cachedReadTokens: 50000, outputTokens: 20000 },
    },
  }));
  const cap = withObserved.eligible[0].capacity;
  assert.equal(cap.category, "EMPIRICAL_ESTIMATE");
  assert.equal(cap.units, "requests per USD 100 exclusive-model equivalent (estimate, never authorizes quota)");
  assert.ok(Number.isFinite(cap.requestsPerAllowanceUsd100) && cap.requestsPerAllowanceUsd100 > 0);
});

test("CLI --views --json adds views and rejects unknown task class with exit 2", () => {
  const out = execFileSync("node", ["scripts/matrix.mjs", "--views", "--json", "--task-class", "Standard"], { encoding: "utf8" });
  const parsed = JSON.parse(out);
  assert.deepEqual(Object.keys(parsed).sort(), ["capturedAt", "evidence", "rows", "speedCapturedAt", "views"]);
  assert.equal(parsed.views.taskClass, "Standard");
  assert.equal(parsed.views.intent, "balanced-development");
  assert.ok(Array.isArray(parsed.views.actual) && Array.isArray(parsed.views.proposal) && Array.isArray(parsed.views.eligible));

  let code = 0;
  try {
    execFileSync("node", ["scripts/matrix.mjs", "--views", "--json", "--task-class", "Extreme"], { encoding: "utf8", stdio: "pipe" });
  } catch (error) {
    code = error.status;
  }
  assert.equal(code, 2);
});

test("CLI default --json keys are unchanged (backward compatible)", () => {
  const out = execFileSync("node", ["scripts/matrix.mjs", "--json"], { encoding: "utf8" });
  assert.deepEqual(Object.keys(JSON.parse(out)).sort(), ["capturedAt", "evidence", "rows", "speedCapturedAt"]);
});

test("CLI --views text mode prints three headed sections within width", () => {
  const out = execFileSync("node", ["scripts/matrix.mjs", "--views", "--width", "60"], { encoding: "utf8" });
  assert.match(out, /Actual/);
  assert.match(out, /Proposal/);
  assert.match(out, /Eligible/);
  for (const line of out.split("\n")) assert.ok(Array.from(line).length <= 60, `line over 60: ${line}`);
});
