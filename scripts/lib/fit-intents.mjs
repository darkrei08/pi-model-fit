// Fit intents (MF-10, #133): pure, deterministic explanations over the rows
// `scripts/matrix.mjs --json` already emits. No config file, no settings key,
// no scoring: intents are CLI-time filters over existing matrix rows, matrix
// order is preserved, and an explicit pin is never silently dropped.
//
// Matrix row schema (scripts/matrix.mjs buildMatrixRows -- the ONLY source of
// candidate rows): { role, route, effort, domain, plan, window5h, week,
// month, price ("$in/$out" or the em-dash placeholder), tps (number, "—", or
// "N (effort)"), ttft, coding (number or placeholder), tb4 ("N%" or
// placeholder), floor ("n/a" | "UNKNOWN" | "N ok" | "N FAIL"), flags }.
// There is no context-window field on matrix rows, so the long-context gate
// reads row.contextWindow / row.context only when a caller supplies it, or
// ctx.contextWindows[route]; otherwise it is unknown, never fabricated.
//
// Authority check (repo docs/code only): gentle-pi profiles/pins already live
// in their own files -- `<configHome>/profiles.json` plus profile pins
// (scripts/agent-routing.mjs readProfilesStore/readProfilePins/
// resolveProfileRouting), saved routing in `<configHome>/models.json`, and
// pi-ext-roles assignments resolved by the inventory. A competing profile
// system here would duplicate those files, so intents add none: pins arrive
// as the `pins` argument (role -> route) built by the caller from those
// existing authorities, and this module never writes and never emits a route
// that is not present in `rows`.
import { assessFreshness, quotaEntryFresh } from "./cache-policy.mjs";
import { readPolicy } from "../context-policy.mjs";

// Long-context threshold: `preferredOperationalTokens` from
// references/threshold-policy.json, read through context-policy.mjs
// readPolicy() -- the single canonical source (context-policy.mjs exports no
// constant for it, and the value must not be duplicated in code: README
// forbids duplicating threshold-policy defaults). Changing the policy file
// changes this gate.
export const LONG_CONTEXT_THRESHOLD_TOKENS = readPolicy().preferredOperationalTokens;
// Named local thresholds for the speed/coding gates. These are explain-filter
// heuristics over measured matrix fields, not matrix scoring: a row below one
// fails that gate with the measured value as evidence.
export const FAST_ROUTINE_MIN_TPS = 50;
export const BALANCED_MIN_CODING_INDEX = 50;
export const CRITICAL_REVIEW_MIN_CODING_INDEX = 55;

const UNKNOWN_MARKERS = new Set(["", "—", "-", "unknown", "n/a", "null", "undefined"]);
const isUnknown = (v) => v == null || UNKNOWN_MARKERS.has(String(v).trim().toLowerCase());

// Leading number of "182.1", "182.1 (max)", "19.7%", "$0.15/$0.60" handled by callers.
function leadingNumber(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (v == null) return null;
  const m = /^[^0-9]*([0-9]+(?:\.[0-9]+)?)/.exec(String(v).trim());
  return m ? Number(m[1]) : null;
}
export function parseMeasured(value) {
  if (isUnknown(value)) return null;
  return leadingNumber(value);
}
function parsePrice(value) {
  if (isUnknown(value)) return null;
  const m = /^\$?([0-9]+(?:\.[0-9]+)?)\s*\/\s*\$?([0-9]+(?:\.[0-9]+)?)/.exec(String(value).trim());
  return m ? { input: Number(m[1]), output: Number(m[2]) } : null;
}
function parseContextTokens(value) {
  if (value == null || isUnknown(value)) return null;
  if (typeof value === "number") return Number.isFinite(value) && value > 0 ? value : null;
  const m = /^([0-9]+(?:\.[0-9]+)?)\s*([KM])?$/i.exec(String(value).trim());
  if (!m) return null;
  const scale = /^m$/i.test(m[2] ?? "") ? 1e6 : /^k$/i.test(m[2] ?? "") ? 1e3 : 1;
  const n = Number(m[1]) * scale;
  return Number.isFinite(n) && n > 0 ? n : null;
}
function contextOf(row, ctx) {
  return parseContextTokens(row?.contextWindow ?? row?.context)
    ?? parseContextTokens(ctx?.contextWindows?.[row?.route]);
}

