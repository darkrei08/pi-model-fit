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

const isPlainObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const RESERVATION_KEYS = ["heldPct", "activeAgents", "perTaskCapPct"];

// #226 shared reservation gate (W5-05 + recorded fail-closed policy): used by
// both the remaining>0 path and the fresh opaque+admission path whenever the
// caller supplied quotaReservations (anything !== undefined; only undefined
// means "no constraint supplied"). A supplied but malformed/empty container,
// a malformed byPool map or per-pool entry, or a missing per-pool entry is
// required-but-unevaluable -> unknown, never treated as absent. When a byPool
// map is supplied only this pool's entry applies (same selection as before);
// otherwise the global container applies. reservationPolicy (SYS-01 strict
// validation, 80% ceiling) owns the arithmetic: refused -> fail,
// unverified -> unknown, granted -> pass with reservation evidence.
function reservationGate({ entry, where, poolId, domain, quotaReservations, context, passContext = context }) {
  if (!isPlainObject(quotaReservations)) {
    return unknown(`${context} but supplied quotaReservations is malformed (must be a non-array object); reservation ceiling cannot be evaluated, headroom unknown`);
  }
  // Review finding: a container-level invalid/malformed valid marker
  // dominates per-pool selection — {valid:false, byPool:{...valid...}}
  // is contradictory strict-contract evidence, never a per-pool pass.
  if (quotaReservations.valid === false) {
    return unknown(`${context} but supplied quotaReservations container is explicitly invalid${typeof quotaReservations.reason === "string" && quotaReservations.reason ? `: ${quotaReservations.reason}` : ""}; reservation ceiling cannot be evaluated, headroom unknown`);
  }
  if ("valid" in quotaReservations && quotaReservations.valid !== true && !("byPool" in quotaReservations && quotaReservations.valid === undefined)) {
    return unknown(`${context} but supplied quotaReservations container carries a malformed valid marker (must be exactly true or absent); reservation ceiling cannot be evaluated, headroom unknown`);
  }
  const byPoolRaw = quotaReservations.byPool;
  if (byPoolRaw !== undefined && !isPlainObject(byPoolRaw)) {
    return unknown(`${context} but supplied quotaReservations.byPool is malformed (must be a non-array object); reservation ceiling cannot be evaluated, headroom unknown`);
  }
  const byPool = isPlainObject(byPoolRaw) ? byPoolRaw : undefined;
  const perPool = poolId ? (byPool ? poolEntryFor(byPool, poolId, domain) : undefined) : undefined;
  if (byPool && !perPool) return unknown(`${context} but held reservations for this ${poolId ? "billing pool" : "route (no billing pool named)"} are unknown; reservation ceiling cannot be evaluated, headroom unknown`);
  if (perPool !== undefined && !isPlainObject(perPool)) {
    return unknown(`${context} but held reservations for this billing pool are malformed (must be a non-array object); reservation ceiling cannot be evaluated, headroom unknown`);
  }
  const res = byPool ? perPool : quotaReservations;
  // #250: an explicit invalid held-lease verdict (heldPctFromLeases)
  // is unknown evidence, never an evaluable reservation input.
  if (res.valid === false) {
    return unknown(`${context} but supplied held-lease evidence is explicitly invalid${typeof res.reason === "string" && res.reason ? `: ${res.reason}` : ""}; reservation ceiling cannot be evaluated, headroom unknown`);
  }
  // R4: a present-but-malformed valid marker ("no", 1, null, ...) is not
  // legacy absence of the field — it is strict-contract evidence that
  // fails closed. Legacy callers omitting `valid` entirely keep the
  // pre-#250 heldPct-only path below. A claimed-valid verdict must also
  // carry a finite non-negative heldPct; adapters must never let
  // invalid evidence default to heldPct 0.
  if ("valid" in res && res.valid !== true) {
    return unknown(`${context} but supplied reservation evidence carries a malformed valid marker (must be exactly true or absent); reservation ceiling cannot be evaluated, headroom unknown`);
  }
  if (res.valid === true && !(typeof res.heldPct === "number" && Number.isFinite(res.heldPct) && res.heldPct >= 0)) {
    return unknown(`${context} but supplied reservation evidence claims valid with missing or invalid heldPct; reservation ceiling cannot be evaluated, headroom unknown`);
  }
  if (!RESERVATION_KEYS.some((k) => k in res)) {
    return unknown(`${context} but supplied quotaReservations carries no heldPct/activeAgents/perTaskCapPct fields; reservation ceiling cannot be evaluated, headroom unknown`);
  }
  const policy = reservationPolicy({ entry, heldPct: res.heldPct, activeAgents: res.activeAgents, perTaskCapPct: res.perTaskCapPct, nowMs: res.nowMs ?? quotaReservations.nowMs });
  if (policy.state === "refused") return fail(`quota-reservation-ceiling (${where}): ${policy.reason}`);
  if (policy.state === "unverified") return unknown(`${context} but reservation policy is unverified: ${policy.reason}`);
  return pass(`${passContext}, fresh for this operation; reservation ${policy.reason}`);
}

