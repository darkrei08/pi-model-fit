#!/usr/bin/env node
// Reporting-only capacity estimator (MI-R08, #295).
// Estimates are reporting-only: they never authorize quota and must never be fed
// into quotaVerdict. Limits carried from MI-05: effort may be unknown in the
// observed aggregate (echoed, never priced), and the observed sample is 2
// sessions on one host, so empirical figures are local samples, not population
// estimates. A single allowanceUsd is accepted; there is deliberately no way to
// pass an array of per-model allowances to sum - model dollar figures in
// plan-allowances.json are exclusive-model equivalents of one shared pool.
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isEntrypoint } from "./lib/entrypoint.mjs";

export const CAPACITY_CATEGORIES = ["OFFICIAL_LIMIT", "EMPIRICAL_ESTIMATE", "SCENARIO_ESTIMATE", "NOT_ESTIMABLE"];

const REPORTING_ONLY = {
  reportingOnly: true,
  neverAuthorizesQuota: true,
  label: "REPORTING-ONLY ESTIMATE - never authorizes quota",
};

const isFiniteNumber = (value) => typeof value === "number" && Number.isFinite(value);
const isNonNegative = (value) => isFiniteNumber(value) && value >= 0;

function notEstimable(reason, extra = {}) {
  return { ...REPORTING_ONLY, category: "NOT_ESTIMABLE", reason, ...extra };
}

function allowanceError(allowanceUsd) {
  if (Array.isArray(allowanceUsd)) return "single allowanceUsd required; arrays of per-model allowances are never summed";
  if (!isFiniteNumber(allowanceUsd) || allowanceUsd <= 0) return "single allowanceUsd (positive number) required";
  return null;
}

// Validate a token shape. Returns { shape } with defaults applied, or { reason }.
function normalizeShape(shape) {
  if (!shape || typeof shape !== "object" || Array.isArray(shape)) return { reason: "token shape missing" };
  const required = ["uncachedInput", "cachedInput", "outputTokens"];
  for (const field of required) {
    if (!isNonNegative(shape[field])) return { reason: `token shape field ${field} missing or invalid` };
  }
  const optional = { cacheWriteTokens: 0, billableReasoningTokens: 0 };
  for (const field of Object.keys(optional)) {
    const value = shape[field] === undefined ? optional[field] : shape[field];
    if (!isNonNegative(value)) return { reason: `token shape field ${field} missing or invalid` };
    optional[field] = value;
  }
  return {
    shape: {
      uncachedInput: shape.uncachedInput,
      cachedInput: shape.cachedInput,
      cacheWriteTokens: optional.cacheWriteTokens,
      outputTokens: shape.outputTokens,
      billableReasoningTokens: optional.billableReasoningTokens,
    },
  };
}

function priceError(prices, cacheWriteTokens) {
  if (!prices || typeof prices !== "object" || Array.isArray(prices)) return "prices missing";
  for (const field of ["inputPer1M", "cachedReadPer1M", "outputPer1M"]) {
    if (!isNonNegative(prices[field])) return `price ${field} missing or invalid (USD per 1M tokens)`;
  }
  if (cacheWriteTokens > 0 && !isNonNegative(prices.cacheWritePer1M)) {
    return "price cacheWritePer1M missing or invalid while cacheWriteTokens > 0 (USD per 1M tokens)";
  }
  return null;
}

