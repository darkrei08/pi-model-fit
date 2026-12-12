// Deterministic quota-aware selector (MF-13, #136): pure eligibility gates
// BEFORE any ranking over matrix rows, explicit unknowns, deterministic
// tie-breaks, and a quota rule that never opens a gate because included
// capacity looks exhausted. No writes, no config, no composite score.
//
// OVERLAP AUDIT (verdict, from source 2026-12-10):
//
//   owner today             decides what                         MF-13 adds / must not change
//   ----------------------- ------------------------------------ ------------------------------------------
//   scripts/matrix.mjs      row facts (route/domain/plan/price/    selector consumes rows in matrix order;
//   buildMatrixRows         tps/coding/floor/flags) and row       axis 'quality' = that order. MF-13 MUST
//                           ORDER (roles as listed by the         NOT change it: no re-scoring, no re-sort
//                           inventory; allowance/observation     of matrix output, matrix order is the
//                           facts joined per row). There is no    quality axis, never fought by ranking.
//                           score field: renderMatrix prints
//                           the rows as built.
//   scripts/lib/            intent gates (speed/coding/effort/    intent gates are REUSED as additional
//   fit-intents.mjs         free/subscription/context) + quota-   gates 9+ via INTENTS[].gates[].check;
//   explainFit (MF-10)      evidence freshness gate, pin          gate semantics are NOT forked or changed.
//                           precedence, first-passing-row in
//                           matrix order. Explains, never
//                           ranks on caller axes, owns no
//                           quota-remaining semantics.
//   scripts/agent-routing   gentle-pi desired assignments        pins arrive as a plain role->route map
//   .mjs                    (computeDesiredAssignments) and     built by the caller from its exported
//                           profile/pin authorities             helpers; MF-13 MUST NOT change the
//                           (readProfilesStore/readProfilePins/  --apply computation or its output, and
//                           resolveProfileRouting)               writes nothing. It only REPORTS a pin.
//   scripts/lib/cache-      assessFreshness classes/TTLs:        reused (via fit-intents freshness shape
//   policy.mjs              quota reusable only when acquired    and directly for generatedAt inputs)
//   in this operation; live-availability reusable within TTL.   for gates 2 and 7. No second TTL here.
//   scripts/quota.mjs       published allowances per domain/     quotaEvidenceByDomain is caller-supplied
//                           model (plan-allowances.json, old     AS EMITTED; MF-13 invents no remaining
//                           capturedAt) -- emits NO remaining/   numbers and treats costEquivUsd as a
//                           exhausted field today (MF-12).       passthrough label, never as spend.
//
// Verdict: NO proven overlap to merge. Matrix scoring/ordering, fit-intents
// gates and agent-routing desired computation each keep their own decision;
// MF-13 composes fit-intents gates + cache-policy quota freshness over
// matrix rows. Nothing above is modified by importing it here.
//
// GATE ORDER (declared; ALL must pass; unknown != pass; the first non-pass
// gate in this order is a candidate's primaryReason):
//   1 identity          route non-empty, and model non-empty (row.model when
//                       present, else the model part of route after the last
//                       '/'). Fail: 'identity-incomplete'.
//   2 runtime-listing   provenance reusable for routing (cache-policy
//                       live-availability: assessFreshness reusableForRouting,
//                       or {fresh:true}). Absent/stale => unknown for EVERY
//                       row (never pass, never fail): unproven listing keeps
//                       everything unknown.
//   3 capabilities      only capabilities named in requirements.capabilities[]
//                       (e.g. 'thinking','images') are demanded. Absent
//                       evidence for a demanded capability => unknown (blocks
//                       auto-selection: a demanded capability must be proven,
//                       because thinking/images are inventory metadata, not
//                       matrix fields); explicit false => fail; true => pass.
//                       No demands => pass (evidence states none demanded).
//   4 context-output    demanded floors only (minContextTokens /
//                       minOutputTokens). Context: row.contextWindow/context
//                       or ctx contextWindows[route]; output: row.maxOut /
//                       row.maxOutputTokens, else the leading count of the
//                       matrix floor string ("128K ok"). Absent => unknown;
//                       below floor => fail; at/above => pass. No floors
//                       demanded => pass. One gate: any fail fails it, else
//                       any unknown unknowns it.
//   5 billing-domain    requirements.billing ('any'|'free'|'subscription'|
//                       'api') + requirements.authorizedDomains[]. Missing/
//                       UNKNOWN domain => unknown. Domain not authorized =>
//                       fail. 'free' reuses the fit-intents billing-free gate
//                       ($0/$0 pass, priced fail, no price unknown). 'api'
//                       passes on a positive parsed price or an explicit
//                       api/metered/pay-as-you-go plan, fails on $0/$0 or an
//                       explicit subscription plan, else unknown. 'any' and
//                       'subscription' check only authorization here (the
//                       entitlement itself is gate 6).
//   6 entitlement       billing==='subscription' only: reuses the fit-intents
//                       subscription-plan gate over row.plan / ctx plans
//                       (detected plan pass; explicit none/api/metered fail;
//                       no detected plan => unknown). Other billing => pass.
//   7 quota-policy      quotaEvidenceByDomain[domain] AS EMITTED by its source
//                       (never invented; costEquivUsd, when present, passes
//                       through untouched in the explanation and is never
//                       treated as spend or remaining):
//                       - explicit remaining===0 or exhausted===true => FAIL
//                         'quota-exhausted' for ALL billing types, paid routes
//                         included: exhaustion closes gates, opens none. A
//                         paid route is NEVER made eligible because included
//                         capacity looks exhausted.
//                       - remaining>0 present: pass only when fresh for this
//                         operation (entry reusableForRouting/fresh/
//                         acquiredInThisOperation, or the caller's
//                         quotaFreshThisOperation flag); stale => unknown.
//                         An explicit entry reusableForRouting===false is
//                         stale even when the top-level flag is set.
//                       - opaque entry (present, no remaining/exhausted field
//                         emitted): unknown, UNLESS the same operation just
//                         re-probed it (quotaFreshThisOperation===true and no
//                         explicit stale marker): a same-operation re-probe
//                         that emitted no exhaustion passes on freshness --
//                         the MF-10 quota-evidence rule. Without that flag an
//                         opaque subscription stays unknown.
//                       - no entry at all: billing 'api' passes (metered api
//                         has no included capacity to exhaust; an emitted
//                         remaining===0 above would still fail it); every
//                       other billing => unknown.
//   8 runtime-health    explicit error markers fail: row.error truthy,
//                       row.failed===true, row.stopReason/health indicating
//                       error/failure, or matrix flags containing
//                       'dead account' / 'not listed'. An explicit ok/healthy
//                       marker passes. No health field at all => unknown
//                       (documented choice: absence of a health signal is not
//                       evidence of health, and matrix rows carry no health
//                       field today, so this gate is unknown on live rows).
//   9+ intent gates     when `intent` is supplied, INTENTS[intent].gates are
//                       appended unchanged (imported, not forked), evaluated
//                       with ctx {plans, contextWindows, benchmarks} exactly
//                       as explainFit does.
//
// RANKING (eligible rows only; NO composite score): caller `priority` axes
// in order, applied lexicographically ('quality' = matrix input index asc;
// 'speed' = measured tps desc; 'context' = context tokens desc; 'cost' =
// parsed price input+output asc; 'quotaPreservation' = emitted remaining
// desc). A missing/unparseable axis value sorts LAST on that axis. Final
// deterministic tie-break: route asc, then model asc. Default priority is
// ['quality'] (matrix order). Unknown axis or billing value throws (the CLI
// handler maps that to exit 2 before spawning anything).
//
// PINS (mirrors MF-10, with safety overrides): a pin naming a row present
// in `rows` selects it (status 'pinned', selectedByPin=true) even when it
// fails gates 3-9+ -- the selector REPORTS it, apply paths decide. EXCEPTIONS:
// a pin failing gate 1 (identity) or gate 2 (runtime-listing) is NOT
// selected: selected=null, status='unknown', pinRejected records the gate --
// safety beats pin for identity/listing only. A pin whose gate 7 verdict is
// explicit quota exhaustion on FRESH evidence (quotaEntryFresh) is likewise
// rejected (pinRejected gate 'quota-policy', quota-exhausted) but selection
// then falls through to the eligible ranking, so the composing applier can
// move the primary; stale/unknown quota never rejects a pin. A pin naming a
// route absent from rows is reported as pinNotice and selection proceeds
// from rows only. A selected route is always a row from `rows`; none is
// ever invented.
//
// STATUS: 'selected' (top of ranking), 'pinned', 'unknown' (no eligible row
// but at least one candidate blocked only by unknown evidence, or a pin
// rejected at gates 1/2), 'unavailable' (every candidate fails at least one
// gate, or no rows). Unknown evidence therefore yields an explicit verdict,
// never a silent pick.
//
// HYSTERESIS/COOLDOWN: NOT implemented. Audit evidence: a repo-wide search
// finds no selector-switching history, no churn log and no repeated-switch
// telemetry (the only cooldown mentions are the HA failover cooldownMs
// config in runtime-refresh and a dead-response pattern in health-probe --
// neither records route flapping by a selector). Adding hysteresis without
// demonstrated repeated switching would be speculative machinery. What would
// trigger it: timestamped selection history for one role showing the top
// ranked route alternating between two routes across consecutive evaluations
// with unchanged evidence (e.g. >=3 alternations), recorded by an existing
// owner -- then a cooldown belongs in that owner, composed here, not a
// second memory invented by the selector.
import { INTENTS, parseMeasured } from "./fit-intents.mjs";
import { assessFreshness, quotaEntryFresh } from "./cache-policy.mjs";
import { reservationPolicy } from "./reservations.mjs";

