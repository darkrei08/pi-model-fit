#!/usr/bin/env node
import assert from "node:assert/strict";
import test from "node:test";
import { COMMANDS, runCommand } from "./lib/command-registry.mjs";
import { explainFit } from "./lib/fit-intents.mjs";
import { selectRoute, GATE_ORDER, classifyLifecycle } from "./lib/selector.mjs";

// A row passing every gate: matrix-schema fields plus the explicit health
// marker and quota evidence the corresponding gates demand.
const FRESH_LISTING = { reusableForRouting: true, state: "fresh" };
const STALE_LISTING = { reusableForRouting: false, state: "stale" };
const FRESH_QUOTA = { "opencode-go": { remaining: 500, acquiredInThisOperation: true, billingPool: "pool-a", billingPoolId: "pool-a", identityVerified: true } };

const row = (over = {}) => ({
  role: "developer",
  route: "cliproxyapi/go/deepseek-v4.1-flash",
  effort: "high",
  domain: "opencode-go",
  plan: "UNKNOWN",
  window5h: "$20.00",
  week: "$50.00",
  month: "$100.00",
  price: "$0.15/$0.60",
  tps: 182.1,
  ttft: "—",
  coding: 56.6,
  tb4: "19.7%",
  floor: "n/a",
  flags: "",
  health: "ok",
  ...over,
});

const base = (over = {}) => ({
  rows: [row()],
  requirements: { billing: "any" },
  pins: {},
  plans: {},
  provenance: FRESH_LISTING,
  quotaEvidenceByDomain: FRESH_QUOTA,
  ...over,
});
const gateOf = (result, name, i = 0) => result.candidates[i].gates.find((g) => g.gate === name);
const names = (result, i = 0) => result.candidates[i].gates.map((g) => g.gate);

test("gate order is the declared order and a fully-evidenced row is selected", () => {
  const r = selectRoute(base());
  assert.deepEqual(names(r), GATE_ORDER);
  assert.equal(r.status, "selected");
  assert.equal(r.selected.route, row().route);
  assert.equal(r_candidates_pass(r), true);
  function r_candidates_pass(x) { return x.candidates[0].passes; }
});

test("gate 1 identity: empty route or explicit empty model fails first, blocking selection", () => {
  const noRoute = selectRoute(base({ rows: [row({ route: "" })] }));
  assert.equal(gateOf(noRoute, "identity").status, "fail");
  assert.match(gateOf(noRoute, "identity").evidence, /identity-incomplete/);
  assert.equal(noRoute.status, "unavailable");
  assert.equal(noRoute.rejected[0].primaryReason.startsWith("identity: fail"), true);
  const noModel = selectRoute(base({ rows: [row({ model: "" })] }));
  assert.equal(gateOf(noModel, "identity").status, "fail");
});

test("gate 2 runtime-listing: stale/absent provenance is unknown for all rows and yields status unknown", () => {
  const stale = selectRoute(base({ provenance: STALE_LISTING }));
  assert.equal(gateOf(stale, "runtime-listing").status, "unknown");
  assert.equal(stale.status, "unknown");
  assert.equal(stale.selected, null);
  const absent = selectRoute(base({ provenance: null }));
  assert.equal(gateOf(absent, "runtime-listing").status, "unknown");
  assert.equal(absent.status, "unknown");
});

test("gate 3 capabilities: absent evidence for a demanded capability is unknown, explicit false fails, true passes", () => {
  const req = { billing: "any", capabilities: ["thinking"] };
  const absent = selectRoute(base({ requirements: req }));
  assert.equal(gateOf(absent, "capabilities").status, "unknown");
  assert.equal(absent.status, "unknown");
  const denied = selectRoute(base({ rows: [row({ thinking: false })], requirements: req }));
  assert.equal(gateOf(denied, "capabilities").status, "fail");
  const ok = selectRoute(base({ rows: [row({ thinking: true })], requirements: req }));
  assert.equal(gateOf(ok, "capabilities").status, "pass");
  assert.equal(ok.status, "selected");
  const noneDemanded = selectRoute(base({ rows: [row({ thinking: false })] }));
  assert.equal(gateOf(noneDemanded, "capabilities").status, "pass");
});

