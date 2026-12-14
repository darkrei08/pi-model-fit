#!/usr/bin/env node
import assert from "node:assert/strict";
import test from "node:test";
import { COMMANDS, runCommand } from "./lib/command-registry.mjs";
import { INTENTS, LONG_CONTEXT_THRESHOLD_TOKENS, explainFit } from "./lib/fit-intents.mjs";
import { selectRoute } from "./lib/selector.mjs";
import { readPolicy } from "./context-policy.mjs";
import { assessFreshness } from "./lib/cache-policy.mjs";

const FRESH = { reusableForRouting: true, state: "fresh", reason: "acquired-in-this-operation" };
const STALE = { reusableForRouting: false, state: "stale", reason: "not-acquired-in-this-operation" };

// Fixture rows carry exactly the scripts/matrix.mjs --json row schema.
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
  ...over,
});
const gate = (result, name) => result.candidates[0].gates.find((g) => g.gate === name);
const explainOne = (r, intent, extra = {}) => explainFit({ rows: [r], intent, pins: {}, provenance: FRESH, plans: {}, ...extra });

test("long-context threshold mirrors threshold-policy preferredOperationalTokens (context-policy readPolicy)", () => {
  assert.equal(LONG_CONTEXT_THRESHOLD_TOKENS, readPolicy().preferredOperationalTokens);
});

test("every intent names its gates and unknown intent throws", () => {
  assert.deepEqual(Object.keys(INTENTS), [
    "fast-routine", "balanced-development", "deep-reasoning", "critical-review",
    "free-routes-only", "subscription-only", "long-context-research",
  ]);
  for (const spec of Object.values(INTENTS)) {
    assert.ok(spec.description.length > 0);
    assert.ok(spec.gates.every((g) => typeof g.check === "function" && g.name), spec.description);
  }
  assert.throws(() => explainFit({ rows: [row()], intent: "bogus", pins: {}, provenance: FRESH }), /unknown intent: bogus/);
});

test("fast-routine gate: measured tps pass / below threshold fail / absent unknown", () => {
  assert.equal(gate(explainOne(row(), "fast-routine"), "speed").status, "pass");
  assert.equal(gate(explainOne(row({ tps: 30.9 }), "fast-routine"), "speed").status, "fail");
  const u = explainOne(row({ tps: "—", flags: "no speed evidence" }), "fast-routine");
  assert.equal(gate(u, "speed").status, "unknown");
  assert.equal(u.selected, null);
});

test("balanced-development gates: coding threshold pass/fail/unknown, speed evidence", () => {
  const ok = explainOne(row(), "balanced-development");
  assert.equal(gate(ok, "coding-evidence").status, "pass");
  assert.equal(gate(ok, "speed-evidence").status, "pass");
  assert.equal(gate(explainOne(row({ coding: 40 }), "balanced-development"), "coding-evidence").status, "fail");
  assert.equal(gate(explainOne(row({ coding: "—" }), "balanced-development"), "coding-evidence").status, "unknown");
  assert.equal(gate(explainOne(row({ tps: "—" }), "balanced-development"), "speed-evidence").status, "unknown");
});

test("deep-reasoning gates: effort depth and capability evidence", () => {
  const ok = explainOne(row(), "deep-reasoning");
  assert.equal(gate(ok, "effort-depth").status, "pass");
  assert.equal(gate(ok, "capability-evidence").status, "pass");
  assert.equal(gate(explainOne(row({ effort: "low" }), "deep-reasoning"), "effort-depth").status, "fail");
  assert.equal(gate(explainOne(row({ effort: "—" }), "deep-reasoning"), "effort-depth").status, "unknown");
  assert.equal(gate(explainOne(row({ coding: "—", tb4: "—" }), "deep-reasoning"), "capability-evidence").status, "unknown");
  assert.equal(gate(explainOne(row({ coding: "—", tb4: "30%" }), "deep-reasoning"), "capability-evidence").status, "pass");
  assert.equal(gate(explainOne(row({ coding: 40, tb4: "30%" }), "deep-reasoning"), "capability-evidence").status, "pass");
  assert.equal(gate(explainOne(row({ coding: 40, tb4: "—" }), "deep-reasoning"), "capability-evidence").status, "fail");
});

