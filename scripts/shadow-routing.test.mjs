#!/usr/bin/env node
import assert from "node:assert/strict";
import test from "node:test";
import { selectRoute } from "./lib/selector.mjs";
import { shadowRouting, SHADOW_TASK_FAMILIES, APPLY_GATE } from "./lib/shadow-routing.mjs";

const FRESH_LISTING = { reusableForRouting: true, state: "fresh" };

const row = (over = {}) => ({
  role: "developer",
  route: "p/aaa",
  effort: "high",
  domain: "p-a",
  plan: "UNKNOWN",
  price: "$0.15/$0.60",
  tps: 100,
  coding: 50,
  tb4: "10%",
  floor: "n/a",
  flags: "",
  health: "ok",
  ...over,
});
const QUOTA = {
  "p-a": { remaining: 100, acquiredInThisOperation: true },
  "p-b": { remaining: 900, acquiredInThisOperation: true },
  "p-c": { remaining: 900, acquiredInThisOperation: true },
};
const base = (over = {}) => ({
  rows: [row()],
  requirements: { billing: "any" },
  pins: {},
  plans: {},
  provenance: FRESH_LISTING,
  quotaEvidenceByDomain: QUOTA,
  ...over,
});

// Deterministic (quality = matrix order) picks p/aaa; p/bbb is better on
// every shadow axis; p/ccc is best of all but fails runtime-health.
function reRankSelection() {
  return selectRoute(base({
    rows: [
      row({ route: "p/aaa", domain: "p-a", tps: 100, coding: 50, tb4: "10%" }),
      row({ route: "p/bbb", domain: "p-b", tps: 300, coding: 90, tb4: "80%" }),
      row({ route: "p/ccc", domain: "p-c", tps: 999, coding: 99, tb4: "99%", health: "error" }),
    ],
  }));
}

function deepFreeze(v) {
  if (v && typeof v === "object" && !Object.isFrozen(v)) {
    for (const k of Object.keys(v)) deepFreeze(v[k]);
    Object.freeze(v);
  }
  return v;
}

test("shadow re-ranks only gate-passing candidates; deterministic baseline preserved", () => {
  const sel = reRankSelection();
  assert.equal(sel.selected.route, "p/aaa");
  const out = shadowRouting({ selection: sel, taskFamily: "coding", quotaRemainingByDomain: { "p-a": 100, "p-b": 900 } });
  assert.equal(out.deterministicSelection, "p/aaa");
  assert.equal(out.shadowRecommendation, "p/bbb");
  assert.equal(out.applied, false);
  assert.equal(out.applyGate, "explicit-apply-required");
  assert.equal(out.applyGate, APPLY_GATE);
  assert.equal(out.mode, "shadow");
  assert.equal(out.taskFamily, "coding");
  const rec = sel.candidates.find((c) => c.route === out.shadowRecommendation);
  assert.equal(rec.passes, true);
  assert.ok(rec.gates.every((g) => g.status === "pass"));
  // The failing p/ccc is never recommended however strong its axes are.
  assert.notEqual(out.shadowRecommendation, "p/ccc");
});

test("diff explains every axis change with deterministic vs shadow values", () => {
  const sel = reRankSelection();
  const out = shadowRouting({ selection: sel, taskFamily: "coding", quotaRemainingByDomain: { "p-a": 100, "p-b": 900 } });
  assert.ok(out.diff.length >= 2);
  for (const d of out.diff) {
    assert.equal(typeof d.route, "string");
    assert.equal(typeof d.axis, "string");
    assert.ok("deterministicValue" in d && "shadowValue" in d);
    assert.equal(typeof d.reason, "string");
    assert.ok(d.reason.length > 0);
  }
  const byAxis = new Map(out.diff.filter((d) => d.axis !== "selection").map((d) => [d.axis, d]));
  // coding family: quality (coding) and latency (tps) both improve aaa -> bbb.
  assert.equal(byAxis.get("quality").deterministicValue, 50);
  assert.equal(byAxis.get("quality").shadowValue, 90);
  assert.equal(byAxis.get("latency").deterministicValue, 100);
  assert.equal(byAxis.get("latency").shadowValue, 300);
  assert.equal(byAxis.get("reliability").shadowValue, 80);
  assert.equal(byAxis.get("quotaPreservation").deterministicValue, 100);
  assert.equal(byAxis.get("quotaPreservation").shadowValue, 900);
  const selEntry = out.diff.find((d) => d.axis === "selection");
  assert.equal(selEntry.deterministicValue, "p/aaa");
  assert.equal(selEntry.shadowValue, "p/bbb");
});