const pass = (evidence) => ({ status: "pass", evidence });
const fail = (evidence) => ({ status: "fail", evidence });
const unknown = (evidence) => ({ status: "unknown", evidence });

function speedGate(minTps) {
  return {
    name: "speed",
    check(row) {
      const tps = parseMeasured(row.tps);
      if (tps === null) return unknown(`no measured decode speed on matrix row (tps=${row.tps ?? "absent"}); speed evidence absent`);
      return tps >= minTps
        ? pass(`measured tps=${row.tps} >= ${minTps} tokens/s`)
        : fail(`measured tps=${row.tps} < ${minTps} tokens/s`);
    },
  };
}
function speedEvidenceGate() {
  return {
    name: "speed-evidence",
    check(row) {
      const tps = parseMeasured(row.tps);
      return tps !== null
        ? pass(`measured tps=${row.tps} present on matrix row`)
        : unknown(`no measured decode speed on matrix row (tps=${row.tps ?? "absent"})`);
    },
  };
}
const EFFORT_DEPTH = { high: 3, xhigh: 4, max: 5, medium: 2, low: 1, minimal: 0, off: 0 };
function effortDepthGate(minLevel, label) {
  return {
    name: "effort-depth",
    check(row) {
      const effort = isUnknown(row.effort) ? null : String(row.effort).trim().toLowerCase();
      if (effort === null || !(effort in EFFORT_DEPTH)) return unknown(`effort=${row.effort ?? "absent"} is not a recognised measured effort; depth unknown`);
      const names = Object.keys(EFFORT_DEPTH).filter((k) => EFFORT_DEPTH[k] >= minLevel);
      return EFFORT_DEPTH[effort] >= minLevel
        ? pass(`effort=${row.effort} is at least ${label} (${names.join("/")})`)
        : fail(`effort=${row.effort} is below ${label} (${names.join("/")})`);
    },
  };
}
function codingGate(minCoding, name = "coding-evidence") {
  return {
    name,
    check(row) {
      const coding = parseMeasured(row.coding);
      if (coding === null) return unknown(`no coding index on matrix row (coding=${row.coding ?? "absent"}${row.tb4 != null ? `, tb4=${row.tb4}` : ""}); capability evidence absent`);
      return coding >= minCoding
        ? pass(`measured coding=${row.coding} >= ${minCoding}`)
        : fail(`measured coding=${row.coding} < ${minCoding}`);
    },
  };
}
function capabilityGate(minCoding) {
  return {
    name: "capability-evidence",
    check(row) {
      const coding = parseMeasured(row.coding);
      const tb4 = parseMeasured(row.tb4);
      if (coding === null && tb4 === null) return unknown("no coding index or TB4 benchmark on matrix row; capability evidence absent");
      if (coding !== null && coding >= minCoding) return pass(`measured coding=${row.coding} >= ${minCoding}`);
      if (tb4 !== null) return pass(`measured tb4=${row.tb4} present (coding=${row.coding ?? "absent"} below ${minCoding} or absent)`);
      return fail(`measured coding=${row.coding} < ${minCoding} and no measured tb4`);
    },
  };
}
function freeGate() {
  return {
    name: "billing-free",
    check(row) {
      const price = parsePrice(row.price);
      if (!price) return unknown(`no usable price on matrix row (price=${row.price ?? "absent"}); free evidence absent`);
      return price.input === 0 && price.output === 0
        ? pass(`matrix price=${row.price} is $0/$0`)
        : fail(`matrix price=${row.price} is not free`);
    },
  };
}
const NON_SUBSCRIPTION_PLANS = new Set(["none", "api", "metered", "pay-as-you-go", "payg"]);
function subscriptionGate() {
  return {
    name: "subscription-plan",
    check(row, ctx) {
      const seen = [];
      for (const [source, v] of [["row.plan", row.plan], [`ctx.plans[${row.domain}]`, ctx?.plans?.[row?.domain]]]) {
        if (v == null) continue;
        const s = String(v).trim();
        if (!s || s.toLowerCase() === "unknown") continue;
        seen.push(`${source}=${s}`);
        if (NON_SUBSCRIPTION_PLANS.has(s.toLowerCase())) return fail(`${source}=${s} is not a detected subscription plan`);
        return pass(`detected subscription plan ${s} covers domain ${row.domain ?? "unknown"} (${source})`);
      }
      return unknown(`no detected subscription plan for domain ${row.domain ?? "unknown"} (${seen.join(", ") || "plan unknown/absent in row and ctx"})`);
    },
  };
}
function longContextGate() {
  return {
    name: "context-window",
    check(row, ctx) {
      const tokens = contextOf(row, ctx);
      if (tokens === null) return unknown(`no context window on matrix row or ctx.contextWindows for ${row.route ?? "route"}; coverage of ${LONG_CONTEXT_THRESHOLD_TOKENS} tokens unknown`);
      return tokens >= LONG_CONTEXT_THRESHOLD_TOKENS
        ? pass(`context window ${tokens} >= ${LONG_CONTEXT_THRESHOLD_TOKENS} tokens (preferredOperationalTokens)`)
        : fail(`context window ${tokens} < ${LONG_CONTEXT_THRESHOLD_TOKENS} tokens (preferredOperationalTokens)`);
    },
  };
}

