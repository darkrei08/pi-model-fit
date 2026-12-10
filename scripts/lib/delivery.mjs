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

// One sent row per route whose model appears in the gateway log. The log carries
// no request id, so the row is per model and level, never per request.
export function sentRowsFor(route, observations) {
  if (!route.startsWith("cliproxyapi/")) return [];
  const model = route.slice("cliproxyapi/".length);
  const counts = observations.models?.[model];
  if (!counts) return [];
  const levels = Object.keys(counts).sort();
  return [{ id: `gateway-log:${model}`, state: SENT, levels, counts: Object.fromEntries(levels.map((level) => [level, counts[level]])) }];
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
  return { confidence: CONFIDENCE.SENT, satisfiesFloor: false };
}

// A sent row changes only the why-not code, never the outcome: the candidate
// still fails the delivery floor because the sent level was not verified.
export function deliveryWhy({ needsReasoning, delivery }) {
  if (!needsReasoning || verifiedRows(delivery).length > 0) return null;
  const sent = delivery.filter((row) => row.state === SENT);
  if (sent.length === 0) return { code: "needs_reasoning_unverified", observed: 0, required: 1 };
  return { code: "delivery_sent_unverified", observed: sent.flatMap((row) => row.levels), required: 1 };
}