test("critical-review gates: high effort plus stronger coding threshold", () => {
  assert.equal(gate(explainOne(row({ coding: 60 }), "critical-review"), "coding-evidence").status, "pass");
  assert.equal(gate(explainOne(row({ coding: 50 }), "critical-review"), "coding-evidence").status, "fail");
  assert.equal(gate(explainOne(row({ coding: "—" }), "critical-review"), "coding-evidence").status, "unknown");
  assert.equal(gate(explainOne(row({ effort: "medium", coding: 60 }), "critical-review"), "effort-depth").status, "fail");
});

test("free-routes-only gate: $0/$0 pass, priced fail, no price unknown", () => {
  assert.equal(gate(explainOne(row({ price: "$0.00/$0.00" }), "free-routes-only"), "billing-free").status, "pass");
  assert.equal(gate(explainOne(row(), "free-routes-only"), "billing-free").status, "fail");
  assert.equal(gate(explainOne(row({ price: "—" }), "free-routes-only"), "billing-free").status, "unknown");
});

test("subscription-only gate: detected plan pass, explicit none fail, unknown plan unknown, ctx plan pass", () => {
  assert.equal(gate(explainOne(row({ plan: "plus", domain: "openai-codex" }), "subscription-only"), "subscription-plan").status, "pass");
  assert.equal(gate(explainOne(row({ plan: "none" }), "subscription-only"), "subscription-plan").status, "fail");
  assert.equal(gate(explainOne(row(), "subscription-only"), "subscription-plan").status, "unknown");
  const viaCtx = explainOne(row(), "subscription-only", { plans: { "opencode-go": "pro" } });
  assert.equal(gate(viaCtx, "subscription-plan").status, "pass");
});

test("long-context-research gate: contextWindow / ctx.contextWindows pass/fail/unknown", () => {
  assert.equal(gate(explainOne(row({ contextWindow: 500000 }), "long-context-research"), "context-window").status, "pass");
  assert.equal(gate(explainOne(row({ contextWindow: 200000 }), "long-context-research"), "context-window").status, "fail");
  assert.equal(gate(explainOne(row(), "long-context-research"), "context-window").status, "unknown");
  const viaCtx = explainOne(row(), "long-context-research", { contextWindows: { [row().route]: 1000000 } });
  assert.equal(gate(viaCtx, "context-window").status, "pass");
});

test("unknown evidence never passes, for every intent", () => {
  const bare = row({ effort: "—", price: "—", tps: "—", ttft: "—", coding: "—", tb4: "—", plan: "UNKNOWN", floor: "UNKNOWN" });
  for (const intent of Object.keys(INTENTS)) {
    const r = explainFit({ rows: [bare], intent, pins: {}, provenance: FRESH, plans: {} });
    assert.equal(r.candidates[0].passes, false, intent);
    assert.equal(r.selected, null, intent);
    assert.match(r.fallback, new RegExp(`^none — no safe candidate for intent ${intent}`), intent);
  }
});

test("quota gate: stale/absent provenance is unknown with stale/absent reason, never pass", () => {
  const stale = explainFit({ rows: [row()], intent: "fast-routine", pins: {}, provenance: STALE, plans: {} });
  assert.equal(gate(stale, "quota-evidence").status, "unknown");
  assert.match(gate(stale, "quota-evidence").evidence, /stale\/absent quota evidence/);
  assert.equal(stale.selected, null);
  // cache-policy assessFreshness drives the live provenance object.
  const computed = assessFreshness({ class: "quota", generatedAt: "2026-11-22T00:00:00.000Z", now: Date.parse("2026-12-10T00:00:00.000Z") });
  assert.equal(computed.reusableForRouting, false);
  const viaDates = explainFit({ rows: [row()], intent: "fast-routine", pins: {}, provenance: { generatedAt: "2026-11-22T00:00:00.000Z", now: Date.parse("2026-12-10T00:00:00.000Z") }, plans: {} });
  assert.equal(viaDates.candidates[0].passes, false);
  assert.equal(gate(viaDates, "quota-evidence").status, "unknown");
});