test("gate 4 floors: ctx contextWindows and row maxOut/floor pass, below fails, absent unknowns", () => {
  const req = { billing: "any", minContextTokens: 200000, minOutputTokens: 32000 };
  const mk = (over, extra = {}) => selectRoute(base({
    rows: [row(over)],
    requirements: req,
    contextWindows: { [row().route]: 1000000 },
    ...extra,
  }));
  assert.equal(gateOf(mk({ maxOut: "128K" }), "context-output-floors").status, "pass");
  assert.equal(gateOf(mk({ maxOut: "128K", contextWindows: undefined, floor: "n/a" }) , "context-output-floors").status, "pass"); // ctx map still applies
  const lowCtx = selectRoute(base({ rows: [row({ maxOut: "128K" })], requirements: req, contextWindows: { [row().route]: 100000 } }));
  assert.equal(gateOf(lowCtx, "context-output-floors").status, "fail");
  assert.match(gateOf(lowCtx, "context-output-floors").evidence, /context 100000 < 200000/);
  const lowOut = mk({ maxOut: "8K" });
  assert.equal(gateOf(lowOut, "context-output-floors").status, "fail");
  const viaFloor = selectRoute(base({ rows: [row({ floor: "128K ok" })], requirements: { billing: "any", minOutputTokens: 32000 } }));
  assert.equal(gateOf(viaFloor, "context-output-floors").status, "pass");
  // A FAIL floor verdict is not a usable limit: its leading count must not satisfy a caller floor.
  const failFloor = selectRoute(base({ rows: [row({ floor: "8K FAIL" })], requirements: { billing: "any", minOutputTokens: 4000 } }));
  assert.equal(gateOf(failFloor, "context-output-floors").status, "unknown");
  const absent = selectRoute(base({ rows: [row()], requirements: req, contextWindows: {} }));
  assert.equal(gateOf(absent, "context-output-floors").status, "unknown");
  assert.equal(absent.status, "unknown");
});

test("gate 5 billing: mismatch fails, missing domain unknowns, free reuses fit-intents $0/$0 rule, api needs metered evidence", () => {
  const unauthorized = selectRoute(base({ requirements: { billing: "any", authorizedDomains: ["anthropic"] } }));
  assert.equal(gateOf(unauthorized, "billing-domain").status, "fail");
  const noDomain = selectRoute(base({ rows: [row({ domain: "UNKNOWN", route: "" })] }));
  assert.equal(gateOf(noDomain, "billing-domain").status, "unknown");
  const free = selectRoute(base({ rows: [row({ price: "$0.00/$0.00" })], requirements: { billing: "free" } }));
  assert.equal(gateOf(free, "billing-domain").status, "pass");
  const pricedAsFree = selectRoute(base({ requirements: { billing: "free" } }));
  assert.equal(gateOf(pricedAsFree, "billing-domain").status, "fail");
  const noPriceFree = selectRoute(base({ rows: [row({ price: "—" })], requirements: { billing: "free" } }));
  assert.equal(gateOf(noPriceFree, "billing-domain").status, "unknown");
  const api = selectRoute(base({ requirements: { billing: "api" }, quotaEvidenceByDomain: {} }));
  assert.equal(gateOf(api, "billing-domain").status, "pass");
  const freeAsApi = selectRoute(base({ rows: [row({ price: "$0.00/$0.00", plan: "none" })], requirements: { billing: "api" }, quotaEvidenceByDomain: {} }));
  assert.equal(gateOf(freeAsApi, "billing-domain").status, "fail");
  const subAsApi = selectRoute(base({ rows: [row({ plan: "plus", price: "—" })], requirements: { billing: "api" }, quotaEvidenceByDomain: {} }));
  assert.equal(gateOf(subAsApi, "billing-domain").status, "fail");
});

test("gate 6 entitlement: subscription without a detected plan is unknown, explicit none fails, detected plan passes", () => {
  const req = { billing: "subscription" };
  const noPlan = selectRoute(base({ requirements: req }));
  assert.equal(gateOf(noPlan, "entitlement").status, "unknown");
  assert.equal(noPlan.status, "unknown");
  const none = selectRoute(base({ rows: [row({ plan: "none" })], requirements: req }));
  assert.equal(gateOf(none, "entitlement").status, "fail");
  const viaCtx = selectRoute(base({ requirements: req, plans: { "opencode-go": "pro" } }));
  assert.equal(gateOf(viaCtx, "entitlement").status, "pass");
  assert.equal(viaCtx.status, "selected");
  const notDemanded = selectRoute(base());
  assert.equal(gateOf(notDemanded, "entitlement").status, "pass");
});

test("gate 7 quota: exhausted blocks paid routes too, stale blocks, same-operation fresh remaining>0 passes", () => {
  const exhaustedApi = selectRoute(base({
    requirements: { billing: "api" },
    quotaEvidenceByDomain: { "opencode-go": { remaining: 0, acquiredInThisOperation: true } },
  }));
  assert.equal(gateOf(exhaustedApi, "quota-policy").status, "fail");
  assert.match(gateOf(exhaustedApi, "quota-policy").evidence, /quota-exhausted/);
  assert.equal(exhaustedApi.status, "unavailable");
  const exhaustedFlag = selectRoute(base({ quotaEvidenceByDomain: { "opencode-go": { exhausted: true } } }));
  assert.equal(gateOf(exhaustedFlag, "quota-policy").status, "fail");
  // A usable remaining figure from a stale capture is unknown, never pass.
  const stale = selectRoute(base({ quotaEvidenceByDomain: { "opencode-go": { remaining: 500, capturedAt: "2026-11-22", reusableForRouting: false } }, quotaFreshThisOperation: true }));
  assert.equal(gateOf(stale, "quota-policy").status, "unknown");
  // An explicit fresh:false entry is stale even under the top-level flag.
  const markedStale = selectRoute(base({ quotaEvidenceByDomain: { "opencode-go": { remaining: 500, fresh: false } }, quotaFreshThisOperation: true }));
  assert.equal(gateOf(markedStale, "quota-policy").status, "unknown");
  assert.equal(stale.status, "unknown");
  // Same-operation fresh with remaining>0 passes, via flag or entry marker.
  const viaFlag = selectRoute(base({ quotaEvidenceByDomain: { "opencode-go": { remaining: 500, capturedAt: "2026-11-22", billingPool: "pool-a", billingPoolId: "pool-a", identityVerified: true } }, quotaFreshThisOperation: true }));
  assert.equal(gateOf(viaFlag, "quota-policy").status, "pass");
  assert.equal(viaFlag.status, "selected");
  const viaEntry = selectRoute(base());
  assert.equal(gateOf(viaEntry, "quota-policy").status, "pass");
});