export const INTENTS = {
  "fast-routine": {
    description: "Measured decode speed at or above the routine threshold, for low-latency everyday work.",
    gates: [speedGate(FAST_ROUTINE_MIN_TPS)],
  },
  "balanced-development": {
    description: "Measured coding capability plus measured speed evidence, for general development.",
    gates: [codingGate(BALANCED_MIN_CODING_INDEX), speedEvidenceGate()],
  },
  "deep-reasoning": {
    description: "High-or-deeper effort with measured capability evidence, for deep reasoning work.",
    gates: [effortDepthGate(3, "high"), capabilityGate(BALANCED_MIN_CODING_INDEX)],
  },
  "critical-review": {
    description: "High-or-deeper effort with stronger measured coding evidence, for critical review.",
    gates: [effortDepthGate(3, "high"), codingGate(CRITICAL_REVIEW_MIN_CODING_INDEX)],
  },
  "free-routes-only": {
    description: "Matrix price evidence shows a $0/$0 route.",
    gates: [freeGate()],
  },
  "subscription-only": {
    description: "A detected subscription plan covers the route billing domain.",
    gates: [subscriptionGate()],
  },
  "long-context-research": {
    description: `Context window at or above ${LONG_CONTEXT_THRESHOLD_TOKENS} tokens (preferredOperationalTokens from references/threshold-policy.json).`,
    gates: [longContextGate()],
  },
};