test("quota gate C3: supplied remaining evidence mirrors selector gate 7 fail-closed", () => {
  const withEvidence = (entry, extra = {}) => explainOne(row(), "fast-routine", { quotaEvidenceByDomain: { "opencode-go": entry }, ...extra });
  const exhaustedFresh = withEvidence({ remaining: 0, exhausted: true, acquiredInThisOperation: true });
  assert.equal(gate(exhaustedFresh, "quota-evidence").status, "fail");
  assert.match(gate(exhaustedFresh, "quota-evidence").evidence, /quota-exhausted/);
  assert.equal(exhaustedFresh.selected, null);
  // Explicit exhaustion fails even on stale evidence (selector gate 7 order).
  assert.equal(gate(withEvidence({ remaining: 0, reusableForRouting: false }), "quota-evidence").status, "fail");
  assert.equal(gate(withEvidence({ remaining: 40, reusableForRouting: false }), "quota-evidence").status, "unknown");
  assert.equal(gate(withEvidence({ remaining: 40, acquiredInThisOperation: true, billingPool: "pool-a", billingPoolId: "pool-a", identityVerified: true }), "quota-evidence").status, "pass");
  // No entry for the domain when a map was supplied: unknown, never pass.
  const noEntry = explainOne(row(), "fast-routine", { quotaEvidenceByDomain: {} });
  assert.equal(gate(noEntry, "quota-evidence").status, "unknown");
  // W5 E: opaque passes only with explicit authoritative admission evidence + freshness; freshness alone never passes.
  assert.equal(gate(withEvidence({ kind: "opaque" }, { quotaFreshThisOperation: true }), "quota-evidence").status, "unknown");
  assert.equal(gate(withEvidence({ kind: "opaque", entitlementVerified: true, acquiredInThisOperation: true }), "quota-evidence").status, "pass");
  assert.equal(gate(withEvidence({ kind: "opaque" }), "quota-evidence").status, "unknown");
});

test("#244-2 quota gate: supplied reservations without an evidence map never pass on freshness alone", () => {
  // Canonical parity: quotaVerdict with no entry and billing=undefined
  // (explainFit names no billing) is unknown for every reservations input,
  // granting ones included; only the legacy no-reservations path passes.
  for (const quotaReservations of [null, "held:5", {}, { heldPct: 5, activeAgents: 1 }]) {
    const r = explainOne(row(), "fast-routine", { quotaReservations });
    assert.equal(gate(r, "quota-evidence").status, "unknown", JSON.stringify(quotaReservations));
    assert.match(gate(r, "quota-evidence").evidence, /quotaReservations/);
    assert.equal(r.selected, null);
  }
  assert.equal(gate(explainOne(row(), "fast-routine"), "quota-evidence").status, "pass", "legacy no-reservations freshness pass preserved");
});

test("lifecycle gate parity: retired fails explain too, announced/absent pass, retired pin is rejected", () => {
  const retired = explainOne(row({ lifecycle: "retired" }), "fast-routine");
  assert.equal(gate(retired, "lifecycle").status, "fail");
  assert.match(gate(retired, "lifecycle").evidence, /lifecycle retired: retired/);
  assert.equal(retired.selected, null);
  const announced = explainOne(row({ lifecycle: "deprecated" }), "fast-routine");
  assert.equal(gate(announced, "lifecycle").status, "pass");
  assert.match(gate(announced, "lifecycle").evidence, /announced deprecation: deprecated/);
  assert.equal(gate(explainOne(row(), "fast-routine"), "lifecycle").status, "pass");
  // Selector/explain parity on the identical row + injected now.
  const fixture = row({ lifecycle: "deprecated effective 2026-12-15" });
  const before = new Date("2026-12-01T00:00:00.000Z");
  const expBefore = explainOne(fixture, "fast-routine", { now: before });
  const selBefore = selectRoute({ rows: [fixture], intent: "fast-routine", pins: {}, provenance: FRESH, plans: {}, now: before });
  assert.equal(gate(expBefore, "lifecycle").status, selBefore.candidates[0].gates.find((g) => g.gate === "lifecycle").status);
  const after = new Date("2026-12-16T00:00:00.000Z");
  const expAfter = explainOne(fixture, "fast-routine", { now: after });
  const selAfter = selectRoute({ rows: [fixture], intent: "fast-routine", pins: {}, provenance: FRESH, plans: {}, now: after });
  assert.equal(gate(expAfter, "lifecycle").status, "fail");
  assert.equal(gate(expAfter, "lifecycle").status, selAfter.candidates[0].gates.find((g) => g.gate === "lifecycle").status);
  // A pin on a retired row is rejected in explain, never emitted as selected.
  const pinned = explainFit({ rows: [row({ lifecycle: "retired" }), row({ route: "p/other", domain: "p" })], intent: "fast-routine", pins: { developer: row().route }, provenance: FRESH, plans: {} });
  assert.notEqual(pinned.selected?.route, row().route);
  assert.match(pinned.pinNotice, /safety beats pin/);
  assert.match(pinned.pinNotice, /lifecycle/);
});