test("gate 7 quota: opaque entry without this-operation re-probe is unknown; api with no entry passes; costEquivUsd passes through untouched", () => {
  const opaque = selectRoute(base({ quotaEvidenceByDomain: { "opencode-go": { kind: "opaque" } } }));
  assert.equal(gateOf(opaque, "quota-policy").status, "unknown");
  const noEntry = selectRoute(base({ quotaEvidenceByDomain: {} }));
  assert.equal(gateOf(noEntry, "quota-policy").status, "unknown");
  const apiNoEntry = selectRoute(base({ requirements: { billing: "api" }, quotaEvidenceByDomain: {} }));
  assert.equal(gateOf(apiNoEntry, "quota-policy").status, "pass");
  const withCost = selectRoute(base({ quotaEvidenceByDomain: { "opencode-go": { remaining: 10, acquiredInThisOperation: true, costEquivUsd: 1.25, billingPool: "pool-a", billingPoolId: "pool-a", identityVerified: true } } }));
  assert.equal(withCost.status, "selected");
  assert.equal(withCost.explanation.quotaEvidence.costEquivUsd, 1.25);
  assert.equal(withCost.explanation.quotaEvidence.remaining, 10);
});

test("gate 8 health: explicit error markers fail, absent field is unknown (documented), explicit ok passes", () => {
  const errored = selectRoute(base({ rows: [row({ health: undefined, error: "boom" })] }));
  assert.equal(gateOf(errored, "runtime-health").status, "fail");
  const deadFlag = selectRoute(base({ rows: [row({ health: undefined, flags: "dead account" })] }));
  assert.equal(gateOf(deadFlag, "runtime-health").status, "fail");
  // A plain matrix row (no health field at all) is unknown here, so it cannot auto-select.
  const plain = row(); delete plain.health;
  const noField = selectRoute(base({ rows: [plain] }));
  assert.equal(gateOf(noField, "runtime-health").status, "unknown");
  assert.equal(noField.status, "unknown");
  // 'not ready' must not substring-match its way to healthy.
  const notReady = selectRoute(base({ rows: [row({ health: "not ready" })] }));
  assert.equal(gateOf(notReady, "runtime-health").status, "unknown");
  // #19 C8: ctx evidence — dead family fails, alive family passes, absent stays unknown.
  const plainRow = row(); delete plainRow.health;
  const dead = selectRoute(base({ rows: [plainRow], runtimeHealthByDomain: { "opencode-go": "dead" } }));
  assert.equal(gateOf(dead, "runtime-health").status, "fail");
  const alive = selectRoute(base({ rows: [plainRow], runtimeHealthByDomain: { "opencode-go": "healthy" } }));
  assert.equal(gateOf(alive, "runtime-health").status, "pass");
  const absent = selectRoute(base({ rows: [plainRow], runtimeHealthByDomain: {} }));
  assert.equal(gateOf(absent, "runtime-health").status, "unknown");
});

test("classifier: retired markers, effective dates, bare/provider-scoped deprecated, absent and garbage values", () => {
  const before = new Date("2026-12-01T00:00:00.000Z");
  const after = new Date("2026-12-16T00:00:00.000Z");
  const cases = [
    ["retired", undefined, "retired"],
    ["Retired 2026-11-01", undefined, "retired"],
    ["deprecated-retired", undefined, "retired"],
    ["deprecated effective 2026-12-15", before, "announced"],
    ["deprecated effective 2026-12-15", after, "retired"],
    ["deprecated effective 2026-12-15", new Date("2026-12-15T00:00:00.000Z"), "retired"],
    ["deprecated", undefined, "announced"],
    ["deprecated/provider-scoped", after, "announced"],
    ["announced-deprecated", undefined, "announced"],
    ["candidate", undefined, "unknown"],
    ["something-else", undefined, "unknown"],
    ["", undefined, "current"],
    ["   ", undefined, "current"],
    [null, undefined, "current"],
    [undefined, undefined, "current"],
    ["current", undefined, "current"],
    ["deprecated effective not-a-date", before, "unknown"],
  ];
  for (const [value, now, expected] of cases) {
    assert.equal(classifyLifecycle(value, now), expected, JSON.stringify(value));
  }
});

