// Shadow adaptive routing (OI-11, #257): a PURE re-ranking over selector
// output. The deterministic selector (selector.mjs: hard eligibility ->
// billing/quota safety -> capability -> context/output -> supported effort
// -> evidence confidence -> deterministic ranking -> explainable selection)
// stays the only executed decision. This module never selects for
// production: it re-ranks ONLY candidates already `passes === true`, and
// returns the would-be pick plus an explainable diff, with
// applied:false and applyGate 'explicit-apply-required'. Applying a
// shadow recommendation needs a separate, explicit, operator-authorized
// apply step (out of scope here; NOT RUN). No LLM, no file/config writes,
// no weighted composite score: per task family the shadow axes are applied
// lexicographically (first differing axis decides), exactly like the
// selector's priority axes.
//
// AXES (documented evidence fields only; missing/unparseable sorts LAST on
// that axis, never invented):
//   quality           row.coding via fit-intents parseMeasured (higher wins)
//   latency           row.tps via parseMeasured (higher wins)
//   reliability       row.tb4 via parseMeasured (higher wins); tb4 is the
//                     verified-benchmark field present on matrix rows, used
//                     here only as the documented reliability proxy.
//   quotaPreservation emitted quota remaining (higher wins): candidate or
//                     row `quotaRemaining` / `quota.remaining`, else the
//                     caller-supplied quotaRemainingByDomain[domain].
//                     Absent everywhere => null (sorts last), never invented.
//
// ELIGIBILITY: a candidate is shadow-eligible only when it carries explicit
// pass evidence: `passes === true`, or a gates[] array whose every status
// is "pass". Anything else -- fail, unknown, or no pass evidence at all --
// is never recommended, however strong its axes look. Deterministic
// selection is read from selection.selected (else selection.eligible[0],
// else null) and preserved verbatim as the baseline.
import { parseMeasured } from "./fit-intents.mjs";

export const APPLY_GATE = "explicit-apply-required";

export const SHADOW_TASK_FAMILIES = Object.freeze({
  coding: Object.freeze(["quality", "reliability", "latency", "quotaPreservation"]),
  review: Object.freeze(["quality", "reliability", "quotaPreservation", "latency"]),
  routine: Object.freeze(["latency", "quotaPreservation", "quality", "reliability"]),
  research: Object.freeze(["reliability", "quality", "latency", "quotaPreservation"]),
  summarizer: Object.freeze(["quotaPreservation", "latency", "quality", "reliability"]),
});

const routeOf = (c) => (c?.route != null ? String(c.route) : null);
const domainOf = (c) => {
  const d = c?.domain ?? c?.billingDomain ?? c?.row?.domain ?? null;
  return d != null ? String(d) : null;
};
const finiteOrNull = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

function passesAll(c) {
  if (c?.passes === true) return true;
  if (Array.isArray(c?.gates) && c.gates.length > 0) return c.gates.every((g) => g?.status === "pass");
  return false;
}

function quotaOf(c, quotaRemainingByDomain) {
  const direct = finiteOrNull(c?.quotaRemaining) ?? finiteOrNull(c?.row?.quotaRemaining) ?? finiteOrNull(c?.row?.quota?.remaining);
  if (direct !== null) return direct;
  const domain = domainOf(c);
  return domain != null ? finiteOrNull(quotaRemainingByDomain?.[domain]) : null;
}

function axisValue(c, axis, quotaRemainingByDomain) {
  const row = c?.row ?? c;
  if (axis === "quality") return parseMeasured(row?.coding);
  if (axis === "latency") return parseMeasured(row?.tps);
  if (axis === "reliability") return parseMeasured(row?.tb4);
  if (axis === "quotaPreservation") return quotaOf(c, quotaRemainingByDomain);
  return null;
}

export function shadowRouting({ selection = null, taskFamily, quotaRemainingByDomain = undefined } = {}) {
  const axes = SHADOW_TASK_FAMILIES[taskFamily];
  if (!axes) {
    throw new Error(`unknown task family: ${taskFamily} (expected one of: ${Object.keys(SHADOW_TASK_FAMILIES).join(", ")})`);
  }
  const candidates = Array.isArray(selection?.candidates) ? selection.candidates : [];
  const detRoute = routeOf(selection?.selected) ?? routeOf(selection?.eligible?.[0]) ?? null;
  const detCandidate = candidates.find((c) => routeOf(c) === detRoute) ?? null;

  const eligible = candidates
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => passesAll(c));
  // Deterministic tie-break for shadow: position in `eligible` (selector
  // ranking) when present, else candidate (matrix) order, then route asc.
  const rankOf = (c) => {
    const pos = Array.isArray(selection?.eligible) ? selection.eligible.findIndex((e) => routeOf(e) === routeOf(c)) : -1;
    return pos >= 0 ? pos : candidates.indexOf(c);
  };
  const shadow = [...eligible].sort((a, b) => {
    for (const axis of axes) {
      const va = axisValue(a.c, axis, quotaRemainingByDomain);
      const vb = axisValue(b.c, axis, quotaRemainingByDomain);
      if (va === null && vb === null) continue;
      if (va === null) return 1;
      if (vb === null) return -1;
      if (va !== vb) return vb - va;
    }
    const ra = rankOf(a.c) - rankOf(b.c);
    if (ra !== 0) return ra;
    return String(routeOf(a.c)) < String(routeOf(b.c)) ? -1 : 1;
  })[0]?.c ?? null;
  const shadowRoute = routeOf(shadow);

  let diff;
  let shadowReason;
  if (shadowRoute === null) {
    shadowReason = "no candidate passes every selector gate; shadow recommendation is null";
    diff = [{ route: detRoute, axis: "selection", deterministicValue: detRoute, shadowValue: null, reason: shadowReason }];
  } else if (shadowRoute === detRoute) {
    shadowReason = `shadow ranking for task family ${taskFamily} agrees with the deterministic selection`;
    diff = [];
  } else {
    shadowReason = `shadow re-ranks gate-passing candidates for task family ${taskFamily} by ${axes.join(" > ")}; deterministic ranking preserved as baseline (not applied)`;
    diff = [{
      route: shadowRoute,
      axis: "selection",
      deterministicValue: detRoute,
      shadowValue: shadowRoute,
      reason: shadowReason,
    }];
    for (const axis of axes) {
      const dv = detCandidate ? axisValue(detCandidate, axis, quotaRemainingByDomain) : null;
      const sv = axisValue(shadow, axis, quotaRemainingByDomain);
      if (dv === sv) continue;
      diff.push({
        route: shadowRoute,
        axis,
        deterministicValue: dv,
        shadowValue: sv,
        reason: `task family ${taskFamily} ranks ${axis} (${axes.join(" > ")}): shadow ${sv ?? "unknown"} vs deterministic ${dv ?? "unknown"}; missing evidence sorts last, never invented`,
      });
    }
  }

  return {
    mode: "shadow",
    taskFamily,
    deterministicSelection: detRoute,
    shadowRecommendation: shadowRoute,
    shadowReason,
    diff,
    applied: false,
    applyGate: APPLY_GATE,
  };
}
