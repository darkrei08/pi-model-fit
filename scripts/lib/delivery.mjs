// Delivery facet states. `sent` is the post-clamp effort the gateway put on the
// wire, read from its debug log. It is weaker than `verified`: the backend's
// honoring of the level is still unobserved.

export const SENT = "sent";
export const VERIFIED = "verified";

// Confidence of the delivery evidence for one candidate (#103):
// verified - a backend-applied observation exists;
// declared - the sent level is also declared by the route's own catalog, so the
//            assignment is labeled, never a proof that the backend honored it;
// sent     - a sent row exists but the route does not declare that level;
// none     - no delivery evidence.
export const CONFIDENCE = { VERIFIED: "verified", DECLARED: "declared", SENT: "sent", NONE: "none" };

// Ordering tier for ranking (decision A, 2026-12-11): verified above declared
// above sent above none. A tier never relabels the evidence: a per-request
// sent row that satisfies the floor is still reported as `sent`.
export const CONFIDENCE_RANK = { verified: 3, declared: 2, sent: 1, none: 0 };

function sentRow(model, counts, source) {
  if (!counts) return [];
  const levels = Object.keys(counts).sort();
  const idPrefix = source === "per-request" ? "keeper-usage" : "gateway-log";
  return [{ id: `${idPrefix}:${model}`, state: SENT, source, levels, counts: Object.fromEntries(levels.map((level) => [level, counts[level]])) }];
}

// One sent row per route whose model appears in the gateway log. The log carries
// no request id, so the row is per model and level, never per request.
export function sentRowsFor(route, observations) {
  if (!route.startsWith("cliproxyapi/")) return [];
  const model = route.slice("cliproxyapi/".length);
  // B4: a qualified route key wins over the bare model key; bare-keyed
  // shipped data (sent-effort-observations.json) is unchanged.
  return sentRow(model, observations.models?.[route] ?? observations.models?.[model], "gateway-log");
}

// One per-request sent row per route whose model appears in Keeper usage
// records (reasoning_effort_sent per request, decision A). Unlike the
// aggregated gateway-log rows, a per-request row at the assigned effort
// satisfies the delivery floor, still labeled `sent`.
export function perRequestSentRowsFor(route, observations) {
  if (!route.startsWith("cliproxyapi/")) return [];
  const model = route.slice("cliproxyapi/".length);
  return sentRow(model, observations.perRequest?.models?.[route] ?? observations.perRequest?.models?.[model], "per-request");
}

function perRequestExact(delivery, effort) {
  return effort != null && delivery.some((row) => row.state === SENT && row.source === "per-request" && row.levels.includes(effort));
}

export function verifiedRows(delivery) {
  return delivery.filter((row) => row.state === VERIFIED);
}

export function countSentRows(delivery) {
  return delivery.filter((row) => row.state === SENT).length;
}

export function deliveryConfidence({ needsReasoning, delivery, levels = [], effort = null }) {
  if (!needsReasoning) return { confidence: CONFIDENCE.NONE, satisfiesFloor: true };
  if (verifiedRows(delivery).length > 0) return { confidence: CONFIDENCE.VERIFIED, satisfiesFloor: true };
  const sent = delivery.filter((row) => row.state === SENT);
  if (sent.length === 0) return { confidence: CONFIDENCE.NONE, satisfiesFloor: false };
  if (effort && levels.includes(effort)) return { confidence: CONFIDENCE.DECLARED, satisfiesFloor: true };
  if (perRequestExact(delivery, effort)) return { confidence: CONFIDENCE.SENT, satisfiesFloor: true };
  return { confidence: CONFIDENCE.SENT, satisfiesFloor: false };
}

// Why a candidate fails the delivery floor: an aggregated sent row changes
// only the code (the candidate still fails, its level unverified); a
// per-request row at the assigned effort clears the why (decision A).
export function deliveryWhy({ needsReasoning, delivery, effort = null }) {
  if (!needsReasoning || verifiedRows(delivery).length > 0) return null;
  if (perRequestExact(delivery, effort)) return null;
  const sent = delivery.filter((row) => row.state === SENT);
  if (sent.length === 0) return { code: "needs_reasoning_unverified", observed: 0, required: 1 };
  return { code: "delivery_sent_unverified", observed: sent.flatMap((row) => row.levels), required: 1 };
}
