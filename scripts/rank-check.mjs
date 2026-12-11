#!/usr/bin/env node
// Report-only check of the recommendation pipeline. Local inputs only: no network,
// no clock, no randomness. It always exits 0.
//
// Inputs:
//   references/benchmarks/2026-11-21/summary.json    probe rows, level 4, route and effort pinned
//   node scripts/inventory.mjs --json                live route list and current role assignments
//   references/threshold-policy.json                 role floors
//   newest references/gateway-sync/<date>/catalog.json  route catalog and published prices
//   references/plan-allowances.json                  capacity allowances and peak prices
//   references/model-observations.json               official benchmark rows, level 2
//   references/sent-effort-observations.json         gateway debug log: post-clamp sent effort per model
//
// The probe rows are the evidence universe: one row per route x effort case with
// per-task PASS/FAIL. The catalog of the same date supplies the declared effort
// ladders; a live route's runtime context and max output win over the catalog.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadThresholdPolicy, roleRequirement } from "./threshold-policy.mjs";
import { CONFIDENCE, CONFIDENCE_RANK, countSentRows, deliveryConfidence, deliveryWhy, perRequestSentRowsFor, sentRowsFor, verifiedRows } from "./lib/delivery.mjs";

// A reporting check, not a gate: even an unreadable input exits 0 after printing.
process.on("uncaughtException", (error) => {
  console.log(`rank-check error: ${error instanceof Error ? error.message : String(error)}`);
});

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const LADDER = ["off", "minimal", "low", "medium", "high", "xhigh", "max"];
const idx = (level) => LADDER.indexOf(level);
const json = (path) => JSON.parse(readFileSync(join(ROOT, path), "utf8"));

// The newest dated gateway snapshot. One resolver, so a refresh only adds a
// directory and every consumer of the catalog moves with it.
function newestGatewaySnapshot() {
  const base = join(ROOT, "references/gateway-sync");
  return readdirSync(base).filter((name) => /^\d{4}-\d{2}-\d{2}$/.test(name)).sort().at(-1);
}
const GATEWAY_SNAPSHOT = newestGatewaySnapshot();

// Newest dated OpenCode Go snapshot, same resolver pattern. Its routes join
// the universe set only (never the candidate catalog), so snapshot adoption
// alone cannot change assignments.
function newestOpencodeGoSnapshot() {
  const base = join(ROOT, "references/opencode-go-sync");
  if (!existsSync(base)) return null;
  return readdirSync(base).filter((name) => /^\d{4}-\d{2}-\d{2}$/.test(name)).sort().at(-1) ?? null;
}
const OPENCODE_GO_SNAPSHOT = newestOpencodeGoSnapshot();
const opencodeGoRoutes = OPENCODE_GO_SNAPSHOT
  ? new Set(JSON.parse(readFileSync(join(ROOT, "references/opencode-go-sync", OPENCODE_GO_SNAPSHOT, "catalog.json"), "utf8")).rows.map((row) => row.route))
  : new Set();

// Task class of each policy role, from matching-types.md: the probe task that is
// decisive for the closest rubric type.
const ROLE_TASK = {
  scout: "summary",
  developer: "code",
  "tests-expert": "review",
  reviewer: "review",
  oracle: "review",
  researcher: "summary",
  architect: "review",
  security: "review",
  debugger: "code",
  verifier: "review",
  "market-researcher": "summary",
  "marketing-strategist": "summary",
  sre: "code",
  release: "code",
  summarizer: "summary",
};

// Upper bound of the token estimate from the token-estimation note: static 26K
// plus twice the growth of a bounded implementation, and 24K output.
const EST_IN_HIGH = 242000;
const EST_OUT_HIGH = 24000;

const policy = loadThresholdPolicy(join(ROOT, "references/threshold-policy.json"));
const summary = json("references/benchmarks/2026-11-21/summary.json");
const allowances = json("references/plan-allowances.json");
const observations = json("references/model-observations.json");
const sentObservations = json("references/sent-effort-observations.json");
const gateway = JSON.parse(readFileSync(join(ROOT, "references/gateway-sync", GATEWAY_SNAPSHOT, "catalog.json"), "utf8")).rows;
const inventory = JSON.parse(execFileSync(process.execPath, [join(ROOT, "scripts/inventory.mjs"), "--json"], { encoding: "utf8" }));
const live = new Set(inventory.availableModels);
const liveMeta = inventory.modelsMetadata;