test("lifecycle gate: retired cheapest/fastest row is excluded, same row announced is eligible, absent is neutral", () => {
  const retired = row({ route: "p/retired", domain: "p", lifecycle: "retired", price: "$0.01/$0.01", tps: 999 });
  const current = row({ route: "p/current", domain: "p" });
  const quota = { p: { remaining: 5, acquiredInThisOperation: true }, "opencode-go": FRESH_QUOTA["opencode-go"] };
  const r = selectRoute(base({ rows: [retired, current], quotaEvidenceByDomain: quota }));
  assert.deepEqual(r.eligible.map((c) => c.route), ["p/current"]);
  const gate = r.candidates[0].gates.find((g) => g.gate === "lifecycle");
  assert.equal(gate.status, "fail");
  assert.match(gate.evidence, /lifecycle retired: retired/);
  assert.match(r.candidates[0].primaryReason, /^lifecycle: fail/);
  assert.match(gateOf(r, "lifecycle", 1).evidence, /no lifecycle evidence/);
  const announced = selectRoute(base({ rows: [row({ lifecycle: "deprecated" })] }));
  assert.equal(announced.status, "selected");
  assert.equal(gateOf(announced, "lifecycle").status, "pass");
  assert.match(gateOf(announced, "lifecycle").evidence, /announced deprecation: deprecated/);
});

test("pin on an announced-but-not-retired row is selected by pin: lifecycle passes with announced evidence", () => {
  const announced = row({ lifecycle: "deprecated effective 2099-01-01" });
  const r = selectRoute(base({ rows: [announced], role: "developer", pins: { developer: announced.route } }));
  assert.equal(r.status, "pinned");
  assert.equal(r.selectedByPin, true);
  assert.equal(r.selected.route, announced.route);
  assert.equal(gateOf(r, "lifecycle").status, "pass");
  assert.match(gateOf(r, "lifecycle").evidence, /announced deprecation: deprecated effective 2099-01-01/);
});

test("pin on a retired row is rejected at the lifecycle gate and selection falls through to eligible rows", () => {
  const retired = row({ route: "p/retired", domain: "p", lifecycle: "retired" });
  const current = row({ route: "p/current", domain: "p" });
  const quota = { p: { remaining: 5, acquiredInThisOperation: true } };
  const r = selectRoute(base({ rows: [retired, current], role: "developer", pins: { developer: "p/retired" }, quotaEvidenceByDomain: quota }));
  assert.equal(r.pinRejected.gate, "lifecycle");
  assert.match(r.pinRejected.reason, /lifecycle retired: retired/);
  assert.equal(r.selectedByPin, false);
  assert.equal(r.selected.route, "p/current");
});

// #251 zero-extra-spend (OI-05): a route NAME containing free/go/subscription
// is not proof of included-quota billing. Synthetic exhaustion only (mock
// evidence; paid inference NOT RUN, live exhaustion NOT RUN until #192).
// Fixture mirrors the 2026-12-13 parent probe: health:'ok' rows, FRESH
// listing provenance, exhausted opencode-go pool-go (remaining 0,
// identityVerified, billingPoolId pool-go per #252).
const EXHAUSTION_ROWS = [
  row({ route: "cliproxyapi/go/deepseek-v4.1-flash", billingPool: "pool-go", plan: "Go", price: "—" }),
  row({ route: "deepseek/deepseek-v4.1-flash", domain: "deepseek", plan: "api", price: "$0.15/$0.60" }),
  row({ route: "opencode/tinsel-alpha-free", domain: "opencode-console", plan: "none", price: "$0.00/$0.00" }),
  row({ route: "mystery/model-x", domain: "mystery", billingPool: "pool-opaque", plan: "plus", price: "—" }),
  row({ route: "cliproxyapi/go/glm-5.3", billingPool: "pool-other", plan: "Go", price: "—" }),
];
const EXHAUSTION_POOLS = {
  "pool-go": { domain: "opencode-go", remaining: 0, exhausted: true, acquiredInThisOperation: true, identityVerified: true, billingPool: "pool-go", billingPoolId: "pool-go" },
  "pool-other": { domain: "opencode-go", remaining: 80, acquiredInThisOperation: true, identityVerified: true, billingPool: "pool-other", billingPoolId: "pool-other" },
  "pool-opaque": { domain: "mystery", kind: "opaque", acquiredInThisOperation: true },
};
const EXHAUSTION_DOMAIN_QUOTA = { deepseek: { remaining: 50, acquiredInThisOperation: true } };
const exhaustionSelect = (over = {}) => selectRoute(base({
  rows: EXHAUSTION_ROWS,
  quotaEvidenceByDomain: EXHAUSTION_DOMAIN_QUOTA,
  quotaByBillingPool: EXHAUSTION_POOLS,
  ...over,
}));
const rejectionOf = (result, route) => result.rejected.find((c) => c.route === route);

