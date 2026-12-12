// Canonical quota verdict (#210, decision #200): the ONE eligibility rule
// over quota evidence — billing domain/pool identity, explicit exhaustion,
// freshness (cache-policy quotaEntryFresh owns the rule), opaque entries,
// and the shared-budget reservation ceiling (reservations.mjs owns the
// policy). selector gate 7 consumes it directly; fit-intents quota-evidence
// is a compatibility Adapter over it (gate name + provenance fallback kept).
// No I/O: callers supply evidence maps and held-lease reservations.
import { quotaEntryFresh } from "./cache-policy.mjs";
import { reservationPolicy } from "./reservations.mjs";

const pass = (evidence) => ({ status: "pass", evidence });
const fail = (evidence) => ({ status: "fail", evidence });
const unknown = (evidence) => ({ status: "unknown", evidence });

export function poolEntryFor(map, poolId, domain) {
  if (!map || typeof map !== "object") return undefined;
  if (domain) { const q = map[`${domain}\u0000${poolId}`]; if (q !== undefined) return q; }
  return map[poolId];
}

export function quotaVerdict({ row, domain, billing, quotaEvidenceByDomain, quotaFreshThisOperation, quotaByBillingPool = undefined, quotaReservations = undefined }) {
  // Wave-3 A/D: when the row names a billing pool and per-pool evidence is
  // supplied, only that pool's entry may authorize the route — quota from
  // another account in the same domain never opens this gate.
  const poolId = row?.billingPool ?? row?.billing_pool ?? null;
  let entry = domain !== null ? quotaEvidenceByDomain?.[domain] : undefined;
  let where = `domain=${domain ?? "unknown"}`;
  if (poolId && quotaByBillingPool && typeof quotaByBillingPool === "object") {
    entry = poolEntryFor(quotaByBillingPool, poolId, domain);
    where = `billingPool=${poolId} domain=${domain ?? "unknown"}`;
    if (entry && typeof entry === "object" && entry.domain && domain && entry.domain !== domain) return unknown(`no quota evidence for ${where}; pool evidence domain=${entry.domain} does not match route domain, other-domain quota never authorizes this route`);
    if (!entry || typeof entry !== "object") return unknown(`no quota evidence for ${where}; pool quota unknown, domain evidence from other pools never authorizes this route`);
  } else if (entry && typeof entry === "object" && entry.multiPool === true && !poolId) {
    if (entry.exhausted === true || entry.remaining === 0) {
      return fail(`quota-exhausted (remaining=0, ${where}): at least one billing pool in this domain is exhausted; explicit exhaustion closes this route`);
    }
    return unknown(`quota on ${where} spans multiple billing pools [${(entry.billingPools ?? []).join(", ")}]; the pool this gateway route selects is unproven, so another pool's remaining quota never authorizes it`);
  }
  if (entry && typeof entry === "object") {
    const remaining = entry.remaining;
    const hasRemaining = typeof remaining === "number" && Number.isFinite(remaining);
    if (entry.exhausted === true || (hasRemaining && remaining === 0)) {
      return fail(`quota-exhausted (remaining=${hasRemaining ? remaining : "exhausted=true"}, ${where}): explicit exhaustion closes this route for every billing type, paid routes included`);
    }
    const fresh = quotaEntryFresh(entry, quotaFreshThisOperation);
    if (hasRemaining && remaining > 0) {
      if (!fresh) return unknown(`quota remaining=${remaining} on ${where} but evidence is stale/not acquired this operation; headroom unknown`);
      // W5-05: when the caller supplies held-lease reservations (read from
      // the Keeper ledger, never written here), the 80% ceiling invariant
      // is enforced before this route may be authorized: no lease available
      // means the gate fails instead of every concurrent agent assuming
      // the same remaining allowance.
      if (quotaReservations && typeof quotaReservations === "object") {
        // Per-pool held leases: a global heldPct must never authorize a
        // route whose own pool is at its ceiling, and pool evidence from
        // another pool never substitutes. When the caller supplies a
        // byPool map, only this pool's entry applies; absent entry means
        // held leases are unknown for this pool -> unknown, never pass.
        const byPool = quotaReservations.byPool && typeof quotaReservations.byPool === "object" ? quotaReservations.byPool : undefined;
        const perPool = poolId ? (byPool ? poolEntryFor(byPool, poolId, domain) : undefined) : undefined;
        const res = byPool ? perPool : quotaReservations;
        if (byPool && !perPool) return unknown(`quota remaining=${remaining} on ${where} but held reservations for this ${poolId ? "billing pool" : "route (no billing pool named)"} are unknown; reservation ceiling cannot be evaluated, headroom unknown`);
        const policy = reservationPolicy({ entry, heldPct: res?.heldPct, activeAgents: res?.activeAgents, perTaskCapPct: res?.perTaskCapPct, nowMs: res?.nowMs ?? quotaReservations.nowMs });
        if (policy.state === "refused") return fail(`quota-reservation-ceiling (${where}): ${policy.reason}`);
        if (policy.state === "unverified") return unknown(`quota remaining=${remaining} on ${where} but reservation policy is unverified: ${policy.reason}`);
        return pass(`quota remaining=${remaining} (>0) on ${where}, fresh for this operation; reservation ${policy.reason}`);
      }
      return pass(`quota remaining=${remaining} (>0) on ${where}, fresh for this operation`);
    }
    if (hasRemaining) return unknown(`quota remaining=${remaining} on ${where} is not a usable headroom value; quota unknown`);
    // Opaque: entry exists, source emitted no remaining/exhausted field.
    // W5 E: freshness alone never authorizes strict subscription inference;
    // only an explicit authoritative-admission/entitlement marker does.
    if (entry.entitlementVerified === true || entry.admissionVerified === true) {
      return fresh ? pass(`quota on ${where} opaque with explicit authoritative admission evidence, fresh for this operation`) : unknown(`quota on ${where} opaque with admission evidence but evidence is stale/not acquired this operation; quota unknown`);
    }
    return unknown(`quota on ${where} is opaque (no remaining/exhausted field emitted); no authoritative admission evidence, quota unknown`);
  }
  if (billing === "api") return pass(`no quota entry emitted for ${where}; api billing has no included capacity to exhaust`);
  return unknown(`no quota evidence for ${where} (no entry emitted by its source); quota unknown`);
}
