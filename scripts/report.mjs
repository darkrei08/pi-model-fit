#!/usr/bin/env node
// Generate a date-stamped model evaluation report analyzing all available models
// across CLIProxyAPI and native providers, applying vekexasia context-budget best practices,
// and recommending optimal models and reasoning efforts for Pi workflow roles.
//
// Usage: node scripts/report.mjs [--out <file>] [--stdout] [--json] [--from-evidence <inputs-dir>]
//
// A live run freezes the inputs it consumed (inventory snapshot, preflight
// payload, plan detection, bridge listing, GGA provider, role groups,
// history, threshold policy, registries, fetched catalogs, clock) into
// `<userReportsDir>/inputs-<date>/`. `--from-evidence <dir>` replays a report
// offline from those frozen inputs only: no live probe, fetch, or bridge call.

import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, parse, relative, resolve, sep } from "node:path";
import { loadCatalogs, matchCatalogs } from "./sources.mjs";
import { parseModelList } from "./preflight.mjs";
import { getInventorySnapshot } from "./lib/inventory-snapshot.mjs";
import { detectPlans } from "./plan.mjs";
import { attributeDomain } from "./quota.mjs";
import { loadRoleGroupMap, normalizeRoleRoute, normalizeRoleRoutes } from "./role-routes.mjs";
import { buildBenchmarkSnapshot, renderBenchmarkMarkdown } from "./benchmark.mjs";
import { chooseAvailable, formatRoute } from "./report-helpers.mjs";
import { loadThresholdPolicy, thresholdAdvisories, thresholdPolicyPath } from "./threshold-policy.mjs";
import { loadHistory } from "./history.mjs";
import { legacyReportsDir, reportsDir as resolveReportsDir } from "./lib/state-paths.mjs";
import { formatOutcomeSection, parseOutcomeEnv } from "./lib/weekly-refresh-outcome.mjs";

function parseTokenString(str) {
  if (!str || str === "unknown") return null;
  const s = String(str).trim();
  const m = /^([\d.]+)\s*([KkMm])?$/.exec(s);
  if (!m) return null;
  const num = parseFloat(m[1]);
  const unit = (m[2] ?? "").toUpperCase();
  if (unit === "M") return Math.round(num * 1_000_000);
  if (unit === "K") return Math.round(num * 1_000);
  return Math.round(num);
}

function classifySpeedTier(modelId) {
  if (!modelId) return "UNVERIFIED";
  const modelName = (modelId.split("/")[1] ?? modelId).toLowerCase();
  if (modelName.includes("flash") || modelName.includes("haiku") || modelName.includes("lite") || modelName.includes("spark")) {
    return "Flash / High Throughput";
  }
  if (
    modelName.includes("opus") ||
    modelName.includes("luna") ||
    modelName.includes("astra") ||
    modelName.includes("fable") ||
    modelName.includes("-pro") ||
    modelName.endsWith("pro")
  ) {
    return "Deep Reasoning / Frontier";
  }
  return "Balanced / Standard";
}

const skillRootForPolicy = join(import.meta.dirname, "..");
// Generated reports are user state: they live in the reports dir under the
// preflight cache base (or PI_MODEL_FIT_REPORTS_DIR), never in the package
// dir, so an installed package works without a Git checkout. The package
// reports/ dir is read only as a legacy history fallback.
const userReportsDir = resolveReportsDir({ env: process.env, packageRoot: skillRootForPolicy });
const legacyReports = legacyReportsDir({ packageRoot: skillRootForPolicy });
// Frozen-input replay (--from-evidence): loaded and validated before any
// inventory acquisition or output-path write, so a missing or incomplete
// evidence dir fails closed and leaves nothing written.
const fromEvidenceEquals = process.argv.find((arg) => arg.startsWith("--from-evidence="));
const fromEvidenceIndex = process.argv.indexOf("--from-evidence");
const hasFromEvidence = Boolean(fromEvidenceEquals) || fromEvidenceIndex !== -1;
const fromEvidenceArg = fromEvidenceEquals
  ? fromEvidenceEquals.slice("--from-evidence=".length)
  : fromEvidenceIndex !== -1 ? process.argv[fromEvidenceIndex + 1] ?? "" : undefined;