test("#251: exhausted pool-go under billing=subscription selects ONLY the different verified pool-other (fresh remaining 80); paid api and free routes are rejected at entitlement, opaque at quota-policy unknown, exhausted at quota-policy fail", () => {
  const r = exhaustionSelect({ requirements: { billing: "subscription" } });
  assert.equal(r.status, "selected");
  assert.equal(r.selected.route, "cliproxyapi/go/glm-5.3");
  assert.deepEqual(r.eligible.map((c) => c.route), ["cliproxyapi/go/glm-5.3"]);
  // The gate fails closed and names why: primaryReason is quota-exhausted.
  assert.match(rejectionOf(r, "cliproxyapi/go/deepseek-v4.1-flash").primaryReason, /^quota-policy: fail/);
  assert.match(rejectionOf(r, "cliproxyapi/go/deepseek-v4.1-flash").primaryReason, /quota-exhausted/);
  assert.equal(gateOf(r, "quota-policy", 0).status, "fail");
  // Paid metered api route: never a silent subscription fallback.
  assert.match(rejectionOf(r, "deepseek/deepseek-v4.1-flash").primaryReason, /^entitlement: fail/);
  assert.match(rejectionOf(r, "deepseek/deepseek-v4.1-flash").primaryReason, /plan=api is not a detected subscription plan/);
  // Free route: 'free' in the name/price is not subscription entitlement.
  assert.match(rejectionOf(r, "opencode/tinsel-alpha-free").primaryReason, /^entitlement: fail/);
  assert.match(rejectionOf(r, "opencode/tinsel-alpha-free").primaryReason, /plan=none is not a detected subscription plan/);
  // Opaque evidence is never treated as included capacity.
  assert.match(rejectionOf(r, "mystery/model-x").primaryReason, /^quota-policy: unknown/);
  assert.match(rejectionOf(r, "mystery/model-x").primaryReason, /opaque/);
});

test("#251: without the verified pool-other, billing=subscription fails closed (selected null); an all-fail subset is unavailable, never a paid pick", () => {
  const noOther = exhaustionSelect({ rows: EXHAUSTION_ROWS.slice(0, 4), requirements: { billing: "subscription" } });
  assert.equal(noOther.selected, null);
  assert.equal(noOther.status, "unknown"); // opaque candidate blocks on unknown; still no pick
  const allFail = exhaustionSelect({ rows: EXHAUSTION_ROWS.slice(0, 3), requirements: { billing: "subscription" } });
  assert.equal(allFail.selected, null);
  assert.equal(allFail.status, "unavailable");
  assert.match(allFail.fallback, /^none/);
});

test("#251: billing=any is the caller's explicit choice and may select the paid metered route; billing=subscription never does", () => {
  const any = exhaustionSelect({ requirements: { billing: "any" } });
  assert.equal(any.status, "selected");
  assert.equal(any.selected.route, "deepseek/deepseek-v4.1-flash");
  // Exhaustion still closes pool-go even under any: the paid pick is the
  // explicit metered row (fresh domain quota), not a fallthrough from pool-go.
  assert.match(rejectionOf(any, "cliproxyapi/go/deepseek-v4.1-flash").primaryReason, /quota-exhausted/);
});

test("#251 parity: same exhaustion fixture through explainFit({intent:'subscription-only'}) agrees pass/fail and why", () => {
  const selected = exhaustionSelect({ requirements: { billing: "subscription" } });
  const explained = explainFit({
    rows: EXHAUSTION_ROWS,
    intent: "subscription-only",
    pins: {},
    provenance: FRESH_LISTING,
    plans: {},
    quotaEvidenceByDomain: EXHAUSTION_DOMAIN_QUOTA,
    quotaByBillingPool: EXHAUSTION_POOLS,
  });
  const passesByRoute = (candidates) => Object.fromEntries(candidates.map((c) => [c.route, c.passes]));
  assert.deepEqual(passesByRoute(explained.candidates), passesByRoute(selected.candidates));
  assert.equal(explained.selected.route, selected.selected.route);
  const explainedRejected = Object.fromEntries(explained.rejected.map((c) => [c.route, c]));
  // Why agrees: exhausted names quota-exhausted in both surfaces.
  assert.match(explainedRejected["cliproxyapi/go/deepseek-v4.1-flash"].primaryReason, /quota-evidence: fail/);
  assert.match(explainedRejected["cliproxyapi/go/deepseek-v4.1-flash"].primaryReason, /quota-exhausted/);
  assert.match(rejectionOf(selected, "cliproxyapi/go/deepseek-v4.1-flash").primaryReason, /quota-exhausted/);
  // Why agrees: paid/free fail the subscription-plan gate in both surfaces
  // (selector gate name 'entitlement', explain gate name 'subscription-plan').
  for (const route of ["deepseek/deepseek-v4.1-flash", "opencode/tinsel-alpha-free"]) {
    assert.match(explainedRejected[route].primaryReason, /^subscription-plan: fail/);
    assert.match(rejectionOf(selected, route).primaryReason, /^entitlement: fail/);
  }
  // Why agrees: opaque is unknown in both, never included capacity.
  assert.match(explainedRejected["mystery/model-x"].primaryReason, /^quota-evidence: unknown/);
});

