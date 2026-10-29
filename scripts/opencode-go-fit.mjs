#!/usr/bin/env node
// Read the authenticated CLIProxyAPI model catalog and score free OpenCode Go entries.
// Usage: node scripts/opencode-go-fit.mjs [--url URL] [--token-env NAME] [--input FILE] [--json]

import { readFile } from "node:fs/promises";

const DEFAULT_URL = process.env.CLIPROXYAPI_MODELS_URL ?? "";
const DEFAULT_TOKEN_ENV = process.env.CLIPROXYAPI_TOKEN_ENV ?? "CLIPROXYAPI_TOKEN";
const MAX_RESPONSE_BYTES = 8 * 1024 * 1024;
const ROLES = [
  { role: "scout", context: 200_000, output: 16_000, effort: "low", needsReasoning: false },
  { role: "developer", context: 200_000, output: 32_000, effort: "medium", needsReasoning: false },
  { role: "tests-expert", context: 200_000, output: 32_000, effort: "high", needsReasoning: true },
  { role: "reviewer", context: 200_000, output: 32_000, effort: "high", needsReasoning: true },
  { role: "oracle", context: 200_000, output: 32_000, effort: "high", needsReasoning: true },
  { role: "researcher", context: 272_000, output: 32_000, effort: "high", needsReasoning: true },
  { role: "architect", context: 200_000, output: 32_000, effort: "high", needsReasoning: true },
  { role: "security", context: 200_000, output: 32_000, effort: "high", needsReasoning: true },
  { role: "debugger", context: 200_000, output: 32_000, effort: "high", needsReasoning: true },
  { role: "verifier", context: 200_000, output: 32_000, effort: "high", needsReasoning: true },
  { role: "market-researcher", context: 272_000, output: 32_000, effort: "high", needsReasoning: true },
  { role: "marketing-strategist", context: 272_000, output: 32_000, effort: "high", needsReasoning: true },
  { role: "sre", context: 200_000, output: 32_000, effort: "high", needsReasoning: true },
  { role: "release", context: 200_000, output: 32_000, effort: "high", needsReasoning: true },
  { role: "summarizer", context: 128_000, output: 8_000, effort: "low", needsReasoning: false },
];

const state = (status, reason, extra = {}) => ({ status, reason, ...extra });

function safeUrl(value) {
  try {
    const url = new URL(value);
    url.username = "";
    url.password = "";
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return "configured endpoint";
  }
}