// Price one request-shaped token bundle. billableReasoningTokens are tokens
// billed at the output rate IN ADDITION to outputTokens (pass 0 when the
// caller's outputTokens already includes reasoning). `category` is a caller
// provenance label validated against CAPACITY_CATEGORIES; arithmetic is the
// same for every label. effort/effortUnknown are echoed, never priced.
export function pricePerRequestUsd(input = {}) {
  const { shape, reason: shapeReason } = normalizeShape(input);
  if (shapeReason) return notEstimable(shapeReason, { perRequestCostUsd: null, effortUnknown: input?.effortUnknown === true });
  if (input.opaque === true) return notEstimable("plan opaque (explicit opaque flag); no published prices to estimate from", { perRequestCostUsd: null, effortUnknown: input.effortUnknown === true });
  const prices = input.prices;
  const pReason = priceError(prices, shape.cacheWriteTokens);
  if (pReason) return notEstimable(pReason, { perRequestCostUsd: null });
  const minimum = input.perRequestMinimumUsd;
  if (minimum !== undefined && !isNonNegative(minimum)) {
    return notEstimable("perRequestMinimumUsd missing or invalid", { perRequestCostUsd: null });
  }
  const category = input.category ?? "SCENARIO_ESTIMATE";
  if (!CAPACITY_CATEGORIES.includes(category) || category === "NOT_ESTIMABLE") {
    return notEstimable(`category ${String(category)} is not a valid estimate category`, { perRequestCostUsd: null });
  }
  const cacheWritePer1M = prices.cacheWritePer1M ?? null;
  const componentsUsd = {
    uncachedInputUsd: (shape.uncachedInput * prices.inputPer1M) / 1e6,
    cachedInputUsd: (shape.cachedInput * prices.cachedReadPer1M) / 1e6,
    cacheWriteUsd: cacheWritePer1M == null ? 0 : (shape.cacheWriteTokens * cacheWritePer1M) / 1e6,
    outputAndReasoningUsd: ((shape.outputTokens + shape.billableReasoningTokens) * prices.outputPer1M) / 1e6,
  };
  const rawCostUsd = Object.values(componentsUsd).reduce((sum, value) => sum + value, 0);
  const appliedMinimumUsd = minimum !== undefined && rawCostUsd < minimum ? minimum : null;
  return {
    ...REPORTING_ONLY,
    category,
    effortUnknown: input.effortUnknown === true,
    effort: input.effort ?? null,
    units: {
      tokens: "tokens per request",
      prices: "USD per 1M tokens",
      perRequestCostUsd: "USD per request",
      rawCostUsd: "USD per request",
    },
    inputs: {
      ...shape,
      prices: {
        inputPer1M: prices.inputPer1M,
        cachedReadPer1M: prices.cachedReadPer1M,
        cacheWritePer1M,
        outputPer1M: prices.outputPer1M,
      },
      perRequestMinimumUsd: minimum ?? null,
    },
    componentsUsd,
    rawCostUsd,
    appliedMinimumUsd,
    perRequestCostUsd: appliedMinimumUsd ?? rawCostUsd,
  };
}