test("primaryReason is the first non-pass gate in declared order", () => {
  const r = selectRoute(base({
    rows: [row({ price: "—" })],
    requirements: { billing: "free" },
    provenance: STALE_LISTING,
  }));
  assert.equal(r.rejected[0].primaryReason.startsWith("runtime-listing: unknown"), true);
});

test("pin precedence: a pin failing gates 3+ is still reported pinned/selected-by-pin with gates shown", () => {
  const pinned = row({ role: "reviewer", route: "slow/route", domain: "slow", price: "—" });
  // identity/listing pass (listing is global provenance), billing/quota fail.
  const r = selectRoute(base({
    rows: [pinned, row({ role: "developer" })],
    role: "reviewer",
    pins: { reviewer: "slow/route" },
    requirements: { billing: "free" },
  }));
  assert.equal(r.status, "pinned");
  assert.equal(r.selected.route, "slow/route");
  assert.equal(r.selectedByPin, true);
  assert.match(r.pinNotice, /explicit pin overrides gates/);
  assert.ok(r.candidates[0].gates.some((g) => g.status !== "pass"));
});

test("pin safety override: a pin failing identity or runtime-listing is rejected, status unknown, nothing selected", () => {
  const badIdentity = selectRoute(base({
    rows: [row({ role: "reviewer", route: "" })],
    role: "reviewer",
    pins: { reviewer: "" },
  }));
  assert.equal(badIdentity.status, "unknown");
  assert.equal(badIdentity.selected, null);
  assert.equal(badIdentity.selectedByPin, false);
  assert.equal(badIdentity.pinRejected.gate, "identity");
  const staleListing = selectRoute(base({
    rows: [row({ role: "reviewer" })],
    role: "reviewer",
    pins: { reviewer: row().route },
    provenance: STALE_LISTING,
  }));
  assert.equal(staleListing.status, "unknown");
  assert.equal(staleListing.selected, null);
  assert.equal(staleListing.pinRejected.gate, "runtime-listing");
});

test("pin-vs-quota (#19 C5): fresh exhausted pin is rejected and selection falls through; stale exhausted pin still wins", () => {
  const fallback = row({ route: "openai-codex/gpt-x", domain: "openai-codex", plan: "plus" });
  const freshExhausted = selectRoute(base({
    rows: [row(), fallback],
    role: "developer",
    pins: { developer: row().route },
    quotaEvidenceByDomain: {
      "opencode-go": { remaining: 0, exhausted: true, acquiredInThisOperation: true },
      "openai-codex": { remaining: 75, acquiredInThisOperation: true },
    },
  }));
  assert.equal(freshExhausted.pinRejected.gate, "quota-policy");
  assert.match(freshExhausted.pinRejected.reason, /quota-exhausted/);
  assert.equal(freshExhausted.status, "selected");
  assert.equal(freshExhausted.selected.route, "openai-codex/gpt-x");
  assert.equal(freshExhausted.selectedByPin, false);
  const staleExhausted = selectRoute(base({
    rows: [row(), fallback],
    role: "developer",
    pins: { developer: row().route },
    quotaEvidenceByDomain: {
      "opencode-go": { remaining: 0, exhausted: true, reusableForRouting: false },
      "openai-codex": { remaining: 75, acquiredInThisOperation: true },
    },
    quotaFreshThisOperation: true,
  }));
  assert.equal(staleExhausted.pinRejected, null);
  assert.equal(staleExhausted.status, "pinned");
  assert.equal(staleExhausted.selected.route, row().route);
});

test("absent pin: reported as pinNotice, never emitted, selection proceeds from rows", () => {
  const r = selectRoute(base({ role: "reviewer", rows: [row({ role: "reviewer" })], pins: { reviewer: "ghost/route" } }));
  assert.equal(r.status, "selected");
  assert.equal(r.selected.route, row().route);
  assert.match(r.pinNotice, /not present in matrix rows; it is not emitted/);
  assert.equal(JSON.stringify(r.selected).includes("ghost/route"), false);
});

test("ranking: quality axis follows matrix order by design (permuting rows permutes the pick)", () => {
  const a = row({ role: "a", route: "p/aaa" });
  const b = row({ role: "b", route: "p/bbb" });
  const quota = { "opencode-go": { remaining: 500, acquiredInThisOperation: true, billingPool: "pool-a", billingPoolId: "pool-a", identityVerified: true }, p: { remaining: 500, acquiredInThisOperation: true, billingPool: "pool-a", billingPoolId: "pool-a", identityVerified: true } };
  const ab = selectRoute(base({ rows: [a, b], quotaEvidenceByDomain: quota }));
  const ba = selectRoute(base({ rows: [b, a], quotaEvidenceByDomain: quota }));
  assert.equal(ab.selected.route, "p/aaa");
  assert.equal(ba.selected.route, "p/bbb");
});