export const GATE_ORDER = [
  "identity",
  "runtime-listing",
  "capabilities",
  "context-output-floors",
  "billing-domain",
  "entitlement",
  "quota-policy",
  "runtime-health",
];
export const PRIORITY_AXES = ["quality", "speed", "context", "cost", "quotaPreservation"];
export const BILLING_TYPES = ["any", "free", "subscription", "api"];

const UNKNOWN_MARKERS = new Set(["", "—", "-", "unknown", "n/a", "null", "undefined"]);
const isUnknown = (v) => v == null || UNKNOWN_MARKERS.has(String(v).trim().toLowerCase());
const pass = (evidence) => ({ status: "pass", evidence });
const fail = (evidence) => ({ status: "fail", evidence });
const unknown = (evidence) => ({ status: "unknown", evidence });

function parseCount(value) {
  if (value == null || isUnknown(value)) return null;
  if (typeof value === "number") return Number.isFinite(value) && value > 0 ? value : null;
  const m = /^([0-9]+(?:\.[0-9]+)?)\s*([KM])?/i.exec(String(value).trim());
  if (!m) return null;
  const scale = /^m$/i.test(m[2] ?? "") ? 1e6 : /^k$/i.test(m[2] ?? "") ? 1e3 : 1;
  const n = Number(m[1]) * scale;
  return Number.isFinite(n) && n > 0 ? n : null;
}
function parsePrice(value) {
  if (isUnknown(value)) return null;
  if (typeof value === "number") return Number.isFinite(value) ? { input: value, output: value } : null;
  const m = /^\$?([0-9]+(?:\.[0-9]+)?)\s*\/\s*\$?([0-9]+(?:\.[0-9]+)?)/.exec(String(value).trim());
  return m ? { input: Number(m[1]), output: Number(m[2]) } : null;
}
function modelOf(row) {
  if (row && "model" in row && row.model !== undefined) return row.model;
  const route = String(row?.route ?? "");
  return route.includes("/") ? route.slice(route.lastIndexOf("/") + 1) : route;
}
function domainOf(row) {
  if (row?.domain != null && !isUnknown(row.domain)) return String(row.domain);
  const route = String(row?.route ?? "");
  return route.includes("/") ? route.split("/")[0] : null;
}
function contextTokensOf(row, ctx) {
  return parseCount(row?.contextWindow ?? row?.context) ?? parseCount(ctx?.contextWindows?.[row?.route]);
}
function outputTokensOf(row) {
  const direct = parseCount(row?.maxOut ?? row?.maxOutputTokens ?? row?.outputTokens);
  if (direct !== null) return direct;
  // Matrix floor strings read "128K ok" / "128K FAIL" / "UNKNOWN" / "n/a".
  // A FAIL verdict is not a usable output limit: never let its leading
  // count satisfy a caller floor -- unknown instead (conservative).
  if (row?.floor != null && /FAIL/i.test(String(row.floor))) return null;
  return parseCount(row?.floor);
}

