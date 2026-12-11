#!/usr/bin/env node
// Live CLIProxyAPI detection plus model-list and price sync. Never logs credentials.
// Derived-only posture (#62): the raw vendor payloads are written locally next to the
// derived catalog but stay gitignored; only catalog.json (with derivedFrom provenance)
// and sync.json are tracked.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { isEntrypoint } from "./lib/entrypoint.mjs";

export const DEFAULT_CONFIG = "/root/.pi/agent/cliproxyapi.json";
export const DEFAULT_PRICES_URL = "https://models.dev/api.json";
export const DEFAULT_ROOT = new URL("..", import.meta.url).pathname;

export function gatewayModelsUrl(baseUrl) {
  return `${baseUrl.replace(/\/+$/, "")}/v1/models?client_version=pi`;
}

export function normalizeGatewayModel(model) {
  if (!model || typeof model !== "object") return null;
  const id = typeof model.slug === "string" ? model.slug : typeof model.id === "string" ? model.id : null;
  if (!id) return null;
  const bare = id.startsWith("go/") ? id.slice(3) : id;
  return {
    id,
    route: `cliproxyapi/${id}`,
    providerType: id.startsWith("go/") ? "opencode-go" : "gateway",
    context: model.context_window ?? model.max_context_window ?? null,
    maxOutput: model.max_tokens ?? null,
    effort: Array.isArray(model.supported_reasoning_levels)
      ? model.supported_reasoning_levels.map((level) => (typeof level === "string" ? level : level?.effort ?? level?.level ?? null)).filter(Boolean)
      : [],
    evidence: { catalog: "live CLIProxyAPI", entitlement: "UNKNOWN", inference: "NOT RUN", quota: "UNKNOWN" },
  };
}

export function buildPriceIndex(payload) {
  const index = new Map();
  for (const [provider, data] of Object.entries(payload ?? {})) {
    for (const [id, model] of Object.entries(data?.models ?? {})) {
      if (!index.has(id)) index.set(id, []);
      index.get(id).push({
        provider,
        id,
        name: model.name ?? null,
        cost: model.cost ?? null,
        limit: model.limit ?? null,
        releaseDate: model.release_date ?? null,
        lastUpdated: model.last_updated ?? null,
      });
    }
  }
  return index;
}

export function preferredProviders(modelId) {
  if (modelId.startsWith("go/") || modelId.startsWith("deepseek-")) return ["opencode-go", "deepseek", "openai"];
  if (modelId.startsWith("claude-")) return ["anthropic"];
  if (modelId.startsWith("gemini-")) return ["google"];
  if (modelId.startsWith("gpt-")) return ["openai-codex", "openai"];
  if (modelId.startsWith("glm-")) return ["zhipuai", "opencode-go"];
  if (modelId.startsWith("mimo-")) return ["xiaomi", "opencode-go"];
  return ["opencode-go"];
}

export function selectPriceRows(models, priceIndex) {
  const rows = [];
  const unmatched = [];
  for (const model of models) {
    const bare = model.id.startsWith("go/") ? model.id.slice(3) : model.id;
    const preferred = preferredProviders(bare);
    const matches = [...(priceIndex.get(bare) ?? [])].sort(
      (a, b) => (preferred.indexOf(a.provider) + 1 || 99) - (preferred.indexOf(b.provider) + 1 || 99),
    );
    if (matches.length === 0) {
      unmatched.push(model.id);
      continue;
    }
    rows.push({ modelId: model.id, preferredProvider: matches[0].provider, matches: matches.slice(0, 5) });
  }
  return { rows, unmatched };
}

// A gateway that publishes no output limit (openai-compatibility routes) leaves the row
// unknown; the vendor price source fills it as a labeled claim, never as a gateway fact (#104).
export function resolveMaxOutput(model, match) {
  if (model.maxOutput != null) return { maxOutput: model.maxOutput, maxOutputSource: "gateway" };
  const vendor = match?.matches.find((row) => row.provider === match.preferredProvider)?.limit?.output;
  if (vendor != null) return { maxOutput: vendor, maxOutputSource: "vendor-claim" };
  return { maxOutput: null, maxOutputSource: "unknown" };
}