test("ranking: priority axes are lexicographic (no composite), missing values sort last, tie-break is route then model", () => {
  const slowCheap = row({ role: "a", route: "p/slow", domain: "p", tps: 10, price: "$0.01/$0.01", contextWindow: 200000 });
  const fastExpensive = row({ role: "b", route: "p/fast", domain: "p", tps: 500, price: "$9.00/$9.00", contextWindow: 200000 });
  const quota = { p: { remaining: 5, acquiredInThisOperation: true } };
  // speed first: fast wins despite 900x price -- axis order dominates, no composite.
  const bySpeed = selectRoute(base({ rows: [slowCheap, fastExpensive], quotaEvidenceByDomain: quota, priority: ["speed", "cost"] }));
  assert.equal(bySpeed.selected.route, "p/fast");
  assert.deepEqual(bySpeed.eligible.map((c) => c.route), ["p/fast", "p/slow"]);
  // cost first: cheap wins despite far lower speed.
  const byCost = selectRoute(base({ rows: [slowCheap, fastExpensive], quotaEvidenceByDomain: quota, priority: ["cost", "speed"] }));
  assert.equal(byCost.selected.route, "p/slow");
  // permuting input rows does not change a non-quality pick.
  const permuted = selectRoute(base({ rows: [fastExpensive, slowCheap], quotaEvidenceByDomain: quota, priority: ["speed", "cost"] }));
  assert.equal(permuted.selected.route, "p/fast");
  // missing tps sorts last on the speed axis but the row can still win on cost-first.
  const noTps = row({ role: "c", route: "p/notps", domain: "p", tps: "—", price: "$0.01/$0.01" });
  const speedLast = selectRoute(base({ rows: [noTps, slowCheap], quotaEvidenceByDomain: quota, priority: ["speed"] }));
  assert.equal(speedLast.selected.route, "p/slow");
  // deterministic tie-break: equal axis values -> route asc, then model asc.
  const z = row({ role: "z", route: "p/zzz", domain: "p", tps: 100 });
  const a2 = row({ role: "a", route: "p/aaa", domain: "p", tps: 100 });
  const tie = selectRoute(base({ rows: [z, a2], quotaEvidenceByDomain: quota, priority: ["speed"] }));
  assert.equal(tie.selected.route, "p/aaa");
  const tiePermuted = selectRoute(base({ rows: [a2, z], quotaEvidenceByDomain: quota, priority: ["speed"] }));
  assert.equal(tiePermuted.selected.route, "p/aaa");
});

test("ranking: context and quotaPreservation axes use emitted evidence only", () => {
  const small = row({ role: "a", route: "p/small", domain: "p", contextWindow: 100000 });
  const big = row({ role: "b", route: "p/big", domain: "p", contextWindow: 900000 });
  const quota = {
    p: { remaining: 5, acquiredInThisOperation: true },
  };
  const byContext = selectRoute(base({ rows: [small, big], quotaEvidenceByDomain: quota, priority: ["context"] }));
  assert.equal(byContext.selected.route, "p/big");
  const rich = row({ role: "c", route: "p/rich", domain: "opencode-go" });
  const poor = row({ role: "d", route: "p/poor", domain: "p" });
  const byQuota = selectRoute(base({
    rows: [poor, rich],
    quotaEvidenceByDomain: { p: { remaining: 5, acquiredInThisOperation: true }, "opencode-go": { remaining: 999, acquiredInThisOperation: true, billingPool: "pool-a", billingPoolId: "pool-a", identityVerified: true } },
    priority: ["quotaPreservation"],
  }));
  assert.equal(byQuota.selected.route, "p/rich");
});

test("intent gates compose after gates 1-9 using fit-intents semantics (unknown intent throws)", () => {
  const slow = row({ tps: 10 });
  const r = selectRoute(base({ rows: [slow], intent: "fast-routine" }));
  // Slice grows by one: GATE_ORDER gained the lifecycle gate (#299).
  assert.deepEqual(names(r).slice(0, 9), GATE_ORDER);
  assert.equal(names(r).at(-1), "speed");
  assert.equal(gateOf(r, "speed").status, "fail");
  assert.equal(r.status, "unavailable");
  const ok = selectRoute(base({ intent: "balanced-development" }));
  assert.equal(ok.status, "selected");
  assert.throws(() => selectRoute(base({ intent: "bogus" })), /unknown intent: bogus/);
  assert.throws(() => selectRoute(base({ requirements: { billing: "bogus" } })), /unknown billing: bogus/);
  assert.throws(() => selectRoute(base({ priority: ["bogus"] })), /unknown priority axis: bogus/);
});

test("no route is invented: selected is always one of the input rows; empty rows are unavailable", () => {
  const rows = [row({ role: "a", route: "p/a", domain: "p" }), row({ role: "b", route: "p/b", domain: "p" })];
  const r = selectRoute(base({ rows, quotaEvidenceByDomain: { p: { remaining: 1, acquiredInThisOperation: true } } }));
  assert.ok(rows.includes(r.selected));
  const empty = selectRoute(base({ rows: [] }));
  assert.equal(empty.status, "unavailable");
  assert.equal(empty.selected, null);
  assert.match(empty.fallback, /^none/);
});