// B5: a fresh positive verdict for an asserted domain needs attribution
// evidence corroborating that domain on the row. row.basis (production
// matrix rows always carry one from attributeDomain) is the primary
// evidence; an explicit legitimate provenance already on the row also
// counts: row.domain naming the asserted domain, a route attributing to it
// natively (provider/model) or via a gateway prefix (cliproxyapi/go|goat/),
// or a resolved entry carrying a verified, attributed billing-pool identity
// (the evidence the opencode-go gate already requires; pool-bound
// mismatches are refused earlier in this function). A domain asserted only
// by the caller parameter, corroborated nowhere on the row, never passes.
// Heuristic gateway attributions (gpt/claude/gemini behind the gateway)
// never corroborate on their own: they need a basis and verified serving
// identity (existing UNVERIFIED path below).
function hasAttributionEvidence({ row, domain, entry }) {
  if (typeof row?.basis === "string" && row.basis.trim()) return true;
  if (domain && row?.domain === domain) return true;
  if (domain && typeof row?.route === "string" && row.route.includes("/")) {
    const route = row.route;
    if (route.split("/")[0] === domain) return true;
    if (domain === "opencode-go" && route.startsWith("cliproxyapi/go/")) return true;
    if (domain === "command-code" && route.startsWith("cliproxyapi/goat/")) return true;
  }
  if (entry && typeof entry === "object" && entry.identityVerified === true && typeof entry.billingPoolId === "string" && entry.billingPoolId.trim()) return true;
  return false;
}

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
  } else if (poolId && !(quotaByBillingPool && typeof quotaByBillingPool === "object")) {
    where = `billingPool=${poolId} domain=${domain ?? "unknown"}`;
    if (entry && typeof entry === "object" && (entry.exhausted === true || entry.remaining === 0)) {
      return fail(`quota-exhausted (remaining=${entry.remaining ?? "exhausted=true"}, ${where}): explicit exhaustion closes this route for every billing type, paid routes included`);
    }
    // Domain entry that itself names this exact pool is pool evidence.
    const entryPool = entry && typeof entry === "object" ? (entry.billingPool ?? entry.billingPoolId ?? null) : null;
    if (!entry || typeof entry !== "object" || entryPool !== poolId || entry.multiPool === true) {
      return unknown(`no quota evidence for ${where}; per-pool quota evidence was not supplied, domain evidence cannot authorize a pool-bound route`);
    }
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
      // #252 (tutor review): OpenCode Go quota authorizes only with a
      // VERIFIED, ATTRIBUTED billing pool. A credential fingerprint is
      // not a pool: with identityVerified!==true or no billingPoolId the
      // actual pool (workspace allowance) is UNKNOWN, so fresh positive
      // quota is unknown headroom, never a pass. Exhaustion above still
      // fails closed; other domains keep legacy semantics.
      if (domain === "opencode-go" && !(entry.identityVerified === true && typeof entry.billingPoolId === "string" && entry.billingPoolId && (!poolId || entry.billingPool === poolId || entry.billingPoolId === poolId))) {
        return unknown(`quota remaining=${remaining} on ${where} but opencode-go billing-pool identity is unverified or unattributed (identityVerified=${entry.identityVerified === true}, billingPoolId=${typeof entry.billingPoolId === "string" && entry.billingPoolId ? entry.billingPoolId : "unknown"}); pool quota unknown, credential quota never authorizes as a workspace pool`);
      }
      const heuristicBasis = /UNVERIFIED|behind the gateway/i.test(String(row?.basis ?? ""));
      if (heuristicBasis && entry.identityVerified !== true) {
        return unknown(`quota remaining=${remaining} on ${where} but gateway serving-account identity is unverified; heuristic route attribution never authorizes fresh quota`);
      }
      if (!hasAttributionEvidence({ row, domain, entry })) {
        return unknown(`quota remaining=${remaining} on ${where} but row carries no attribution basis for domain=${domain ?? "unknown"}; attribution evidence missing, headroom unknown`);
      }
      // W5-05/#226: when the caller supplies held-lease reservations (read
      // from the Keeper ledger, never written here), the 80% ceiling
      // invariant is enforced before this route may be authorized: no lease
      // available means the gate fails instead of every concurrent agent
      // assuming the same remaining allowance. Per-pool held leases: a
      // global heldPct must never authorize a route whose own pool is at
      // its ceiling, and pool evidence from another pool never substitutes.
      if (quotaReservations !== undefined) {
        return reservationGate({ entry, where, poolId, domain, quotaReservations, context: `quota remaining=${remaining} on ${where}`, passContext: `quota remaining=${remaining} (>0) on ${where}` });
      }
      return pass(`quota remaining=${remaining} (>0) on ${where}, fresh for this operation`);
    }
    if (hasRemaining) return unknown(`quota remaining=${remaining} on ${where} is not a usable headroom value; quota unknown`);
    // Opaque: entry exists, source emitted no remaining/exhausted field.
    // W5 E: freshness alone never authorizes strict subscription inference;
    // only an explicit authoritative-admission/entitlement marker does.
    if (entry.entitlementVerified === true || entry.admissionVerified === true) {
      if (!fresh) return unknown(`quota on ${where} opaque with admission evidence but evidence is stale/not acquired this operation; quota unknown`);
      if (/UNVERIFIED|behind the gateway/i.test(String(row?.basis ?? "")) && entry.identityVerified !== true) {
        return unknown(`quota on ${where} opaque with admission evidence but gateway serving-account identity is unverified; heuristic route attribution never authorizes fresh quota`);
      }
      if (!hasAttributionEvidence({ row, domain, entry })) {
        return unknown(`quota on ${where} opaque with admission evidence but row carries no attribution basis for domain=${domain ?? "unknown"}; attribution evidence missing, headroom unknown`);
      }
      // #226: admission evidence does not subsume supplied local reservation
      // constraints. Only when NO quotaReservations is supplied does the
      // pre-#226 opaque pass stand; supplied reservations go through the
      // same reservationGate as the remaining>0 path above.
      if (quotaReservations !== undefined) {
        return reservationGate({ entry, where, poolId, domain, quotaReservations, context: `quota on ${where} opaque with explicit authoritative admission evidence` });
      }
      return pass(`quota on ${where} opaque with explicit authoritative admission evidence, fresh for this operation`);
    }
    return unknown(`quota on ${where} is opaque (no remaining/exhausted field emitted); no authoritative admission evidence, quota unknown`);
  }
  // Review finding: supplied reservations are a constraint on EVERY path,
  // including api billing with no entry — an explicit invalid verdict
  // must never pass here. Only unsupplied reservations keep the
  // pre-existing api pass.
  if (billing === "api") {
    if (quotaReservations !== undefined) {
      return reservationGate({ entry: {}, where, poolId, domain, quotaReservations, context: `no quota entry emitted for ${where}; api billing has no included capacity to exhaust` });
    }
    return pass(`no quota entry emitted for ${where}; api billing has no included capacity to exhaust`);
  }
  return unknown(`no quota evidence for ${where} (no entry emitted by its source); quota unknown`);
}