let frozen = null;
if (hasFromEvidence) {
  const failFrozen = (message) => {
    console.error(`report: --from-evidence ${fromEvidenceArg || "(missing argument)"}: ${message}`);
    process.exit(1);
  };
  if (!fromEvidenceArg || fromEvidenceArg.startsWith("--")) failFrozen("missing evidence directory argument");
  const evidenceDir = resolve(fromEvidenceArg);
  for (const name of ["metadata.json", "snapshot.json", "catalogs.json"]) {
    if (!existsSync(join(evidenceDir, name))) failFrozen(`missing ${name} in ${evidenceDir}; cannot replay offline`);
  }
  try {
    frozen = {
      dir: evidenceDir,
      metadata: JSON.parse(readFileSync(join(evidenceDir, "metadata.json"), "utf8")),
      snapshot: JSON.parse(readFileSync(join(evidenceDir, "snapshot.json"), "utf8")),
      catalogs: JSON.parse(readFileSync(join(evidenceDir, "catalogs.json"), "utf8")),
    };
  } catch (error) {
    failFrozen(`unreadable frozen input (${error instanceof Error ? error.message : String(error)})`);
  }
  if (!frozen.metadata?.dateStr || !frozen.metadata?.timestamp || !frozen.metadata?.nodeVersion) failFrozen("metadata.json lacks dateStr/timestamp/nodeVersion");
  for (const field of ["inventory", "preflight", "plan", "bridgeListing", "roleGroupMap", "mergedHistory", "thresholdPolicy", "registries"]) {
    if (frozen.snapshot?.[field] == null) failFrozen(`snapshot.json lacks ${field}`);
  }
  if (!frozen.snapshot.registries?.sourceIndex || !frozen.snapshot.registries?.parameterIndex || !frozen.snapshot.registries?.providerIndex) {
    failFrozen("snapshot.json registries are incomplete");
  }
}
// Validate the output target BEFORE any inventory/cache writes, resolving
// symlinks: a refused --out must leave nothing written, and a symlink inside
// an allowed root must not redirect the write outside it. Allowed roots: the
// user reports dir (the default target), the git worktree of a local checkout,
// or an installed skill directory.
const targetDateStr = frozen?.metadata.dateStr ?? new Date().toISOString().slice(0, 10);
const earlyOutIndex = process.argv.indexOf("--out");
const targetPath = earlyOutIndex !== -1 && process.argv[earlyOutIndex + 1]
  ? resolve(process.argv[earlyOutIndex + 1])
  : join(userReportsDir, `${targetDateStr}.md`);