test("explanation carries effort/context/output/availability/quota/performance/billingDomain of the selected row", () => {
  const r = selectRoute(base({
    rows: [row({ maxOut: "128K" })],
    requirements: { billing: "any", minContextTokens: 200000, minOutputTokens: 32000 },
    contextWindows: { [row().route]: 1000000 },
  }));
  assert.equal(r.explanation.effort, "high");
  assert.match(r.explanation.contextEligibility, /context 1000000 >= 200000/);
  assert.match(r.explanation.availabilityEvidence, /reusableForRouting=true/);
  assert.equal(r.explanation.billingDomain, "opencode-go");
  assert.equal(r.explanation.performanceEvidence.tps, 182.1);
});

// --- registry wiring (fake exec distinguishing matrix.mjs / quota.mjs) ---

function fakeExec({ rows, quotaDoc }) {
  const calls = [];
  const execImpl = (file, args) => {
    calls.push({ file, args });
    const script = String(args[0]);
    const doc = script.endsWith("quota.mjs") ? quotaDoc : { evidence: "fixture", capturedAt: "2026-12-10", rows };
    return { status: 0, stdout: JSON.stringify(doc) };
  };
  return { calls, execImpl };
}
const collector = () => {
  const out = []; const err = [];
  return { out, err, deps: { writeOut: (t) => out.push(t), writeErr: (t) => err.push(t) } };
};
const fitSelect = () => COMMANDS.find((c) => c.name === "fit select");
// The handlers' own snapshot seam: fresh listing provenance + ctx windows.
const selectDeps = (execImpl, extra = {}) => ({
  execImpl,
  pins: {},
  provenance: FRESH_LISTING,
  contextWindows: {},
  capabilitiesByRoute: {},
  getSnapshot: async () => ({ inventory: { modelsMetadata: {} } }),
  ...extra,
});
// A quota doc in today's real schema: no remaining/exhausted field anywhere.
const liveLikeQuota = {
  capturedAt: "2026-11-22",
  domains: { "opencode-go": { kind: "dollar-metered", plan: "unknown" } },
  roles: [{ domain: "opencode-go", allowance: { kind: "dollar-metered", monthlyUsd: 100 } }],
};
const freshQuota = {
  capturedAt: "2026-11-22",
  domains: { "opencode-go": { kind: "dollar-metered", plan: "unknown", remaining: 42, billingPool: "pool-a", billingPoolId: "pool-a", identityVerified: true } },
  roles: [],
};

test("registry: fit select spawns matrix and quota once each, maps only emitted quota fields, exits 0", async () => {
  const fake = fakeExec({ rows: [row()], quotaDoc: liveLikeQuota });
  const c = collector();
  const code = await runCommand({
    command: fitSelect(), args: ["--intent", "balanced-development"], json: true,
    deps: { ...c.deps, ...selectDeps(fake.execImpl) },
  });
  assert.equal(code, 0);
  assert.equal(fake.calls.filter((x) => String(x.args[0]).endsWith("matrix.mjs")).length, 1);
  assert.equal(fake.calls.filter((x) => String(x.args[0]).endsWith("quota.mjs")).length, 1);
  const parsed = JSON.parse(c.out.join(""));
  // Live quota schema emits no remaining: gate 7 and gate 8 (no health field
  // on a plain matrix row would also block) keep this unknown, never invented.
  assert.equal(parsed.candidates[0].gates.find((g) => g.gate === "quota-policy").status, "unknown");
});

test("registry: fit select with emitted remaining (same-operation spawn) selects; human output shows sections", async () => {
  const payloadRow = row({ health: "ok" });
  const fake = fakeExec({ rows: [payloadRow], quotaDoc: freshQuota });
  const c = collector();
  const code = await runCommand({
    command: fitSelect(), args: ["--min-context", "1000"],
    deps: { ...c.deps, ...selectDeps(fake.execImpl, { contextWindows: { [payloadRow.route]: 1000000 } }) },
  });
  assert.equal(code, 0);
  const text = c.out.join("");
  for (const section of ["Selected", "Why", "Gates", "Rejected alternatives", "Fallback", "Pin notice", "Explanation"]) assert.match(text, new RegExp(section), section);
  assert.match(text, /status=selected/);
});

test("registry: bogus billing/intent/floor exit 2 without spawning", async () => {
  for (const args of [["--billing", "bogus"], ["--intent", "bogus"], ["--min-context", "abc"], ["--min-output", "-5"]]) {
    const fake = fakeExec({ rows: [row()], quotaDoc: liveLikeQuota });
    const c = collector();
    const code = await runCommand({ command: fitSelect(), args, deps: { ...c.deps, ...selectDeps(fake.execImpl) } });
    assert.equal(code, 2, args.join(" "));
    assert.equal(fake.calls.length, 0, args.join(" "));
  }
});

test("registry: delegate failure exits 1", async () => {
  const execImpl = () => { const e = new Error("spawn failed"); e.status = 1; throw e; };
  const c = collector();
  const code = await runCommand({ command: fitSelect(), args: [], deps: { ...c.deps, ...selectDeps(execImpl) } });
  assert.equal(code, 1);
});