function numberValue(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function stringList(...values) {
  for (const value of values) {
    if (Array.isArray(value) && value.every((item) => typeof item === "string")) return value;
  }
  return [];
}

const SUBSCRIPTION_PROVIDERS = new Set(["openai-codex", "anthropic", "cliproxyapi", "opencode-go", "google-antigravity"]);

function providerNames(model) {
  return [model.provider, model.providerId, model.provider_id, model.owned_by]
    .filter((value) => value !== undefined && value !== null)
    .map((value) => String(value).toLowerCase());
}

function idName(model) {
  return String(model.id ?? model.name ?? "").toLowerCase();
}

export function pricingIsFree(model) {
  if (model.free === true || model.is_free === true) return true;
  const pricing = model.pricing ?? model.cost;
  if (pricing && typeof pricing === "object") {
    const values = [pricing.input, pricing.output, pricing.prompt, pricing.completion]
      .filter((value) => value !== undefined && value !== null);
    if (values.length > 0 && values.every((value) => Number(value) === 0)) return true;
  }
  return /(^|[/:_-])free([/:_-]|$)/i.test(idName(model));
}

export function isOpenCodeZen(model) {
  return providerNames(model).some((provider) => provider === "opencode-zen" || provider === "opencodezen")
    || /^opencode-zen\//.test(idName(model));
}

function isOpenCodeGo(model) {
  return providerNames(model).some((provider) => provider === "opencode-go" || provider === "opencodego")
    || /^opencode-go\//.test(idName(model));
}

function isOpenCodeFamily(model) {
  return isOpenCodeGo(model) || isOpenCodeZen(model);
}

// OpenCode Zen free entries are time-limited promotions, never a stable default.
export function openCodePromotion(model) {
  if (!isOpenCodeZen(model)) return null;
  return pricingIsFree(model) ? "time-limited" : null;
}

export function classifyRoute({ provider, modelId, model = {}, authType = null } = {}) {
  const route = { ...model, id: modelId ?? model.id ?? "", provider: provider ?? model.provider };
  if (pricingIsFree(route)) return { class: "free", freePromotion: openCodePromotion(route) !== null };
  const providerId = String(provider ?? route.provider ?? "").toLowerCase();
  if (SUBSCRIPTION_PROVIDERS.has(providerId)) return { class: "subscription", freePromotion: false, authType };
  return { class: "paid-api", freePromotion: false, authType };
}

function normalizeModel(model) {
  if (!model || typeof model !== "object" || Array.isArray(model)) return null;
  const id = typeof model.id === "string" ? model.id : typeof model.name === "string" ? model.name : null;
  if (!id) return null;
  const pricing = model.pricing ?? model.cost ?? {};
  const providerFamily = isOpenCodeZen({ provider: model.provider ?? model.provider_id ?? model.owned_by, id }) ? "opencode-zen"
    : isOpenCodeGo({ provider: model.provider ?? model.provider_id ?? model.owned_by, id }) ? "opencode-go"
      : null;
  const promotion = openCodePromotion({ provider: model.provider ?? model.provider_id ?? model.owned_by, id, pricing, free: model.free, is_free: model.is_free });
  return {
    id,
    provider: model.provider ?? model.provider_id ?? model.owned_by ?? null,
    providerId: model.provider_id ?? model.providerId ?? model.provider ?? null,
    providerModelId: model.provider_model_id ?? model.providerModelId ?? model.upstream_id ?? id,
    providerFamily,
    contextWindow: numberValue(model.context_window ?? model.contextWindow ?? model.max_input_tokens ?? model.limit?.context),
    maxOutput: numberValue(model.max_output_tokens ?? model.maxTokens ?? model.max_tokens ?? model.limit?.output),
    inputModalities: stringList(model.input_modalities, model.inputModalities, model.modalities?.input),
    outputModalities: stringList(model.output_modalities, model.outputModalities, model.modalities?.output),
    reasoningLevels: stringList(model.reasoning_levels, model.reasoningLevels, model.reasoning_effort, model.reasoningEffort),
    free: pricingIsFree(model),
    promotion,
    stableDefault: promotion === null,
    pricing: {
      input: pricing.input ?? pricing.prompt ?? null,
      output: pricing.output ?? pricing.completion ?? null,
    },
  };
}

function extractModels(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object" && Array.isArray(payload.data)) return payload.data;
  if (payload && typeof payload === "object" && Array.isArray(payload.models)) return payload.models;
  return null;
}

async function readResponse(response) {
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > MAX_RESPONSE_BYTES) throw new Error("response exceeds maximum size");
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch (error) {
    throw new Error("invalid JSON response", { cause: error });
  }
}

export async function collectCatalog({ url = DEFAULT_URL, token, fetchImpl = globalThis.fetch, input } = {}) {
  if (input !== undefined) {
    try {
      const payload = typeof input === "string" ? JSON.parse(input) : input;
      const models = extractModels(payload);
      if (!models) return state("MALFORMED", "catalog must contain a models or data array");
      return catalogResult(models, "injected input");
    } catch {
      return state("MALFORMED", "invalid injected catalog JSON");
    }
  }
  if (!url) return state("NOT RUN", "no CLIProxyAPI endpoint configured");
  if (!token) return state("UNVERIFIED", "CLIProxyAPI token is not configured", { endpoint: safeUrl(url) });
  if (typeof fetchImpl !== "function") return state("UNVERIFIED", "fetch is unavailable", { endpoint: safeUrl(url) });

  try {
    const headers = { accept: "application/json" };
    if (token) headers.authorization = `Bearer ${token}`;
    const response = await fetchImpl(url, { headers, signal: AbortSignal.timeout(10_000) });
    if (response.status === 401 || response.status === 403) return state("UNAUTHORIZED", `gateway returned HTTP ${response.status}`, { endpoint: safeUrl(url) });
    if (!response.ok) return state("UNAVAILABLE", `gateway returned HTTP ${response.status}`, { endpoint: safeUrl(url) });
    const models = extractModels(await readResponse(response));
    if (!models) return state("MALFORMED", "catalog must contain a models or data array", { endpoint: safeUrl(url) });
    return catalogResult(models, safeUrl(url));
  } catch (error) {
    if (error instanceof Error && error.message === "invalid JSON response") {
      return state("MALFORMED", error.message, { endpoint: safeUrl(url) });
    }
    return state("UNAVAILABLE", "gateway request failed", { endpoint: safeUrl(url) });
  }
}