// Empirical per-event shape from observed aggregates, repriced at supplied
// prices. observed.inputTokens is uncached input (cache reads are separate, as
// in references/observed-usage/*). recorded costUsd is cross-checked, never trusted.
export function empiricalFromObserved(observed, prices, allowanceUsd, options = {}) {
  const notEstimableEmpirical = (reason) => notEstimable(reason, {
    inputs: { effortUnknown: options?.effortUnknown === true, effort: options?.effort ?? null, opaque: options?.opaque === true },
    requestsPerAllowance: null,
    repricedCostUsd: null,
  });
  if (options?.opaque === true) return notEstimableEmpirical("plan opaque (explicit opaque flag); no published prices to estimate from");
  const aReason = allowanceError(allowanceUsd);
  if (aReason) return notEstimableEmpirical(aReason);
  if (!observed || typeof observed !== "object" || Array.isArray(observed)) return notEstimableEmpirical("observed shape missing");
  if (!isFiniteNumber(observed.events) || observed.events <= 0) return notEstimableEmpirical("events missing or invalid");
  for (const field of ["inputTokens", "cachedReadTokens", "outputTokens"]) {
    if (!isNonNegative(observed[field])) return notEstimableEmpirical(`observed shape field ${field} missing or invalid`);
  }
  const perRequest = {
    uncachedInput: observed.inputTokens / observed.events,
    cachedInput: observed.cachedReadTokens / observed.events,
    cacheWriteTokens: 0,
    outputTokens: observed.outputTokens / observed.events,
    billableReasoningTokens: 0,
  };
  const pricing = pricePerRequestUsd({ ...perRequest, prices, category: "EMPIRICAL_ESTIMATE", effortUnknown: options?.effortUnknown === true, effort: options?.effort ?? null });
  if (pricing.category === "NOT_ESTIMABLE") return notEstimableEmpirical(pricing.reason);
  if (pricing.perRequestCostUsd <= 0) return notEstimableEmpirical("repriced per-request cost is zero; requests per allowance not estimable");

  const repricedCostUsd = pricing.perRequestCostUsd * observed.events;
  const recordedCostUsd = isNonNegative(observed.costUsd) ? observed.costUsd : null;
  const deltaUsd = recordedCostUsd == null ? null : repricedCostUsd - recordedCostUsd;
  const crossCheck = {
    repricedCostUsd,
    recordedCostUsd,
    deltaUsd,
    deltaRelative: deltaUsd == null || recordedCostUsd === 0 ? null : deltaUsd / recordedCostUsd,
    matches: deltaUsd == null ? null : Math.abs(deltaUsd) <= 1e-6 || (recordedCostUsd > 0 && Math.abs(deltaUsd) / recordedCostUsd <= 1e-6),
  };
  const inputTotal = observed.inputTokens + observed.cachedReadTokens;
  const cacheRatio = inputTotal === 0 ? null : observed.cachedReadTokens / inputTotal;
  return {
    ...REPORTING_ONLY,
    category: "EMPIRICAL_ESTIMATE",
    units: {
      repricedCostUsd: "USD (aggregate over events)",
      perRequestCostUsd: "USD per request",
      requestsPerAllowance: "requests per allowanceUsd",
      cacheRatio: "dimensionless fraction of (uncached+cached) input tokens",
      cacheRatioPercent: "percent of (uncached+cached) input tokens",
      tokens: "tokens per request (per-event averages)",
    },
    inputs: {
      events: observed.events,
      sessions: observed.sessions ?? null,
      inputTokens: observed.inputTokens,
      cachedReadTokens: observed.cachedReadTokens,
      outputTokens: observed.outputTokens,
      prices: pricing.inputs.prices,
      allowanceUsd,
      effortUnknown: options?.effortUnknown === true,
      effort: options?.effort ?? null,
      opaque: false,
    },
    perRequest: {
      uncachedInputTokens: perRequest.uncachedInput,
      cachedInputTokens: perRequest.cachedInput,
      cacheWriteTokens: perRequest.cacheWriteTokens,
      outputTokens: perRequest.outputTokens,
      billableReasoningTokens: perRequest.billableReasoningTokens,
      perRequestCostUsd: pricing.perRequestCostUsd,
    },
    repricedCostUsd,
    crossCheck,
    cacheRatio,
    cacheRatioPercent: cacheRatio == null ? null : cacheRatio * 100,
    requestsPerAllowance: allowanceUsd / pricing.perRequestCostUsd,
    derivationNote: "Requests derived from the unrounded repriced per-request cost; rounding that cost first shifts the result (MI-05 printed approx 80970 from a rounded per-request cost vs the exact 80991.1546).",
  };
}

// Scale an empirical total by published window fractions. Fractions are applied
// ONLY when the caller supplies publishedWindows; nothing is invented here.
export function capacityForWindows(requestsPerAllowance, publishedWindows) {
  const total = requestsPerAllowance && typeof requestsPerAllowance === "object" ? requestsPerAllowance.requestsPerAllowance : requestsPerAllowance;
  if (!isFiniteNumber(total) || total < 0) {
    return notEstimable("requestsPerAllowance missing or invalid", { windows: null, requestsPerAllowance: null });
  }
  if (!publishedWindows || typeof publishedWindows !== "object" || Array.isArray(publishedWindows) || Object.keys(publishedWindows).length === 0) {
    return notEstimable("published windows not supplied by caller; no windows invented", { windows: null, requestsPerAllowance: total });
  }
  const windows = {};
  for (const [name, fraction] of Object.entries(publishedWindows)) {
    if (!isFiniteNumber(fraction) || fraction <= 0 || fraction > 1) {
      return notEstimable(`published window fraction for ${name} missing or invalid`, { windows: null, requestsPerAllowance: total });
    }
    windows[name] = { fraction, requests: total * fraction };
  }
  return {
    ...REPORTING_ONLY,
    category: "OFFICIAL_LIMIT",
    units: { requestsPerAllowance: "requests", fraction: "dimensionless fraction of allowance", requests: "requests in window" },
    requestsPerAllowance: total,
    windows,
    basis: "empirical total scaled by caller-supplied published OFFICIAL_LIMIT fractions",
  };
}

