#!/usr/bin/env node
// Independent benchmark rows for the models this gateway actually lists.
//
// One keyless source covers five upstreams: llmbenchmark.ai aggregates Arena, Epoch, Vals,
// DesignArena, the Artificial Analysis API, LiveBench, Aider and others, and every row keeps
// `sourceUrl` and `observedAt`. Only the matched rows are stored, never the full payload.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isEntrypoint } from "./lib/entrypoint.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const DATASET_URL = "https://llmbenchmark.ai/data/dataset.json";
// Upstreams worth a column: enough rows to be comparable, and a published leaderboard each.
export const KEEP_SOURCES = ["arena", "aa-api", "livebench", "vals-more", "aider", "epoch"];
const SCORES_PER_SOURCE = 2;
// Volume metrics (vote counts, token counts, training FLOPs) are not quality scores and would
// outrank a real Elo purely by magnitude.
export const NOT_A_QUALITY_SCORE = /votes|_tokens|flop|_interval|latency|throughput|price|cost|_rank$/;

export const normalize = (value) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

export function indexDataset(dataset) {
  const index = new Map();
  for (const model of dataset.models ?? []) {
    for (const key of [model.slug, model.name, model.id]) {
      const normalized = normalize(key);
      if (normalized && !index.has(normalized)) index.set(normalized, model);
    }
  }
  return index;
}

// A catalog route is `cliproxyapi/<id>` or `cliproxyapi/go/<id>`; the vendor id is the rest.
export function matchRoutes(catalog, index) {
  const matched = new Map();
  for (const row of catalog) {
    const bare = row.id.startsWith("go/") ? row.id.slice(3) : row.id;
    const model = index.get(normalize(bare));
    if (!model) continue;
    const entry = matched.get(model.slug) ?? { model, routes: [] };
    entry.routes.push(row.route);
    matched.set(model.slug, entry);
  }
  return [...matched.values()].sort((a, b) => a.model.slug.localeCompare(b.model.slug));
}

export function selectScores(dataset, slugs) {
  const wanted = new Set(slugs);
  const byModel = new Map();
  for (const score of dataset.scores ?? []) {
    if (!wanted.has(score.modelId)) continue;
    if (!KEEP_SOURCES.includes(score.source)) continue;
    if (typeof score.value !== "number") continue;
    if (NOT_A_QUALITY_SCORE.test(score.metric)) continue;
    const list = byModel.get(score.modelId) ?? [];
    list.push({
      source: score.source,
      metric: score.metric,
      value: score.value,
      unit: score.unit ?? null,
      observedAt: score.observedAt ?? null,
      setting: score.setting ?? null,
      sourceUrl: score.sourceUrl ?? null,
    });
    byModel.set(score.modelId, list);
  }
  // Deterministic order, no "best" claim: metric name, then source.
  for (const [modelId, list] of byModel) {
    const kept = [];
    const perSource = new Map();
    const seen = new Set();
    for (const score of list.sort((a, b) => a.source.localeCompare(b.source) || a.metric.localeCompare(b.metric))) {
      const key = `${score.source}|${score.metric}`;
      if (seen.has(key)) continue;
      const count = perSource.get(score.source) ?? 0;
      if (count >= SCORES_PER_SOURCE) continue;
      seen.add(key);
      perSource.set(score.source, count + 1);
      kept.push(score);
    }
    byModel.set(modelId, kept);
  }
  return byModel;
}

async function fetchDataset() {
  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(DATASET_URL, { headers: { "user-agent": "pi-model-fit/1.0" }, signal: AbortSignal.timeout(60_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

if (isEntrypoint(import.meta.url)) {
  const catalogDate = process.argv.includes("--catalog")
    ? process.argv[process.argv.indexOf("--catalog") + 1]
    : null;
  const gatewayRoot = join(ROOT, "references", "gateway-sync");
  const date = catalogDate ?? readdirSyncSafe(gatewayRoot).at(-1);
  const catalog = JSON.parse(readFileSync(join(gatewayRoot, date, "catalog.json"), "utf8")).rows;
  const dataset = await fetchDataset();
  const matched = matchRoutes(catalog, indexDataset(dataset));
  // `scores[].modelId` is the dataset `id`, not the slug.
  const scores = selectScores(dataset, matched.map((entry) => entry.model.id));
  const models = matched.map((entry) => ({
    slug: entry.model.slug,
    name: entry.model.name,
    provider: entry.model.provider,
    contextLength: entry.model.contextLength ?? null,
    pricing: entry.model.pricing ?? null,
    routes: entry.routes,
    scores: scores.get(entry.model.id) ?? [],
  }));
  const output = {
    generatedAt: new Date().toISOString(),
    datasetGeneratedAt: dataset.generatedAt ?? null,
    source: DATASET_URL,
    note: "Matched rows only, never the full payload. Each score keeps its own sourceUrl and observedAt; there is no merged rank.",
    upstreams: (dataset.sources ?? []).map(({ id, label, homepage, fetchedAt, rowCount }) => ({ id, label, homepage, fetchedAt, rowCount })),
    matched: models.length,
    models,
  };
  const target = join(ROOT, "references", "independent-benchmarks", `${new Date().toISOString().slice(0, 10)}.json`);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, `${JSON.stringify(output, null, 2)}\n`);
  const withScores = models.filter((model) => model.scores.length > 0).length;
  console.log(`independent benchmarks: ${models.length} matched models, ${withScores} with scores -> ${target}`);
}

function readdirSyncSafe(path) {
  try {
    return readdirSync(path).filter((name) => /^\d{4}-\d{2}-\d{2}$/.test(name)).sort();
  } catch {
    return [];
  }
}