test("parity: when shadow axes agree with deterministic pick, diff is empty and routes match", () => {
  const sel = selectRoute(base({
    rows: [
      row({ route: "p/aaa", domain: "p-a", tps: 300, coding: 90, tb4: "80%" }),
      row({ route: "p/bbb", domain: "p-b", tps: 100, coding: 50, tb4: "10%" }),
    ],
  }));
  const out = shadowRouting({ selection: sel, taskFamily: "coding" });
  assert.equal(out.shadowRecommendation, out.deterministicSelection);
  assert.equal(out.shadowRecommendation, sel.selected.route);
  assert.deepEqual(out.diff, []);
  assert.match(out.shadowReason, /agrees/);
});

test("no candidate passes: recommendation null with reason, never a failing/unknown route", () => {
  const sel = selectRoute(base({
    rows: [row({ route: "p/aaa", health: "error", tps: 999, coding: 99 })],
  }));
  assert.equal(sel.selected, null);
  const out = shadowRouting({ selection: sel, taskFamily: "coding" });
  assert.equal(out.deterministicSelection, null);
  assert.equal(out.shadowRecommendation, null);
  assert.match(out.shadowReason, /no candidate passes every selector gate/);
  assert.equal(out.applied, false);
  assert.ok(out.diff.some((d) => d.axis === "selection" && d.shadowValue === null && /no candidate passes/.test(d.reason)));
});

test("plain candidates without explicit passes===true are never recommended", () => {
  const sel = reRankSelection();
  const plain = {
    selected: sel.selected,
    candidates: [
      { route: "p/ghost", domain: "p-b", tps: 9999, coding: 99, tb4: "99%", row: row({ route: "p/ghost", domain: "p-b", tps: 9999, coding: 99, tb4: "99%" }) },
    ],
  };
  const out = shadowRouting({ selection: plain, taskFamily: "coding", quotaRemainingByDomain: { "p-b": 900 } });
  assert.equal(out.shadowRecommendation, null);
});

test("no mutation: deep-frozen inputs snapshot-identical after the call, order preserved", () => {
  const sel = reRankSelection();
  const quota = deepFreeze({ "p-a": 100, "p-b": 900 });
  const before = JSON.stringify(sel);
  const orderBefore = sel.candidates.map((c) => c.route);
  deepFreeze(sel);
  const out = shadowRouting(deepFreeze({ selection: sel, taskFamily: "routine", quotaRemainingByDomain: quota }));
  assert.equal(out.shadowRecommendation, "p/bbb");
  assert.equal(JSON.stringify(sel), before);
  assert.deepEqual(sel.candidates.map((c) => c.route), orderBefore);
});

test("routine family ranks latency first; summarizer ranks quota preservation first", () => {
  const sel = selectRoute(base({
    rows: [
      row({ route: "p/aaa", domain: "p-a", tps: 300, coding: 90, tb4: "80%" }),
      row({ route: "p/bbb", domain: "p-b", tps: 100, coding: 50, tb4: "10%" }),
    ],
  }));
  // routine: p/aaa fastest -> agrees with deterministic (matrix order).
  assert.equal(shadowRouting({ selection: sel, taskFamily: "routine" }).shadowRecommendation, "p/aaa");
  // summarizer: p/bbb preserves far more quota (900 vs 100) -> re-ranks.
  const sum = shadowRouting({ selection: sel, taskFamily: "summarizer", quotaRemainingByDomain: { "p-a": 100, "p-b": 900 } });
  assert.equal(sum.shadowRecommendation, "p/bbb");
  assert.ok(sum.diff.some((d) => d.axis === "quotaPreservation" && d.deterministicValue === 100 && d.shadowValue === 900));
});

test("documented families only: unknown task family throws; family axes are the documented set", () => {
  const sel = reRankSelection();
  assert.throws(() => shadowRouting({ selection: sel, taskFamily: "bogus" }), /unknown task family: bogus/);
  assert.deepEqual(Object.keys(SHADOW_TASK_FAMILIES).sort(), ["coding", "research", "review", "routine", "summarizer"]);
  for (const axes of Object.values(SHADOW_TASK_FAMILIES)) {
    for (const a of axes) assert.ok(["quality", "latency", "reliability", "quotaPreservation"].includes(a), a);
  }
});

test("quotaRemainingByDomain overrides row quota for the preservation axis", () => {
  const sel = selectRoute(base({
    rows: [
      row({ route: "p/aaa", domain: "p-a", tps: 100, coding: 50 }),
      row({ route: "p/bbb", domain: "p-b", tps: 100, coding: 50 }),
    ],
  }));
  // Equal quality/latency/reliability; explicit map makes p-a the richer pool.
  const out = shadowRouting({ selection: sel, taskFamily: "summarizer", quotaRemainingByDomain: { "p-a": 5000, "p-b": 1 } });
  assert.equal(out.shadowRecommendation, "p/aaa");
});
