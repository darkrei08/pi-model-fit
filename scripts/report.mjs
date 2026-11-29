#!/usr/bin/env node
// Generate a date-stamped model evaluation report analyzing all available models
// across CLIProxyAPI and native providers, applying vekexasia context-budget best practices,
// and recommending optimal models and reasoning efforts for Pi workflow roles.
//
// Usage: node scripts/report.mjs [--out <file>] [--stdout] [--json]

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { loadCatalogs, matchCatalogs } from "./sources.mjs";
import { loadRoleGroupMap, normalizeRoleRoutes } from "./role-routes.mjs";
import { buildBenchmarkSnapshot, renderBenchmarkMarkdown } from "./benchmark.mjs";
import { chooseAvailable, formatRoute } from "./report-helpers.mjs";
import { loadThresholdPolicy, thresholdAdvisories, thresholdPolicyPath } from "./threshold-policy.mjs";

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
const thresholdPolicy = loadThresholdPolicy(thresholdPolicyPath(process.argv.slice(2), process.env, skillRootForPolicy));

function computeContextBudget(contextStr, maxOutStr) {
  const c = parseTokenString(contextStr);
  const m = parseTokenString(maxOutStr);
  if (!c) return null;

  const defaultReserve = thresholdPolicy.defaults.reserveFloor;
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
  };
}

// 1. Run inventory to get live environment
const inventoryRaw = execFileSync("node", [join(import.meta.dirname, "inventory.mjs")], { encoding: "utf8" });
const parsedInventory = JSON.parse(inventoryRaw);
const normalizedRoles = normalizeRoleRoutes(parsedInventory.roles ?? []);
const inventory = { ...parsedInventory, roles: normalizedRoles };
const preflightRaw = execFileSync("node", [join(import.meta.dirname, "preflight.mjs"), "--json", "--refresh"], { encoding: "utf8" });
const preflight = JSON.parse(preflightRaw);
const planRaw = execFileSync("node", [join(import.meta.dirname, "plan.mjs")], { encoding: "utf8" });
const plan = JSON.parse(planRaw);
const availableModels = new Set(inventory.availableModels);
const selectAvailable = (candidates) => chooseAvailable(candidates, availableModels);
const routeEvidence = (model) => availableModels.has(model) ? "Pi-listed; entitlement/inference/quota UNKNOWN" : "UNVERIFIED / unavailable";

// 2. Fetch the bounded public catalogs used for cross-checking.
const catalogs = await loadCatalogs();

