#!/usr/bin/env node
import { readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { detectOpenAIPlan } from "./plan-status.mjs";
import { getInventorySnapshot } from "./lib/inventory-snapshot.mjs";
import { allowanceFor, attributeDomain, checkOutputFloor, parseTokenCount } from "./quota.mjs";
import { selectRoute } from "./lib/selector.mjs";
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

function observationFor(model, effort, observations) {
  const entry = observations?.models?.[model];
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
  return assignments.map((role) => {
    const route = role.model ?? "—";
    const { domain } = attributeDomain(route);
    const separator = route.lastIndexOf("/");
    let model = separator < 0 ? route : route.slice(separator + 1);
    if (route.startsWith("cliproxyapi/")) model = model.split("/").at(-1);
    const plan = plans[domain] ?? "unknown";
    const allowance = allowanceFor(domain, model, allowances, plan);
    const windows = allowance.windows ?? [];
    const floor = checkOutputFloor(role.role, role.maxOut);
    const observation = observationFor(model, role.effort, observations);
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
      lifecycle: observations?.models?.[model]?.lifecycle ?? null,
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

const NOT_ESTIMABLE_CAPACITY = Object.freeze({
  category: "NOT_ESTIMABLE",
  reason: "no attributable telemetry for this route in matrix context",
});
const CAPACITY_UNITS_USD100 = "requests per USD 100 exclusive-model equivalent (estimate, never authorizes quota)";

function capacityFor(row, model, ctx) {
  const observedRaw = ctx.observedByModel?.[model] ?? ctx.observedByModel?.[row?.route];
  if (!observedRaw || typeof observedRaw !== "object") return { ...NOT_ESTIMABLE_CAPACITY };
  // Price entry: plan-allowances shape via the capacity owner helpers, a
  // direct model->entry map, or ctx.pricesByModel (capacity price shape).
  let prices = ctx.pricesByModel?.[model] ?? null;
  if (!prices) {
    const found = findAllowanceEntry(ctx.allowances, model);
    const entry = found?.entry ?? ctx.allowances?.[model] ?? null;
    if (entry) prices = pricesFromAllowanceEntry(entry);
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
// proposal = the existing selector's pick per role for the task-class intent;
// eligible = the selector's gate-passing candidates annotated with passthrough
// evidence only (fields a row does not carry stay null / 'unavailable').
export function buildMatrixViews(rows = [], ctx = {}) {
  const taskClass = ctx.taskClass ?? "Standard";
  const intent = TASK_CLASS_INTENTS[taskClass];
  if (!intent) throw new Error(`unknown task class: ${taskClass} (expected one of: ${Object.keys(TASK_CLASS_INTENTS).join(", ")})`);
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
      proposal.push({ role, taskClass, intent, selectedRoute: null, selectedEffort: null, differsFromActual: false, explanation: null, blockingReason: String(error.message).split("\n", 1)[0] });
      continue;
    }
    const selectedRoute = result.selected?.route ?? null;
    const entry = {
      role,
      taskClass,
      intent,
      selectedRoute,
      selectedEffort: result.selected?.effort ?? null,
      differsFromActual: selectedRoute != null && selectedRoute !== actualRoute,
      explanation: result.pinNotice ?? (selectedRoute ? `selector status ${result.status} for intent ${intent}` : null),
    };
    if (!selectedRoute) {
      entry.blockingReason = result.candidates?.find((c) => c.primaryReason)?.primaryReason
        ?? result.rejected?.find((c) => c.primaryReason)?.primaryReason
        ?? `no eligible candidate for role ${role} (selector status ${result.status})`;
    }
    proposal.push(entry);
    for (const candidate of result.eligible ?? []) {
      const rowRef = candidate.row ?? rows[candidate.index] ?? {};
      const domain = rowRef.domain ?? candidate.billingDomain ?? candidate.domain ?? null;
      const boundary = allowances?.domains?.[domain]?.billingBoundary;
      eligible.push({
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
        capacity: capacityFor(rowRef, candidate.model ?? rowRef.model ?? String(rowRef.route ?? "").split("/").at(-1), ctx),
      });
    }
  }
  return { actual, proposal, eligible, taskClass, intent };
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
function loadObservedByModel() {
  const dir = join(root, "../references/observed-usage");
  let files;
  try { files = readdirSync(dir).filter((name) => name.endsWith(".json")).sort().reverse(); }
  catch { return { observedByModel: {}, note: "observed-usage aggregate skipped: directory unreadable; capacity NOT_ESTIMABLE" }; }
  if (!files.length) return { observedByModel: {}, note: "observed-usage aggregate skipped: no aggregate file found; capacity NOT_ESTIMABLE" };
  try {
    const data = JSON.parse(readFileSync(join(dir, files[0]), "utf8"));
    if (!Array.isArray(data.models)) throw new Error("models array missing");
    const observedByModel = {};
    for (const model of data.models) {
      if (!model || typeof model.model !== "string" || typeof model.events !== "number") throw new Error("model aggregate shape mismatch");
      observedByModel[model.model] = { events: model.events, sessions: model.sessions, inputTokens: model.inputTokens, cachedReadTokens: model.cacheReadTokens ?? model.cachedReadTokens, outputTokens: model.outputTokens, costUsd: model.costUsd };
    }
    return { observedByModel };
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
  return options;
}

if (isEntrypoint(import.meta.url)) {
  try {
    const safePiDir = process.env.PI_CODING_AGENT_DIR ?? piDir;
    const { inventory } = await getInventorySnapshot({ piDir: safePiDir });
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
      views = buildMatrixViews(rows, { taskClass: options.taskClass, allowances: allowanceData, plans, observedByModel });
      if (note) views.capacityNote = note;
    }
    if (options.json) process.stdout.write(`${JSON.stringify({ evidence: `Allowance evidence: ${allowanceData.capturedAt ?? "UNKNOWN"}; speed evidence: ${observationData.capturedAt ?? "UNKNOWN"}`, capturedAt: allowanceData.capturedAt, speedCapturedAt: observationData.capturedAt, rows, ...(views ? { views } : {}) }, null, 2)}\n`);
    else if (views) process.stdout.write(`${renderViews(views, options.width)}\n`);
    else process.stdout.write(`${renderMatrix(rows, { width: options.width })}\n`);
  } catch (error) {
    console.error(`matrix: ${String(error.message).split("\n", 1)[0]}`);
    process.exitCode = /unknown task class/.test(String(error.message)) ? 2 : 1;
  }
}