function listingVerdict(provenance, now) {
  if (!provenance || typeof provenance !== "object") {
    return unknown("no runtime-listing provenance supplied; listing freshness unknown");
  }
  if (typeof provenance.reusableForRouting === "boolean") {
    return provenance.reusableForRouting
      ? pass(`runtime listing reusableForRouting=true (state=${provenance.state ?? "fresh"})`)
      : unknown(`runtime listing not reusableForRouting (state=${provenance.state ?? "stale/absent"}${provenance.reason ? `, reason=${provenance.reason}` : ""}); listing freshness unknown`);
  }
  if (typeof provenance.fresh === "boolean") {
    return provenance.fresh
      ? pass("runtime listing provenance fresh=true (same-operation acquisition)")
      : unknown("runtime listing provenance fresh=false; listing freshness unknown");
  }
  const generatedAt = provenance.generatedAt ?? provenance.capturedAt ?? provenance.acquiredAt ?? null;
  if (generatedAt != null) {
    const f = assessFreshness({ class: "live-availability", generatedAt, expiresAt: provenance.expiresAt ?? null, now: provenance.now ?? now ?? Date.now() });
    return f.reusableForRouting
      ? pass(`runtime listing fresh within live-availability TTL (state=${f.state}, expiresAt=${f.expiresAt ?? "unknown"})`)
      : unknown(`runtime listing stale/absent (state=${f.state}, reason=${f.reason ?? "unknown"}); listing freshness unknown`);
  }
  return unknown("runtime listing provenance carries no freshness verdict; listing freshness unknown");
}

