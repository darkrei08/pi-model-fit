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
import { chooseAvailable, formatRoute } from "./report-helpers.mjs";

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
const selectAvailable = (candidates) => chooseAvailable(candidates, availableModels);
const routeEvidence = (model) => model && availableModels.has(model) ? "Pi-listed; entitlement/inference/quota UNKNOWN" : "UNVERIFIED / unavailable";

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

// Role recommendations based on rubric & context budget constraints
const roleRecommendations = [
  {
    role: "developer",
    current: inventory.roles.find((r) => r.role === "developer"),
    recommended: selectAvailable(["cliproxyapi/claude-sonnet-5-5", "cliproxyapi/gpt-6-sol", "cliproxyapi/gpt-5.6-sol"]),
    effort: "medium",
    nativeAlt: selectAvailable(["openai-codex/gpt-5.6-luna", "openai-codex/gpt-6-sol"]),
    rationale: "Balanced tool-use candidate for surgical edits; verify the exact runtime context, output, entitlement, inference, and quota gates before adoption.",
  },
  {
    role: "oracle",
    current: inventory.roles.find((r) => r.role === "oracle"),
    recommended: selectAvailable(["cliproxyapi/claude-opus-5-5", "cliproxyapi/gpt-6-luna", "cliproxyapi/gpt-5.6-luna"]),
    effort: "high",
    nativeAlt: selectAvailable(["openai-codex/gpt-6-luna", "openai-codex/gpt-5.6-luna"]),
    rationale: "Deep-reasoning candidate for architecture plans; keep it independent from the developer where possible and verify route gates before adoption.",
  },
  {
    role: "researcher",
    current: inventory.roles.find((r) => r.role === "researcher"),
    recommended: selectAvailable(["cliproxyapi/gpt-5.6-luna", "cliproxyapi/gpt-6-luna", "openai-codex/gpt-5.6-luna"]),
    effort: "xhigh",
    nativeAlt: selectAvailable(["cliproxyapi/gemini-3.8-flash-high", "cliproxyapi/gpt-6-luna"]),
    rationale: "Long-context research candidate with xhigh reasoning for source conflict resolution; verify the exact runtime context and tool support.",
  },
  {
    role: "reviewer",
    current: inventory.roles.find((r) => r.role === "reviewer"),
    recommended: selectAvailable(["cliproxyapi/claude-opus-5-5", "cliproxyapi/gpt-6-luna", "cliproxyapi/gpt-5.6-luna"]),
    effort: "high",
    nativeAlt: selectAvailable(["cliproxyapi/gemini-3.8-flash-high", "cliproxyapi/gpt-6-luna"]),
    rationale: "Deep-review candidate for PR gates; do not infer defect-detection quality, false-positive rate, or failover suitability from catalog metadata alone.",
  },
  {
    role: "scout",
    current: inventory.roles.find((r) => r.role === "scout"),
    recommended: selectAvailable(["cliproxyapi/gemini-3.8-flash-high", "cliproxyapi/gemini-3.5-flash-lite", "opencode-go/beam-free"]),
    effort: "medium",
    nativeAlt: selectAvailable(["cliproxyapi/gpt-5.6-luna", "cliproxyapi/gpt-6-luna"]),
    rationale: "High-throughput candidate for large repository scans; billing and quota remain separate evidence gates, especially for gateway routes.",
  },
  {
    role: "architect",
    current: inventory.roles.find((r) => r.role === "architect"),
    recommended: selectAvailable(["cliproxyapi/claude-opus-5-5", "cliproxyapi/gpt-6-luna", "cliproxyapi/gpt-5.6-luna"]),
    effort: "high",
    nativeAlt: selectAvailable(["openai-codex/gpt-6-luna", "openai-codex/gpt-5.6-luna"]),
    rationale: "Deep-reasoning candidate for module seams, domain modeling, and technical debt evaluations; verify context and route gates.",
  },
  {
    role: "qa",
    current: inventory.roles.find((r) => r.role === "qa"),
    recommended: selectAvailable(["cliproxyapi/claude-sonnet-5-5", "cliproxyapi/gpt-6-sol", "cliproxyapi/gpt-5.6-sol"]),
    effort: "medium",
    nativeAlt: selectAvailable(["cliproxyapi/gpt-6.1-sol", "cliproxyapi/gpt-6-sol"]),
    rationale: "Balanced tool-use candidate for test runners, edge-case coverage, and assertion writing; verify exact output and route gates.",
  },
  {
    role: "release",
    current: inventory.roles.find((r) => r.role === "release"),
    recommended: selectAvailable(["cliproxyapi/claude-sonnet-5-5", "cliproxyapi/gpt-6-sol", "cliproxyapi/gpt-5.6-sol"]),
    effort: "medium",
    nativeAlt: selectAvailable(["cliproxyapi/gpt-6.1-sol", "cliproxyapi/gpt-6-sol"]),
    rationale: "Balanced candidate for release artifacts, migrations, changelog consistency, and package manifests; verify exact route gates.",
  },
  {
    role: "security",
    current: inventory.roles.find((r) => r.role === "security"),
    recommended: selectAvailable(["cliproxyapi/claude-opus-5-5", "cliproxyapi/gpt-6-luna", "cliproxyapi/gpt-5.6-luna"]),
    effort: "high",
    nativeAlt: selectAvailable(["openai-codex/gpt-6-luna", "openai-codex/gpt-5.6-luna"]),
    rationale: "Deep-reasoning candidate for trust boundaries, authentication flaws, and data-leak vectors; verify exact route and entitlement gates.",
  },
  {
    role: "sre",
    current: inventory.roles.find((r) => r.role === "sre"),
    recommended: selectAvailable(["cliproxyapi/claude-sonnet-5-5", "cliproxyapi/gpt-6-sol", "cliproxyapi/gpt-5.6-sol"]),
    effort: "medium",
    nativeAlt: selectAvailable(["cliproxyapi/gpt-6.1-sol", "cliproxyapi/gpt-6-sol"]),
    rationale: "Balanced candidate for operational readiness, Docker Compose validation, and resource constraints; verify exact route gates.",
  },
  {
    role: "summarizer",
    current: inventory.roles.find((r) => r.role === "summarizer"),
    recommended: selectAvailable(["cliproxyapi/claude-haiku-5-5", "cliproxyapi/gemini-3.5-flash-lite", "cliproxyapi/gemini-3.1-flash-lite"]),
    effort: "low",
    nativeAlt: selectAvailable(["cliproxyapi/gemini-3.5-flash-lite", "cliproxyapi/gemini-3.1-flash-lite"]),
    rationale: "Low-effort candidate for text compression without tools; compare quality and billing evidence before changing defaults.",
  },
  {
    role: "tests-expert",
    current: inventory.roles.find((r) => r.role === "tests-expert"),
    recommended: selectAvailable(["cliproxyapi/gpt-5.6-luna", "cliproxyapi/gpt-6-luna", "openai-codex/gpt-5.6-luna"]),
    effort: "high",
    nativeAlt: selectAvailable(["cliproxyapi/gpt-5.6-luna", "cliproxyapi/gpt-6-luna"]),
    rationale: "Deep-reasoning candidate for edge-case analysis and property-test generation; verify gateway context, output, and quota evidence.",
  },
];