// #19 C3: when the caller supplies quotaEvidenceByDomain (quota-remaining
// adapter results passed via ctx/provenance), this gate mirrors selector
// gate 7 per billing domain without forking freshness (cache-policy
// quotaEntryFresh owns the rule): explicit exhaustion fails even when stale,
// fresh remaining>0 passes, stale/opaque/absent never passes. Without a
// supplied map the legacy provenance-freshness verdict applies unchanged.
function quotaGate(freshness, quotaEvidenceByDomain = null, quotaFreshThisOperation = false, quotaByBillingPool = undefined) {
  return {
    name: "quota-evidence",
    check(row, ctx) {
      const map = quotaEvidenceByDomain ?? ctx?.quotaEvidenceByDomain ?? null;
      const poolMap = quotaByBillingPool ?? ctx?.quotaByBillingPool ?? null;
      if (map != null && typeof map === "object") {
        const domain = row?.domain ?? (String(row?.route ?? "").includes("/") ? String(row.route).split("/")[0] : null);
        // Wave-3 A/D + GGA defect 4: a row naming its billing pool is judged
        // ONLY on that pool when per-pool evidence is supplied (selector
        // parity); other-pool quota never authorizes this route.
        const poolId = row?.billingPool ?? row?.billing_pool ?? null;
        if (poolId && poolMap && typeof poolMap === "object") {
          const pEntry = poolEntryFor(poolMap, poolId, domain);
          if (!pEntry || typeof pEntry !== "object") return unknown(`no quota evidence for billingPool=${poolId} domain=${domain ?? "unknown"}; pool quota unknown, domain evidence from other pools never authorizes this route`);
          if (pEntry.domain && domain && pEntry.domain !== domain) return unknown(`no quota evidence for billingPool=${poolId} domain=${domain}; pool evidence domain=${pEntry.domain} does not match route domain`);
          return judgeQuotaEntry(pEntry, `billingPool=${poolId} domain=${domain ?? "unknown"}`, quotaFreshThisOperation);
        }
        const entry = domain != null ? map[domain] : undefined;
        if (entry?.multiPool === true && !poolId && entry.exhausted !== true && entry.remaining !== 0) return unknown(`quota on domain=${domain} spans multiple billing pools; pool the gateway selects is unproven, other-pool quota never authorizes this route`);
        if (!entry || typeof entry !== "object") return unknown(`no quota evidence for domain=${domain ?? "unknown"} (no entry emitted by its source); quota unknown`);
        return judgeQuotaEntry(entry, `domain=${domain ?? "unknown"}`, quotaFreshThisOperation);
      }
      // cache-policy.mjs: quota evidence is reusable for routing only when
      // freshly acquired in this operation. Stale/absent => unknown, never pass.
      return freshness?.reusableForRouting === true
        ? pass(`quota evidence reusableForRouting=true (state=${freshness.state ?? "fresh"})`)
        : unknown(`stale/absent quota evidence (reusableForRouting=${freshness?.reusableForRouting === false ? "false" : "absent"}, state=${freshness?.state ?? "unknown"}${freshness?.reason ? `, reason=${freshness.reason}` : ""})`);
    },
  };
}

// Shared quota verdict for one resolved entry (domain or billing-pool),
// mirroring selector gate 7 without forking freshness (GGA defect 4).

function poolEntryFor(map, poolId, domain) {
  if (!map || typeof map !== "object") return undefined;
  if (domain) { const q = map[`${domain}\u0000${poolId}`]; if (q !== undefined) return q; }
  return map[poolId];
}
function judgeQuotaEntry(entry, where, quotaFreshThisOperation) {
  const remaining = entry.remaining;
  const hasRemaining = typeof remaining === "number" && Number.isFinite(remaining);
  if (entry.exhausted === true || (hasRemaining && remaining === 0)) return fail(`quota-exhausted (remaining=${hasRemaining ? remaining : "exhausted=true"}, ${where}): explicit exhaustion closes this route`);
  const fresh = quotaEntryFresh(entry, quotaFreshThisOperation);
  if (hasRemaining && remaining > 0) return fresh ? pass(`quota remaining=${remaining} (>0) on ${where}, fresh for this operation`) : unknown(`quota remaining=${remaining} on ${where} but evidence is stale/not acquired this operation; headroom unknown`);
  if (hasRemaining) return unknown(`quota remaining=${remaining} on ${where} is not a usable headroom value; quota unknown`);
  // W5 E: opaque without authoritative admission evidence never passes on freshness alone.
  if (entry.entitlementVerified === true || entry.admissionVerified === true) return fresh ? pass(`quota on ${where} opaque with explicit authoritative admission evidence, fresh for this operation`) : unknown(`quota on ${where} opaque with admission evidence but evidence is stale; quota unknown`);
  return unknown(`quota on ${where} is opaque (no remaining/exhausted field emitted); no authoritative admission evidence, quota unknown`);
}