const API_PLANS = new Set(["api", "metered", "pay-as-you-go", "payg", "none"]);
function billingVerdict(row, ctx, requirements, domain) {
  if (domain === null) return unknown(`no billing domain on row (route=${row?.route ?? "absent"}); billing domain unknown`);
  const allowed = requirements.authorizedDomains ?? [];
  if (allowed.length && !allowed.map(String).includes(domain)) {
    return fail(`billing domain ${domain} is not in authorizedDomains [${allowed.join(", ")}]`);
  }
  const billing = requirements.billing ?? "any";
  if (billing === "any") return pass(`billing 'any' with authorized domain ${domain}`);
  if (billing === "free") return INTENTS["free-routes-only"].gates[0].check(row, ctx);
  if (billing === "subscription") return pass(`billing 'subscription' domain ${domain} authorized; entitlement is its own gate`);
  // api
  const plan = row.plan != null && !isUnknown(row.plan) ? String(row.plan).trim().toLowerCase() : null;
  const price = parsePrice(row.price);
  if (price && price.input === 0 && price.output === 0) return fail(`matrix price=${row.price} is $0/$0 (free), not an api-metered route`);
  if (plan && !API_PLANS.has(plan) && plan !== "unknown") return fail(`plan=${row.plan} is a subscription plan, not api billing`);
  if (price) return pass(`matrix price=${row.price} is a positive metered price on domain ${domain}`);
  if (plan && API_PLANS.has(plan)) return pass(`plan=${row.plan} is explicit api/metered billing on domain ${domain}`);
  return unknown(`no metered price or api plan evidence on row (price=${row.price ?? "absent"}, plan=${row.plan ?? "absent"}); api billing unknown`);
}

// Exported so callers composing an apply move reuse the SAME freshness
// rule instead of forking it (command-registry quota move, #19). The rule
// itself lives in cache-policy.mjs (quotaEntryFresh), the freshness owner.
export const quotaFresh = quotaEntryFresh;