// Display counts from pi --list-models, decimal suffixes.
function parseCount(value) {
  const match = /^([0-9]+(?:\.[0-9]+)?)([KM])?$/.exec(String(value ?? ""));
  if (!match) return null;
  const n = Number(match[1]);
  return Math.round(match[2] === "M" ? n * 1e6 : match[2] === "K" ? n * 1e3 : n);
}

// Catalog of the probe date. A live route's runtime shape wins over the catalog
// shape (#89); an unobserved value stays unknown, it is never filled in.
const catalog = new Map();
for (const row of gateway) {
  catalog.set(row.route, {
    route: row.route,
    ctx: row.context,
    maxOut: row.maxOutput,
    maxOutSource: row.maxOutputSource ?? null,
    levels: [...new Set(row.effort ?? [])],
    prices: row.prices ?? [],
    preferredPrice: row.preferredPriceProvider,
    thinking: null,
  });
}
for (const [route, entry] of catalog) {
  if (!live.has(route)) continue;
  const meta = liveMeta[route];
  entry.thinking = meta?.thinking ?? null;
  const ctx = parseCount(meta?.context);
  const maxOut = parseCount(meta?.maxOut);
  if (ctx != null) entry.ctx = ctx;
  if (maxOut != null) {
    entry.maxOut = maxOut;
    entry.maxOutSource = "live";
  }
}

function publishedPrice(route) {
  const entry = catalog.get(route);
  const priced = entry.prices.filter((row) => row.cost);
  const chosen = priced.find((row) => row.provider === entry.preferredPrice) ?? priced[0];
  return chosen ? { input: chosen.cost.input, output: chosen.cost.output, provider: chosen.provider } : null;
}