function resolveFreshness(provenance, now) {
  if (!provenance || typeof provenance !== "object") return null;
  // Already an assessFreshness result (the handler passes one).
  if (typeof provenance.reusableForRouting === "boolean") return provenance;
  // {generatedAt|capturedAt, now?} freshness input: class quota, per cache-policy.
  const generatedAt = provenance.generatedAt ?? provenance.capturedAt ?? null;
  if (generatedAt != null || provenance.now != null) {
    return assessFreshness({ class: "quota", generatedAt, now: provenance.now ?? now ?? Date.now(), acquiredInThisOperation: provenance.acquiredInThisOperation === true });
  }
  return provenance.state ? provenance : null;
}

function pinMap(pins) {
  if (!pins) return {};
  if (pins instanceof Map) return Object.fromEntries(pins);
  return { ...pins };
}

function eligibilityOf(row, ctx) {
  const tokens = contextOf(row, ctx);
  const floor = row.floor ?? "unknown";
  const floorState = isUnknown(row.floor) ? "unknown" : /FAIL/i.test(String(row.floor)) ? "fail" : "pass";
  return {
    effort: row.effort ?? "unknown",
    context: tokens ?? "unknown",
    contextWindow: tokens ?? "unknown",
    output: floor,
    floor,
    floorState,
  };
}