function poolEntryFor(map, poolId, domain) {
  if (!map || typeof map !== "object") return undefined;
  if (domain) { const q = map[`${domain}\u0000${poolId}`]; if (q !== undefined) return q; }
  return map[poolId];
}
function quotaVerdict(row, domain, billing, quotaEvidenceByDomain, quotaFreshThisOperation, quotaByBillingPool = undefined, quotaReservations = undefined) {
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
    const fresh = quotaFresh(entry, quotaFreshThisOperation);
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

// ctx runtime-health evidence (#19 C8): caller-supplied per-route/per-domain
// verdicts (e.g. normalized from a health-probe snapshot object; the probe
// itself writes no artifact). Dead fails outright; alive/healthy passes
// unless a row marker already failed; absent/unknown falls back to row
// markers, so no evidence still yields unknown, never pass.
function healthVerdict(row, ctxHealth = undefined) {
  const raw = ctxHealth && typeof ctxHealth === "object" ? (ctxHealth.state ?? ctxHealth.status ?? ctxHealth.health ?? ctxHealth.verdict) : ctxHealth;
  const ctxState = raw == null ? null : String(raw).trim().toLowerCase();
  const ctxDead = ctxState !== null && /dead|fail|error|unhealthy|exhausted/.test(ctxState);
  if (ctxDead) return fail(`runtime-health ctx evidence=${String(raw)}: family/route reported dead`);
  const markers = [];
  if (row.error !== undefined && row.error !== null && row.error !== false && String(row.error).trim() !== "") markers.push(`error=${typeof row.error === "object" ? "present" : String(row.error)}`);
  if (row.failed === true) markers.push("failed=true");
  if (row.stopReason != null && /error|fail|abort/i.test(String(row.stopReason))) markers.push(`stopReason=${row.stopReason}`);
  if (row.health != null && /error|fail|unhealthy|dead/i.test(String(row.health))) markers.push(`health=${row.health}`);
  if (row.status != null && /error|fail|unhealthy|dead/i.test(String(row.status))) markers.push(`status=${row.status}`);
  if (row.flags != null && /dead account|not listed/i.test(String(row.flags))) markers.push(`flags=${row.flags}`);
  if (markers.length) return fail(`explicit runtime-health failure marker(s): ${markers.join(", ")}`);
  if (ctxState !== null && /^(alive|healthy|ok|ready|pass|passed)$/.test(ctxState)) return pass(`explicit runtime-health ctx evidence: ${String(raw)}`);
  const ok = [];
  const HEALTH_OK = new Set(["ok", "healthy", "ready", "pass", "passed", "stop", "completed"]);
  if (row.health != null && HEALTH_OK.has(String(row.health).trim().toLowerCase())) ok.push(`health=${row.health}`);
  if (row.stopReason != null && HEALTH_OK.has(String(row.stopReason).trim().toLowerCase())) ok.push(`stopReason=${row.stopReason}`);
  if (ok.length) return pass(`explicit runtime-health evidence: ${ok.join(", ")}`);
  return unknown("no runtime-health field on row (matrix rows carry none); health unknown, not pass");
}

function pinRouteString(pin) {
  if (pin == null) return null;
  if (typeof pin === "string") return pin;
  return pin.route ?? pin.model ?? null;
}
function pinMap(pins) {
  if (!pins) return {};
  if (pins instanceof Map) return Object.fromEntries(pins);
  return { ...pins };
}

export function selectRoute({
  rows = [],
  role = null,
  intent = undefined,
  requirements = {},
  pins = {},
  plans = null,
  provenance = null,
  quotaEvidenceByDomain = {},
  priority = undefined,
  contextWindows = undefined,
  capabilitiesByRoute = undefined,
  benchmarks = undefined,
  quotaFreshThisOperation = false,
  runtimeHealthByDomain = undefined,
  runtimeHealthByRoute = undefined,
  quotaByBillingPool = undefined,
  quotaReservations = undefined,
  now = undefined,
} = {}) {
  const billing = requirements.billing ?? "any";
  if (!BILLING_TYPES.includes(billing)) {
    throw new Error(`unknown billing: ${billing} (expected one of: ${BILLING_TYPES.join(", ")})`);
  }
  const axes = priority ?? ["quality"];
  for (const axis of axes) {
    if (!PRIORITY_AXES.includes(axis)) throw new Error(`unknown priority axis: ${axis} (expected subset/order of: ${PRIORITY_AXES.join(", ")})`);
  }
  let intentGates = [];
  if (intent != null) {
    const spec = INTENTS[intent];
    if (!spec) throw new Error(`unknown intent: ${intent} (expected one of: ${Object.keys(INTENTS).join(", ")})`);
    intentGates = spec.gates;
  }
  const ctx = { plans: plans ?? {}, contextWindows: contextWindows ?? {}, benchmarks };
  const listing = listingVerdict(provenance, now);
  const demands = requirements.capabilities ?? [];
  const quotaByDomain = quotaEvidenceByDomain ?? {};

  const candidates = rows.map((row, index) => {
    const route = row?.route;
    const model = modelOf(row);
    const domain = domainOf(row);
    const gates = [];

    // 1 identity
    gates.push({
      gate: "identity",
      ...(typeof route === "string" && route.trim() && typeof model === "string" && model.trim()
        ? pass(`route=${route} model=${model} present`)
        : fail(`identity-incomplete: route=${route ?? "absent"} model=${model ?? "absent"} (route and model must be non-empty strings)`)),
    });
    // 2 runtime-listing
    gates.push({ gate: "runtime-listing", ...listing });
    // 3 capabilities
    if (!demands.length) {
      gates.push({ gate: "capabilities", ...pass("no capability demanded by requirements") });
    } else {
      const parts = [];
      let status = "pass";
      for (const cap of demands) {
        const value = row?.[cap] ?? capabilitiesByRoute?.[route]?.[cap];
        if (value === undefined || value === null) { parts.push(`${cap}: unknown (no evidence)`); if (status === "pass") status = "unknown"; }
        else if (value === true) parts.push(`${cap}: true`);
        else if (value === false) { parts.push(`${cap}: false`); status = "fail"; }
        else if (value) parts.push(`${cap}: ${value}`);
        else { parts.push(`${cap}: unknown (no evidence)`); if (status === "pass") status = "unknown"; }
      }
      gates.push({ gate: "capabilities", status, evidence: `demanded capabilities [${demands.join(", ")}] -> ${parts.join("; ")}` });
    }
    // 4 context / output floors
    {
      const parts = [];
      let status = "pass";
      if (requirements.minContextTokens != null) {
        const tokens = contextTokensOf(row, ctx);
        if (tokens === null) { parts.push(`context: unknown (no context window for ${route ?? "route"})`); if (status === "pass") status = "unknown"; }
        else if (tokens >= requirements.minContextTokens) parts.push(`context ${tokens} >= ${requirements.minContextTokens}`);
        else { parts.push(`context ${tokens} < ${requirements.minContextTokens}`); status = "fail"; }
      }
      if (requirements.minOutputTokens != null) {
        const tokens = outputTokensOf(row);
        if (tokens === null) { parts.push(`output: unknown (no max output on row for ${route ?? "route"})`); if (status === "pass") status = "unknown"; }
        else if (tokens >= requirements.minOutputTokens) parts.push(`output ${tokens} >= ${requirements.minOutputTokens}`);
        else { parts.push(`output ${tokens} < ${requirements.minOutputTokens}`); status = "fail"; }
      }
      gates.push({
        gate: "context-output-floors",
        ...(parts.length ? { status, evidence: parts.join("; ") } : pass("no context/output floor demanded")),
      });
    }
    // 5 billing domain
    gates.push({ gate: "billing-domain", ...billingVerdict(row, ctx, requirements, domain) });
    // 6 entitlement
    gates.push({
      gate: "entitlement",
      ...(billing === "subscription"
        ? INTENTS["subscription-only"].gates[0].check(row, ctx)
        : pass(`billing=${billing}; no subscription entitlement demanded`)),
    });
    // 7 quota policy
    gates.push({ gate: "quota-policy", ...quotaVerdict(row, domain, billing, quotaByDomain, quotaFreshThisOperation, quotaByBillingPool, quotaReservations) });
    // 8 runtime health (row markers, then ctx per-route/per-domain evidence)
    gates.push({ gate: "runtime-health", ...healthVerdict(row, runtimeHealthByRoute?.[route] ?? (domain !== null ? runtimeHealthByDomain?.[domain] : undefined)) });
    // 9+ intent gates (reused, not forked)
    for (const g of intentGates) gates.push({ gate: g.name, ...g.check(row, ctx) });

    const passes = gates.every((g) => g.status === "pass");
    const primary = gates.find((g) => g.status !== "pass") ?? null;
    return {
      index,
      role: row?.role ?? "unknown",
      route: route ?? "unknown",
      model: model ?? "unknown",
      domain: domain ?? "unknown",
      billingDomain: domain ?? "unknown",
      effort: row?.effort ?? "unknown",
      gates,
      passes,
      primaryReason: primary ? `${primary.gate}: ${primary.status} \u2014 ${primary.evidence}` : null,
      row,
    };
  });

  const wanted = role != null ? candidates.filter((c) => c.role === role || c.role === `alias:${role}`) : candidates;
  const remainingOf = (c) => {
    // Wave-3 Track 5: a route naming its billing pool ranks on THAT pool's
    // remaining (never another pool's); pool-less routes keep the domain
    // fallback. Deterministic either way; no weighted score introduced.
    const poolId = c.row?.billingPool ?? c.row?.billing_pool ?? null;
    if (poolId && quotaByBillingPool && typeof quotaByBillingPool === "object") {
      const pr = poolEntryFor(quotaByBillingPool, poolId, c.domain)?.remaining;
      return typeof pr === "number" && Number.isFinite(pr) ? pr : null;
    }
    const r = quotaByDomain[c.domain]?.remaining;
    return typeof r === "number" && Number.isFinite(r) ? r : null;
  };
  const axisValue = (c, axis) => {
    if (axis === "quality") return c.index;
    if (axis === "speed") return parseMeasured(c.row?.tps);
    if (axis === "context") return contextTokensOf(c.row, ctx);
    if (axis === "cost") { const p = parsePrice(c.row?.price); return p ? p.input + p.output : null; }
    if (axis === "quotaPreservation") return remainingOf(c);
    return null;
  };
  const eligible = wanted
    .filter((c) => c.passes)
    .sort((a, b) => {
      for (const axis of axes) {
        const va = axisValue(a, axis);
        const vb = axisValue(b, axis);
        const aMissing = va === null || va === undefined;
        const bMissing = vb === null || vb === undefined;
        if (aMissing && bMissing) continue;
        if (aMissing) return 1;
        if (bMissing) return -1;
        if (va !== vb) return axis === "cost" ? va - vb : axis === "quality" ? va - vb : vb - va;
      }
      if (String(a.route) !== String(b.route)) return String(a.route) < String(b.route) ? -1 : 1;
      if (String(a.model) !== String(b.model)) return String(a.model) < String(b.model) ? -1 : 1;
      return a.index - b.index;
    });

  // Pins: role-scoped when a role is given, else the first pin (in pins order)
  // that names a wanted candidate. Absent pins are reported, never emitted.
  const pinByRole = pinMap(pins);
  const pinRoles = role != null ? [role] : Object.keys(pinByRole);
  let pinNotice = null;
  let pinRejected = null;
  let pinCandidate = null;
  let pinMissing = null;
  for (const r of pinRoles) {
    const route = pinRouteString(pinByRole[r]);
    if (route == null) continue;
    const hit = wanted.find((c) => c.role === r && String(c.route) === String(route));
    if (hit) { pinCandidate = hit; break; }
    pinMissing ??= { role: r, route: String(route) };
  }
  if (pinMissing && !pinCandidate) {
    pinNotice = `pin for role ${pinMissing.role} names ${pinMissing.route}, which is not present in matrix rows; it is not emitted and selection proceeds from rows only`;
  }

  let status;
  let selectedCandidate = null;
  let selectedByPin = false;
  if (pinCandidate) {
    const identityGate = pinCandidate.gates.find((g) => g.gate === "identity");
    const listingGate = pinCandidate.gates.find((g) => g.gate === "runtime-listing");
    const blocker = identityGate?.status !== "pass" ? identityGate : listingGate?.status !== "pass" ? listingGate : null;
    // Pin-vs-quota (#19 C5): explicit exhaustion on FRESH evidence rejects the
    // pin; stale/unknown quota keeps current pin precedence. Freshness reuses
    // cache-policy quotaEntryFresh, never a forked rule here.
    const quotaGate = pinCandidate.gates.find((g) => g.gate === "quota-policy");
    const pinPoolId = pinCandidate.row?.billingPool ?? pinCandidate.row?.billing_pool ?? null;
    const quotaEntry = pinPoolId ? poolEntryFor(quotaByBillingPool, pinPoolId, pinCandidate.domain) : quotaByDomain[pinCandidate.domain];
    const quotaExhaustedFresh = quotaGate?.status === "fail" && /(quota-exhausted|quota-reservation-ceiling)/.test(quotaGate.evidence) && quotaFresh(quotaEntry, quotaFreshThisOperation);
    // Financial safety (wave-3 D, complete): under strict subscription-only
    // execution (billing=subscription or intent subscription-only) a pin may
    // reorder eligible candidates but never authorize a route where ANY
    // mandatory financial/capability gate is fail OR unknown: billing-domain,
    // entitlement, capabilities, context floors, quota, runtime health.
    // Unknown financial eligibility (no/provenance-less billing domain) also
    // blocks a pin under default billing=any. Non-strict pins keep legacy
    // precedence except fresh quota exhaustion (below).
    const strictFinancial = billing === "subscription" || intent === "subscription-only";
    const mandatory = ["billing-domain", "entitlement", "capabilities", "context-output-floors", "quota-policy", "runtime-health"];
    const safetyBlocker = strictFinancial
      ? mandatory.map((n) => pinCandidate.gates.find((g) => g.gate === n)).find((g) => g && g.status !== "pass") ?? null
      : (() => { const g = pinCandidate.gates.find((x) => x.gate === "billing-domain"); return g && g.status !== "pass" && /no billing domain|is not in authorizedDomains/.test(g.evidence) ? g : null; })();
    const safetyLabel = strictFinancial ? "billing=subscription" : "unknown financial eligibility";
    if (blocker) {
      status = "unknown";
      pinRejected = { role: pinCandidate.role, route: pinCandidate.route, gate: blocker.gate, reason: `${blocker.gate}: ${blocker.status} \u2014 ${blocker.evidence}` };
      pinNotice = `pin for role ${pinCandidate.role} names ${pinCandidate.route} but fails ${blocker.gate}; safety beats pin for identity/listing, the pin is reported not selected`;
    } else if (safetyBlocker) {
      pinRejected = { role: pinCandidate.role, route: pinCandidate.route, gate: safetyBlocker.gate, reason: `${safetyBlocker.gate}: ${safetyBlocker.status} \u2014 ${safetyBlocker.evidence}` };
      pinNotice = `pin for role ${pinCandidate.role} names ${pinCandidate.route} but fails financial safety under ${safetyLabel} (${safetyBlocker.gate}: ${safetyBlocker.status}); safety beats pin, the pin is rejected and selection proceeds from eligible rows`;
      if (eligible.length) { status = "selected"; selectedCandidate = eligible[0]; }
      else status = "unknown";
    } else if (quotaExhaustedFresh) {
      pinRejected = { role: pinCandidate.role, route: pinCandidate.route, gate: "quota-policy", reason: `quota-policy: fail \u2014 ${quotaGate.evidence}` };
      pinNotice = `pin for role ${pinCandidate.role} names ${pinCandidate.route} but its quota is explicitly exhausted on fresh evidence (quota-exhausted); the pin is rejected and selection proceeds from eligible rows`;
      if (eligible.length) { status = "selected"; selectedCandidate = eligible[0]; }
      else status = "unavailable";
    } else {
      status = "pinned";
      selectedCandidate = pinCandidate;
      selectedByPin = true;
      pinNotice = pinCandidate.passes
        ? `explicit pin: role ${pinCandidate.role} is pinned to ${pinCandidate.route} and passes every gate`
        : `explicit pin overrides gates: role ${pinCandidate.role} is pinned to ${pinCandidate.route}; it fails (${pinCandidate.primaryReason}) but the pin wins and the route is reported selected-by-pin, not replaced`;
    }
  } else if (eligible.length) {
    status = "selected";
    selectedCandidate = eligible[0];
  } else if (wanted.some((c) => !c.gates.some((g) => g.status === "fail"))) {
    status = "unknown";
  } else {
    status = "unavailable";
  }

  const fallbackCandidate = eligible.find((c) => c !== selectedCandidate) ?? null;
  const fallback = fallbackCandidate
    ? { role: fallbackCandidate.role, route: fallbackCandidate.route, effort: fallbackCandidate.effort }
    : `none \u2014 no other eligible candidate`;

  const explainOf = (c) => {
    if (!c) {
      return {
        effort: "unknown",
        contextEligibility: "unknown (no selected route)",
        outputEligibility: "unknown (no selected route)",
        availabilityEvidence: listing.evidence,
        quotaEvidence: "unknown (no selected route)",
        performanceEvidence: "unknown (no selected route)",
        billingDomain: "unknown",
      };
    }
    const gate = (name) => c.gates.find((g) => g.gate === name);
    const quotaEntry = quotaByDomain[c.domain];
    return {
      effort: c.row?.effort ?? "unknown",
      contextEligibility: gate("context-output-floors")?.evidence ?? "unknown",
      outputEligibility: gate("context-output-floors")?.evidence ?? "unknown",
      availabilityEvidence: gate("runtime-listing")?.evidence ?? "unknown",
      // Emitted quota evidence passes through untouched (incl. costEquivUsd);
      // it is an api-equivalent label when present, never spend.
      quotaEvidence: quotaEntry && typeof quotaEntry === "object" ? { ...quotaEntry } : (gate("quota-policy")?.evidence ?? "unknown"),
      performanceEvidence: { tps: c.row?.tps ?? "unknown", coding: c.row?.coding ?? "unknown", tb4: c.row?.tb4 ?? "unknown" },
      billingDomain: c.domain,
    };
  };

  const publicCandidate = ({ index, row, ...c }) => ({ ...c, row });
  const rejected = wanted
    .filter((c) => c !== selectedCandidate)
    .map((c) => ({
      role: c.role,
      route: c.route,
      model: c.model,
      primaryReason: c.passes ? "passes every gate but follows the selected row in the declared ranking" : c.primaryReason,
      gates: c.gates,
    }));

  return {
    status,
    role: role ?? null,
    intent: intent ?? null,
    requirements: { billing, ...requirements },
    priority: [...axes],
    selected: selectedCandidate ? selectedCandidate.row : null,
    selectedByPin,
    pinRejected,
    pinNotice,
    fallback,
    explanation: explainOf(selectedCandidate),
    gates: wanted.length ? wanted[0].gates.map((g) => g.gate) : [...GATE_ORDER, ...intentGates.map((g) => g.name)],
    eligible: eligible.map(publicCandidate),
    rejected,
    candidates: wanted.map(publicCandidate),
  };
}