// Resolve symlinks component by component, including dangling symlinks
// (existsSync/realpathSync miss those: a dangling link must still be followed
// to its target so the containment check sees where the write would land).
const canonicalPath = (path) => {
  const rootPart = parse(resolve(path)).root;
  let queue = resolve(path).split(sep).filter(Boolean);
  let current = rootPart;
  for (let guard = 0; queue.length; ) {
    const candidate = join(current, queue.shift());
    let stat;
    try { stat = lstatSync(candidate); } catch { current = candidate; continue; }
    if (!stat.isSymbolicLink()) { current = candidate; continue; }
    if (++guard > 40) return candidate;
    const linkTarget = readlinkSync(candidate);
    const targetAbs = isAbsolute(linkTarget) ? linkTarget : join(dirname(candidate), linkTarget);
    queue = [...resolve(targetAbs).split(sep).filter(Boolean), ...queue];
    current = rootPart;
  }
  return current;
};
const isInside = (root, target) => {
  const rel = relative(root, target);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
};
const earlyGitRoot = (() => {
  try {
    return execFileSync("git", ["-C", skillRootForPolicy, "rev-parse", "--show-toplevel"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
})();
const earlyInstalledRoot = existsSync(join(skillRootForPolicy, "SKILL.md")) ? skillRootForPolicy : null;
const allowedRoots = [userReportsDir, earlyGitRoot, earlyInstalledRoot].filter(Boolean).map(canonicalPath);
// --json also writes the `.json` sibling of the `.md` target: validate that path too.
const jsonTargetPath = targetPath.replace(/\.md$/, ".json");
const insideAllowed = (path) => allowedRoots.some((root) => isInside(root, canonicalPath(path)));
if (!insideAllowed(targetPath) || (jsonTargetPath !== targetPath && !insideAllowed(jsonTargetPath))) {
  console.error(`report: refusing to write ${targetPath}: outside the user reports dir, a git worktree, or the installed skill directory. Pass --out with a path inside one of those.`);
  process.exit(1);
}
const thresholdPolicy = frozen ? frozen.snapshot.thresholdPolicy : loadThresholdPolicy(thresholdPolicyPath(process.argv.slice(2), process.env, skillRootForPolicy));
const referencesRoot = join(skillRootForPolicy, "references");
const readRegistry = (name) => JSON.parse(readFileSync(join(referencesRoot, name), "utf8"));
// Load report registries before inventory/catalog generation so every later value has
// the same source, parameter, and provider vocabulary.
const sourceIndex = frozen ? frozen.snapshot.registries.sourceIndex : readRegistry("source-index.json");
const parameterIndex = frozen ? frozen.snapshot.registries.parameterIndex : readRegistry("parameter-index.json");
const providerIndex = frozen ? frozen.snapshot.registries.providerIndex : readRegistry("provider-index.json");

function computeContextBudget(contextStr, maxOutStr) {
  const c = parseTokenString(contextStr);
  const m = parseTokenString(maxOutStr);
  if (!c) return null;

  const defaultReserve = Math.max(m ?? 0, thresholdPolicy.defaults.reserveFloor);
  const defaultTrigger = c - defaultReserve;
  const defaultTriggerPct = ((defaultTrigger / c) * 100).toFixed(1);

  // Reserve tuning according to vekexasia formula:
  // reserveTokens = C - floor(p * C); floor constraint uses the policy reserveFloor.
  const calcReserve = (pct) => {
    const raw = c - Math.floor(pct * c);
    return Math.max(raw, m ?? 0, defaultReserve);
  };

  const reserveTarget = calcReserve(thresholdPolicy.defaults.triggerTarget);
  const reserveFloorTrigger = calcReserve(thresholdPolicy.defaults.triggerFloor);

  return {
    contextTokens: c,
    maxOutTokens: m,
    defaultReserve,
    defaultTrigger,
    defaultTriggerPct: `${defaultTriggerPct}%`,
    reserveTarget,
    triggerTarget: c - reserveTarget,
    reserveFloorTrigger,
    triggerFloor: c - reserveFloorTrigger,
    smallOutputWarning: m !== null && m < thresholdPolicy.defaults.outputFloor,
    inputHeadroom: m === null ? null : c - m,
    inputHeadroomWarning: m === null
      ? null
      : c - m <= 0
        ? "ZERO"
        : c - m < thresholdPolicy.defaults.reserveFloor
          ? "INSUFFICIENT"
          : null,
  };
}

// 1. One in-process inventory acquisition: the catalog is probed once and
// shared by the inventory payload and the preflight snapshot.
const snapshot = frozen ? frozen.snapshot : await getInventorySnapshot();
const parsedInventory = snapshot.inventory;
const normalizedRoles = normalizeRoleRoutes(parsedInventory.roles ?? []);
const inventory = { ...parsedInventory, roles: normalizedRoles };
const preflight = snapshot.preflight;
const plan = frozen ? frozen.snapshot.plan : await detectPlans({ dir: parsedInventory.piDir });
const availableModels = new Set(inventory.availableModels);
const selectAvailable = (candidates) => chooseAvailable(candidates, availableModels);
const routeEvidence = (model) => availableModels.has(model) ? "Pi-listed; entitlement/inference/quota UNKNOWN" : "UNVERIFIED / unavailable";

// 2. Fetch the bounded public catalogs used for cross-checking.
const catalogs = frozen ? frozen.catalogs : await loadCatalogs();

const dateStr = targetDateStr;
const timestamp = frozen?.metadata.timestamp ?? new Date().toISOString();
const nodeVersion = frozen?.metadata.nodeVersion ?? process.version;
const historyFrom = (dir) => loadHistory({ reportsDir: dir, currentDate: dateStr });
const mergedHistory = frozen ? frozen.snapshot.mergedHistory : (() => {
  const byDate = new Map();
  for (const file of [...historyFrom(userReportsDir).files, ...historyFrom(legacyReports).files]) {
    if (!byDate.has(file.date)) byDate.set(file.date, file);
  }
  const files = [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 2);
  return { files, missingVersions: Math.max(0, 2 - files.length) };
})();
const benchmark = buildBenchmarkSnapshot({
  inventory,
  preflight,
  now: timestamp,
  history: mergedHistory,
});

// Group models
const cliproxyModels = [];
const nativeModels = [];

for (const [key, meta] of Object.entries(inventory.modelsMetadata)) {
  const budget = computeContextBudget(meta.context, meta.maxOut);
  const speed = classifySpeedTier(meta.model);
  const matches = matchCatalogs(catalogs, key);
  const hasPiCost = Number.isFinite(matches.piDev?.inputPerMillion) && Number.isFinite(matches.piDev?.outputPerMillion);
  const piCost = hasPiCost
    ? `$${matches.piDev.inputPerMillion}/$${matches.piDev.outputPerMillion}`
    : "Subscription/Gateway";

  const entry = {
    key,
    provider: meta.provider,
    model: meta.model,
    context: meta.context,
    maxOut: meta.maxOut,
    thinking: meta.thinking,
    images: meta.images,
    speed,
    budget,
    cost: piCost,
    catalogs: matches,
  };

  if (meta.provider === "cliproxyapi") {
    cliproxyModels.push(entry);
  } else {
    nativeModels.push(entry);
  }
}

// Recommendations retain the current route when entitlement, inference, and quota evidence are incomplete.
const roleRationales = {
  developer: "General implementation and tool use.",
  oracle: "Independent architectural challenge.",
  researcher: "Source comparison and citation-heavy investigation.",
  reviewer: "Code review and defect detection.",
  scout: "Fast repository mapping with large context.",
  architect: "Module boundaries and domain modeling.",
  security: "Trust-boundary and vulnerability analysis.",
  debugger: "Reproducible failure diagnosis and root-cause analysis.",
  verifier: "Independent end-to-end validation of completed work.",
  "market-researcher": "Source-backed provider, product, and competitive research.",
  "marketing-strategist": "Evidence-backed audience, messaging, and campaign planning.",
  qa: "Test coverage and behavioral verification.",
  release: "Release artifact and migration verification.",
  sre: "Operational and failure-mode analysis.",
  summarizer: "Low-cost text compression.",
  "tests-expert": "Test authoring and edge-case analysis.",
};
const effortInModelId = (model) => /(?:^|[-_])(off|minimal|low|medium|high|xhigh|max)$/.test(String(model ?? ""));
const planForDomain = (domain) => {
  const detected = {
    "openai-codex": plan.openai,
    anthropic: plan.anthropic,
    "opencode-go": plan.opencodeGo,
    "google-antigravity": plan.antigravity,
  }[domain];
  return detected && detected !== "unknown" ? detected : "UNKNOWN";
};
const billingForRoute = (route) => {
  const { domain } = attributeDomain(route);
  return { domain: domain === "unknown" ? "UNKNOWN" : domain, plan: planForDomain(domain) };
};
const roleRecommendations = normalizedRoles.map((current) => {
  const billing = billingForRoute(current.model);
  return {
    role: current.role,
    current,
    // Fail closed: recommend an exact Pi-listed route or nothing, never an unavailable candidate.
    recommended: selectAvailable(current.model ? [current.model] : []),
    effort: effortInModelId(current.model) ? null : current.effort ?? "UNKNOWN",
    billingDomain: billing.domain,
    plan: billing.plan,
    nativeAlt: null,
    rationale: `${roleRationales[current.role] ?? "Role-specific work."} Retain the configured route until entitlement, inference, and quota are verified.`,
  };
});

function parseGgaProvider(provider) {
  const separator = provider?.indexOf(":") ?? -1;
  if (separator <= 0 || separator === provider.length - 1) return null;
  const bridge = provider.slice(0, separator);
  const parsedRoute = normalizeRoleRoute({ model: provider.slice(separator + 1) });
  if (!parsedRoute.model) return null;
  const route = formatRoute(parsedRoute.model, parsedRoute.effort);
  return {
    bridge,
    provider: parsedRoute.model.split("/")[0] ?? null,
    route,
    model: parsedRoute.model,
    modelId: parsedRoute.model.split("/").slice(1).join("/") || parsedRoute.model,
    effort: parsedRoute.effort ?? null,
  };
}


const roleThresholdRows = normalizedRoles.map((role) => {
  const meta = inventory.modelsMetadata?.[role.model] ?? {};
  return { role: role.role, context: meta.context, maxOut: meta.maxOut };
});
const thresholdAdvisoryLines = thresholdAdvisories(thresholdPolicy, roleThresholdRows);

const roleGroupMap = frozen ? frozen.snapshot.roleGroupMap : loadRoleGroupMap(inventory.piDir);
const roleResponsibilities = Object.fromEntries(roleRecommendations.map((row) => [row.role, row.rationale]));
const normalizeRoute = (value) => String(value ?? "").replace(/:(off|minimal|low|medium|high|xhigh|max)$/, "");
const matrixRows = normalizedRoles.map((role) => {
  const groupId = roleGroupMap[role.role];
  const group = preflight.matrix[groupId];
  const entries = group?.entries ?? [];
  const primary = role.model
    ? formatRoute(role.model, effortInModelId(role.model) ? null : role.effort ?? "UNKNOWN")
    : "unassigned";
  const primaryIndex = entries.findIndex((entry) => normalizeRoute(entry.route) === normalizeRoute(role.model));
  const failovers = primaryIndex >= 0
    ? entries.slice(primaryIndex + 1).map((entry) => `${entry.route} [${entry.state}]`).join(", ") || "none"
    : "primary not present in the observed HA group";
  return `| **${role.role}** | \`${primary}\` | \`${groupId ?? "unknown"}\` | ${failovers} | ${roleResponsibilities[role.role] ?? "Role-specific work."} |`;
}).join("\n");

const routeWithoutEffort = (route) => String(route ?? "").replace(/:(off|minimal|low|medium|high|xhigh|max)$/, "");
const readGgaProvider = () => {
  for (const base of [inventory.piDir, skillRootForPolicy]) {
    const metadataPath = join(base, ".gga");
    if (!existsSync(metadataPath)) continue;
    // Only consume the non-secret PROVIDER metadata; credentials and other dotenv
    // values never enter the report.
    const line = readFileSync(metadataPath, "utf8").split(/\r?\n/).find((entry) => /^\s*PROVIDER\s*=/.test(entry));
    if (!line) continue;
    const value = line.replace(/^\s*PROVIDER\s*=\s*/, "").trim().replace(/^['"]|['"]$/g, "");
    if (value) return value;
  }
  return null;
};

function resolveGgaConfig(rawProvider, roles, aliases) {
  const parsed = parseGgaProvider(rawProvider);
  if (!parsed) return null;
  const alias = aliases?.[parsed.model];
  const aliasRole = roles.find((role) => role.model === parsed.model || role.role === parsed.model);
  const resolvedAlias = alias?.model ?? aliasRole?.model;
  if (resolvedAlias && !parsed.model.includes("/")) {
    const model = resolvedAlias;
    const effort = parsed.effort ?? alias?.effort ?? aliasRole?.effort ?? null;
    return {
      ...parsed,
      provider: model?.split("/")[0] ?? null,
      model,
      modelId: model?.split("/").slice(1).join("/") || model,
      effort,
      route: formatRoute(model, effort),
    };
  }
  return parsed;
}

// GGA configuration is independent from the workflow reviewer role. The explicit
// environment override wins over the non-secret PROVIDER metadata in `.gga`.
const ggaProviderOverride = frozen ? (frozen.snapshot.ggaProviderOverride ?? null) : (process.env.GGA_PROVIDER?.trim() || null);
const ggaProviderMetadata = frozen ? (frozen.snapshot.ggaProviderMetadata ?? null) : readGgaProvider();
const ggaProviderRaw = ggaProviderOverride ?? ggaProviderMetadata;
const ggaConfig = resolveGgaConfig(ggaProviderRaw, normalizedRoles, inventory.aliases);
const currentReviewer = normalizedRoles.find((r) => r.role === "reviewer");
const bridgeListing = frozen ? frozen.snapshot.bridgeListing : (() => {
  if (!ggaConfig?.bridge || !ggaConfig.provider) {
    return { status: "UNKNOWN", detail: "effective GGA bridge or provider is UNKNOWN" };
  }
  const bridgeCommand = ggaConfig.bridge === "kilo" ? "kilo" : ggaConfig.bridge;
  try {
    const output = execFileSync(bridgeCommand, ["--list-models", ggaConfig.provider], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    const listed = parseModelList(output).rows.some((row) => row.id === routeWithoutEffort(ggaConfig.route));
    return listed
      ? { status: "Bridge-listed", detail: `effective bridge \`${ggaConfig.bridge}\` listed the configured route` }
      : { status: "UNVERIFIED", detail: `effective bridge \`${ggaConfig.bridge}\` did not list ${routeWithoutEffort(ggaConfig.route)}` };
  } catch {
    return { status: "UNKNOWN", detail: `effective bridge \`${ggaConfig.bridge}\` has no verifiable model listing` };
  }
})();
const reviewerRoute = currentReviewer ? formatRoute(currentReviewer.model, currentReviewer.effort) : null;
const ggaMatchesReviewer = Boolean(
  ggaConfig?.route
  && reviewerRoute
  && currentReviewer?.model?.startsWith("cliproxyapi/")
  && ggaConfig.route === reviewerRoute,
);
const ggaReviewer = {
  currentRole: currentReviewer,
  effectiveRoute: ggaConfig?.route ?? null,
  configuredProvider: ggaConfig?.provider ?? null,
  configuredModel: ggaConfig?.modelId ?? null,
  configuredEffort: ggaConfig?.effort ?? null,
  configurationSource: ggaProviderOverride ? "GGA_PROVIDER override" : ggaProviderMetadata ? ".gga PROVIDER metadata" : "UNKNOWN",
  recommendedModel: ggaMatchesReviewer && bridgeListing.status === "Bridge-listed" ? currentReviewer.model : null,
  recommendedEffort: ggaMatchesReviewer && bridgeListing.status === "Bridge-listed" ? currentReviewer.effort : null,
  bridge: ggaConfig?.bridge ?? "UNKNOWN",
  availability: bridgeListing.status,
  availabilityEvidence: bridgeListing.detail,
  rationale: ggaMatchesReviewer && bridgeListing.status === "Bridge-listed"
    ? `Configured GGA route matches the CLIProxyAPI reviewer route \`${reviewerRoute}\` and is present in the effective-bridge listing.`
    : "no substitution authorized; GGA availability is UNVERIFIED without effective-bridge proof",
};

const allowedSourceStatuses = new Set(["verified", "partially_verified", "unavailable", "deployment_specific"]);
const sourceStatus = (status) => status === "verified-shape"
  ? "partially_verified"
  : allowedSourceStatuses.has(status) ? status : "unavailable";
const normalizedSources = sourceIndex.sources.map((source) => {
  const verification = source.verification ?? {};
  const url = typeof source.url === "string"
    ? source.url
    : typeof source.urlTemplate === "string" ? source.urlTemplate : "UNKNOWN";
  return {
    id: source.id,
    status: sourceStatus(verification.status),
    checkedAt: verification.checkedAt ?? "UNKNOWN",
    url,
    caveat: source.caveat ?? "UNKNOWN",
  };
});
const sourceRows = normalizedSources
  .map((source) => `| \`${source.id}\` | ${source.status} | ${source.checkedAt} | ${source.url} | ${source.caveat.replace(/\|/g, "/")} |`)
  .join("\n");
const providerInventory = (provider) => {
  // Gemini gateway routes are Google Antigravity inventory evidence even when Pi labels them cliproxyapi.
  const models = Object.entries(inventory.modelsMetadata).filter(([route, model]) =>
    model.provider === provider || (provider === "google-antigravity" && attributeDomain(route).domain === provider),
  ).length;
  const configured = inventory.loggedInProviders.includes(provider);
  return {
    models,
    configured,
    availability: models ? "available in Pi" : "UNVERIFIED / unavailable",
  };
};
const googleAntigravityInventory = providerInventory("google-antigravity");
const providerRows = ["openai-codex", "anthropic", "google-antigravity", "opencode-go", "cliproxyapi"]
  .map((provider) => {
    const { models, configured, availability } = providerInventory(provider);
    return `| \`${provider}\` | ${configured ? "configured" : "not listed as configured"} | ${models} | ${availability} |`;
  })
  .join("\n");

const catalogLabel = (match) => match
  ? `${match.sourceKey} (${match.contextWindow ?? "context unknown"}/${match.maxTokens ?? "output unknown"})`
  : "UNVERIFIED";
const catalogSummary = (modelKey) => {
  const matches = matchCatalogs(catalogs, modelKey);
  return `Pi.dev: ${catalogLabel(matches.piDev)}; models.dev: ${catalogLabel(matches.modelsDev)}; LiteLLM: ${catalogLabel(matches.litellm)}`;
};
const aliasRows = Object.entries(inventory.aliases)
  .map(([alias, resolved]) => {
    const modelKey = resolved.model;
    return `| \`${alias}\` | \`${modelKey}\` | ${resolved.effort ?? "none"} | ${routeEvidence(modelKey)} | ${catalogSummary(modelKey)} |`;
  })
  .join("\n");
const roleSourceRows = normalizedRoles
  .map((role) => `| **${role.role}** | \`${role.model ?? "unassigned"}\` | ${role.model ? routeEvidence(role.model) : "UNVERIFIED"} | ${role.model ? catalogSummary(role.model) : "UNVERIFIED"} |`)
  .join("\n");
const comparisonModels = [...cliproxyModels, ...nativeModels];
const comparisonRows = comparisonModels
  .map((model) => `| \`${model.key}\` | ${model.provider} | ${model.context ?? "UNKNOWN"} | ${model.maxOut ?? "UNKNOWN"} | ${routeEvidence(model.key)} | ${catalogSummary(model.key)} |`)
  .join("\n");
const openItems = [
  ...comparisonModels
    .filter((model) => availableModels.has(model.key))
    .map((model) => `\`${model.key}\`: entitlement, inference, and quota UNKNOWN.`),
  ...(normalizedRoles.some((role) => !role.model) ? ["One or more workflow roles are unassigned (UNVERIFIED)."] : []),
  ...(ggaConfig ? [] : ["GGA provider/model/effort configuration is UNKNOWN."]),
  ...(ggaReviewer.availability !== "Bridge-listed" ? [`GGA availability is ${ggaReviewer.availability}: no non-secret effective-bridge model listing proved the configured route.`] : []),
  ...comparisonModels
    .filter((model) => model.budget?.inputHeadroomWarning)
    .map((model) => `${model.key}: ${model.budget.inputHeadroomWarning === "ZERO" ? "zero" : "insufficient"} input headroom when max output consumes the context window.`),
  "No live inference or latency evidence was collected; quota remains UNKNOWN where billing evidence is absent.",
];

// Build Markdown Report
// weekly-refresh.mjs passes its outcome here so a failed/partial run is visible in the dated report.
const weeklyRefreshOutcome = frozen ? (frozen.snapshot.weeklyRefreshOutcome ?? null) : parseOutcomeEnv(process.env.WEEKLY_REFRESH_OUTCOME);
const md = `# Model Evaluation & Role Fit Report (${dateStr})

Generated on: \`${timestamp}\`
Runtime: Node ${nodeVersion} | Pi Directory: \`${inventory.piDir}\`
Configuration Sources:
- Roles: \`${inventory.sources.roles ?? "none"}\`
- Settings: \`${inventory.sources.settings ?? "none"}\`
- Registries: \`source-index.json\` (${sourceIndex.sources.length} sources), \`parameter-index.json\` (${parameterIndex.parameters.length} parameters), \`provider-index.json\` (${providerIndex.providers.length} providers)

${weeklyRefreshOutcome ? formatOutcomeSection(weeklyRefreshOutcome) + "\n\n" : ""}## 0. Source status and provider availability

Catalogs are cross-checks, not proof of account access or gateway registration. Pi inventory and CLIProxyAPI registration remain authoritative for local availability. Runtime catalog access date: \`${catalogs.accessedAt}\`. The source registry below is authoritative for source status.

| Source | Status | Checked at | URL | Caveat |
|---|---|---|---|---|
${sourceRows}

| Provider route | Local auth entry | Models listed by Pi | Availability |
|---|---|---:|---|
${providerRows}

The requested Google Antigravity route is ${googleAntigravityInventory.availability} according to the local Pi inventory; no substitution is proposed. CLIProxyAPI models are reported from the local gateway list and are not treated as proof that an upstream account is connected.

### Subscription and route evidence

| Provider/plan | Detected state | Interpretation |
|---|---|---|
| OpenAI | ${plan.openai ?? "unknown"} | Plan detection only; route entitlement remains separate. |
| Anthropic | ${plan.anthropic ?? "unknown"} | UNKNOWN must not authorize a substitution. |
| CLIProxyAPI | UNKNOWN | Gateway catalog is visible, but authenticated quota/billing and inference are not proven. |
| OpenCode Go | ${inventory.loggedInProviders.includes("opencode-go") ? "Pi-listed" : "not listed"} | Direct provider route is distinct from cliproxyapi/go/* aliases. |

A route is recommendation-eligible only after exact provider/model/effort matching and capability gates. Pi-listed is not equivalent to entitled, inference-verified, or quota-verified.

## 1. Executive Summary

P-workflow evidence confirms that orchestration and model fit are separate concerns: workflow aliases resolve a route, but they do not prove provider entitlement, quota, or inference health. This report keeps route selection conservative and records unknown subscription/quota gates explicitly.

This report evaluates models available in Pi across **CLIProxyAPI** and **native providers** (\`openai-codex\`, \`anthropic\`, \`opencode-go\`, \`google-antigravity\`), applying **vekexasia context-budget best practices** and the **pi-model-fit rubric**.

### Key Recommendations
- Retain the configured role routes and ordered HA groups. Group reachability is reported from the bounded preflight evidence; catalog visibility alone does not prove entitlement, inference, latency, or quota.
- The tracked credentials-free template defines the reviewer fallback order as GPT-6.2 Sol, GPT-6.1 Sol, Claude Sonnet 4.6, Claude Opus 4.6 Thinking, then GPT-6 Luna; the matrix table reports observed group entries separately.
- Do not promote catalog-only candidates or native-provider alternatives without explicit entitlement and inference evidence.

---

## 2. Context Budget & Compaction Thresholds (vekexasia Best Practices)

Under vekexasia's context-budget engineering discipline:
- **Compaction Trigger**: Automatically fires when $\\text{contextTokens} > \\text{contextWindow} - \\text{reserveTokens}$.
- **Per-route Reserve**: $\\text{reserveTokens} = \\max(\\text{maxTokens}, ${thresholdPolicy.defaults.reserveFloor})$ tokens from \`${thresholdPolicy.source}\`.
- **Floor Constraint**: $\\text{reserveTokens} \\ge \\max(\\text{maxTokens}, ${thresholdPolicy.defaults.reserveFloor})$.
- **Small Output Warning**: Models with $\\text{maxTokens} < ${thresholdPolicy.defaults.outputFloor}$ receive an advisory for code generation, refactoring, and comprehensive review roles.
- **Local Orchestration Policy**: \`${thresholdPolicy.localOrchestration.status}\`: ceiling \`${thresholdPolicy.localOrchestration.maxContextTokens}\`, target trigger \`${thresholdPolicy.localOrchestration.targetTriggerTokens}\`, minimum trigger \`${thresholdPolicy.localOrchestration.minimumTriggerTokens}\`. Precedence: \`${thresholdPolicy.localOrchestration.precedence.join(" > ")}\`.

### Threshold advisories

${thresholdAdvisoryLines.length > 0 ? thresholdAdvisoryLines.map((line) => `- \`${line}\``).join("\n") : "- None"}

Threshold advisories are recommendations, not \`FAIL\` evidence; entitlement, inference and quota gates remain separate.

### Context Budget Analysis Table

| Model | Context ($C$) | Max Output | Default Trigger | Target Trigger Reserve | Floor Trigger Reserve | Output Headroom Safety |
|---|---:|---:|---:|---:|---:|:---:|
${[...cliproxyModels, ...nativeModels]
  .filter((m) => m.budget)
  .map(
    (m) =>
      `| \`${m.key}\` | ${m.context} | ${m.maxOut} | ${m.budget.defaultTrigger.toLocaleString()} (${m.budget.defaultTriggerPct}) | ${m.budget.reserveTarget.toLocaleString()} | ${m.budget.reserveFloorTrigger.toLocaleString()} | ${m.budget.inputHeadroomWarning === "ZERO" ? "⚠️ Zero input headroom" : m.budget.inputHeadroomWarning === "INSUFFICIENT" ? `⚠️ Insufficient input headroom (${m.budget.inputHeadroom.toLocaleString()})` : m.budget.smallOutputWarning ? "⚠️ Restricted (<32K)" : "✅ Full (≥32K)"} |`,
  )
  .join("\n")}

---

## 3. CLIProxyAPI Models Analysis

Total CLIProxyAPI models mapped: **${cliproxyModels.length}**

| Model | Context | Max Output | Speed Tier | Thinking | Images | Primary Role Suitability |
|---|---:|---:|---|:---:|:---:|---|
${cliproxyModels
  .map(
    (m) =>
      `| \`${m.model}\` | ${m.context} | ${m.maxOut} | ${m.speed} | ${m.thinking ? "Yes" : "No"} | ${m.images ? "Yes" : "No"} | Catalog candidate; active role selection is documented in sections 4–6 |`,
  )
  .join("\n")}

---

## 4. Pi aliases and configured-role source cross-checks

Each row is a local configuration observation. \`UNVERIFIED\` means the public catalog did not provide an exact match; it is not evidence that the local model is unusable.

### Aliases

| Alias | Resolved model | Effort | Route evidence | Public catalog cross-check |
|---|---|---|---|---|
${aliasRows}

### Configured roles

| Role | Model | Route evidence | Public catalog cross-check |
|---|---|---|---|
${roleSourceRows}

## 5. Pi Workflow Roles: Fit & Recommendation

| Role | Current Model:Effort | Recommended Model:Effort | Billing domain | Plan | Speed Tier | Context ($C$) | Output | Rationale & Context Safety |
|---|---|---|---|---|---|---:|---:|---|
${roleRecommendations
  .map((r) => {
    const cur = r.current ? `\`${formatRoute(r.current.model, r.current.effort)}\`` : "*Unset*";
    const rec = `\`${formatRoute(r.recommended, r.effort)}\``;
    const targetMeta = r.recommended ? inventory.modelsMetadata[r.recommended] : null;
    return `| **${r.role}** | ${cur} | ${rec} | ${r.billingDomain} | ${r.plan} | ${classifySpeedTier(r.recommended)} | ${targetMeta?.context ?? "N/A"} | ${targetMeta?.maxOut ?? "N/A"} | ${r.rationale} |`;
  })
  .join("\n")}