// #251 zero-extra-spend (OI-05): synthetic exhaustion only (mock evidence;
// paid inference NOT RUN, live exhaustion NOT RUN until #192). Same fixture
// as selector.test.mjs: exhausted opencode-go pool-go must never silently
// fall back to a paid api route, a free route, or opaque entitlement;
// only a different verified pool with fresh remaining>0 may pass.
test("#251: subscription-only explain fails closed on exhausted pool-go (quota-exhausted), rejects paid api and free routes at subscription-plan, opaque at quota unknown; only verified pool-other passes", () => {
  const rows = [
    row({ route: "cliproxyapi/go/deepseek-v4.1-flash", billingPool: "pool-go", plan: "Go", price: "—", health: "ok" }),
    row({ route: "deepseek/deepseek-v4.1-flash", domain: "deepseek", plan: "api", price: "$0.15/$0.60", health: "ok" }),
    row({ route: "opencode/tinsel-alpha-free", domain: "opencode-console", plan: "none", price: "$0.00/$0.00", health: "ok" }),
    row({ route: "mystery/model-x", domain: "mystery", billingPool: "pool-opaque", plan: "plus", price: "—", health: "ok" }),
    row({ route: "cliproxyapi/go/glm-5.3", billingPool: "pool-other", plan: "Go", price: "—", health: "ok" }),
  ];
  const quotaByBillingPool = {
    "pool-go": { domain: "opencode-go", remaining: 0, exhausted: true, acquiredInThisOperation: true, identityVerified: true, billingPool: "pool-go", billingPoolId: "pool-go" },
    "pool-other": { domain: "opencode-go", remaining: 80, acquiredInThisOperation: true, identityVerified: true, billingPool: "pool-other", billingPoolId: "pool-other" },
    "pool-opaque": { domain: "mystery", kind: "opaque", acquiredInThisOperation: true },
  };
  const quotaEvidenceByDomain = { deepseek: { remaining: 50, acquiredInThisOperation: true } };
  const explained = explainFit({ rows, intent: "subscription-only", pins: {}, provenance: FRESH, plans: {}, quotaEvidenceByDomain, quotaByBillingPool });
  assert.equal(explained.selected.route, "cliproxyapi/go/glm-5.3");
  const byRoute = Object.fromEntries(explained.candidates.map((c) => [c.route, c]));
  assert.equal(byRoute["cliproxyapi/go/deepseek-v4.1-flash"].passes, false);
  assert.match(byRoute["cliproxyapi/go/deepseek-v4.1-flash"].primaryReason, /quota-evidence: fail/);
  assert.match(byRoute["cliproxyapi/go/deepseek-v4.1-flash"].primaryReason, /quota-exhausted/);
  for (const route of ["deepseek/deepseek-v4.1-flash", "opencode/tinsel-alpha-free"]) {
    assert.equal(byRoute[route].passes, false, route);
    assert.match(byRoute[route].primaryReason, /^subscription-plan: fail/, route);
  }
  assert.equal(byRoute["mystery/model-x"].passes, false);
  assert.match(byRoute["mystery/model-x"].primaryReason, /^quota-evidence: unknown/);
  assert.equal(byRoute["cliproxyapi/go/glm-5.3"].passes, true);
  // Selector/explain parity on the identical fixture (selector surface:
  // selectRoute({requirements:{billing:'subscription'}})).
  const selected = selectRoute({
    rows,
    requirements: { billing: "subscription" },
    pins: {},
    plans: {},
    provenance: FRESH,
    quotaEvidenceByDomain,
    quotaByBillingPool,
  });
  assert.equal(selected.selected.route, explained.selected.route);
  assert.deepEqual(
    Object.fromEntries(selected.candidates.map((c) => [c.route, c.passes])),
    Object.fromEntries(explained.candidates.map((c) => [c.route, c.passes])),
  );
  const selRejected = Object.fromEntries(selected.rejected.map((c) => [c.route, c]));
  assert.match(selRejected["cliproxyapi/go/deepseek-v4.1-flash"].primaryReason, /quota-exhausted/);
  assert.match(selRejected["deepseek/deepseek-v4.1-flash"].primaryReason, /^entitlement: fail/);
  assert.match(selRejected["opencode/tinsel-alpha-free"].primaryReason, /^entitlement: fail/);
});