// GGA Reviewer check
const reviewerRecommendation = roleRecommendations.find((row) => row.role === "reviewer");
const ggaReviewer = {
  currentRole: inventory.roles.find((r) => r.role === "reviewer"),
  recommendedModel: reviewerRecommendation?.recommended ?? null,
  recommendedEffort: reviewerRecommendation?.effort ?? null,
  bridge: "kilo",
  rationale: "Guardian Angel should match the workflow reviewer route while keeping bridge, entitlement, inference, and quota evidence separate.",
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
const roleSourceRows = inventory.roles
  .map((role) => `| **${role.role}** | \`${role.model ?? "unassigned"}\` | ${role.model ? routeEvidence(role.model) : "UNVERIFIED"} | ${role.model ? catalogSummary(role.model) : "UNVERIFIED"} |`)
  .join("\n");
const recommendationRoute = (role) => {
  const row = roleRecommendations.find((item) => item.role === role);
  return formatRoute(row?.recommended, row?.effort);
};
const currentRoute = (role) => {
  const row = inventory.roles.find((item) => item.role === role);
  return formatRoute(row?.model, row?.effort);
};
const matrixRows = [
  ["developer", ["development", "fast"], "Focused surgical edits, test-driven fixes"],
  ["reviewer", ["reviewer"], "Code review gates, defect detection"],
  ["oracle", ["reviewer"], "Second-opinion architectural challenge"],
  ["architect", ["reviewer"], "Component boundaries, domain models"],
  ["security", ["reviewer"], "Trust boundaries, vulnerability audit"],
  ["tests-expert", ["testing"], "Test authoring, edge-case analysis"],
  ["researcher", ["research"], "Web and codebase deep investigation"],
  ["scout", ["scout"], "Fast repository mapping"],
  ["summarizer", ["summary"], "Text summarization without tools"],
  ["qa / release / sre", ["development"], "Coverage, release, and ops verification"],
  ["GGA", ["reviewer"], "Pre-commit quality gate"],
].map(([role, groups, responsibility]) => {
  const selected = preflight.matrix?.[groups[0]]?.selected;
  const primary = selected?.route ?? currentRoute(role.split(" /")[0]);
  const entries = [...new Map(groups.flatMap((group) => preflight.matrix?.[group]?.entries ?? []).map((entry) => [entry.route, entry])).values()]
    .filter((entry) => entry.route !== primary)
    .map((entry) => `${entry.route} (${entry.state})`)
    .join(", ") || "UNVERIFIED";
  return `| **${role}** | \`${primary}\` | ${selected?.effort ?? "unknown"} | ${groups.map((group) => `\`${group}\``).join(" / ")} | ${entries} | ${responsibility} |`;
})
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
1. **Developer & QA**: Prefer the Pi-listed routes \`${recommendationRoute("developer")}\` and \`${recommendationRoute("qa")}\`; entitlement, inference, and quota remain UNKNOWN unless separately verified.
2. **Reviewer, Oracle & Architect**: Prefer the Pi-listed deep-work routes \`${recommendationRoute("reviewer")}\` and \`${recommendationRoute("architect")}\`; do not infer review quality or quota from catalog metadata.
3. **GGA Reviewer**: Keep the bridge separate and use the reviewer route only when its exact provider/model/effort is Pi-listed and independently authorized.
4. **Researcher & Tests-Expert**: Use \`${recommendationRoute("researcher")}\` and \`${recommendationRoute("tests-expert")}\` only with the recorded context/output gates.
5. **Summarizer**: Consider \`${recommendationRoute("summarizer")}\` as a Pi-listed candidate; do not change aliases or defaults from this report alone.

---

## 2. Context Budget & Compaction Thresholds (vekexasia Best Practices)

Under vekexasia's context-budget engineering discipline:
- **Compaction Trigger**: Automatically fires when $\\text{contextTokens} > \\text{contextWindow} - \\text{reserveTokens}$.
- **Default Reserve**: \`16,384\` tokens.
- **Floor Constraint**: $\\text{reserveTokens} \\ge \\max(\\text{maxTokens}, 16384)$.
- **Small Output Warning**: Models with $\\text{maxTokens} < 32\\text{K}$ (e.g. 8.2K on Claude 3.5 Haiku / 3.7 Sonnet) are disqualified from code generation, refactoring, and comprehensive review roles.

### Context Budget Analysis Table

| Model | Context ($C$) | Max Output | Default Trigger | 85% Trigger Reserve | 80% Trigger Reserve | Output Headroom Safety |
|---|---:|---:|---:|---:|---:|:---:|
${[...cliproxyModels, ...nativeModels]
  .filter((m) => m.budget)
  .slice(0, 25)
  .map(
    (m) =>
      `| \`${m.key}\` | ${m.context} | ${m.maxOut} | ${m.budget.defaultTrigger.toLocaleString()} (${m.budget.defaultTriggerPct}) | ${m.budget.reserve85.toLocaleString()} | ${m.budget.reserve80.toLocaleString()} | ${m.budget.smallOutputWarning ? "⚠️ Restricted (<32K)" : "✅ Full (≥32K)"} |`,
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

## 6. Canonical Matrix and HA Failover Hierarchy

| Role | Primary Model (CLIProxyAPI / Native) | Effort | HA Failover Group | Failover Models | Responsibility |
|---|---|---|---|---|---|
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

1. **Keep routing evidence current**: Re-run inventory and preflight before changing aliases, roles, or failover entries.
2. **Review only Pi-listed candidates**: Entitlement, inference, quota, and paid/free billing boundaries require separate evidence.
3. **Maintain bounded compaction headroom**: For projects exceeding 50,000 lines of code, configure \`compaction.reserveTokens\` in \`settings.json\` using the 85% rule from Section 2.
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