function catalogResult(rawModels, source) {
  const models = rawModels.map(normalizeModel);
  if (rawModels.length === 0) return state("EMPTY", "catalog contains no model entries", { source, models: [] });
  if (models.some((model) => model === null)) {
    return state("MALFORMED", "catalog contains one or more malformed model entries", { source, models: [] });
  }
  if (filterFreeOpenCodeGo(models).length === 0) {
    return state("NO_FREE_MODELS", "catalog contains no free OpenCode Go or Zen models", { source, models });
  }
  return state("OK", "catalog read successfully", { source, models });
}

export function filterFreeOpenCodeGo(models) {
  return models
    .filter((model) => isOpenCodeFamily(model) && model.free)
    .map((model) => ({ ...model, gatewayAvailability: "available" }));
}

function scoreModel(model, rule) {
  const disqualifiers = [];
  const evidence = [];
  if (model.contextWindow === null) disqualifiers.push("context window unknown");
  else if (model.contextWindow < rule.context) disqualifiers.push(`context ${model.contextWindow} < ${rule.context}`);
  else evidence.push(`context ${model.contextWindow} >= ${rule.context}`);
  if (model.maxOutput === null) disqualifiers.push("max output unknown");
  else if (model.maxOutput < rule.output) disqualifiers.push(`max output ${model.maxOutput} < ${rule.output}`);
  else evidence.push(`max output ${model.maxOutput} >= ${rule.output}`);
  if (!model.inputModalities.length || !model.inputModalities.includes("text")) disqualifiers.push("text input not verified");
  else evidence.push("text input");
  if (rule.needsReasoning && model.reasoningLevels.length === 0) disqualifiers.push("reasoning levels unknown");
  else if (rule.needsReasoning && !model.reasoningLevels.includes(rule.effort)) disqualifiers.push(`reasoning level ${rule.effort} unavailable`);
  else if (rule.needsReasoning) evidence.push(`reasoning level ${rule.effort}`);
  return { disqualifiers, evidence, score: evidence.length };
}

export function recommendRoles(models) {
  return ROLES.map((rule) => {
    const scored = models.map((model) => ({ model, ...scoreModel(model, rule) }))
      .sort((a, b) => b.score - a.score || (b.model.contextWindow ?? 0) - (a.model.contextWindow ?? 0));
    const best = scored[0];
    const suitable = best && best.disqualifiers.length === 0;
    return {
      role: rule.role,
      recommendation: suitable ? `${best.model.id}:${rule.effort}` : null,
      effort: rule.effort,
      catalogSuitability: suitable ? "suitable" : "disqualified",
      promotion: best?.model.promotion ?? null,
      stableDefault: Boolean(suitable && best?.model.stableDefault),
      inferenceStatus: "NOT RUN",
      evidence: best?.evidence ?? [],
      disqualifiers: best?.disqualifiers ?? ["no free OpenCode Go or Zen catalog entry"],
      candidate: best?.model.id ?? null,
    };
  });
}

function formatOutput(result, freeModels, recommendations) {
  return {
    catalog: { status: result.status, reason: result.reason, endpoint: result.endpoint ?? result.source ?? null },
    freeOpenCodeGo: freeModels,
    recommendations,
    defaultsChanged: false,
    inference: "NOT RUN: catalog suitability is not successful inference",
  };
}

function parseArgs(args) {
  const value = (name) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : undefined; };
  return { url: value("--url") ?? DEFAULT_URL, tokenEnv: value("--token-env") ?? DEFAULT_TOKEN_ENV, inputPath: value("--input"), json: args.includes("--json") };
}

export async function run(args = process.argv.slice(2), env = process.env) {
  const options = parseArgs(args);
  const input = options.inputPath ? await readFile(options.inputPath, "utf8") : undefined;
  const result = await collectCatalog({ url: options.url, token: env[options.tokenEnv], input });
  const freeModels = result.models ? filterFreeOpenCodeGo(result.models) : [];
  const recommendations = result.status === "OK" ? recommendRoles(freeModels) : [];
  const output = formatOutput(result, freeModels, recommendations);
  if (options.json) console.log(JSON.stringify(output, null, 2));
  else {
    console.log(`CLIProxyAPI catalog: ${result.status} (${result.reason})`);
    for (const model of freeModels) console.log(`- ${model.id}: ${model.contextWindow ?? "unknown"} context, ${model.maxOutput ?? "unknown"} output, gateway ${model.gatewayAvailability}`);
    for (const recommendation of recommendations) console.log(`- ${recommendation.role}: ${recommendation.recommendation ?? "none"} (${recommendation.catalogSuitability}; inference ${recommendation.inferenceStatus})`);
  }
  return output;
}

if (import.meta.url === `file://${process.argv[1]}`) await run();