function scenario(name, shape, transform, assumptions, prices, allowanceUsd, options = {}) {
  const base = { ...REPORTING_ONLY, scenario: name, assumptions, requestsPerAllowance: null, perRequestCostUsd: null };
  if (options?.opaque === true || shape?.opaque === true) {
    return { ...base, category: "NOT_ESTIMABLE", reason: "plan opaque (explicit opaque flag); no published prices to estimate from", inputs: { shape: shape ?? null }, transformed: null };
  }
  if (allowanceUsd !== undefined && allowanceError(allowanceUsd)) {
    return { ...base, category: "NOT_ESTIMABLE", reason: allowanceError(allowanceUsd), inputs: { shape: shape ?? null }, transformed: null };
  }
  const { shape: normalized, reason: shapeReason } = normalizeShape(shape);
  if (shapeReason) return { ...base, category: "NOT_ESTIMABLE", reason: shapeReason, inputs: { shape: shape ?? null }, transformed: null };
  const transformed = transform(normalized);
  const pricing = pricePerRequestUsd({
    ...transformed, prices, category: "SCENARIO_ESTIMATE",
    perRequestMinimumUsd: options?.perRequestMinimumUsd,
    effortUnknown: options?.effortUnknown === true, effort: options?.effort ?? null,
  });
  if (pricing.category === "NOT_ESTIMABLE") {
    return { ...base, category: "NOT_ESTIMABLE", reason: pricing.reason, inputs: { shape: normalized, prices: prices ?? null }, transformed };
  }
  const requestsPerAllowance = allowanceUsd === undefined || pricing.perRequestCostUsd <= 0 ? null : allowanceUsd / pricing.perRequestCostUsd;
  return {
    ...base,
    category: "SCENARIO_ESTIMATE",
    units: pricing.units,
    inputs: { shape: normalized, transformed, prices: pricing.inputs.prices, allowanceUsd: allowanceUsd ?? null, effortUnknown: options?.effortUnknown === true, effort: options?.effort ?? null },
    transformed,
    pricing,
    perRequestCostUsd: pricing.perRequestCostUsd,
    requestsPerAllowance,
  };
}

const withCachedPercent = (shape, percent) => {
  const total = shape.uncachedInput + shape.cachedInput;
  const cachedInput = (total * percent) / 100;
  return { ...shape, cachedInput, uncachedInput: total - cachedInput };
};

// All cached input becomes uncached (cold start, no cache hits). Total input preserved.
export function coldCache(shape, prices, allowanceUsd, options) {
  return scenario("coldCache", shape, (s) => withCachedPercent(s, 0), {
    description: "all cached input billed as uncached; total input preserved",
    cachedFractionOfInput: 0,
  }, prices, allowanceUsd, options);
}

// 90% of total input served from cache; reads hit an existing cache (no write cost added).
export function warmCache(shape, prices, allowanceUsd, options) {
  return scenario("warmCache", shape, (s) => withCachedPercent(s, 90), {
    description: "90% of total input served from cache; total input preserved; no cache-write cost added",
    cachedFractionOfInput: 0.9,
  }, prices, allowanceUsd, options);
}

// 99% of total input served from cache; reads hit an existing cache (no write cost added).
export function highCache(shape, prices, allowanceUsd, options) {
  return scenario("highCache", shape, (s) => withCachedPercent(s, 99), {
    description: "99% of total input served from cache; total input preserved; no cache-write cost added",
    cachedFractionOfInput: 0.99,
  }, prices, allowanceUsd, options);
}

// Three agents each replay the whole shape: every token field scales by 3.
export function multiAgent(shape, prices, allowanceUsd, options) {
  return scenario("multiAgent", shape, (s) => ({
    uncachedInput: s.uncachedInput * 3,
    cachedInput: s.cachedInput * 3,
    cacheWriteTokens: s.cacheWriteTokens * 3,
    outputTokens: s.outputTokens * 3,
    billableReasoningTokens: s.billableReasoningTokens * 3,
  }), {
    description: "3 agents each replay the full token shape; all token fields scaled by agentCount",
    agentCount: 3,
  }, prices, allowanceUsd, options);
}

