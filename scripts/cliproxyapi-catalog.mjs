#!/usr/bin/env node
// Normalize the authenticated CLIProxyAPI model catalog across upstream provider families.
// Catalog access is evidence of gateway visibility, not entitlement, inference, or quota.
import { readFile } from "node:fs/promises";
import { isEntrypoint } from "./lib/entrypoint.mjs";

const DEFAULT_URL = process.env.CLIPROXYAPI_MODELS_URL ?? "";
const DEFAULT_TOKEN_ENV = process.env.CLIPROXYAPI_TOKEN_ENV ?? "CLIPROXYAPI_TOKEN";
const MAX_RESPONSE_BYTES = 8 * 1024 * 1024;

function numberValue(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function stringList(...values) {
  for (const value of values) {
    if (Array.isArray(value) && value.every((item) => typeof item === "string")) return value;
  }
  return [];
}

export function safeUrl(value) {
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

export function extractModels(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object" && Array.isArray(payload.data)) return payload.data;
  if (payload && typeof payload === "object" && Array.isArray(payload.models)) return payload.models;
  return null;
}

export function classifyProvider(model) {
  const canonical = typeof model.canonical_id === "string" ? model.canonical_id : "";
  const provider = typeof model.provider === "string" ? model.provider : "";
  const providerId = typeof model.provider_id === "string" ? model.provider_id : "";
  const family = typeof model.family === "string" ? model.family : "";
  return (canonical.split("/", 1)[0] || provider || providerId || family || "unknown").toLowerCase();
}

function priceValue(value) {
  return value && typeof value === "object" ? value.price ?? null : value ?? null;
}

function isFree(model, pricing) {
  if (model.free === true || model.is_free === true) return true;
  const values = [pricing?.input, pricing?.output, pricing?.prompt, pricing?.completion]
    .map(priceValue)
    .filter((value) => value !== undefined && value !== null);
  return values.length > 0 && values.every((value) => Number(value) === 0);
}

export function normalizeModel(model, gatewayPrefix = "cliproxyapi") {
  if (!model || typeof model !== "object" || Array.isArray(model)) return null;
  const id = typeof model.id === "string" ? model.id : typeof model.name === "string" ? model.name : null;
  if (!id) return null;
  const pricing = model.pricing ?? model.cost?.text ?? model.cost ?? {};
  const route = id.startsWith(`${gatewayPrefix}/`) ? id : `${gatewayPrefix}/${id}`;
  return {
    id,
    route,
    providerType: classifyProvider(model),
    family: model.family ?? null,
    canonicalId: model.canonical_id ?? model.provider_model_id ?? model.upstream_id ?? null,
    contextWindow: numberValue(model.context_window ?? model.contextWindow ?? model.limit?.context),
    maxOutput: numberValue(model.max_output_tokens ?? model.maxTokens ?? model.max_tokens ?? model.limit?.output),
    effort: stringList(model.reasoning_levels, model.reasoningLevels, model.capabilities?.reasoning?.effort),
    inputModalities: stringList(model.input_modalities, model.inputModalities, model.modalities?.input),
    outputModalities: stringList(model.output_modalities, model.outputModalities, model.modalities?.output),
    tools: model.capabilities?.tools?.supported === true || model.tools === true,
    structuredOutput: model.capabilities?.structured_output === true || model.structured_output === true,
    inputPerMillion: priceValue(pricing.input ?? pricing.prompt),
    outputPerMillion: priceValue(pricing.output ?? pricing.completion),
    monthlyUsage: model.go?.monthly_usage ?? null,
    training: model.go?.training ?? null,
    zeroDataRetention: model.go?.zdr ?? null,
    releaseDate: model.release_date ?? null,
    updatedDate: model.last_updated ?? null,
    featured: model.go?.featured === true,
    free: isFree(model, pricing),
    evidence: {
      catalog: "authenticated CLIProxyAPI catalog",
      entitlement: "UNKNOWN",
      inference: "NOT RUN",
      quota: "UNKNOWN",
    },
  };
}

export function normalizeCatalog(payload, gatewayPrefix = "cliproxyapi") {
  const rawModels = extractModels(payload);
  if (!rawModels) throw new Error("catalog must contain a models or data array");
  const models = rawModels.map((model) => normalizeModel(model, gatewayPrefix));
  if (models.some((model) => model === null)) throw new Error("catalog contains a malformed model entry");
  return models;
}

export function providerSummary(models) {
  return Object.fromEntries(
    Object.entries(Object.groupBy(models, (model) => model.providerType))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([provider, entries]) => [provider, entries.length]),
  );
}

async function readResponse(response) {
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > MAX_RESPONSE_BYTES) throw new Error(`response exceeds ${MAX_RESPONSE_BYTES} bytes`);
  return JSON.parse(new TextDecoder().decode(bytes));
}

export async function collectCatalog({ url = DEFAULT_URL, token, input, fetchImpl = globalThis.fetch } = {}) {
  if (input !== undefined) return { source: "injected input", models: normalizeCatalog(typeof input === "string" ? JSON.parse(input) : input) };
  if (!url) return { status: "NOT RUN", reason: "no CLIProxyAPI endpoint configured", models: [] };
  if (!token) return { status: "UNVERIFIED", reason: "CLIProxyAPI token is not configured", endpoint: safeUrl(url), models: [] };
  const response = await fetchImpl(url, {
    headers: { accept: "application/json", authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`gateway returned HTTP ${response.status}`);
  return { status: "OK", source: safeUrl(url), models: normalizeCatalog(await readResponse(response)) };
}

function parseArgs(args) {
  const value = (name) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : undefined; };
  return { url: value("--url") ?? DEFAULT_URL, tokenEnv: value("--token-env") ?? DEFAULT_TOKEN_ENV, inputPath: value("--input"), json: args.includes("--json") };
}

export async function run(args = process.argv.slice(2), env = process.env) {
  const options = parseArgs(args);
  const input = options.inputPath ? await readFile(options.inputPath, "utf8") : undefined;
  const result = await collectCatalog({ url: options.url, token: env[options.tokenEnv], input });
  const output = {
    catalog: { status: result.status ?? "OK", source: result.source ?? result.endpoint ?? "injected input", reason: result.reason ?? null },
    count: result.models.length,
    providerTypes: providerSummary(result.models),
    models: result.models,
  };
  if (options.json) console.log(JSON.stringify(output, null, 2));
  else {
    console.log(`CLIProxyAPI catalog: ${output.catalog.status} (${output.count} models)`);
    for (const [provider, count] of Object.entries(output.providerTypes)) console.log(`- ${provider}: ${count}`);
    for (const model of result.models) console.log(`- ${model.route}: ${model.contextWindow ?? "unknown"} context, ${model.maxOutput ?? "unknown"} output, ${model.effort.join(",") || "unknown"} effort`);
  }
  return output;
}

if (isEntrypoint(import.meta.url)) {
  try { await run(); }
  catch (error) { console.error(`CLIProxyAPI catalog failed: ${error instanceof Error ? error.message : "unknown error"}`); process.exitCode = 1; }
}
