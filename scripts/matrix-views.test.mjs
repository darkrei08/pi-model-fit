#!/usr/bin/env node
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { buildMatrixViews, buildViewsContext, TASK_CLASS_INTENTS, TASK_FAMILY_BY_INTENT } from "./matrix.mjs";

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

test("#320 MR-05 proposes a safe fallback only from eligible alternatives", () => {
  const rows = [
    row({ route: "testdom/weak-model", coding: 20, thinking: ["high"] }),
    row({ route: "testdom/strong-model", thinking: ["high"] }),
  ];
  const views = buildMatrixViews(rows, passingCtx());
  assert.deepEqual(views.proposal[0].safeFallback, {
    actualRoute: "testdom/weak-model",
    proposedRoute: "testdom/strong-model",
    proposedEffort: "high",
    code: "SAFE_FALLBACK",
  });
});

test("#320 MR-05 rejects an unknown-price candidate when the actual route is free", () => {
  const rows = [
    row({ route: "testdom/free-model", coding: 20, price: "$0.00/$0.00", plan: "free", billingPool: "shared" }),
    row({ route: "testdom/unknown-price-model", price: "—", plan: "unknown", billingPool: "shared" }),
  ];
  const views = buildMatrixViews(rows, passingCtx());
  assert.deepEqual(views.proposal[0].safeFallback, {
    actualRoute: "testdom/free-model",
    proposedRoute: null,
    proposedEffort: null,
    code: "NONE_ELIGIBLE",
  });
});

test("#320 MR-05 safe fallback returns NONE_ELIGIBLE and honors forbidden routes", () => {
  const none = buildMatrixViews([row({ coding: 20 })], passingCtx());
  assert.deepEqual(none.proposal[0].safeFallback, {
    actualRoute: "testdom/strong-model",
    proposedRoute: null,
    proposedEffort: null,
    code: "NONE_ELIGIBLE",
  });
  const rows = [
    row({ route: "testdom/weak-model", coding: 20 }),
    row({ route: "testdom/strong-model" }),
    row({ route: "testdom/backup-model" }),
  ];
  const forbidden = buildMatrixViews(rows, passingCtx({ forbiddenRoutes: ["testdom/strong-model"] }));
  assert.equal(forbidden.proposal[0].safeFallback.proposedRoute, "testdom/backup-model");
  assert.equal(forbidden.proposal[0].safeFallback.code, "SAFE_FALLBACK");
});