// Input quadruples with the cached/uncached split preserved; output unchanged.
export function longContext(shape, prices, allowanceUsd, options) {
  return scenario("longContext", shape, (s) => ({
    ...s,
    uncachedInput: s.uncachedInput * 4,
    cachedInput: s.cachedInput * 4,
  }), {
    description: "uncached and cached input scaled by inputScale with split preserved; output unchanged",
    inputScale: 4,
  }, prices, allowanceUsd, options);
}

// Reasoning billed at the output rate equal to 1x the visible output is added.
export function complexReasoning(shape, prices, allowanceUsd, options) {
  return scenario("complexReasoning", shape, (s) => ({
    ...s,
    billableReasoningTokens: s.billableReasoningTokens + s.outputTokens * 1,
  }), {
    description: "additional billable reasoning tokens equal to reasoningOutputMultiple x outputTokens, billed at the output rate",
    reasoningOutputMultiple: 1,
  }, prices, allowanceUsd, options);
}

// Test-generation workload: output doubles and uncached input (test harness prompts) grows by 1.5x.
export function codingTestGeneration(shape, prices, allowanceUsd, options) {
  return scenario("codingTestGeneration", shape, (s) => ({
    ...s,
    uncachedInput: s.uncachedInput * 1.5,
    outputTokens: s.outputTokens * 2,
  }), {
    description: "output scaled by outputScale and uncached input by uncachedInputScale (test harness prompts); cached input and reasoning unchanged",
    outputScale: 2,
    uncachedInputScale: 1.5,
  }, prices, allowanceUsd, options);
}

// Adapt a plan-allowances.json model entry to the internal price shape.
// File shape (verified against references/plan-allowances.json):
//   domains.<domain>.models.<model>.price      = { input, output, cachedRead, cachedWrite? }
//   domains.<domain>.models.<model>.peakPrice  = same keys (optional)
// Adapted minimally: input->inputPer1M, cachedRead->cachedReadPer1M,
// cachedWrite->cacheWritePer1M (null when unpublished), output->outputPer1M.
export function pricesFromAllowanceEntry(entry, { peak = false } = {}) {
  const price = entry?.[peak ? "peakPrice" : "price"] ?? null;
  if (!price || typeof price !== "object") return { inputPer1M: null, cachedReadPer1M: null, cacheWritePer1M: null, outputPer1M: null };
  return {
    inputPer1M: price.input ?? null,
    cachedReadPer1M: price.cachedRead ?? null,
    cacheWritePer1M: price.cachedWrite ?? null,
    outputPer1M: price.output ?? null,
  };
}

export function findAllowanceEntry(allowances, model, requestedDomain = null) {
  if (!allowances || typeof allowances !== "object" || !model) return null;
  const domains = requestedDomain
    ? (allowances.domains?.[requestedDomain] ? [[requestedDomain, allowances.domains[requestedDomain]]] : [])
    : Object.entries(allowances.domains ?? {});
  const matches = domains.flatMap(([domain, data]) => {
    const entry = data?.models?.[model];
    return entry ? [{ domain, entry, windows: data.windows ?? null }] : [];
  });
  return matches.length === 1 ? matches[0] : null;
}

function parseArgs(argv) {
  const args = { peak: false, effortUnknown: false };
  let allowanceSeen = false;
  const fail = (reason) => ({ error: reason });
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === "--json") args.json = true;
    else if (flag === "--peak") args.peak = true;
    else if (flag === "--effort-unknown") args.effortUnknown = true;
    else if (["--observed", "--model", "--domain", "--allowance-usd", "--plan-allowances"].includes(flag)) {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) return fail(`${flag} requires a value`);
      i += 1;
      if (flag === "--allowance-usd") {
        if (allowanceSeen) return fail("single allowance: --allowance-usd given twice; per-model allowances are never summed");
        allowanceSeen = true;
        args.allowanceUsd = Number(value);
      } else if (flag === "--observed") args.observed = value;
      else if (flag === "--model") args.model = value;
      else if (flag === "--domain") args.domain = value;
      else args.planAllowances = value;
    } else return fail(`unknown argument ${flag}`);
  }
  if (!args.observed) return fail("--observed is required");
  if (!args.model) return fail("--model is required");
  if (!allowanceSeen) return fail("--allowance-usd is required (single allowance)");
  return { args };
}

