#!/usr/bin/env node
// Generate a date-stamped model evaluation report analyzing all available models
// across CLIProxyAPI and native providers, applying vekexasia context-budget best practices,
// and recommending optimal models and reasoning efforts for Pi workflow roles.
//
// Usage: node scripts/report.mjs [--out <file>] [--stdout] [--json]

import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { loadCatalogs, matchCatalogs } from "./sources.mjs";
import { buildBenchmarkSnapshot, renderBenchmarkMarkdown } from "./benchmark.mjs";
import { loadRoleGroups } from "./role-groups.mjs";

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

function computeContextBudget(contextStr, maxOutStr) {
  const c = parseTokenString(contextStr);
  const m = parseTokenString(maxOutStr);
  if (!c) return null;

  const defaultReserve = 16384;
  const defaultTrigger = c - defaultReserve;
  const defaultTriggerPct = ((defaultTrigger / c) * 100).toFixed(1);

  // Reserve tuning according to vekexasia formula:
  // reserveTokens = C - floor(p * C); floor constraint: >= max(maxOut, 16384)
  const calcReserve = (pct) => {
    const raw = c - Math.floor(pct * c);
    return Math.max(raw, m ?? 0, defaultReserve);
  };

  const reserve85 = calcReserve(0.85);
  const reserve80 = calcReserve(0.80);

  return {
    contextTokens: c,
    maxOutTokens: m,
    defaultReserve,
    defaultTrigger,
    defaultTriggerPct: `${defaultTriggerPct}%`,
    reserve85,
    trigger85: c - reserve85,
    reserve80,
    trigger80: c - reserve80,
    smallOutputWarning: m !== null && m < 32000,
  };
}

// 1. Run inventory to get live environment
const inventoryRaw = execFileSync("node", [join(import.meta.dirname, "inventory.mjs")], { encoding: "utf8" });
const inventory = JSON.parse(inventoryRaw);
const preflightRaw = execFileSync("node", [join(import.meta.dirname, "preflight.mjs"), "--json"], { encoding: "utf8" });
const preflight = JSON.parse(preflightRaw);
const planRaw = execFileSync("node", [join(import.meta.dirname, "plan.mjs")], { encoding: "utf8" });
const plan = JSON.parse(planRaw);
const availableModels = new Set(inventory.availableModels);
const chooseAvailable = (candidates) => candidates.find((model) => availableModels.has(model)) ?? candidates[0];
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
    budgetClass: meta.budgetClass ?? "UNKNOWN",
    freePromotion: meta.freePromotion ?? false,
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
const roleRecommendations = inventory.roles.map((current) => ({
  role: current.role,
  current,
  recommended: current.model ?? "unassigned",
  effort: current.effort ?? "UNKNOWN",
  nativeAlt: null,
  rationale: `${roleRationales[current.role] ?? "Role-specific work."} Retain the current Pi-listed route until entitlement, inference, and quota are verified.`,
}));

const roleGroupMap = loadRoleGroups(inventory.piDir);
const roleResponsibilities = Object.fromEntries(roleRecommendations.map((row) => [row.role, row.rationale]));
const matrixRows = inventory.roles.map((role) => {
  const groupId = roleGroupMap[role.role];
  const group = preflight.matrix[groupId];
  const selected = group?.selected ?? null;
  const entries = group?.entries ?? [];
  const primary = selected?.route ?? `${role.model ?? "unassigned"}:${role.effort ?? "UNKNOWN"}`;
  const failovers = entries.filter((entry) => entry.route !== selected?.route).map((entry) => `${entry.route} [${entry.state}]`).join(", ") || "none";
  return `| **${role.role}** | \`${primary}\` | \`${groupId ?? "unknown"}\` | ${failovers} | ${roleResponsibilities[role.role] ?? "Role-specific work."} |`;
}).join("\n");