function billingOf(route) {
  const id = route.replace(/^cliproxyapi\//, "");
  const model = id.replace(/^go\//, "");
  if (id.startsWith("go/") || model.startsWith("deepseek-") || /^(beam-free|hy4-flash|iceman-contributor-free|longcat-2.5-free)$/.test(model)) {
    return { domain: "opencode-go", model };
  }
  if (/^(gpt-|codex-auto-review)/.test(model)) return { domain: "openai-codex", model };
  if (model.startsWith("gemini-")) return { domain: "google-antigravity", model };
  if (model.startsWith("claude-")) return { domain: "anthropic", model };
  return { domain: "UNKNOWN", model };
}

function capacityFor(route) {
  const { domain, model } = billingOf(route);
  const record = allowances.domains?.[domain]?.models?.[model];
  const monthlyUsd = record?.monthlyUsd;
  const allowancePrice = record?.peakPrice ?? record?.price;
  const gatewayPrice = publishedPrice(route);
  const price = allowancePrice ?? gatewayPrice;
  const priceBasis = allowancePrice ? (record.peakPrice ? "peak" : "catalog") : gatewayPrice ? `gateway ${gatewayPrice.provider}` : "none";
  const costHigh = price ? EST_IN_HIGH * price.input + EST_OUT_HIGH * price.output : null;
  if (typeof monthlyUsd !== "number") {
    return { state: "unknown", why: record ? "no published monthly allowance" : "no allowance record", costHigh, priceBasis, domain, model };
  }
  const window = Math.round(monthlyUsd * 1e6 * (allowances.domains[domain].windows?.["5h"] ?? 0.2));
  const hardStop = Math.floor((window * 80) / 100);
  const warnAt = Math.floor((window * 50) / 100);
  const state = costHigh == null ? "unknown" : costHigh > hardStop ? "block" : costHigh > warnAt ? "warn" : "pass";
  return { state, costHigh, window, hardStop, priceBasis, domain, model };
}

function taskOf(roleName) {
  return ROLE_TASK[roleName] ?? null;
}

// Level 4: primary, reproducible artifact with commands, observed result and date.
// Level 3 needs model, effort, harness and benchmark version identified. The
// official rows identify no route and no single pinned effort, so they are level 2.
const officialRows = Object.entries(observations.models ?? {}).map(([model, row]) => {
  const efforts = Object.keys(row.intelligenceByEffort ?? {});
  return {
    id: `model-observations.json:models.${model}`,
    route: null,
    effort: efforts.length === 1 ? efforts[0] : null,
    level: 2,
    levelWhy: [...(efforts.length === 1 ? [] : ["effort unknown"]), "route missing", "harness missing", "benchmark version missing"],
  };
});

function evidenceFor(candidate, roleName) {
  const task = taskOf(roleName);
  const out = [];
  const inScope = [];
  const missing = [];
  for (const row of summary.filter((item) => item.route === candidate.route)) {
    const id = `bench-2026-11-21:${row.route}:${row.effort}`;
    if (row.effort !== candidate.effort) {
      out.push({ id, code: "pinned_mismatch", detail: `effort ${row.effort}` });
      continue;
    }
    if (!task) {
      out.push({ id, code: "task_mismatch", detail: "role has no task class" });
      continue;
    }
    const result = row.tasks?.[task];
    if (result !== "PASS" && result !== "FAIL") {
      out.push({ id, code: "task_mismatch", detail: `no ${task} task` });
      continue;
    }
    inScope.push({
      id, level: 4, task, result, passes: row.passes, latency: row.median_sec,
      pinnedMissing: ["harnessVersion", "modelVersion", "benchmarkVersion"],
    });
  }
  for (const row of officialRows) {
    if (row.route !== candidate.route) out.push({ id: row.id, code: "route_mismatch", detail: `level ${row.level}: no route, model id only` });
    else if (row.effort !== candidate.effort) out.push({ id: row.id, code: "pinned_mismatch", detail: `level ${row.level}: effort ${row.effort ?? "unknown"}` });
    else if (row.level < 3) out.push({ id: row.id, code: "below_threshold", detail: `level ${row.level}: ${row.levelWhy.join(", ")}` });
  }
  const capability = inScope.filter((row) => row.task === task);
  // The probe records the requested effort, never the delivered one. Delivery
  // rows: aggregated gateway-log sent values (evidence only) plus per-request
  // Keeper sent values, which satisfy the floor at the assigned effort under
  // decision A (2026-12-11), still labeled `sent`, never verified.
  const delivery = [...sentRowsFor(candidate.route, sentObservations), ...perRequestSentRowsFor(candidate.route, sentObservations)];
  const level = inScope.reduce((max, row) => Math.max(max, row.level), 0);
  const reasoning = policy.roles?.[roleName]?.needsReasoning === true;
  const confidence = deliveryConfidence({ needsReasoning: reasoning, delivery, levels: candidate.levels ?? [], effort: candidate.effort });
  const sufficient = capability.length > 0 && confidence.satisfiesFloor;
  if (capability.length === 0) missing.push({ route: candidate.route, task, effort: candidate.effort, minConfidence: 3, facet: "capability" });
  if (reasoning && !confidence.satisfiesFloor) missing.push({ route: candidate.route, task, effort: candidate.effort, minConfidence: 3, facet: "delivery" });
  const success = capability.length ? Math.round((capability.filter((row) => row.result === "PASS").length * 10000) / capability.length) : null;
  const latency = capability.length ? capability.reduce((sum, row) => sum + (row.latency ?? 0), 0) / capability.length : null;
  return { inScope, capability, delivery, deliveryConfidence: confidence.confidence, level, sufficient, missing, out, success, latency };
}

function compareKey(a, b) {
  const higher = (x, y) => (x == null ? (y == null ? 0 : 1) : y == null ? -1 : y - x);
  const lower = (x, y) => (x == null ? (y == null ? 0 : 1) : y == null ? -1 : x - y);
  return higher(a.level, b.level)
    || higher(CONFIDENCE_RANK[a.evidence?.deliveryConfidence ?? CONFIDENCE.NONE], CONFIDENCE_RANK[b.evidence?.deliveryConfidence ?? CONFIDENCE.NONE])
    || higher(a.success, b.success)
    || lower(a.costPerSuccess, b.costPerSuccess)
    || lower(a.capacity.costHigh, b.capacity.costHigh)
    || higher(a.ctx, b.ctx)
    || higher(a.maxOut, b.maxOut)
    || (a.route < b.route ? -1 : a.route > b.route ? 1 : 0);
}

function claim(a, b) {
  const shared = a.success != null && b.success != null && a.capacity.costHigh != null && b.capacity.costHigh != null && a.latency != null && b.latency != null;
  if (!shared) return "policy";
  const better = a.success >= b.success && a.capacity.costHigh <= b.capacity.costHigh && a.latency <= b.latency
    && (a.success > b.success || a.capacity.costHigh < b.capacity.costHigh || a.latency < b.latency);
  if (better) return "dominant";
  const different = a.success !== b.success || a.capacity.costHigh !== b.capacity.costHigh || a.latency !== b.latency;
  return different ? "trade-off" : "indistinguishable";
}

function evaluate(roleName) {
  const role = roleRequirement(policy, roleName);
  if (!policy.roles?.[roleName]) {
    return { role, task: taskOf(roleName), current: null, currentEvaluable: false, verdict: "unroutable", reason: "role has no floors", counts: { eligibility: 0, shape: 0, capacity: 0, evidence: 0, ranked: 0 }, ordered: [], excluded: [], total: catalog.size, deliverySent: 0, deliveryVerified: 0 };
  }
  const task = taskOf(roleName);
  const current = inventory.roles.find((row) => row.role === roleName) ?? null;
  const currentCatalog = current ? catalog.get(current.model) : null;
  const currentEvaluable = Boolean(currentCatalog && currentCatalog.levels.length > 0);
  const candidates = [];
  for (const route of [...catalog.keys()].sort()) {
    const entry = catalog.get(route);
    const why = [];
    if (!(entry.ctx >= role.context)) why.push({ code: "min_context", observed: entry.ctx, required: role.context });
    if (entry.maxOut == null) why.push({ code: "min_output", observed: null, required: role.output });
    else if (entry.maxOut < role.output) why.push({ code: "min_output", observed: entry.maxOut, required: role.output });
    for (const level of entry.levels.filter((item) => !LADDER.includes(item)).sort()) why.push({ code: "effort_level_unrecognized", observed: level });
    const levels = entry.levels.filter((item) => LADDER.includes(item)).sort((a, b) => idx(a) - idx(b));
    let effort = null;
    if (role.effort) {
      effort = levels.find((level) => idx(level) >= idx(role.effort)) ?? null;
      if (!effort) why.push({ code: "min_effort", observed: levels, required: role.effort });
    } else effort = levels[0] ?? null;
    if (role.needsReasoning && entry.thinking !== true) why.push({ code: "needs_reasoning_unsupported", observed: entry.thinking, required: true });
    candidates.push({ route, effort, ctx: entry.ctx, maxOut: entry.maxOut, maxOutSource: entry.maxOutSource, levels, capacity: { state: "unknown", costHigh: null }, stage: why.length ? "eligibility" : null, why });
  }
  const counts = { eligibility: candidates.filter((c) => c.stage === "eligibility").length, shape: 0, capacity: 0, evidence: 0, ranked: 0 };
  for (const c of candidates) {
    if (c.stage) continue;
    if (!live.has(c.route)) c.why.push({ code: "not_pi_listed", observed: c.route });
    if (c.maxOut != null && c.maxOut >= c.ctx) c.why.push({ code: "maxout_equals_context", observed: { ctx: c.ctx, maxOut: c.maxOut } });
    if (c.levels.length === 0) c.why.push({ code: "effort_levels_unknown", observed: [] });
    if (c.why.length) { c.stage = "shape"; counts.shape++; }
  }
  for (const c of candidates) {
    if (c.stage) continue;
    c.capacity = capacityFor(c.route);
    if (c.capacity.state === "block") {
      c.why.push({ code: "capacity_exceeded", observed: c.capacity.costHigh, required: c.capacity.hardStop });
      c.stage = "capacity";
      counts.capacity++;
    }
  }
  for (const c of candidates) {
    if (c.stage) continue;
    const evidence = evidenceFor(c, roleName);
    Object.assign(c, {
      evidence, level: evidence.level, success: evidence.success, latency: evidence.latency,
      costPerSuccess: evidence.success > 0 && c.capacity.costHigh != null ? Math.floor((c.capacity.costHigh * 10000) / evidence.success) : null,
    });
    if (!evidence.sufficient) {
      if (evidence.capability.length === 0) c.why.push({ code: "evidence_insufficient", observed: 0, required: 1 });
      const why = deliveryWhy({ needsReasoning: role.needsReasoning, delivery: evidence.delivery, effort: c.effort });
      if (why) c.why.push(why);
      c.stage = "evidence";
      counts.evidence++;
    }
  }
  const ordered = candidates.filter((c) => !c.stage).sort(compareKey);
  counts.ranked = ordered.length;
  for (let i = 0; i + 1 < ordered.length; i++) ordered[i].claim = claim(ordered[i], ordered[i + 1]);
  if (ordered.length) ordered[ordered.length - 1].claim = "policy";
  const verified = candidates.length - counts.eligibility - counts.shape;
  const verdict = ordered.length ? "assigned"
    : counts.eligibility + counts.shape === candidates.length ? "unroutable"
    : counts.capacity === verified ? "capacity-blocked"
    : "insufficient-evidence";
  const reached = [...ordered, ...candidates.filter((c) => c.stage)];
  const deliverySent = reached.reduce((n, c) => n + countSentRows(c.evidence?.delivery ?? []), 0);
  const deliveryVerified = reached.reduce((n, c) => n + verifiedRows(c.evidence?.delivery ?? []).length, 0);
  return { role, task, current, currentEvaluable, counts, ordered, excluded: candidates.filter((c) => c.stage), verdict, total: candidates.length, deliverySent, deliveryVerified };
}

function render(name, result) {
  const { role } = result;
  const lines = [];
  lines.push(`== ${name}  task=${result.task ?? "none"}  floors=${role.context}/${role.output}/${role.effort ?? "none"}  reasoning=${role.needsReasoning ? "yes" : "no"}`);
  lines.push(`current  ${result.current ? `${result.current.model ?? "UNKNOWN"}:${result.current.effort ?? "unknown"}  evaluable=${result.currentEvaluable ? "yes" : "no (effort_levels_unknown)"}` : "no assignment"}`);
  lines.push(`eligibility  ${result.counts.eligibility} excluded, ${result.total - result.counts.eligibility} eligible`);
  lines.push(`shape        ${result.counts.shape} excluded, ${result.total - result.counts.eligibility - result.counts.shape} verified`);
  lines.push(`capacity     ${result.counts.capacity} blocked`);
  lines.push(`evidence     ${result.counts.evidence} insufficient, ${result.counts.ranked} sufficient`);
  lines.push(`delivery     ${result.deliverySent} sent, ${result.deliveryVerified} verified`);
  lines.push(`ordering     ${result.counts.ranked} ranked`);
  for (const [i, c] of result.ordered.entries()) {
    lines.push(`  #${i + 1} ${c.route}:${c.effort}  level=${c.level} success=${c.success ?? "null"} cps=${c.costPerSuccess ?? "null"} cost=${c.capacity.costHigh ?? "null"} capacity=${c.capacity.state} ctx=${c.ctx} maxOut=${c.maxOut ?? "null"}${c.maxOutSource === "vendor-claim" ? " (vendor claim)" : ""} delivery=${c.evidence?.deliveryConfidence ?? "none"} claim=${c.claim}`);
    lines.push(`     evidence ${c.evidence.inScope.map((row) => row.id).join(", ") || "none"}; pinned missing ${[...new Set(c.evidence.inScope.flatMap((row) => row.pinnedMissing))].join(", ") || "none"}`);
  }
  if (result.ordered.length) {
    const c = result.ordered[0];
    lines.push(`explanation  ${c.route}:${c.effort} for ${name}. Floors met (${c.ctx}/${c.maxOut}/${role.effort}), capacity ${c.capacity.state}, evidence ${c.level} (${c.evidence.inScope.map((row) => row.id).join(", ")}). Requested ${role.effort}, assigned ${c.effort} (next declared level up from [${c.levels.join(", ")}]).${c.evidence.deliveryConfidence === CONFIDENCE.DECLARED ? " Delivery is sent-declared: the gateway sent the level and the route declares it, but the backend application is unverified." : c.evidence.deliveryConfidence === CONFIDENCE.SENT ? " Delivery is sent-exact per-request: recorded Keeper requests sent the assigned level, but the backend application is unverified." : ""}`);
  }
  const groups = new Map();
  for (const c of result.excluded) {
    for (const entry of c.why) {
      const key = `${c.stage}:${entry.code}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(`${c.route}${c.effort ? `:${c.effort}` : ""}`);
    }
  }
  for (const [key, routes] of [...groups].sort()) {
    const shown = routes.slice(0, 3).join(", ");
    lines.push(`  - ${key}  x${routes.length}  ${shown}${routes.length > 3 ? ", ..." : ""}`);
  }
  const missing = result.excluded.flatMap((c) => c.evidence?.missing ?? []);
  if (missing.length) {
    const byFacet = new Map();
    for (const row of missing) byFacet.set(row.facet, (byFacet.get(row.facet) ?? 0) + 1);
    lines.push(`missing      ${[...byFacet].sort().map(([facet, n]) => `${facet} x${n}`).join(", ")}`);
  }
  const verdict = result.verdict === "insufficient-evidence"
    ? `insufficient evidence. Missing rows: ${missing.length}.`
    : result.verdict === "unroutable" ? `unroutable${result.reason ? `: ${result.reason}` : ": no verified route"}`
    : result.verdict === "capacity-blocked" ? "capacity blocked: every verified route is over the hard stop"
    : `assigned: ${result.ordered[0].route}:${result.ordered[0].effort}`;
  lines.push(`verdict      ${verdict}`);
  return lines.join("\n");
}

const argv = process.argv.slice(2);
const wanted = argv.flatMap((arg, i) => (arg === "--role" ? [argv[i + 1]] : []));
const roles = Object.keys(policy.roles).sort().filter((role) => wanted.length === 0 || wanted.includes(role));
const probeUnrecognized = summary.filter((row) => !LADDER.includes(row.effort)).length;
// Universe = candidate catalog UNION newest OpenCode Go snapshot. Workflow
// aliases are pseudo-models, not routes: liveMeta carries their context as
// "0" (contextWindow in other consumers), so they leave the universe here.
// The candidate `live` set below is unchanged, so assignments cannot move.
const universeRoutes = new Set([...catalog.keys(), ...opencodeGoRoutes]);
const modelLive = [...live].filter((route) => parseCount(liveMeta[route]?.contextWindow ?? liveMeta[route]?.context) !== 0);
const universeGap = modelLive.filter((route) => !universeRoutes.has(route)).length;
console.log(`universe  catalog ${universeRoutes.size}, listed ${modelLive.length}, gap ${universeGap} (listed routes with no catalog or snapshot row; context-0 workflow aliases excluded)`);
console.log(`evidence census  probe ${summary.length} rows: all level 4 (route and effort pinned); ${probeUnrecognized} use an effort outside the fixed ladder and cannot be assigned. Official ${officialRows.length} rows: all level 2 (no route, and effort unknown or not the only pin).`);
const results = roles.map((role) => [role, evaluate(role)]);
for (const [role, result] of results) console.log(render(role, result));
const sentTotal = results.reduce((n, [, r]) => n + r.deliverySent, 0);
console.log(`\nsummary  roles=${results.length} assigned=${results.filter(([, r]) => r.verdict === "assigned").length} insufficient=${results.filter(([, r]) => r.verdict === "insufficient-evidence").length} capacity-blocked=${results.filter(([, r]) => r.verdict === "capacity-blocked").length} unroutable=${results.filter(([, r]) => r.verdict === "unroutable").length} sent=${sentTotal}`);