export function explainFit({ rows = [], role = null, intent, pins = {}, provenance = null, plans = null, benchmarks = undefined, contextWindows = undefined, quotaEvidenceByDomain = undefined, quotaByBillingPool = undefined, quotaFreshThisOperation = false, now = undefined } = {}) {
  const spec = INTENTS[intent];
  if (!spec) throw new Error(`unknown intent: ${intent} (expected one of: ${Object.keys(INTENTS).join(", ")})`);
  const ctx = {
    plans: plans ?? {},
    benchmarks,
    contextWindows: contextWindows ?? {},
    quotaEvidenceByDomain: quotaEvidenceByDomain ?? null,
    quotaByBillingPool: quotaByBillingPool ?? null,
  };
  // Caller may also fold plans/contextWindows/quotaEvidenceByDomain into a ctx-shaped provenance arg; explicit params win.
  if (provenance && typeof provenance === "object") {
    if (!plans && provenance.plans) ctx.plans = provenance.plans;
    if (contextWindows === undefined && provenance.contextWindows) ctx.contextWindows = provenance.contextWindows;
    if (benchmarks === undefined && provenance.benchmarks) ctx.benchmarks = provenance.benchmarks;
    if (quotaEvidenceByDomain === undefined && (provenance.quotaEvidenceByDomain ?? provenance.quotaEvidence)) ctx.quotaEvidenceByDomain = provenance.quotaEvidenceByDomain ?? provenance.quotaEvidence;
    if (quotaByBillingPool === undefined && provenance.quotaByBillingPool) ctx.quotaByBillingPool = provenance.quotaByBillingPool;
  }
  const freshness = resolveFreshness(provenance, now);
  const gates = [...spec.gates, quotaGate(freshness, ctx.quotaEvidenceByDomain, quotaFreshThisOperation === true || provenance?.quotaFreshThisOperation === true, ctx.quotaByBillingPool ?? undefined)];
  const pinByRole = pinMap(pins);

  const wanted = role != null ? rows.filter((r) => r.role === role || r.role === `alias:${role}`) : rows;
  const candidates = wanted.map((row) => {
    const verdicts = gates.map((g) => ({ gate: g.name, ...g.check(row, ctx) }));
    const passes = verdicts.every((v) => v.status === "pass");
    const primary = verdicts.find((v) => v.status !== "pass");
    const domain = row.domain ?? (String(row.route ?? "").includes("/") ? String(row.route).split("/")[0] : null);
    const pinnedRoute = pinByRole[row.role];
    return {
      role: row.role ?? "unknown",
      route: row.route ?? "unknown",
      effort: row.effort ?? "unknown",
      domain: domain ?? "unknown",
      billingDomain: domain ?? "unknown",
      plan: row.plan ?? ctx.plans?.[domain] ?? "unknown",
      price: row.price ?? "unknown",
      pinned: pinnedRoute != null && String(pinnedRoute) === String(row.route),
      gates: verdicts,
      passes,
      primaryReason: primary ? `${primary.gate}: ${primary.status} — ${primary.evidence}` : null,
      eligibility: eligibilityOf(row, ctx),
      quotaFreshness: freshness,
      row,
    };
  });

  // Pin precedence: an explicit pin for the role is selected even when it
  // fails intent gates, with the override stated. A pin naming a route that
  // is not in rows is reported, never emitted as a route.
  let pinNotice = null;
  let selected = null;
  let selectedByPin = false;
  const pinRoles = role != null ? [role] : Object.keys(pinByRole);
  let pinMissing = null;
  for (const r of pinRoles) {
    const route = pinByRole[r];
    if (route == null) continue;
    const hit = candidates.find((c) => c.role === r && String(c.route) === String(route));
    if (hit) { selected = hit; break; }
    pinMissing ??= { role: r, route };
  }
  // Financial safety (wave-3 D): under subscription-only a pin never
  // overrides ANY non-pass gate (financial, capability, context, quota) —
  // unknown eligibility fails closed, the pin is rejected not emitted.
  const badGateOf = (c) => c.gates.find((g) => g.status !== "pass");
  const safetyBlocked = intent === "subscription-only" && selected?.pinned && Boolean(badGateOf(selected));
  if (selected?.pinned && !safetyBlocked) {
    selectedByPin = !selected.passes;
    pinNotice = selectedByPin
      ? `explicit pin overrides intent: role ${selected.role} is pinned to ${selected.route}; it fails intent ${intent} (${selected.primaryReason}) but the pin wins and the route is reported selected-by-pin, not replaced`
      : `explicit pin: role ${selected.role} is pinned to ${selected.route} and also passes intent ${intent}`;
  } else if (pinMissing && (role != null || pinRoles.length)) {
    pinNotice = `pin for role ${pinMissing.role} names ${pinMissing.route}, which is not present in matrix rows; it is not emitted and intent ${intent} selection proceeds from rows only`;
  }
  if (safetyBlocked) {
    const bad = badGateOf(selected);
    pinNotice = `pin for role ${selected.role} names ${selected.route} but fails financial safety under subscription-only (${bad.gate}: ${bad.status}); safety beats pin, the pin is rejected and selection proceeds from rows`;
    selected = null;
  }
  if (!selected) selected = candidates.find((c) => c.passes) ?? null;
  const passing = candidates.filter((c) => c.passes && c !== selected);
  const fallbackRow = passing[0] ?? null;
  const fallback = fallbackRow
    ? { role: fallbackRow.role, route: fallbackRow.route, effort: fallbackRow.effort }
    : `none — no safe candidate for intent ${intent}`;

  for (const c of candidates) {
    if (c === selected) c.verdict = c.pinned && selectedByPin ? "selected-by-pin" : "selected";
    else if (c.passes) c.primaryReason = `passes intent ${intent} gates but follows the selected row in matrix order`;
    c.verdict ??= "rejected";
  }

  const { row: _drop, ...selectedOut } = selected ?? {};
  return {
    intent,
    description: spec.description,
    role: role ?? null,
    selected: selected ? { ...selectedOut, explanation: selected.pinned ? (selectedByPin ? "explicit pin overrides intent" : "explicit pin and intent agree") : `first row in matrix order passing every gate of intent ${intent}` } : null,
    selectedByPin: Boolean(selected?.pinned && selectedByPin),
    pinNotice,
    fallback,
    quotaFreshness: freshness,
    candidates: candidates.map(({ row, ...c }) => c),
    rejected: candidates.filter((c) => c !== selected).map(({ row, ...c }) => c),
  };
}