// GGA Reviewer check
const ggaReviewer = {
  currentRole: inventory.roles.find((r) => r.role === "reviewer"),
  recommendedModel: inventory.roles.find((r) => r.role === "reviewer")?.model ?? "unassigned",
  recommendedEffort: inventory.roles.find((r) => r.role === "reviewer")?.effort ?? "UNKNOWN",
  bridge: "kilo",
  rationale: "Retain the reviewer route; native Anthropic entitlement and CLIProxyAPI quota/inference evidence remain unknown.",
};

const sourceRows = [catalogs.modelsDev, catalogs.litellm, catalogs.piDev]
  .map((source) => `| ${source.name} | ${source.status} | ${source.records.toLocaleString()} | ${source.url} | ${source.error ?? "-"} |`)
  .join("\n");
const providerRows = ["openai-codex", "anthropic", "google-antigravity", "opencode-go", "opencode-zen", "cliproxyapi"]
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
    return `| \`${alias}\` | \`${modelKey}\` | ${resolved.effort ?? "none"} | ${resolved.budgetClass ?? "UNKNOWN"} | ${routeEvidence(modelKey)} | ${catalogSummary(modelKey)} |`;
  })
  .join("\n");
const roleSourceRows = inventory.roles
  .map((role) => `| **${role.role}** | \`${role.model ?? "unassigned"}\` | ${role.budgetClass ?? "UNKNOWN"} | ${role.model ? routeEvidence(role.model) : "UNVERIFIED"} | ${role.model ? catalogSummary(role.model) : "UNVERIFIED"} |`)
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
| OpenCode Zen | ${inventory.loggedInProviders.includes("opencode-zen") ? "Pi-listed" : "not listed"} | Free Zen entries are time-limited promotions, never a stable default. |

A route is recommendation-eligible only after exact provider/model/effort matching and capability gates. Pi-listed is not equivalent to entitled, inference-verified, or quota-verified. Billing classes are local metadata only: \`free\` is a zero-price or free-named route, \`subscription\` is a plan or gateway account, and \`paid-api\` is a metered key route.

## 1. Executive Summary

P-workflow evidence confirms that orchestration and model fit are separate concerns: workflow aliases resolve a route, but they do not prove provider entitlement, quota, or inference health. This report keeps route selection conservative and records unknown subscription/quota gates explicitly.

This report evaluates models available in Pi across **CLIProxyAPI** and **native providers** (\`openai-codex\`, \`anthropic\`, \`opencode-go\`, \`google-antigravity\`), applying **vekexasia context-budget best practices** and the **pi-model-fit rubric**.

### Key Recommendations
- Retain the current role routes and HA order. All configured groups are reachable by Pi catalog visibility, but entitlement, inference, latency, and quota remain unverified.
- Treat cliproxyapi/gpt-6-luna as the provisional reviewer fallback if Opus is unavailable; it is already in the reviewer chain and shares the CLIProxyAPI gateway failure domain.
- Do not promote catalog-only candidates or native-provider alternatives without explicit entitlement and inference evidence.

---

## 2. Context Budget & Compaction Thresholds (vekexasia Best Practices)

Under vekexasia's context-budget engineering discipline:
- **Compaction Trigger**: Automatically fires when $\\text{contextTokens} > \\text{contextWindow} - \\text{reserveTokens}$.
- **Default Reserve**: \`16,384\` tokens.
- **Floor Constraint**: $\\text{reserveTokens} \\ge \\max(\\text{maxTokens}, 16384)$.
- **Small Output Warning**: Models with $\\text{maxTokens} < 32\\text{K}$ (e.g. 8.2K on Claude 3.5 Haiku / 3.7 Sonnet) are disqualified from code generation, refactoring, and comprehensive review roles.

### Context Budget Analysis Table

| Model | Context ($C$) | Max Output | Budget class | Default Trigger | 85% Trigger Reserve | 80% Trigger Reserve | Output Headroom Safety |
|---|---:|---:|---|---:|---:|---:|:---:|
${[...cliproxyModels, ...nativeModels]
  .filter((m) => m.budget)
  .slice(0, 25)
  .map(
    (m) =>
      `| \`${m.key}\` | ${m.context} | ${m.maxOut} | ${m.budgetClass}${m.freePromotion ? " (time-limited promotion)" : ""} | ${m.budget.defaultTrigger.toLocaleString()} (${m.budget.defaultTriggerPct}) | ${m.budget.reserve85.toLocaleString()} | ${m.budget.reserve80.toLocaleString()} | ${m.budget.smallOutputWarning ? "⚠️ Restricted (<32K)" : "✅ Full (≥32K)"} |`,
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
      `| \`${m.model}\` | ${m.context} | ${m.maxOut} | ${m.speed} | ${m.thinking ? "Yes" : "No"} | ${m.images ? "Yes" : "No"} | ${
        m.model.includes("opus-5-5")
          ? "**Reviewer / Oracle / Architect / Security**"
          : m.model.includes("sonnet-5-5")
          ? "**Developer / QA / Release / SRE / Scout**"
          : m.model.includes("haiku-5-5")
          ? "**Summarizer / Fast Scout**"
          : m.model.includes("luna")
          ? "**Tests-Expert / Deep Logic**"
          : m.model.includes("flash")
          ? "**Scout / Fast Summarizer**"
          : "General / Task-specific"
      } |`,
  )
  .join("\n")}

