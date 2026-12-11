// Loads the evidence the site renders and joins it into one row per route.
// Every number keeps its provenance: a route row is a catalog fact, a benchmark cell is a
// local measurement, and a community score is an independent benchmark claim that is never merged into
// either. Nothing here proves entitlement, inference or quota.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const latestDir = (root, prefix) => {
  const names = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(prefix))
    .map((entry) => entry.name)
    .sort();
  return names.at(-1) ?? null;
};

export function loadEvidence(root) {
  const gatewayRoot = join(root, "references", "gateway-sync");
  const gatewayDate = latestDir(gatewayRoot, "2");
  if (!gatewayDate) throw new Error("no references/gateway-sync/<date> snapshot");
  const catalog = readJson(join(gatewayRoot, gatewayDate, "catalog.json")).rows;

  const opencodeRoot = join(root, "references", "opencode-api");
  const overlayFile = existsSync(opencodeRoot)
    ? readdirSync(opencodeRoot).filter((name) => name.endsWith("-models-overlay.json")).sort().at(-1)
    : null;
  const overlay = overlayFile ? readJson(join(opencodeRoot, overlayFile)) : null;
  const overlayDate = overlayFile ? overlayFile.replace("-models-overlay.json", "") : null;
  const overlayModels = new Map(
    (overlay?.providers?.cliproxyapi?.models ?? []).map((model) => [model.id, model]),
  );

  const benchmarkRoot = join(root, "references", "benchmarks");
  const benchmarkDate = latestDir(benchmarkRoot, "2");
  const benchmarkSummary = benchmarkDate ? readJson(join(benchmarkRoot, benchmarkDate, "summary.json")) : [];
  const benchmarkByRoute = new Map();
  for (const row of benchmarkSummary) {
    const bucket = benchmarkByRoute.get(row.route) ?? { route: row.route, runs: [] };
    bucket.runs.push(row);
    benchmarkByRoute.set(row.route, bucket);
  }
  for (const bucket of benchmarkByRoute.values()) {
    bucket.runs.sort((a, b) => b.passes - a.passes || (a.median_sec ?? 0) - (b.median_sec ?? 0));
    bucket.best = bucket.runs[0];
  }

  const communityRoot = join(root, "references", "community-benchmarks");
  const communityFile = existsSync(communityRoot)
    ? readdirSync(communityRoot).filter((name) => name.endsWith(".json")).sort().at(-1)
    : null;
  const community = communityFile ? readJson(join(communityRoot, communityFile)) : null;
  const communityByRoute = new Map();
  for (const [model, route] of Object.entries(community?.localRoutes ?? {})) {
    const result = community.results.find((row) => row.model === model);
    // The catalog route is `cliproxyapi/<id>`, so key on the model id the community names.
    if (result) communityByRoute.set(route, result);
  }

  const priceOf = (row) => {
    const model = overlayModels.get(row.id);
    if (model?.cost) return model.cost;
    const preferred = row.prices?.find((price) => price.provider === row.preferredPriceProvider) ?? row.prices?.[0];
    if (!preferred) return null;
    const input = preferred.input ?? preferred.inputPer1M ?? null;
    const output = preferred.output ?? preferred.outputPer1M ?? null;
    if (input === null && output === null) return null;
    return { input, output, cacheRead: preferred.cacheRead ?? null };
  };

  const routes = catalog.map((row) => {
    const cost = priceOf(row);
    const overlayModel = overlayModels.get(row.id);
    return {
      id: row.id,
      route: row.route,
      provider: row.providerType,
      context: overlayModel?.contextWindow ?? row.context ?? null,
      maxOutput: overlayModel?.maxTokens ?? row.maxOutput ?? null,
      effort: row.effort ?? [],
      free: cost ? (cost.input === 0 && cost.output === 0) : null,
      cost,
      priceSource: overlayModels.has(row.id) ? `opencode overlay ${overlayDate}` : (cost ? "gateway snapshot prices" : null),
      evidence: row.evidence ?? {},
      benchmark: benchmarkByRoute.get(row.route)?.best ?? null,
      benchmarkRuns: benchmarkByRoute.get(row.route)?.runs.length ?? 0,
      community: communityByRoute.get(row.id) ?? null,
    };
  });

  const reportsDir = join(root, "reports");
  const reports = readdirSync(reportsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md") && !entry.name.startsWith("."))
    .map((entry) => entry.name)
    .sort()
    .reverse();

  // Observed spend, when the Beacon endpoint has run on this host. Absent is normal.
  const observedRoot = join(root, "references", "observed-usage");
  const observedFile = existsSync(observedRoot)
    ? readdirSync(observedRoot).filter((name) => name.endsWith(".json")).sort().at(-1)
    : null;
  const observed = observedFile ? readJson(join(observedRoot, observedFile)) : null;

  // Independent benchmark rows, matched to catalog routes by the ingest script.
  const independentRoot = join(root, "references", "independent-benchmarks");
  const independentFile = existsSync(independentRoot)
    ? readdirSync(independentRoot).filter((name) => name.endsWith(".json")).sort().at(-1)
    : null;
  const independent = independentFile ? readJson(join(independentRoot, independentFile)) : null;

  // The registry the research pass maintains: every URL a number can be traced back to.
  const sourceIndexPath = join(root, "references", "source-index.json");
  const sourceIndex = existsSync(sourceIndexPath) ? readJson(sourceIndexPath) : null;

  return {
    routes,
    gatewayDate,
    overlayDate,
    benchmarkDate,
    community,
    communityFile,
    observed,
    observedFile,
    independent,
    independentFile,
    sources: sourceIndex?.sources ?? [],
    sourcesUpdatedAt: sourceIndex?.updatedAt ?? null,
    reports,
    reportsDir,
    counts: {
      routes: routes.length,
      go: routes.filter((row) => row.provider === "opencode-go").length,
      free: routes.filter((row) => row.free).length,
      priced: routes.filter((row) => row.cost).length,
      measured: routes.filter((row) => row.benchmark).length,
      community: routes.filter((row) => row.community).length,
    },
  };
}