---

## 6. Role Matrix and Observed HA Failover Hierarchy

| Role | Current primary route | HA group | Failover routes and state | Responsibility |
|---|---|---|---|---|
${matrixRows}

---

## 7. Guardian Angel (GGA) Code Reviewer Model

- **Configured Bridge**: \`${ggaReviewer.bridge}\`
- **GGA Configuration Source**: \`${ggaReviewer.configurationSource}\`
- **Configured GGA Provider**: \`${ggaReviewer.configuredProvider ?? "UNKNOWN"}\`
- **Configured GGA Model**: \`${ggaReviewer.configuredModel ?? "UNKNOWN"}\`
- **Configured GGA Effort**: \`${ggaReviewer.configuredEffort ?? "UNKNOWN"}\`
- **Current Reviewer Role**: \`${formatRoute(ggaReviewer.currentRole?.model, ggaReviewer.currentRole?.effort)}\`
- **Effective GGA Route**: \`${ggaReviewer.effectiveRoute ?? "UNVERIFIED"}\`
- **GGA Availability**: **${ggaReviewer.availability}** (${ggaReviewer.availabilityEvidence})
- **Recommended GGA Model**: ${ggaReviewer.recommendedModel ? `\`${formatRoute(ggaReviewer.recommendedModel, ggaReviewer.recommendedEffort)}\`` : "no substitution authorized"}
- **Justification**:
  ${ggaReviewer.rationale}