---

## 4. Pi aliases and configured-role source cross-checks

Each row is a local configuration observation. \`UNVERIFIED\` means the public catalog did not provide an exact match; it is not evidence that the local model is unusable.

### Aliases

| Alias | Resolved model | Effort | Budget class | Route evidence | Public catalog cross-check |
|---|---|---|---|---|---|
${aliasRows}

### Configured roles

| Role | Model | Budget class | Route evidence | Public catalog cross-check |
|---|---|---|---|---|
${roleSourceRows}

## 5. Pi Workflow Roles: Fit & Recommendation

| Role | Current Model:Effort | Recommended Model:Effort | Speed Tier | Context ($C$) | Output | Rationale & Context Safety |
|---|---|---|---|---:|---:|---|
${roleRecommendations
  .map((r) => {
    const cur = r.current ? `\`${r.current.model ?? "unassigned"}:${r.current.effort ?? "none"}\`` : "*Unset*";
    const rec = `\`${r.recommended}:${r.effort}\``;
    const targetMeta = inventory.modelsMetadata[r.recommended];
    return `| **${r.role}** | ${cur} | ${rec} | ${classifySpeedTier(r.recommended)} | ${targetMeta?.context ?? "N/A"} | ${targetMeta?.maxOut ?? "N/A"} | ${r.rationale} |`;
  })
  .join("\n")}

---

## 6. Canonical Matrix and HA Failover Hierarchy

| Role | Current primary route | HA group | Failover routes and state | Responsibility |
|---|---|---|---|---|
${matrixRows}

---

## 7. Guardian Angel (GGA) Code Reviewer Model

- **Configured Bridge**: \`${ggaReviewer.bridge}\`
- **Current Reviewer Role**: \`${ggaReviewer.currentRole?.model ?? "none"}:${ggaReviewer.currentRole?.effort ?? "none"}\`
- **Recommended GGA Model**: \`${ggaReviewer.recommendedModel}:${ggaReviewer.recommendedEffort}\`
- **Justification**:
  ${ggaReviewer.rationale}

---

## 8. Static Benchmark and Historical Evidence

${renderBenchmarkMarkdown(benchmark)}

## 9. Actionable Next Steps

1. **Keep route sources aligned**: Ensure roles and settings remain sourced from the active \`pi-ext-roles/\` configuration.
2. **Run authorized workload comparisons**: Compare current routes with candidates only when inference, latency, quota, and task-quality evidence can be recorded.
3. **Maintain bounded compaction headroom**: For long tool-heavy sessions, configure \`compaction.reserveTokens\` using the 80–85% rule from Section 2.
`;

const isJson = process.argv.includes("--json");
const isStdout = process.argv.includes("--stdout");
const outArgIndex = process.argv.indexOf("--out");
const targetPath = outArgIndex !== -1 && process.argv[outArgIndex + 1]
  ? process.argv[outArgIndex + 1]
  : join(import.meta.dirname, "..", "reports", `${dateStr}.md`);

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