async function fetchJson(url, token) {
  const headers = { accept: "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
  const rawText = await response.text();
  return { payload: JSON.parse(rawText), status: response.status, rawText };
}

export async function sync({
  configPath = DEFAULT_CONFIG,
  outDir,
  pricesUrl = DEFAULT_PRICES_URL,
  fetchImpl = fetchJson,
  now = new Date(),
} = {}) {
  const config = JSON.parse(await readFile(configPath, "utf8"));
  if (!config.baseUrl || !config.apiKey) throw new Error("CLIProxyAPI config lacks baseUrl or apiKey");
  const endpoint = gatewayModelsUrl(config.baseUrl);
  const day = now.toISOString().slice(0, 10);
  const outputDir = outDir ?? join(DEFAULT_ROOT, "references", "gateway-sync", day);

  const { payload: gatewayPayload, status: gatewayStatus, rawText: gatewayWireText } = await fetchImpl(endpoint, config.apiKey);
  if (!Array.isArray(gatewayPayload?.models)) throw new Error("gateway response has no models array");
  const models = gatewayPayload.models.map(normalizeGatewayModel).filter(Boolean);

  const { payload: pricePayload, status: priceStatus, rawText: pricesWireText } = await fetchImpl(pricesUrl, null);
  const { rows: priceRows, unmatched } = selectPriceRows(models, buildPriceIndex(pricePayload));

  const catalog = models.map((model) => {
    const match = priceRows.find((row) => row.modelId === model.id);
    return { ...model, ...resolveMaxOutput(model, match), preferredPriceProvider: match?.preferredProvider ?? null, prices: match?.matches.slice(0, 3) ?? [] };
  });

  // Raw files and their sha256 identify the vendor response bytes as received:
  // the live fetch returns the wire text verbatim. An injected fetcher without
  // rawText (tests) falls back to the re-serialized payload, hashed as saved.
  const gatewayRawText = gatewayWireText ?? JSON.stringify(gatewayPayload, null, 2) + "\n";
  const pricesRawText = pricesWireText ?? JSON.stringify(pricePayload, null, 2) + "\n";
  const derivedFrom = {
    sourceUrl: endpoint,
    capturedAt: now.toISOString(),
    rawSha256: createHash("sha256").update(gatewayRawText).digest("hex"),
    prices: {
      sourceUrl: pricesUrl,
      capturedAt: now.toISOString(),
      rawSha256: createHash("sha256").update(pricesRawText).digest("hex"),
    },
  };

  const metadata = {
    syncedAt: now.toISOString(),
    gateway: { endpoint: new URL(endpoint).origin, status: gatewayStatus, credential: "redacted" },
    prices: { url: pricesUrl, status: priceStatus, matchedModels: priceRows.length, unmatchedModels: unmatched },
    modelCount: models.length,
    files: ["catalog.json", "sync.json"],
    derivedFrom,
  };

  const derivedCatalog = {
    schemaVersion: 1,
    derivedFrom,
    syncedAt: metadata.syncedAt,
    modelCount: models.length,
    rows: catalog,
  };

  await mkdir(outputDir, { recursive: true });
  await writeFile(join(outputDir, "gateway-models.raw.json"), gatewayRawText);
  await writeFile(join(outputDir, "prices.raw.json"), pricesRawText);
  await writeFile(join(outputDir, "catalog.json"), JSON.stringify(derivedCatalog, null, 2) + "\n");
  await writeFile(join(outputDir, "sync.json"), JSON.stringify(metadata, null, 2) + "\n");
  return { outputDir, metadata };
}

function parseArgs(args) {
  const value = (flag) => {
    const index = args.indexOf(flag);
    return index >= 0 ? args[index + 1] : undefined;
  };
  return { configPath: value("--config"), outDir: value("--out-dir"), pricesUrl: value("--prices-url") };
}

if (isEntrypoint(import.meta.url)) {
  try {
    const options = parseArgs(process.argv.slice(2));
    const result = await sync(options);
    console.log(`CLIProxyAPI sync: ${result.metadata.modelCount} models, ${result.metadata.prices.matchedModels} price matches`);
    console.log(`Output: ${result.outputDir}`);
  } catch (error) {
    console.error(`CLIProxyAPI sync failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
