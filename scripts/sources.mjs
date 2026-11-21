#!/usr/bin/env node
// Fetch and normalize the public model catalogs used by the report.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
export const SOURCE_INDEX = JSON.parse(readFileSync(join(root, "../references/source-index.json"), "utf8"));

function indexedUrl(id, provider = "") {
  const source = SOURCE_INDEX.sources.find((item) => item.id === id);
  if (!source) throw new Error(`source-index: missing source ${id}`);
  if (source.urlTemplate) return source.url.replace("{provider}", provider);
  if (source.url) return source.url;
  throw new Error(`source-index: source ${id} has no public URL`);
}

export const SOURCE_URLS = {
  modelsDev: indexedUrl("models-dev-api"),
  litellm: indexedUrl("litellm-model-price-map"),
  piDevBase: indexedUrl("pi-dev-provider-catalog-template", ""),
};

const SOURCE_TIMEOUT_MS = 20_000;
const MAX_SOURCE_BYTES = 16 * 1024 * 1024;
const USER_AGENT = "pi-model-fit/1.0 (+https://github.com/darkrei08/pi-model-fit)";

async function fetchJson(url, label) {
  const response = await fetch(url, {
    headers: { accept: "application/json", "user-agent": USER_AGENT },
    signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`${label}: HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > MAX_SOURCE_BYTES) throw new Error(`${label}: response exceeds ${MAX_SOURCE_BYTES} bytes`);
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch (error) {
    throw new Error(`${label}: invalid JSON (${error.message})`, { cause: error });
  }
}

function recordSource(name, url, data, error) {
  const message = error instanceof Error ? error.message : String(error);
  if (error) return { name, url, status: "unavailable", error: message, records: 0, data: {} };
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { name, url, status: "unavailable", error: "response is not a JSON object", records: 0, data: {} };
  }
  return { name, url, status: "ok", records: countRecords(name, data), data };
}

function countRecords(name, data) {
  if (name === "models.dev") return Object.values(data).reduce((count, provider) => count + Object.keys(provider?.models ?? {}).length, 0);
  if (name === "LiteLLM") return Object.keys(data).length;
  return Object.keys(data).length;
}

function providerCandidates(provider) {
  return {
    "openai-codex": ["openai"],
    anthropic: ["anthropic"],
    "google-antigravity": ["google", "google-vertex"],
    "opencode-go": ["opencode", "openrouter"],
    cliproxyapi: ["anthropic", "openai", "google", "opencode", "openrouter"],
  }[provider] ?? [provider];
}

function splitModelKey(key) {
  const separator = key.indexOf("/");
  if (separator < 1) return { provider: "", model: key };
  return { provider: key.slice(0, separator), model: key.slice(separator + 1) };
}

function normalizeMetadata(source, sourceKey, metadata) {
  if (!metadata || typeof metadata !== "object") return null;
  if (source === "models.dev") {
    return {
      sourceKey,
      contextWindow: metadata.limit?.context ?? null,
      maxTokens: metadata.limit?.output ?? null,
      inputPerMillion: metadata.cost?.input ?? null,
      outputPerMillion: metadata.cost?.output ?? null,
      reasoning: metadata.reasoning ?? null,
    };
  }
  if (source === "Pi.dev") {
    return {
      sourceKey,
      contextWindow: metadata.contextWindow ?? null,
      maxTokens: metadata.maxTokens ?? null,
      inputPerMillion: metadata.cost?.input ?? null,
      outputPerMillion: metadata.cost?.output ?? null,
      reasoning: metadata.reasoning ?? null,
    };
  }
  return {
    sourceKey,
    contextWindow: metadata.max_input_tokens ?? null,
    maxTokens: metadata.max_output_tokens ?? metadata.max_tokens ?? null,
    inputPerMillion: toPerMillion(metadata.input_cost_per_token),
    outputPerMillion: toPerMillion(metadata.output_cost_per_token),
    reasoning: metadata.supports_reasoning ?? null,
  };
}

function toPerMillion(value) {
  return typeof value === "number" ? value * 1_000_000 : null;
}

export function findModelsDevMatch(data, modelKey) {
  const { provider, model } = splitModelKey(modelKey);
  for (const catalogProvider of providerCandidates(provider)) {
    const models = data[catalogProvider]?.models ?? {};
    if (models[model]) return normalizeMetadata("models.dev", `${catalogProvider}/${model}`, models[model]);
  }
  return null;
}

export function findLiteLLMMatch(data, modelKey) {
  const { provider, model } = splitModelKey(modelKey);
  const providerAliases = {
    "openai-codex": "openai",
    "google-antigravity": "gemini",
    "opencode-go": "openrouter",
  };
  const candidates = [model, `${provider}/${model}`];
  if (providerAliases[provider]) candidates.push(`${providerAliases[provider]}/${model}`);
  for (const key of candidates) {
    if (data[key]) return normalizeMetadata("LiteLLM", key, data[key]);
  }
  return null;
}

export function findPiDevMatch(data, modelKey) {
  const metadata = data[modelKey];
  return metadata ? normalizeMetadata("Pi.dev", modelKey, metadata) : null;
}

export function matchCatalogs(catalogs, modelKey) {
  return {
    piDev: findPiDevMatch(catalogs.piDev.data, modelKey),
    modelsDev: findModelsDevMatch(catalogs.modelsDev.data, modelKey),
    litellm: findLiteLLMMatch(catalogs.litellm.data, modelKey),
  };
}

export async function loadCatalogs(providers = ["openai-codex", "anthropic", "google", "opencode-go"]) {
  const piJobs = providers.map(async (provider) => [provider, await fetchJson(`${SOURCE_URLS.piDevBase}${provider}`, `Pi.dev ${provider}`)]);
  const [modelsDevResult, litellmResult, ...piResults] = await Promise.allSettled([
    fetchJson(SOURCE_URLS.modelsDev, "models.dev"),
    fetchJson(SOURCE_URLS.litellm, "LiteLLM"),
    ...piJobs,
  ]);

  const source = (result, name, url) => result.status === "fulfilled"
    ? recordSource(name, url, result.value)
    : recordSource(name, url, null, result.reason);
  const piDevData = {};
  const piDevSources = piResults.map((result, index) => {
    const provider = providers[index];
    if (result.status === "fulfilled") {
      const [name, data] = result.value;
      const sourceRecord = recordSource(`Pi.dev/${name}`, `${SOURCE_URLS.piDevBase}${name}`, data);
      if (sourceRecord.status === "ok") {
        Object.assign(piDevData, Object.fromEntries(Object.entries(data).map(([id, metadata]) => [`${name}/${id}`, metadata])));
      }
      return sourceRecord;
    }
    return recordSource(`Pi.dev/${provider}`, `${SOURCE_URLS.piDevBase}${provider}`, null, result.reason);
  });

  return {
    accessedAt: new Date().toISOString(),
    modelsDev: source(modelsDevResult, "models.dev", SOURCE_URLS.modelsDev),
    litellm: source(litellmResult, "LiteLLM", SOURCE_URLS.litellm),
    piDev: {
      name: "Pi.dev",
      url: SOURCE_URLS.piDevBase,
      status: piDevSources.some((item) => item.status === "ok") ? "ok" : "unavailable",
      records: Object.keys(piDevData).length,
      data: piDevData,
      providers: piDevSources,
    },
  };
}