---

## 8. Comparison

| Route | Provider | Context | Max Output | Entitlement / Inference / Quota | Catalog cross-check |
|---|---|---:|---:|---|---|
${comparisonRows}

## 9. Open items

${openItems.map((item) => `- ${item}`).join("\n")}

---

## 10. Static Benchmark and Historical Evidence

${renderBenchmarkMarkdown(benchmark)}

## 11. Actionable Next Steps

1. **Keep route sources aligned**: Ensure roles and settings remain sourced from the active \`pi-ext-roles/\` configuration.
2. **Run authorized workload comparisons**: Compare current routes with candidates only when inference, latency, quota, and task-quality evidence can be recorded.
3. **Maintain bounded compaction headroom**: For long tool-heavy sessions, configure \`compaction.reserveTokens\` using the target/floor trigger policy from Section 2.
`;

// Freeze the live inputs this report consumed so --from-evidence can replay
// it byte-identically offline. Files are mode 0600: the snapshot holds local
// paths and provider names only (never credential values), matching the
// preflight cache's own redaction boundary.
const inputsDir = join(userReportsDir, `inputs-${dateStr}`);
function writeFrozenInputs() {
  // One inputs-<date> dir per day is the dated evidence slot; a second live
  // run the same day must not overwrite the first run's frozen inputs, so it
  // lands in a timestamped sibling (inputs-<date>-<HHMMSS>, then -2, ...).
  let targetInputsDir = inputsDir;
  let suffix = 0;
  while (existsSync(join(targetInputsDir, "metadata.json"))) {
    suffix += 1;
    const stamp = `${dateStr}-${timestamp.slice(11, 19).replaceAll(":", "")}${suffix > 1 ? `-${suffix}` : ""}`;
    targetInputsDir = join(userReportsDir, `inputs-${stamp}`);
  }
  mkdirSync(targetInputsDir, { recursive: true, mode: 0o700 });
  writeFileSync(join(targetInputsDir, "metadata.json"), `${JSON.stringify({ version: 1, dateStr, timestamp, nodeVersion: process.version }, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  const frozenSnapshot = {
    inventory: parsedInventory,
    preflight,
    plan,
    bridgeListing,
    roleGroupMap,
    mergedHistory,
    thresholdPolicy,
    registries: { sourceIndex, parameterIndex, providerIndex },
    ggaProviderOverride,
    ggaProviderMetadata,
    weeklyRefreshOutcome,
  };
  writeFileSync(join(targetInputsDir, "snapshot.json"), `${JSON.stringify(frozenSnapshot, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  writeFileSync(join(targetInputsDir, "catalogs.json"), `${JSON.stringify(catalogs, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  const cachePath = preflight?.cache?.path;
  if (cachePath && existsSync(cachePath)) {
    writeFileSync(join(targetInputsDir, "preflight-cache.json"), readFileSync(cachePath), { mode: 0o600 });
  }
}
if (!frozen) {
  try {
    writeFrozenInputs();
  } catch (error) {
    // Fail closed: a report written without its frozen inputs could never be
    // replayed, so refuse it here, before the report target is touched.
    console.error(`report: refusing to write ${targetPath}: could not freeze live inputs under ${inputsDir}: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}

const isJson = process.argv.includes("--json");
const isStdout = process.argv.includes("--stdout");
mkdirSync(dirname(targetPath), { recursive: true });

if (isJson) {
  const jsonOutput = {
    date: dateStr,
    timestamp,
    inventory,
    cliproxyModels,
    nativeModels,
    roleRecommendations,
    ggaReviewer,
    thresholdPolicy,
    ...(weeklyRefreshOutcome ? { weeklyRefreshOutcome } : {}),
    thresholdAdvisories: thresholdAdvisoryLines,
    benchmark,
    sources: normalizedSources,
    registries: {
      sourceIndex: { indexId: sourceIndex.indexId, schemaVersion: sourceIndex.schemaVersion, count: sourceIndex.sources.length },
      parameterIndex: { indexId: parameterIndex.indexId, schemaVersion: parameterIndex.schemaVersion, count: parameterIndex.parameters.length },
      providerIndex: { indexId: providerIndex.indexId, schemaVersion: providerIndex.schemaVersion, count: providerIndex.providers.length },
    },
    catalogSources: [catalogs.modelsDev, catalogs.litellm, catalogs.piDev].map(({ name, url, status, records, error, providers }) => ({
      name, url, status: sourceStatus(status), records, error, providers: providers?.map(({ name: provider, url: providerUrl, status: providerStatus, records: providerRecords, error: providerError }) => ({
        provider, url: providerUrl, status: sourceStatus(providerStatus), records: providerRecords, error: providerError,
      })),
    })),
  };
  if (isStdout) console.log(JSON.stringify(jsonOutput, null, 2));
  writeFileSync(jsonTargetPath, JSON.stringify(jsonOutput, null, 2));
  console.log(`JSON report saved to ${jsonTargetPath}`);
} else {
  writeFileSync(targetPath, md);
  console.log(`Report written to ${targetPath}`);
  if (isStdout) console.log("\n" + md);
}