const dateStr = new Date().toISOString().slice(0, 10);
const timestamp = new Date().toISOString();
const benchmark = buildBenchmarkSnapshot({
  inventory,
  preflight,
  now: timestamp,
  reportsDir: join(import.meta.dirname, "..", "reports"),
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
const roleRecommendations = normalizedRoles.map((current) => ({
  role: current.role,
  current,
  // Fail closed: recommend an exact Pi-listed route or nothing, never an unavailable candidate.
  recommended: selectAvailable(current.model ? [current.model] : []),
  effort: effortInModelId(current.model) ? null : current.effort ?? "UNKNOWN",
  nativeAlt: null,
  rationale: `${roleRationales[current.role] ?? "Role-specific work."} Retain the configured route until entitlement, inference, and quota are verified.`,
}));

const roleThresholdRows = normalizedRoles.map((role) => {
  const meta = inventory.modelsMetadata?.[role.model] ?? {};
  return { role: role.role, context: meta.context, maxOut: meta.maxOut };
});
const thresholdAdvisoryLines = thresholdAdvisories(thresholdPolicy, roleThresholdRows);

const roleGroupMap = loadRoleGroupMap(inventory.piDir);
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

// GGA Reviewer check
const reviewerRecommendation = roleRecommendations.find((row) => row.role === "reviewer");
const ggaReviewer = {
  currentRole: normalizedRoles.find((r) => r.role === "reviewer"),
  recommendedModel: reviewerRecommendation?.recommended ?? null,
  recommendedEffort: effortInModelId(reviewerRecommendation?.recommended) ? null : reviewerRecommendation?.effort ?? null,
  bridge: "kilo",
  rationale: "Retain the reviewer route; native Anthropic entitlement and CLIProxyAPI quota/inference evidence remain unknown.",
};

const sourceRows = [catalogs.modelsDev, catalogs.litellm, catalogs.piDev]
  .map((source) => `| ${source.name} | ${source.status} | ${source.records.toLocaleString()} | ${source.url} | ${source.error ?? "-"} |`)
  .join("\n");
const providerRows = ["openai-codex", "anthropic", "google-antigravity", "opencode-go", "cliproxyapi"]
  .map((provider) => {
    const models = Object.values(inventory.modelsMetadata).filter((model) => model.provider === provider).length;
    const loggedIn = inventory.loggedInProviders.includes(provider);
    return `| \`${provider}\` | ${loggedIn ? "configured" : "not listed as configured"} | ${models} | ${models ? "available in Pi" : "UNVERIFIED / unavailable"} |`;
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

// Build Markdown Report
const md = `# Model Evaluation & Role Fit Report (${dateStr})

Generated on: \`${timestamp}\`
Runtime: Node ${process.version} | Pi Directory: \`${inventory.piDir}\`
Configuration Sources:
- Roles: \`${inventory.sources.roles ?? "none"}\`
- Settings: \`${inventory.sources.settings ?? "none"}\`

## 0. Source status and provider availability

Catalogs are cross-checks, not proof of account access or gateway registration. Pi inventory and CLIProxyAPI registration remain authoritative for local availability. Access date: \`${catalogs.accessedAt}\`.

| Source | Status | Records | URL | Error |
|---|---|---:|---|---|
${sourceRows}

| Provider route | Local auth entry | Models listed by Pi | Availability |
|---|---|---:|---|
${providerRows}

The requested Google Antigravity route is not listed by the local Pi inventory; no substitution is proposed. CLIProxyAPI models are reported from the local gateway list and are not treated as proof that an upstream account is connected.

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
- **Default Reserve**: \`${thresholdPolicy.defaults.reserveFloor.toLocaleString()}\` tokens from \`${thresholdPolicy.source}\`.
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
  .slice(0, 25)
  .map(
    (m) =>
      `| \`${m.key}\` | ${m.context} | ${m.maxOut} | ${m.budget.defaultTrigger.toLocaleString()} (${m.budget.defaultTriggerPct}) | ${m.budget.reserveTarget.toLocaleString()} | ${m.budget.reserveFloorTrigger.toLocaleString()} | ${m.budget.smallOutputWarning ? "⚠️ Restricted (<32K)" : "✅ Full (≥32K)"} |`,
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

| Role | Current Model:Effort | Recommended Model:Effort | Speed Tier | Context ($C$) | Output | Rationale & Context Safety |
|---|---|---|---|---:|---:|---|
${roleRecommendations
  .map((r) => {
    const cur = r.current ? `\`${formatRoute(r.current.model, r.current.effort)}\`` : "*Unset*";
    const rec = `\`${formatRoute(r.recommended, r.effort)}\``;
    const targetMeta = r.recommended ? inventory.modelsMetadata[r.recommended] : null;
    return `| **${r.role}** | ${cur} | ${rec} | ${classifySpeedTier(r.recommended)} | ${targetMeta?.context ?? "N/A"} | ${targetMeta?.maxOut ?? "N/A"} | ${r.rationale} |`;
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
- **Current Reviewer Role**: \`${formatRoute(ggaReviewer.currentRole?.model, ggaReviewer.currentRole?.effort)}\`
- **Recommended GGA Model**: \`${formatRoute(ggaReviewer.recommendedModel, ggaReviewer.recommendedEffort)}\`
- **Justification**:
  ${ggaReviewer.rationale}

---

## 8. Static Benchmark and Historical Evidence

${renderBenchmarkMarkdown(benchmark)}

## 9. Actionable Next Steps

1. **Keep route sources aligned**: Ensure roles and settings remain sourced from the active \`pi-ext-roles/\` configuration.
2. **Run authorized workload comparisons**: Compare current routes with candidates only when inference, latency, quota, and task-quality evidence can be recorded.
3. **Maintain bounded compaction headroom**: For long tool-heavy sessions, configure \`compaction.reserveTokens\` using the target/floor trigger policy from Section 2.
`;

const isJson = process.argv.includes("--json");
const isStdout = process.argv.includes("--stdout");
const outArgIndex = process.argv.indexOf("--out");
const skillRoot = join(import.meta.dirname, "..");
const targetPath = outArgIndex !== -1 && process.argv[outArgIndex + 1]
  ? resolve(process.argv[outArgIndex + 1])
  : join(skillRoot, "reports", `${dateStr}.md`);

// Reports belong to a controlled root: the git worktree of a local checkout, or an installed
// skill directory. Any other --out path is refused instead of scattering local-only state.
const isInside = (root, target) => {
  const rel = relative(root, target);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
};
const gitRoot = (() => {
  try {
    return execFileSync("git", ["-C", skillRoot, "rev-parse", "--show-toplevel"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
})();
const installedSkillRoot = existsSync(join(skillRoot, "SKILL.md")) ? skillRoot : null;
const allowedRoots = [gitRoot, installedSkillRoot].filter(Boolean);
if (!allowedRoots.some((root) => isInside(root, targetPath))) {
  console.error(`report: refusing to write ${targetPath}: outside a git worktree or installed skill directory. Pass --out with a path inside the repository.`);
  process.exit(1);
}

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
    thresholdAdvisories: thresholdAdvisoryLines,
    benchmark,
    catalogSources: [catalogs.modelsDev, catalogs.litellm, catalogs.piDev].map(({ name, url, status, records, error, providers }) => ({
      name, url, status, records, error, providers: providers?.map(({ name: provider, url: providerUrl, status: providerStatus, records: providerRecords, error: providerError }) => ({
        provider, url: providerUrl, status: providerStatus, records: providerRecords, error: providerError,
      })),
    })),
  };
  if (isStdout) console.log(JSON.stringify(jsonOutput, null, 2));
  writeFileSync(targetPath.replace(/\.md$/, ".json"), JSON.stringify(jsonOutput, null, 2));
  console.log(`JSON report saved to ${targetPath.replace(/\.md$/, ".json")}`);
} else {
  writeFileSync(targetPath, md);
  console.log(`Report written to ${targetPath}`);
  if (isStdout) console.log("\n" + md);
}
