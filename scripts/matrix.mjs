#!/usr/bin/env node
import { readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { detectOpenAIPlan } from "./plan-status.mjs";
import { getInventorySnapshot } from "./lib/inventory-snapshot.mjs";
import { allowanceFor, attributeDomain, checkOutputFloor, parseTokenCount } from "./quota.mjs";
import { selectRoute } from "./lib/selector.mjs";
import { INTENTS } from "./lib/fit-intents.mjs";
import { getQuotaEvidenceSnapshot } from "./lib/quota-remaining.mjs";
import { parseCountBounds } from "./context-policy.mjs";
import { empiricalFromObserved, findAllowanceEntry, pricesFromAllowanceEntry } from "./capacity-estimate.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const allowanceData = JSON.parse(readFileSync(join(root, "../references/plan-allowances.json"), "utf8"));
const observationData = JSON.parse(readFileSync(join(root, "../references/model-observations.json"), "utf8"));
const piDir = process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent");

function money(value) {
  return value === null || value === undefined ? "—" : `$${Number(value).toFixed(2)}`;
}

function priceCell(price) {
  if (price?.input == null || price?.output == null) return "—";
  return `$${Number(price.input).toFixed(2)}/$${Number(price.output).toFixed(2)}`;
}

function effortValue(map, effort) {
  if (!map) return "—";
  const exact = map[effort];
  if (exact != null) return exact;
  const measured = Object.entries(map).filter(([, value]) => value != null);
  // One measured level is still evidence; show it with its level so it cannot be read as the
  // requested effort.
  return measured.length === 1 ? `${measured[0][1]} (${measured[0][0]})` : "—";
}

function observationEntry(model, { domain, route, observations, modelDomains }) {
  const models = observations?.models ?? {};
  const qualified = [route, domain && `${domain}/${model}`].filter(Boolean);
  for (const key of qualified) {
    if (models[key]) return models[key];
  }
  if (!models[model] || modelDomains.get(model)?.size !== 1) return null;
  return models[model];
}

function observationFor(model, effort, options) {
  const entry = observationEntry(model, options);
  if (!entry || !effort) return null;
  const measured = (map) => map != null && Object.values(map).some((value) => value != null);
  // Evidence for a different effort still counts as evidence; effortValue labels it.
  const hasEvidence = measured(entry.decodeTps) || measured(entry.ttftAnswerSeconds) || entry.codingIndex != null || entry.benchmarks?.terminalBench4 != null;
  return hasEvidence ? entry : null;
}

export function buildMatrixRows({ inventory, allowances = allowanceData, observations = observationData, plans = {}, includeAliases = false }) {
  const assignments = [
    ...(inventory.roles ?? []),
    ...(includeAliases ? Object.entries(inventory.aliases ?? {}).map(([alias, resolved]) => ({ ...resolved, role: `alias:${alias}`, alias: true })) : []),
  ];
  const modelDomains = new Map();
  for (const role of assignments) {
    const route = role.model ?? "—";
    const { domain } = attributeDomain(route);
    const model = route.split("/").at(-1);
    if (!modelDomains.has(model)) modelDomains.set(model, new Set());
    modelDomains.get(model).add(domain);
  }
  // B3: the bare-fallback universe is the full universe, not the configured
  // rows alone: merge every allowances domain listing the exact model id
  // (split on "/" only; never strip ":effort" or similar suffixes).
  for (const [domain, data] of Object.entries(allowances?.domains ?? {})) {
    for (const model of Object.keys(data?.models ?? {})) {
      if (!modelDomains.has(model)) modelDomains.set(model, new Set());
      modelDomains.get(model).add(domain);
    }
  }
  return assignments.map((role) => {
    const route = role.model ?? "—";
    const { domain, basis } = attributeDomain(route);
    const separator = route.lastIndexOf("/");
    let model = separator < 0 ? route : route.slice(separator + 1);
    if (route.startsWith("cliproxyapi/")) model = model.split("/").at(-1);
    const plan = plans[domain] ?? "unknown";
    const allowance = allowanceFor(domain, model, allowances, plan);
    const windows = allowance.windows ?? [];
    const floor = checkOutputFloor(role.role, role.maxOut);
    const observationOptions = { domain, route, observations, modelDomains };
    const observation = observationFor(model, role.effort, observationOptions);
    const expired = /expired/i.test(String(allowances.domains?.[domain]?.localState ?? ""));
    const flags = [
      allowance.chokepoint === true ? "chokepoint" : null,
      floor.ok === false ? "floor" : null,
      expired ? "dead account" : null,
      !observation ? "no speed evidence" : null,
      role.alias && !role.available ? "not listed" : null,
    ].filter(Boolean).join(", ");
    const opaqueWindowLabel = windows.join("+") || "—";
    return {
      role: role.role ?? "—",
      route,
      effort: role.effort ?? "—",
      domain,
      basis,
      plan: plan === "unknown" ? "UNKNOWN" : plan,
      window5h: allowance.kind === "dollar-metered" ? money(allowance.window5hUsd) : opaqueWindowLabel,
      week: allowance.kind === "dollar-metered" ? money(allowance.weekUsd) : plan === "unknown" ? "UNKNOWN" : "not published",
      month: allowance.kind === "dollar-metered" ? money(allowance.monthlyUsd) : plan === "unknown" ? "UNKNOWN" : "not published",
      price: priceCell(allowance.price),
      tps: effortValue(observation?.decodeTps, role.effort),
      ttft: effortValue(observation?.ttftAnswerSeconds, role.effort),
      coding: observation?.codingIndex ?? "—",
      tb4: observation?.benchmarks?.terminalBench4 != null ? `${observation.benchmarks.terminalBench4}%` : "—",
      floor: !floor.required
        ? "n/a"
        : floor.unknown
          ? "UNKNOWN"
          : floor.ok ? `${role.maxOut} ok` : `${role.maxOut} FAIL`,
      flags,
      // Lifecycle passthrough (#299): read from the same observation entry
      // the speed join uses, but NOT gated on measured evidence
      // (observationFor returns null without benchmarks; a retired model
      // must still carry its lifecycle into the selector gate).
      lifecycle: observationEntry(model, observationOptions)?.lifecycle ?? null,
    };
  });
}

import { fitTable, terminalWidth, wrapWords } from "./lib/table.mjs";
import { isEntrypoint } from "./lib/entrypoint.mjs";

// Task-class -> fit-intent mapping (#296). Task classes are operator-facing
// work kinds; intents are the existing fit-intents.mjs gates. critical-review
// is deliberately NOT a task class: it stays available via `fit explain`.
export const TASK_CLASS_INTENTS = Object.freeze({
  Light: "fast-routine",
  Standard: "balanced-development",
  Complex: "deep-reasoning",
  Exceptional: "long-context-research",
});

// RC-06 task family per fit intent, derived from each INTENTS description in
// fit-intents.mjs (routine=low-latency everyday, development=general coding,
// reasoning=deep reasoning, review=critical review, cost=$0/$0 price,
// subscription=detected plan, research=long-context coverage). The full
// two-axis (complexity x family) API is deliberately deferred: complexity
// stays the task class and family stays derived from the single intent, so
// --intent remains a one-value override, not a second axis.
export const TASK_FAMILY_BY_INTENT = Object.freeze({
  "fast-routine": "routine",
  "balanced-development": "development",
  "deep-reasoning": "reasoning",
  "critical-review": "review",
  "free-routes-only": "cost",
  "subscription-only": "subscription",
  "long-context-research": "research",
});

// Views-context acquisition (RC-01): provenance + context/capability maps
// from the SAME inventory snapshot seam the rows use, and shared quota
// evidence via the quota-remaining snapshot owner. Adaptation note:
// resolveSharedQuota lives unexported in command-registry.mjs (importing it
// would cycle and duplicate its deps plumbing); the owner it wraps is
// getQuotaEvidenceSnapshot in quota-remaining.mjs, called here with
// {refresh:false} exactly as fit select/explain call resolveSharedQuota.
// Bound parsing reuses context-policy parseCountBounds (the helper
// command-registry deriveSelectContext uses), not a fork. Every dep is
// injectable; any resolution failure degrades to empty maps plus a
// viewsContextNote string - never fabricated evidence.
export async function buildViewsContext(deps = {}) {
  const notes = [];
  const rows = Array.isArray(deps.rows) ? deps.rows.map((row) => ({ ...row })) : undefined;
  let provenance = deps.provenance ?? deps.provenanceFreshness ?? undefined;
  let contextWindows = deps.contextWindows;
  let capabilitiesByRoute = deps.capabilitiesByRoute;
  if (provenance === undefined || contextWindows === undefined || capabilitiesByRoute === undefined) {
    try {
      const getSnapshot = deps.getSnapshot ?? getInventorySnapshot;
      const snap = await getSnapshot({ refresh: false, ...(deps.piDir ? { piDir: deps.piDir } : {}) });
      provenance ??= snap?.provenance ?? null;
      const metadata = snap?.inventory?.modelsMetadata ?? {};
      if (contextWindows === undefined) {
        contextWindows = {};
        for (const [route, meta] of Object.entries(metadata)) {
          const bounds = parseCountBounds(meta?.context);
          if (bounds) contextWindows[route] = bounds.upper;
        }
      }
      if (capabilitiesByRoute === undefined) {
        capabilitiesByRoute = {};
        for (const [route, meta] of Object.entries(metadata)) {
          if (meta?.thinking != null || meta?.images != null) capabilitiesByRoute[route] = { thinking: meta.thinking, images: meta.images };
        }
      }
    } catch (error) {
      notes.push(`views context snapshot unavailable: ${String(error?.message ?? error).split("\n", 1)[0]}`);
      provenance ??= null;
      contextWindows ??= {};
      capabilitiesByRoute ??= {};
    }
  }
  let quotaEvidenceByDomain = deps.quotaEvidenceByDomain ?? {};
  let quotaByBillingPool = deps.quotaByBillingPool;
  let quotaFreshThisOperation = deps.quotaFreshThisOperation ?? false;
  if (!deps.quotaEvidenceByDomain) {
    try {
      const resolveShared = deps.resolveSharedQuota ?? (async ({ refresh = false } = {}) => getQuotaEvidenceSnapshot({
        refresh,
        ...(deps.env ? { env: deps.env } : {}),
        ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
        ...(deps.now !== undefined ? { now: deps.now } : {}),
        ...(deps.snapshotPath !== undefined ? { snapshotPath: deps.snapshotPath } : {}),
      }));
      const remaining = await resolveShared({ refresh: false });
      quotaEvidenceByDomain = remaining?.evidence ?? {};
      quotaByBillingPool ??= remaining?.byBillingPool ?? undefined;
      // Fresh = !stale, mirroring the fit select handler semantics.
      quotaFreshThisOperation = remaining != null && remaining.stale !== true;
    } catch (error) {
      notes.push(`views context quota unavailable: ${String(error?.message ?? error).split("\n", 1)[0]}`);
      quotaEvidenceByDomain = {};
      quotaFreshThisOperation = false;
    }
  }
  if (rows) {
    for (const row of rows) {
      const evidence = quotaEvidenceByDomain[row.domain];
      const pools = Array.isArray(evidence?.billingPools)
        ? evidence.billingPools
        : typeof evidence?.billingPool === "string" && evidence.billingPool ? [evidence.billingPool] : [];
      if (evidence && evidence.multiPool !== true && pools.length === 1) row.billingPool = pools[0];
    }
  }
  const ctx = {
    provenance: provenance ?? null,
    contextWindows: contextWindows ?? {},
    capabilitiesByRoute: capabilitiesByRoute ?? {},
    quotaEvidenceByDomain,
    quotaFreshThisOperation,
  };
  if (rows) ctx.rows = rows;
  if (quotaByBillingPool !== undefined) ctx.quotaByBillingPool = quotaByBillingPool;
  // #318 RC-01: forward caller-supplied reservation constraints (e.g. Keeper
  // leases #264/#265) exactly like fit select/explain; undefined = no
  // constraint supplied, so the 80% ceiling is skipped by quotaVerdict.
  if (deps.quotaReservations !== undefined) ctx.quotaReservations = deps.quotaReservations;
  if (notes.length) ctx.viewsContextNote = notes.join("; ");
  return ctx;
}

const NOT_ESTIMABLE_CAPACITY = Object.freeze({
  category: "NOT_ESTIMABLE",
  reason: "no attributable telemetry for this route in matrix context",
});
const CAPACITY_UNITS_USD100 = "requests per USD 100 exclusive-model equivalent (estimate, never authorizes quota)";

function modelIdFor(row, model) {
  return model ?? String(row?.route ?? "").split("/").at(-1);
}

// B3: full-universe domains for a bare fallback - configured rows' domains
// union every allowances domain listing the exact model id. Model identity
// is split on "/" only (modelIdFor); suffixes such as ":effort" are kept.
function modelUniverseDomains(model, ctx, rows) {
  const domains = new Set(rows.filter((candidate) => modelIdFor(candidate) === model).map((candidate) => candidate.domain).filter((domain) => domain != null));
  for (const [domain, data] of Object.entries(ctx.allowances?.domains ?? {})) {
    if (data?.models && Object.hasOwn(data.models, model)) domains.add(domain);
  }
  return domains;
}

function observedEntryFor(row, model, ctx, rows) {
  const observed = ctx.observedByModel ?? {};
  const route = row?.route;
  const domain = row?.domain;
  for (const key of [route, domain && `${domain}/${model}`].filter(Boolean)) {
    if (observed[key]) return observed[key];
  }
  return modelUniverseDomains(model, ctx, rows).size === 1 ? observed[model] : null;
}

function capacityFor(row, model, ctx, rows) {
  const observedRaw = observedEntryFor(row, model, ctx, rows);
  if (!observedRaw || typeof observedRaw !== "object") return { ...NOT_ESTIMABLE_CAPACITY };
  // Price entry: prefer the route/domain key; a bare map is accepted only when
  // the current rows carry this model in one domain.
  const directPrices = ctx.pricesByModel ?? {};
  const qualifiedPrices = [row?.route, row?.domain && `${row.domain}/${model}`].filter(Boolean).map((key) => directPrices[key]).find(Boolean);
  const domains = modelUniverseDomains(model, ctx, rows);
  let prices = qualifiedPrices ?? (domains.size === 1 ? directPrices[model] : null);
  if (!prices) {
    const found = findAllowanceEntry(ctx.allowances, model, row?.domain);
    if (found?.entry) prices = pricesFromAllowanceEntry(found.entry);
    else if (domains.size === 1 && ctx.allowances?.[model]) prices = pricesFromAllowanceEntry(ctx.allowances[model]);
  }
  if (!prices || prices.inputPer1M == null || prices.cachedReadPer1M == null || prices.outputPer1M == null) {
    return { ...NOT_ESTIMABLE_CAPACITY };
  }
  // Adapt observed aggregate field spellings (observed-usage files use
  // cacheReadTokens; shorthand input/cacheRead/output is also accepted).
  const observed = {
    events: observedRaw.events,
    sessions: observedRaw.sessions,
    inputTokens: observedRaw.inputTokens ?? observedRaw.input,
    cachedReadTokens: observedRaw.cachedReadTokens ?? observedRaw.cacheRead ?? observedRaw.cachedInputTokens,
    outputTokens: observedRaw.outputTokens ?? observedRaw.output,
    costUsd: observedRaw.costUsd,
  };
  const result = empiricalFromObserved(observed, prices, 100, { effort: row?.effort ?? null });
  if (result.category === "NOT_ESTIMABLE") return { category: "NOT_ESTIMABLE", reason: result.reason ?? NOT_ESTIMABLE_CAPACITY.reason };
  return { category: result.category, requestsPerAllowanceUsd100: result.requestsPerAllowance, units: CAPACITY_UNITS_USD100 };
}

// Canonical views (#296) over the SAME rows buildMatrixRows emits: no second
// catalog, ranking, or configuration authority. Actual = rows as configured;
// proposal = informational pick per role (RC-02, may name a candidate that is
// not operationally eligible); eligible = the selector's gate-passing
// candidates only, annotated with passthrough evidence (fields a row does
// not carry stay null / 'unavailable').
//
// Proposal gate classification (derived from the actual selector gate ids
// in selector.mjs GATE_ORDER plus the fit-intents gates it appends):
//   hard (unknown OR fail blocks a proposal): identity, capabilities,
//     context-output-floors, billing-domain (billing-type mismatch fails
//     here), entitlement, lifecycle (verified-retired fails), and the
//     intent gates speed, speed-evidence, effort-depth, coding-evidence,
//     capability-evidence, context-window, billing-free,
//     subscription-plan.
//   unknown-tolerant (unknown does NOT block an informational proposal, but
//     a fail DOES - e.g. quota-exhausted on exhausted/stale evidence, or a
//     dead/not-listed runtime-health marker): runtime-listing,
//     quota-policy (quota-evidence is the fit-intents alias name for the
//     same verdict, included for shape parity), and runtime-health
//     (matrix rows carry no health field by design, so gate 8 is unknown
//     on every live row; an explicit failure marker still blocks).
//   advisory: none. Every selector gate is hard or unknown-tolerant, so
//     advisoryNotes is always [] until an advisory gate exists upstream.
// quotaVerdict semantics are unchanged: estimates never authorize quota,
// and a stale remaining>0 verdict stays unknown (missing evidence), while
// explicit exhaustion fails closed.
const UNKNOWN_TOLERANT_GATES = new Set(["runtime-listing", "quota-policy", "quota-evidence", "runtime-health"]);
const isHardPassing = (candidate) => (candidate?.gates ?? []).every((g) => g.status === "pass" || (g.status === "unknown" && UNKNOWN_TOLERANT_GATES.has(g.gate)));
const hardBlockingGate = (candidate) => (candidate?.gates ?? []).find((g) => g.status === "fail" || (g.status === "unknown" && !UNKNOWN_TOLERANT_GATES.has(g.gate))) ?? null;
const priceOf = (value) => {
  const match = /^\$?([0-9]+(?:\.[0-9]+)?)\s*\/\s*\$?([0-9]+(?:\.[0-9]+)?)/.exec(String(value ?? ""));
  return match ? { input: Number(match[1]), output: Number(match[2]) } : null;
};
const supportsEffort = (row, effort, capabilitiesByRoute) => {
  if (effort == null) return true;
  const thinking = row?.supportedEfforts ?? row?.thinkingLevels ?? row?.thinking ?? capabilitiesByRoute?.[row?.route]?.thinking;
  if (thinking === false || thinking == null) return false;
  if (thinking === true) return true;
  return Array.isArray(thinking) && thinking.includes(effort);
};
const billingCompatible = (actualRow, candidateRow) => {
  const actualPrice = priceOf(actualRow?.price);
  const candidatePrice = priceOf(candidateRow?.price);
  const actualIncluded = actualPrice?.input === 0 && actualPrice?.output === 0
    || /^(free|included|subscription)$/i.test(String(actualRow?.plan ?? ""));
  if (!actualIncluded) return true;
  const actualPool = actualRow?.billingPool ?? actualRow?.billing_pool ?? null;
  const candidatePool = candidateRow?.billingPool ?? candidateRow?.billing_pool ?? null;
  if (candidatePrice == null) return false;
  if (actualPool != null && candidatePool != null && String(actualPool) === String(candidatePool)) return true;
  return candidatePrice.input === 0 && candidatePrice.output === 0;
};
const proposalCode = (candidate, operationallyEligible) => {
  const gates = candidate?.gates ?? [];
  const quota = gates.find((gate) => gate.gate === "quota-policy" || gate.gate === "quota-evidence");
  // Transport/runtime-health failure is more specific than any simultaneous
  // quota signal and must never be projected as quota exhaustion.
  if (gates.some((gate) => gate.gate === "runtime-health" && gate.status === "fail")) return "PROVIDER_UNAVAILABLE";
  if (quota?.status === "fail" && /quota-exhausted/.test(quota.evidence)) return "QUOTA_EXHAUSTED";
  if (quota?.status === "fail" && /quota-reservation-ceiling/.test(quota.evidence)) return "RESERVATION_REFUSED";
  if (gates.some((gate) => gate.gate === "entitlement" && gate.status === "unknown")) return "ENTITLEMENT_UNKNOWN";
  return operationallyEligible ? "OK" : null;
};
const safeFallback = ({ actualRoute, actualRow, candidates, actualOperationallyEligible, forbiddenRoutes, scoutRoute, role, capabilitiesByRoute }) => {
  const verifierRoles = new Set(["verifier", "reviewer", "security", "qa"]);
  const candidate = candidates.find((entry) => {
    const route = entry.route ?? entry.row?.route ?? null;
    if (!route || forbiddenRoutes.has(route) || (route === actualRoute && !actualOperationallyEligible)) return false;
    if (verifierRoles.has(role) && scoutRoute && route === scoutRoute) return false;
    // Missing billing fields remain unknown; eligible rows are still usable,
    // but this fallback does not invent paid/free compatibility evidence.
    return billingCompatible(actualRow, entry.row);
  });
  const proposedRoute = candidate?.route ?? null;
  const proposedEffort = candidate && supportsEffort(candidate.row, actualRow?.effort ?? null, capabilitiesByRoute) ? (actualRow?.effort ?? null) : null;
  return {
    actualRoute,
    proposedRoute,
    proposedEffort,
    code: proposedRoute === null ? "NONE_ELIGIBLE" : proposedRoute === actualRoute ? "OK" : "SAFE_FALLBACK",
  };
};

export function buildMatrixViews(rows = [], ctx = {}) {
  const taskClass = ctx.taskClass ?? "Standard";
  const mappedIntent = TASK_CLASS_INTENTS[taskClass];
  if (!mappedIntent) throw new Error(`unknown task class: ${taskClass} (expected one of: ${Object.keys(TASK_CLASS_INTENTS).join(", ")})`);
  if (ctx.intentOverride != null && !INTENTS[ctx.intentOverride]) throw new Error(`unknown intent: ${ctx.intentOverride} (expected one of: ${Object.keys(INTENTS).join(", ")})`);
  const intent = ctx.intentOverride ?? mappedIntent;
  const taskFamily = TASK_FAMILY_BY_INTENT[intent] ?? null;
  const complexity = taskClass;
  const allowances = ctx.allowances ?? null;
  const actual = rows.map((row) => ({
    ...row,
    operatorDecision: row.pin ?? row.selectedByPin ?? null,
    view: "actual",
  }));
  const roles = [...new Set(rows.map((row) => row.role).filter((role) => role != null))];
  const proposal = [];
  const eligible = [];
  for (const role of roles) {
    const actualRoute = rows.find((row) => row.role === role)?.route ?? null;
    let result;
    try {
      result = selectRoute({
        rows,
        role,
        intent,
        requirements: ctx.requirements,
        pins: ctx.pins,
        plans: ctx.plans,
        provenance: ctx.provenance,
        quotaEvidenceByDomain: ctx.quotaEvidenceByDomain ?? {},
        priority: ctx.priority,
        contextWindows: ctx.contextWindows,
        capabilitiesByRoute: ctx.capabilitiesByRoute,
        benchmarks: ctx.benchmarks,
        quotaFreshThisOperation: ctx.quotaFreshThisOperation ?? false,
        runtimeHealthByDomain: ctx.runtimeHealthByDomain,
        runtimeHealthByRoute: ctx.runtimeHealthByRoute,
        quotaByBillingPool: ctx.quotaByBillingPool,
        quotaReservations: ctx.quotaReservations,
        now: ctx.now,
      });
    } catch (error) {
      proposal.push({ role, taskClass, intent, complexity, taskFamily, proposedRoute: null, proposedEffort: null, selectedRoute: null, selectedEffort: null, operationallyEligible: false, quotaStatus: "unknown", code: null, missingEvidence: [], advisoryNotes: [], hardBlockingReason: String(error.message).split("\n", 1)[0], differsFromActual: false, explanation: null, blockingReason: String(error.message).split("\n", 1)[0], safeFallback: { actualRoute, proposedRoute: null, proposedEffort: null, code: "NONE_ELIGIBLE" } });
      continue;
    }
    // Ranked order for the proposal: selector eligible order first (already
    // ranked by the declared priority axes), then the remaining candidates
    // in matrix order. A selector pin keeps precedence as the proposal
    // (operator decision), even when it is not operationally eligible.
    const eligibleRows = new Set((result.eligible ?? []).map((c) => c.row));
    const orderedCandidates = [...(result.eligible ?? []), ...(result.candidates ?? []).filter((c) => !eligibleRows.has(c.row))];
    let proposedCandidate = null;
    if (result.selectedByPin && result.selected) {
      proposedCandidate = orderedCandidates.find((c) => c.row === result.selected) ?? null;
    }
    proposedCandidate ??= orderedCandidates.find(isHardPassing) ?? null;
    const proposedRoute = proposedCandidate?.route ?? null;
    const proposedEffort = proposedCandidate ? (proposedCandidate.row?.effort ?? proposedCandidate.effort ?? null) : null;
    const operationallyEligible = proposedCandidate != null && eligibleRows.has(proposedCandidate.row);
    const actualRow = rows.find((row) => row.role === role && row.route === actualRoute) ?? null;
    const actualOperationallyEligible = (result.eligible ?? []).some((candidate) => (candidate.route ?? candidate.row?.route) === actualRoute);
    const scoutRole = ctx.scoutRole ?? ctx.scout?.role;
    const scoutRoute = ctx.scoutRoute ?? ctx.scout?.route ?? (scoutRole ? rows.find((row) => row.role === scoutRole)?.route : null);
    const fallback = safeFallback({
      actualRoute,
      actualRow,
      candidates: result.eligible ?? [],
      actualOperationallyEligible,
      forbiddenRoutes: new Set(Array.isArray(ctx.forbiddenRoutes) ? ctx.forbiddenRoutes : []),
      scoutRoute,
      role,
      capabilitiesByRoute: ctx.capabilitiesByRoute,
    });
    const quotaGate = proposedCandidate?.gates?.find((g) => g.gate === "quota-policy" || g.gate === "quota-evidence") ?? null;
    const missingEvidence = proposedCandidate ? proposedCandidate.gates.filter((g) => g.status === "unknown").map((g) => g.gate) : [];
    let hardBlockingReason = null;
    if (!proposedCandidate) {
      const blocker = hardBlockingGate(orderedCandidates[0] ?? null);
      hardBlockingReason = blocker ? `${blocker.gate}: ${blocker.status} \u2014 ${blocker.evidence}`
        : (result.candidates?.find((c) => c.primaryReason)?.primaryReason
          ?? result.rejected?.find((c) => c.primaryReason)?.primaryReason
          ?? `no eligible candidate for role ${role} (selector status ${result.status})`);
    }
    const entry = {
      role,
      taskClass,
      intent,
      complexity,
      taskFamily,
      proposedRoute,
      proposedEffort,
      // Compatibility aliases: selected* now mirrors the proposal (RC-02),
      // which equals the selector selection whenever one is eligible.
      selectedRoute: proposedRoute,
      selectedEffort: proposedEffort,
      operationallyEligible,
      quotaStatus: quotaGate?.status ?? "unknown",
      code: proposalCode(proposedCandidate ?? orderedCandidates[0], operationallyEligible),
      missingEvidence,
      advisoryNotes: [],
      hardBlockingReason,
      differsFromActual: proposedRoute != null && proposedRoute !== actualRoute,
      explanation: result.pinNotice ?? (proposedRoute
        ? (operationallyEligible ? `selector status ${result.status} for intent ${intent}` : `informational proposal for intent ${intent}: not operationally eligible (missing evidence: ${missingEvidence.join(", ") || "none"})`)
        : null),
      safeFallback: fallback,
    };
    if (!proposedRoute) entry.blockingReason = hardBlockingReason;
    proposal.push(entry);
    for (const candidate of result.eligible ?? []) {
      const rowRef = candidate.row ?? rows[candidate.index] ?? {};
      const domain = rowRef.domain ?? candidate.billingDomain ?? candidate.domain ?? null;
      const boundary = allowances?.domains?.[domain]?.billingBoundary;
      eligible.push({
        complexity,
        taskFamily,
        role: candidate.role ?? role,
        route: candidate.route ?? rowRef.route ?? null,
        model: candidate.model ?? rowRef.model ?? null,
        effort: rowRef.effort ?? candidate.effort ?? null,
        billingDomain: domain,
        billingBoundary: typeof boundary === "string" ? boundary : null,
        billingPool: rowRef.billingPool ?? rowRef.billing_pool ?? null,
        plan: rowRef.plan ?? null,
        price: rowRef.price ?? null,
        evidenceConfidence: rowRef.evidenceConfidence ?? null,
        provenance: rowRef.provenance ?? "unavailable",
        supportedEfforts: rowRef.supportedEfforts ?? rowRef.thinkingLevels ?? rowRef.thinking ?? null,
        requestedEffort: rowRef.effort ?? null,
        sentEffort: rowRef.sentEffort ?? null,
        verifiedAppliedEffort: rowRef.verifiedAppliedEffort ?? rowRef.appliedEffort ?? null,
        capacity: capacityFor(rowRef, candidate.model ?? rowRef.model ?? String(rowRef.route ?? "").split("/").at(-1), ctx, rows),
      });
    }
  }
  const views = { actual, proposal, eligible, taskClass, intent, complexity, taskFamily };
  if (ctx.viewsContextNote) views.viewsContextNote = ctx.viewsContextNote;
  return views;
}

const viewColumns = {
  actual: [
    { key: "role", header: "Role", max: 20 },
    { key: "route", header: "Route", max: 26 },
    { key: "effort", header: "Effort", max: 6, priority: 1 },
    { key: "domain", header: "Domain", max: 18, priority: 2 },
    { key: "operatorDecision", header: "Operator", max: 20, priority: 3 },
  ],
  proposal: [
    { key: "role", header: "Role", max: 20 },
    { key: "selectedRoute", header: "Selected", max: 26 },
    { key: "selectedEffort", header: "Effort", max: 6, priority: 1 },
    { key: "differsFromActual", header: "Differs", max: 7, priority: 2 },
    { key: "explanation", header: "Explanation", max: 40, priority: 3 },
  ],
  eligible: [
    { key: "role", header: "Role", max: 20 },
    { key: "route", header: "Route", max: 26 },
    { key: "effort", header: "Effort", max: 6, priority: 1 },
    { key: "billingDomain", header: "Domain", max: 18, priority: 2 },
    { key: "billingBoundary", header: "Boundary", max: 30, priority: 3 },
    { key: "capacityCategory", header: "Capacity", max: 18, priority: 4 },
  ],
};

function renderViews(views, width = terminalWidth()) {
  const cleanValue = (value) => clean(value?.category ?? value);
  const section = (title, columns, data, map) => [
    ...wrapWords(title, width),
    ...fitTable(columns, data.map((item) => columns.map((column) => cleanValue(map(item)[column.key]))), width),
  ].join("\n");
  return [
    section(`Actual (task class: ${views.taskClass}, intent: ${views.intent})`, viewColumns.actual, views.actual, (row) => row),
    section("Proposal", viewColumns.proposal, views.proposal, (entry) => ({ ...entry, selectedRoute: entry.selectedRoute ?? entry.blockingReason, differsFromActual: entry.differsFromActual ? "yes" : "no" })),
    section("Eligible", viewColumns.eligible, views.eligible, (entry) => ({ ...entry, capacityCategory: entry.capacity })),
  ].join("\n");
}

// Latest observed-usage aggregate for CLI capacity annotation: newest filename
// only. Any shape mismatch yields {} (all candidates NOT_ESTIMABLE) plus a note.
// B2 seam: loadObservedByModel() keeps the CLI default (newest file in
// references/observed-usage); passing a models array builds the map directly
// from that data, and passing a string reads that directory instead.
const canonicalJson = (value) => Array.isArray(value)
  ? `[${value.map(canonicalJson).join(",")}]`
  : value && typeof value === "object"
    ? `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`
    : JSON.stringify(value) ?? "null";

export function loadObservedByModel(modelsOrDir) {
  const build = (models) => {
    if (!Array.isArray(models)) throw new Error("models array missing");
    const observedByModel = {};
    // B2: ambiguity is sticky and order-independent. Once a bare model is
    // ambiguous it is never reinserted; a qualified key repeated with a
    // different payload is deleted and stays absent, while an identical
    // qualified repeat is idempotent (first kept).
    const ambiguousBare = new Set();
    const ambiguousQualified = new Set();
    for (const model of models) {
      if (!model || typeof model.model !== "string" || typeof model.events !== "number") throw new Error("model aggregate shape mismatch");
      const observed = { events: model.events, sessions: model.sessions, inputTokens: model.inputTokens, cachedReadTokens: model.cacheReadTokens ?? model.cachedReadTokens, outputTokens: model.outputTokens, costUsd: model.costUsd };
      const qualifiedKey = model.route ?? (model.domain ? `${model.domain}/${model.model}` : null);
      if (qualifiedKey) {
        if (ambiguousQualified.has(qualifiedKey)) continue;
        if (!Object.hasOwn(observedByModel, qualifiedKey)) observedByModel[qualifiedKey] = observed;
        else if (canonicalJson(observedByModel[qualifiedKey]) !== canonicalJson(observed)) {
          delete observedByModel[qualifiedKey];
          ambiguousQualified.add(qualifiedKey);
        }
      } else if (!ambiguousBare.has(model.model)) {
        if (!Object.hasOwn(observedByModel, model.model)) observedByModel[model.model] = observed;
        else { delete observedByModel[model.model]; ambiguousBare.add(model.model); }
      }
    }
    return { observedByModel };
  };
  if (Array.isArray(modelsOrDir)) {
    try { return build(modelsOrDir); }
    catch (error) { return { observedByModel: {}, note: `observed-usage aggregate skipped: ${String(error.message).split("\n", 1)[0]}; capacity NOT_ESTIMABLE` }; }
  }
  const dir = typeof modelsOrDir === "string" ? modelsOrDir : join(root, "../references/observed-usage");
  let files;
  try { files = readdirSync(dir).filter((name) => name.endsWith(".json")).sort().reverse(); }
  catch { return { observedByModel: {}, note: "observed-usage aggregate skipped: directory unreadable; capacity NOT_ESTIMABLE" }; }
  if (!files.length) return { observedByModel: {}, note: "observed-usage aggregate skipped: no aggregate file found; capacity NOT_ESTIMABLE" };
  try {
    const data = JSON.parse(readFileSync(join(dir, files[0]), "utf8"));
    return build(data.models);
  } catch (error) {
    return { observedByModel: {}, note: `observed-usage aggregate skipped: ${String(error.message).split("\n", 1)[0]}; capacity NOT_ESTIMABLE` };
  }
}

const columns = [
  { key: "role", header: "Role", max: 20 },
  { key: "route", header: "Route", max: 26 },
  { key: "effort", header: "Effort", max: 6, priority: 1 },
  { key: "plan", header: "Plan", max: 8, priority: 2 },
  { key: "window5h", header: "5h", max: 10, priority: 5 },
  { key: "tb4", header: "TB4", max: 5, priority: 3 },
  { key: "floor", header: "Floor", max: 9, priority: 4 },
  { key: "domain", header: "Domain", max: 18, priority: 6 },
  { key: "price", header: "$/1M", max: 12, priority: 7 },
  { key: "tps", header: "t/s", max: 6, priority: 9 },
  { key: "ttft", header: "TTFT (s)", max: 9, priority: 10 },
  { key: "coding", header: "Coding", max: 7, priority: 11 },
  { key: "flags", header: "Flags", max: 24, priority: 12 },
  { key: "week", header: "Week", max: 8, priority: 13 },
  { key: "month", header: "Month", max: 8, priority: 14 },
];
const clean = (value) => String(value ?? "—").replace(/\|/g, "/");

export function renderMatrix(rows, { allowances = allowanceData, observations = observationData, width = terminalWidth() } = {}) {
  const header = wrapWords(`Allowance evidence: ${allowances.capturedAt ?? "UNKNOWN"}; speed evidence: ${observations.capturedAt ?? "UNKNOWN"}`, width).join("\n");
  const table = fitTable(columns, rows.map((row) => columns.map((column) => clean(row[column.key]))), width);
  return `${header}\n${table.join("\n")}`;
}

function parseArgs(argv) {
  const options = { json: argv.includes("--json"), table: argv.includes("--table"), aliases: argv.includes("--aliases"), views: argv.includes("--views"), taskClass: "Standard", role: null, width: terminalWidth(argv) };
  const roleIndex = argv.indexOf("--role");
  if (roleIndex >= 0) options.role = argv[roleIndex + 1] ?? "";
  const taskClassIndex = argv.indexOf("--task-class");
  if (taskClassIndex >= 0) options.taskClass = argv[taskClassIndex + 1] ?? "";
  const intentIndex = argv.indexOf("--intent");
  if (intentIndex >= 0) options.intentOverride = argv[intentIndex + 1] ?? "";
  return options;
}

if (isEntrypoint(import.meta.url)) {
  try {
    const safePiDir = process.env.PI_CODING_AGENT_DIR ?? piDir;
    const inventorySnapshot = await getInventorySnapshot({ piDir: safePiDir });
    const { inventory } = inventorySnapshot;
    // inventory.mjs prints provider names and model metadata only; it never emits tokens, so the
    // live Pi directory stays usable and the plan/metadata facts stay real.
    const plans = Object.fromEntries(Object.keys(allowanceData.domains).map((domain) => [domain, "unknown"]));
    plans["openai-codex"] = detectOpenAIPlan(safePiDir);
    const options = parseArgs(process.argv.slice(2));
    let rows = buildMatrixRows({ inventory, plans, includeAliases: options.aliases });
    if (options.role) rows = rows.filter((row) => row.role === options.role || row.role === `alias:${options.role}`);
    let views;
    if (options.views) {
      const { observedByModel, note } = loadObservedByModel();
      // RC-01: derive provenance/context/quota from the SAME snapshot the
      // rows were built from (single acquisition), merged UNDER the
      // explicit CLI ctx (allowances/plans/observed unchanged).
      const viewsContext = await buildViewsContext({ getSnapshot: async () => inventorySnapshot, rows });
      views = buildMatrixViews(viewsContext.rows ?? rows, { ...viewsContext, taskClass: options.taskClass, ...(options.intentOverride ? { intentOverride: options.intentOverride } : {}), allowances: allowanceData, plans, observedByModel });
      if (note) views.capacityNote = note;
    }
    if (options.json) process.stdout.write(`${JSON.stringify({ evidence: `Allowance evidence: ${allowanceData.capturedAt ?? "UNKNOWN"}; speed evidence: ${observationData.capturedAt ?? "UNKNOWN"}`, capturedAt: allowanceData.capturedAt, speedCapturedAt: observationData.capturedAt, rows, ...(views ? { views } : {}) }, null, 2)}\n`);
    else if (views) process.stdout.write(`${renderViews(views, options.width)}\n`);
    else process.stdout.write(`${renderMatrix(rows, { width: options.width })}\n`);
  } catch (error) {
    console.error(`matrix: ${String(error.message).split("\n", 1)[0]}`);
    process.exitCode = /unknown task class|unknown intent/.test(String(error.message)) ? 2 : 1;
  }
}