test("pin overriding a failing intent: selected-by-pin with explicit notice", () => {
  const pinned = row({ role: "reviewer", route: "slow/route", tps: "—", flags: "no speed evidence" });
  const other = row({ role: "developer" });
  const r = explainFit({ rows: [pinned, other], role: "reviewer", intent: "fast-routine", pins: { reviewer: "slow/route" }, provenance: FRESH, plans: {} });
  assert.equal(r.selected.route, "slow/route");
  assert.equal(r.selected.pinned, true);
  assert.equal(r.selectedByPin, true);
  assert.equal(r.selected.explanation, "explicit pin overrides intent");
  assert.match(r.pinNotice, /explicit pin overrides intent/);
  assert.equal(r.candidates[0].verdict, "selected-by-pin");
});

test("pin passing the intent: normal pinned selection, not selected-by-pin", () => {
  const r = explainFit({ rows: [row({ role: "reviewer" })], role: "reviewer", intent: "fast-routine", pins: { reviewer: row().route }, provenance: FRESH, plans: {} });
  assert.equal(r.selected.pinned, true);
  assert.equal(r.selectedByPin, false);
  assert.match(r.pinNotice, /explicit pin/);
  assert.match(r.pinNotice, /also passes intent/);
});

test("pin naming a route absent from rows is reported, never emitted (also without --role)", () => {
  const r = explainFit({ rows: [row({ role: "reviewer" })], role: "reviewer", intent: "fast-routine", pins: { reviewer: "ghost/route" }, provenance: FRESH, plans: {} });
  assert.equal(r.selected.route, row().route);
  assert.match(r.pinNotice, /not present in matrix rows; it is not emitted/);
  assert.equal(JSON.stringify(r).includes("ghost/route") && r.selected.route === "ghost/route", false);
  const noRole = explainFit({ rows: [row({ role: "reviewer" })], intent: "fast-routine", pins: { reviewer: "ghost/route" }, provenance: FRESH, plans: {} });
  assert.match(noRole.pinNotice, /pin for role reviewer names ghost\/route, which is not present in matrix rows/);
  assert.equal(noRole.selected.route, row().route);
});

test("no eligible row: explicit none fallback and rejected primary reasons in gate order", () => {
  const r = explainFit({
    rows: [row({ role: "a", effort: "low", coding: "—" }), row({ role: "b", effort: "high", coding: 40 })],
    intent: "critical-review", pins: {}, provenance: FRESH, plans: {},
  });
  assert.equal(r.selected, null);
  assert.equal(r.fallback, "none — no safe candidate for intent critical-review");
  assert.match(r.rejected[0].primaryReason, /^effort-depth: fail/);
  assert.match(r.rejected[1].primaryReason, /^coding-evidence: fail/);
});

test("deterministic tie behaviour: matrix order preserved, selection follows input order", () => {
  const a = row({ role: "first", route: "p/a" });
  const b = row({ role: "second", route: "p/b" });
  const ab = explainFit({ rows: [a, b], intent: "fast-routine", pins: {}, provenance: FRESH, plans: {} });
  const ba = explainFit({ rows: [b, a], intent: "fast-routine", pins: {}, provenance: FRESH, plans: {} });
  assert.equal(ab.selected.route, "p/a");
  assert.equal(ba.selected.route, "p/b");
  assert.deepEqual(ab.fallback, { role: "second", route: "p/b", effort: "high" });
  assert.deepEqual(ba.candidates.map((c) => c.route), ["p/b", "p/a"]);
});

// --- registry wiring (fake exec pattern from command-registry.test.mjs) ---

function fakeMatrixExec(rows) {
  const calls = [];
  const execImpl = (file, args) => {
    calls.push({ file, args });
    return { status: 0, stdout: JSON.stringify({ evidence: "fixture evidence", capturedAt: "2026-12-10", rows }) };
  };
  return { calls, execImpl };
}
const collector = () => {
  const out = []; const err = [];
  return { out, err, deps: { writeOut: (t) => out.push(t), writeErr: (t) => err.push(t) } };
};
const fitExplain = () => COMMANDS.find((c) => c.name === "fit explain");
const registryDeps = (execImpl) => ({
  execImpl,
  pins: {},
  provenanceFreshness: FRESH,
  getSnapshot: async () => ({ inventory: { modelsMetadata: {} } }),
});