test("eligible excludes candidates failing gates, incl. unknown provenance", () => {
  const rows = [row({ route: "testdom/weak-model", coding: 20 }), row()];
  const views = buildMatrixViews(rows, passingCtx());
  assert.deepEqual(views.eligible.map((e) => e.route), ["testdom/strong-model"]);
  assert.equal(views.eligible[0].billingDomain, "testdom");
  assert.equal(views.eligible[0].billingBoundary, "one shared test pool");
  assert.equal(views.eligible[0].billingPool, null);
  // No freshness provenance -> gate 2 unknown for every row -> nothing eligible.
  // RC-02: runtime-listing unknown is unknown-tolerant for the informational
  // proposal (it blocks eligibility, not the proposal), so the alias still
  // names the hard-passing candidate with the missing evidence recorded.
  const blind = buildMatrixViews(rows, { quotaEvidenceByDomain: { testdom: { remaining: 10, fresh: true } } });
  assert.deepEqual(blind.eligible, []);
  assert.equal(blind.proposal[0].proposedRoute, "testdom/strong-model");
  assert.equal(blind.proposal[0].selectedRoute, "testdom/strong-model");
  assert.equal(blind.proposal[0].operationallyEligible, false);
  assert.deepEqual(blind.proposal[0].missingEvidence, ["runtime-listing"]);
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

test("capacity joins qualified observations and allowances without cross-domain bare borrowing", () => {
  const rows = [
    row({ role: "developer", route: "first/shared-model", domain: "first" }),
    row({ role: "reviewer", route: "second/shared-model", domain: "second" }),
  ];
  const ctx = passingCtx({
    quotaEvidenceByDomain: { first: { remaining: 10, fresh: true }, second: { remaining: 10, fresh: true } },
    allowances: { domains: {
      first: { models: { "shared-model": { price: { input: 1, output: 2, cachedRead: 0.1 } } } },
      second: { models: { "shared-model": { price: { input: 3, output: 4, cachedRead: 0.2 } } } },
    } },
    observedByModel: {
      "first/shared-model": { events: 100, inputTokens: 100000, cachedReadTokens: 50000, outputTokens: 20000 },
      "second/shared-model": { events: 200, inputTokens: 100000, cachedReadTokens: 50000, outputTokens: 20000 },
    },
  });
  const views = buildMatrixViews(rows, ctx);
  assert.deepEqual(views.eligible.map((entry) => entry.capacity.category), ["EMPIRICAL_ESTIMATE", "EMPIRICAL_ESTIMATE"]);
  assert.notEqual(views.eligible[0].capacity.requestsPerAllowanceUsd100, views.eligible[1].capacity.requestsPerAllowanceUsd100);

  const ambiguous = buildMatrixViews(rows, passingCtx({
    quotaEvidenceByDomain: { first: { remaining: 10, fresh: true }, second: { remaining: 10, fresh: true } },
    allowances: { domains: {
      first: { models: { "shared-model": { price: { input: 1, output: 2, cachedRead: 0.1 } } } },
      second: { models: { "shared-model": { price: { input: 3, output: 4, cachedRead: 0.2 } } } },
    } },
    observedByModel: { "shared-model": { events: 100, inputTokens: 100000, cachedReadTokens: 50000, outputTokens: 20000 } },
  }));
  assert.deepEqual(ambiguous.eligible.map((entry) => entry.capacity.category), ["NOT_ESTIMABLE", "NOT_ESTIMABLE"]);
});

// B3 RED (capacity path): a bare observed key must not be borrowed when the
// full universe (configured rows union allowances domains) has 2 domains,
// even when the model is configured under only one of them.
test("B3: capacity does not borrow a bare observation when allowances list the model under a second domain", () => {
  const rows = [row({ route: "first/shared-model", domain: "first" })];
  const ctx = passingCtx({
    quotaEvidenceByDomain: { first: { remaining: 10, fresh: true } },
    allowances: { domains: {
      first: { models: { "shared-model": { price: { input: 1, output: 2, cachedRead: 0.1 } } } },
      second: { models: { "shared-model": { price: { input: 1, output: 2, cachedRead: 0.1 } } } },
    } },
    observedByModel: { "shared-model": { events: 100, inputTokens: 100000, cachedReadTokens: 50000, outputTokens: 20000 } },
  });
  assert.equal(buildMatrixViews(rows, ctx).eligible[0].capacity.category, "NOT_ESTIMABLE");
  const qualified = buildMatrixViews(rows, passingCtx({
    ...ctx,
    observedByModel: { "first/shared-model": { events: 100, inputTokens: 100000, cachedReadTokens: 50000, outputTokens: 20000 } },
  }));
  assert.equal(qualified.eligible[0].capacity.category, "EMPIRICAL_ESTIMATE");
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

test("CSI-03 binds a single billing pool to cloned rows and quota uses that pool", async () => {
  const rows = [row({ route: "testdom/strong-model" })];
  const ctx = await buildViewsContext({
    rows: rows,
    getSnapshot: async () => ({ provenance: { fresh: true }, inventory: { modelsMetadata: {} } }),
    resolveSharedQuota: async () => ({
      evidence: { testdom: { remaining: 10, billingPools: ["pool-a"], multiPool: false, fresh: true } },
      byBillingPool: { "testdom\u0000pool-a": { remaining: 10, acquiredInThisOperation: true, domain: "testdom" } },
      stale: false,
    }),
  });
  assert.equal(rows[0].billingPool, undefined);
  assert.equal(ctx.rows[0].billingPool, "pool-a");
  const views = buildMatrixViews(ctx.rows, { ...ctx, allowances: passingCtx().allowances });
  assert.equal(views.eligible[0].billingPool, "pool-a");

  const multi = await buildViewsContext({
    rows: rows,
    getSnapshot: async () => ({ provenance: { fresh: true }, inventory: { modelsMetadata: {} } }),
    resolveSharedQuota: async () => ({ evidence: { testdom: { remaining: 10, billingPools: ["pool-a", "pool-b"], multiPool: true } }, stale: false }),
  });
  assert.equal(multi.rows[0].billingPool, undefined);
});

test("RC-01 seam: buildViewsContext wires provenance+quota into eligible (empty ctx stays empty)", async () => {
  const rows = [row({ route: "testdom/weak-model", coding: 20 }), row()];
  const allowances = passingCtx().allowances;
  const ctx = await buildViewsContext({
    getSnapshot: async () => ({
      provenance: { fresh: true },
      inventory: { modelsMetadata: { "testdom/strong-model": { context: "1M", thinking: ["high"], images: false } } },
    }),
    resolveSharedQuota: async () => ({ evidence: { testdom: { remaining: 10, fresh: true } }, byBillingPool: {}, stale: false }),
  });
  assert.equal(ctx.contextWindows["testdom/strong-model"], 1000000);
  assert.deepEqual(ctx.capabilitiesByRoute["testdom/strong-model"].thinking, ["high"]);
  assert.equal(ctx.quotaFreshThisOperation, true);
  const views = buildMatrixViews(rows, { ...ctx, allowances });
  assert.deepEqual(views.eligible.map((e) => e.route), ["testdom/strong-model"]);
  assert.equal(views.proposal[0].operationallyEligible, true);
  assert.equal(views.proposal[0].quotaStatus, "pass");
  const blind = buildMatrixViews(rows, { allowances });
  assert.deepEqual(blind.eligible, []);
});

test("#318 buildViewsContext forwards quotaReservations: over-ceiling blocks eligible, under-ceiling preserves it", async () => {
  const rows = [row()];
  const base = {
    getSnapshot: async () => ({ provenance: { fresh: true }, inventory: { modelsMetadata: {} } }),
    resolveSharedQuota: async () => ({ evidence: { testdom: { remaining: 10, windows: [{ key: "5h", remainingPercent: 50 }], fresh: true } }, byBillingPool: {}, stale: false }),
  };
  const overCtx = await buildViewsContext({ ...base, quotaReservations: { heldPct: 95, activeAgents: 1 } });
  assert.deepEqual(overCtx.quotaReservations, { heldPct: 95, activeAgents: 1 });
  const over = buildMatrixViews(rows, { ...overCtx, allowances: passingCtx().allowances });
  assert.deepEqual(over.eligible, []);
  const underCtx = await buildViewsContext({ ...base, quotaReservations: { heldPct: 5, activeAgents: 1 } });
  const under = buildMatrixViews(rows, { ...underCtx, allowances: passingCtx().allowances });
  assert.deepEqual(under.eligible.map((e) => e.route), ["testdom/strong-model"]);
  const absentCtx = await buildViewsContext(base);
  assert.equal("quotaReservations" in absentCtx, false);
});

test("buildViewsContext degrades to empty maps with a note on resolution failure", async () => {
  const ctx = await buildViewsContext({
    getSnapshot: async () => { throw new Error("snapshot boom"); },
    resolveSharedQuota: async () => { throw new Error("quota boom"); },
  });
  assert.deepEqual(ctx.quotaEvidenceByDomain, {});
  assert.deepEqual(ctx.contextWindows, {});
  assert.deepEqual(ctx.capabilitiesByRoute, {});
  assert.equal(ctx.quotaFreshThisOperation, false);
  assert.match(ctx.viewsContextNote, /snapshot boom/);
  assert.match(ctx.viewsContextNote, /quota boom/);
  const views = buildMatrixViews([row()], { ...ctx, allowances: passingCtx().allowances });
  assert.equal(views.viewsContextNote, ctx.viewsContextNote);
  assert.deepEqual(views.eligible, []);
});

test("#320 MR-04 projects reservation, entitlement and provider gate codes", () => {
  const reservation = buildMatrixViews([row()], passingCtx({
    quotaEvidenceByDomain: { testdom: { remaining: 10, fresh: true, windows: [{ key: "5h", remainingPercent: 50 }] } },
    quotaReservations: { heldPct: 95, activeAgents: 1 },
  }));
  assert.equal(reservation.proposal[0].code, "RESERVATION_REFUSED");

  const entitlement = buildMatrixViews([row({ plan: "UNKNOWN" })], passingCtx({
    requirements: { billing: "subscription" },
  }));
  assert.equal(entitlement.proposal[0].code, "ENTITLEMENT_UNKNOWN");

  const provider = buildMatrixViews([row({ health: "ok" })], passingCtx({
    quotaEvidenceByDomain: { testdom: { remaining: 0, exhausted: true, fresh: true } },
    runtimeHealthByDomain: { testdom: { state: "dead" } },
  }));
  assert.equal(provider.proposal[0].code, "PROVIDER_UNAVAILABLE");
  assert.notEqual(provider.proposal[0].code, "QUOTA_EXHAUSTED");
});

test("#320 MR-04 gives selector-error proposals the same nullable code field", () => {
  const views = buildMatrixViews([row()], passingCtx({ requirements: { billing: "not-a-billing-type" } }));
  assert.equal(views.proposal[0].code, null);
  assert.ok(views.proposal.every((entry) => Object.hasOwn(entry, "code")));
});

test("RC-02 proposal with unknown quota is informational: proposed, not eligible, actual unchanged", () => {
  const rows = [row({ route: "testdom/weak-model", coding: 20 }), row()];
  const views = buildMatrixViews(rows, passingCtx({ quotaEvidenceByDomain: {} }));
  const [p] = views.proposal;
  assert.equal(p.proposedRoute, "testdom/strong-model");
  assert.equal(p.proposedEffort, "high");
  assert.equal(p.selectedRoute, p.proposedRoute);
  assert.equal(p.selectedEffort, p.proposedEffort);
  assert.equal(p.operationallyEligible, false);
  assert.equal(p.quotaStatus, "unknown");
  assert.deepEqual(p.missingEvidence, ["quota-policy"]);
  assert.deepEqual(p.advisoryNotes, []);
  assert.equal(p.hardBlockingReason, null);
  assert.equal(p.code, null);
  assert.deepEqual(views.eligible, []);
  assert.deepEqual(views.actual, rows.map((r) => ({ ...r, operatorDecision: null, view: "actual" })));
});

test("hard block: retired lifecycle candidate is never proposed", () => {
  const rows = [row({ lifecycle: "retired 2026-01-01" })];
  const views = buildMatrixViews(rows, passingCtx());
  const [p] = views.proposal;
  assert.equal(p.proposedRoute, null);
  assert.equal(p.selectedRoute, null);
  assert.equal(p.operationallyEligible, false);
  assert.match(p.hardBlockingReason, /lifecycle/);
  assert.match(p.blockingReason, /lifecycle/);
  assert.deepEqual(views.eligible, []);
});

test("quota fail (exhausted/stale evidence) blocks proposal and names quota", () => {
  const rows = [row()];
  const views = buildMatrixViews(rows, passingCtx({ quotaEvidenceByDomain: { testdom: { remaining: 0, exhausted: true, stale: true, fresh: false, reusableForRouting: false } } }));
  const [p] = views.proposal;
  assert.equal(p.proposedRoute, null);
  assert.match(p.hardBlockingReason, /quota/);
  assert.equal(p.code, "QUOTA_EXHAUSTED");
  assert.deepEqual(views.eligible, []);
});

test("RC-06 intent override, taskFamily per intent, and unknown intent rejection", () => {
  assert.deepEqual(Object.keys(TASK_FAMILY_BY_INTENT).sort(), ["balanced-development", "critical-review", "deep-reasoning", "fast-routine", "free-routes-only", "long-context-research", "subscription-only"]);
  const rows = [row()];
  const views = buildMatrixViews(rows, passingCtx({ taskClass: "Exceptional", intentOverride: "critical-review" }));
  assert.equal(views.intent, "critical-review");
  assert.equal(views.taskClass, "Exceptional");
  assert.equal(views.complexity, "Exceptional");
  assert.equal(views.taskFamily, "review");
  assert.equal(views.proposal[0].complexity, "Exceptional");
  assert.equal(views.proposal[0].taskFamily, "review");
  assert.equal(views.eligible[0].taskFamily, "review");
  const dflt = buildMatrixViews(rows, passingCtx({ taskClass: "Exceptional" }));
  assert.equal(dflt.intent, "long-context-research");
  assert.equal(dflt.taskFamily, "research");
  assert.throws(() => buildMatrixViews(rows, passingCtx({ intentOverride: "nope" })), /unknown intent/);
  let code = 0;
  try { execFileSync("node", ["scripts/matrix.mjs", "--views", "--json", "--intent", "nope"], { encoding: "utf8", stdio: "pipe" }); }
  catch (error) { code = error.status; }
  assert.equal(code, 2);
});

test("CLI --views text mode prints three headed sections within width", () => {
  const out = execFileSync("node", ["scripts/matrix.mjs", "--views", "--width", "60"], { encoding: "utf8" });
  assert.match(out, /Actual/);
  assert.match(out, /Proposal/);
  assert.match(out, /Eligible/);
  for (const line of out.split("\n")) assert.ok(Array.from(line).length <= 60, `line over 60: ${line}`);
});