function runCli(argv) {
  const root = dirname(fileURLToPath(import.meta.url));
  const failOut = (reason, inputs = {}) => {
    console.log(JSON.stringify({ ...REPORTING_ONLY, category: "NOT_ESTIMABLE", reason, units: {}, inputs, result: null }, null, 2));
    process.exitCode = 2;
  };
  const parsed = parseArgs(argv);
  if (parsed.error) return failOut(parsed.error);
  const { args } = parsed;
  const planPath = args.planAllowances ? resolve(args.planAllowances) : join(root, "../references/plan-allowances.json");
  let allowances;
  let observedData;
  try {
    allowances = JSON.parse(readFileSync(planPath, "utf8"));
    observedData = JSON.parse(readFileSync(resolve(args.observed), "utf8"));
  } catch (error) {
    return failOut(`cannot read input JSON: ${error.message}`);
  }
  const found = findAllowanceEntry(allowances, args.model, args.domain ?? null);
  if (!found) return failOut(`model ${args.model}${args.domain ? ` in domain ${args.domain}` : ""} not found or is ambiguous in plan-allowances.json`, { model: args.model, domain: args.domain ?? null });
  const observedMatches = (observedData.models ?? []).filter((row) => row.model === args.model);
  const qualifiedObserved = args.domain
    ? observedMatches.filter((row) =>
        (row.domain == null || row.domain === args.domain) &&
        (row.route == null || row.route.split("/")[0] === args.domain) &&
        (row.domain === args.domain || row.route === `${args.domain}/${args.model}`))
    : observedMatches;
  // B1: with an explicit domain, a sole match attributed to another domain
  // (row.domain, or route prefix before the first "/") is never borrowed.
  // A legacy unqualified sole row (no domain, no route) is borrowed only
  // when the model is unique to the requested domain in the allowances.
  let soleFallback = null;
  if (qualifiedObserved.length === 0 && observedMatches.length === 1) {
    const sole = observedMatches[0];
    if (!args.domain) soleFallback = sole;
    else if (sole.domain != null && sole.domain !== args.domain) soleFallback = null;
    else if (sole.route != null && sole.route.split("/")[0] !== args.domain) soleFallback = null;
    else if (sole.domain == null && sole.route == null) {
      const unique = findAllowanceEntry(allowances, args.model, null);
      soleFallback = unique && unique.domain === args.domain ? sole : null;
    } else soleFallback = sole;
  }
  const observed = qualifiedObserved.length === 1 ? qualifiedObserved[0] : soleFallback;
  if (!observed) return failOut(`model ${args.model}${args.domain ? ` in domain ${args.domain}` : ""} not present uniquely in observed file`, { model: args.model, domain: args.domain ?? null });

  const prices = pricesFromAllowanceEntry(found.entry, { peak: args.peak });
  const result = empiricalFromObserved(
    { events: observed.events, sessions: observed.sessions, inputTokens: observed.inputTokens, cachedReadTokens: observed.cacheReadTokens, outputTokens: observed.outputTokens, costUsd: observed.costUsd },
    prices,
    args.allowanceUsd,
    { effortUnknown: args.effortUnknown, effort: args.effortUnknown ? "unknown" : null },
  );
  const priceKey = args.peak ? "peakPrice" : "price";
  console.log(JSON.stringify({
    ...REPORTING_ONLY,
    category: result.category,
    units: result.units ?? {},
    inputs: {
      model: args.model,
      domain: args.domain ?? null,
      observedFile: args.observed,
      planAllowancesFile: planPath,
      pricesSource: `domains.${found.domain}.models.${args.model}.${priceKey} adapted {input->inputPer1M, cachedRead->cachedReadPer1M, cachedWrite->cacheWritePer1M, output->outputPer1M}`,
      peak: args.peak,
      allowanceUsd: args.allowanceUsd,
      sessions: observed.sessions ?? null,
    },
    result,
    windows: result.category === "NOT_ESTIMABLE" ? null : capacityForWindows(result.requestsPerAllowance, found.windows ?? undefined),
  }, null, 2));
  return undefined;
}

if (isEntrypoint(import.meta.url)) runCli(process.argv.slice(2));