test("registry: fit explain spawns matrix --json once, parses it, emits one JSON doc", async () => {
  const fake = fakeMatrixExec([row({ role: "developer" })]);
  const c = collector();
  const code = await runCommand({
    command: fitExplain(), args: ["--intent", "fast-routine"], json: true,
    deps: { ...c.deps, ...registryDeps(fake.execImpl) },
  });
  assert.equal(code, 0);
  // MI-R03: explain also spawns quota.mjs once (best-effort billing boundaries).
  assert.equal(fake.calls.filter((x) => String(x.args[0]).endsWith("matrix.mjs")).length, 1);
  assert.equal(fake.calls.filter((x) => String(x.args[0]).endsWith("quota.mjs")).length, 1);
  assert.ok(fake.calls[0].args[0].endsWith("matrix.mjs"));
  assert.ok(fake.calls[0].args.includes("--json"));
  const parsed = JSON.parse(c.out.join(""));
  assert.equal(parsed.selected.route, row().route);
  assert.equal(parsed.selected.billingDomain, "opencode-go");
  assert.equal(parsed.intent, "fast-routine");
});

test("registry: fit explain human output shows Selected/Why/Gates/Rejected/Fallback/Pin notice", async () => {
  const fake = fakeMatrixExec([row({ role: "developer" }), row({ role: "slow", route: "p/slow", tps: "—" })]);
  const c = collector();
  const code = await runCommand({
    command: fitExplain(), args: ["--intent", "fast-routine"],
    deps: { ...c.deps, ...registryDeps(fake.execImpl) },
  });
  assert.equal(code, 0);
  const text = c.out.join("");
  for (const section of ["Selected", "Why", "Gates", "Rejected alternatives", "Fallback", "Pin notice"]) assert.match(text, new RegExp(section), section);
  assert.match(text, /speed=pass/);
});

test("registry: no eligible row exits 0 and states unavailable explicitly", async () => {
  const fake = fakeMatrixExec([row({ tps: "—", price: "—" })]);
  const c = collector();
  const code = await runCommand({
    command: fitExplain(), args: ["--intent", "fast-routine"],
    deps: { ...c.deps, ...registryDeps(fake.execImpl) },
  });
  assert.equal(code, 0);
  assert.match(c.out.join(""), /unavailable: no eligible row for intent fast-routine/);
  assert.match(c.out.join(""), /none — no safe candidate for intent fast-routine/);
});

test("registry: fit explain with exhausted quota evidence fails the quota gate (#19 C3)", async () => {
  const fake = fakeMatrixExec([row()]);
  const c = collector();
  const code = await runCommand({
    command: fitExplain(), args: ["--intent", "fast-routine"], json: true,
    deps: { ...c.deps, ...registryDeps(fake.execImpl), quotaEvidenceByDomain: { "opencode-go": { remaining: 0, exhausted: true, acquiredInThisOperation: true } } },
  });
  assert.equal(code, 0);
  const parsed = JSON.parse(c.out.join(""));
  assert.equal(parsed.candidates[0].gates.find((g) => g.gate === "quota-evidence").status, "fail");
  assert.equal(parsed.selected, null);
});

test("registry: unknown intent exits 2 without spawning", async () => {
  const fake = fakeMatrixExec([row()]);
  const c = collector();
  const code = await runCommand({
    command: fitExplain(), args: ["--intent", "bogus-intent"], json: true,
    deps: { ...c.deps, ...registryDeps(fake.execImpl) },
  });
  assert.equal(code, 2);
  assert.equal(fake.calls.length, 0);
  assert.match(c.err.join(""), /unknown intent: bogus-intent/);
});

test("registry: missing intent exits 2 without spawning", async () => {
  const fake = fakeMatrixExec([row()]);
  const c = collector();
  assert.equal(await runCommand({ command: fitExplain(), args: [], deps: { ...c.deps, ...registryDeps(fake.execImpl) } }), 2);
  assert.equal(fake.calls.length, 0);
});
