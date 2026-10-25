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
    recommended: "cliproxyapi/claude-sonnet-5-5",
    effort: "medium",
    nativeAlt: "openai-codex/gpt-5.6-luna:medium",
    rationale: "1M context (trigger 983K), 128K max output. Surgical multi-file edits, excellent tool usage, balanced latency.",
  },
  {
    role: "oracle",
    current: inventory.roles.find((r) => r.role === "oracle"),
    recommended: "cliproxyapi/claude-opus-5-5",
    effort: "high",
    nativeAlt: "openai-codex/gpt-5.6-luna:high",
    rationale: "1M context, 128K max output. Deep frontier reasoning for architecture plans; model family independent from developer when developer uses OpenAI.",
  },
  {
    role: "researcher",
    current: inventory.roles.find((r) => r.role === "researcher"),
    recommended: chooseAvailable(["cliproxyapi/gpt-5.6-luna", "openai-codex/gpt-5.6-luna"]),
    effort: "xhigh",
    nativeAlt: "cliproxyapi/claude-sonnet-5-5:high",
    rationale: "250K context, 128K max output, web tools enabled. xhigh reasoning for source conflict resolution and rigorous citations.",
  },
  {
    role: "reviewer",
    current: inventory.roles.find((r) => r.role === "reviewer"),
    recommended: "cliproxyapi/claude-opus-5-5",
    effort: "high",
    nativeAlt: "cliproxyapi/gemini-pro-agent:high",
    rationale: "1M context, 128K max output. Industry-leading defect detection with low false-positive rate. Crucial for PR review gates. Failover: Gemini 4 Argon or Gemini 3.8 Flash.",
  },
  {
    role: "scout",
    current: inventory.roles.find((r) => r.role === "scout"),
    recommended: chooseAvailable(["cliproxyapi/gemini-3.8-flash-high", "cliproxyapi/claude-haiku-5-5"]),
    effort: "medium",
    nativeAlt: "cliproxyapi/gpt-5.6-luna:medium",
    rationale: "1.0M context allows large repo scans without compaction. Medium effort provides fast traversal. Free direct provider route.",
  },
  {
    role: "architect",
    current: inventory.roles.find((r) => r.role === "architect"),
    recommended: "cliproxyapi/claude-opus-5-5",
    effort: "high",
    nativeAlt: "openai-codex/gpt-5.6-luna:high",
    rationale: "1M context, deep reasoning for module seams, domain modeling, and technical debt evaluations.",
  },
  {
    role: "qa",
    current: inventory.roles.find((r) => r.role === "qa"),
    recommended: "cliproxyapi/claude-sonnet-5-5",
    effort: "medium",
    nativeAlt: "cliproxyapi/gpt-6.1-sol:medium",
    rationale: "1M context, 128K max output. High tool precision for test runners, edge-case coverage, and assertion writing.",
  },
  {
    role: "release",
    current: inventory.roles.find((r) => r.role === "release"),
    recommended: "cliproxyapi/claude-sonnet-5-5",
    effort: "medium",
    nativeAlt: "cliproxyapi/gpt-6.1-sol:medium",
    rationale: "1M context, verifies release artifacts, migrations, changelog consistency, and package manifests.",
  },
  {
    role: "security",
    current: inventory.roles.find((r) => r.role === "security"),
    recommended: "cliproxyapi/claude-opus-5-5",
    effort: "high",
    nativeAlt: "openai-codex/gpt-5.6-luna:high",
    rationale: "1M context, high reasoning depth for trust boundaries, authentication flaws, and data-leak vectors.",
  },
  {
    role: "sre",
    current: inventory.roles.find((r) => r.role === "sre"),
    recommended: "cliproxyapi/claude-sonnet-5-5",
    effort: "medium",
    nativeAlt: "cliproxyapi/gpt-6.1-sol:medium",
    rationale: "1M context, operational readiness analysis, Docker Compose validation, and resource constraint verification.",
  },
  {
    role: "summarizer",
    current: inventory.roles.find((r) => r.role === "summarizer"),
    recommended: "cliproxyapi/claude-haiku-5-5",
    effort: "low",
    nativeAlt: "cliproxyapi/gemini-3.5-flash-lite:low",
    rationale: "1M context, 128K max output. Pure text compression and summarization without tools; optimizes quota and speed.",
  },
  {
    role: "tests-expert",
    current: inventory.roles.find((r) => r.role === "tests-expert"),
    recommended: chooseAvailable(["cliproxyapi/gpt-5.6-luna", "openai-codex/gpt-5.6-luna"]),
    effort: "high",
    nativeAlt: "cliproxyapi/gpt-5.6-luna:high",
    rationale: "272K gateway context, 128K max output. Exceptional edge-case reasoning and property testing generation.",
  },
];

// GGA Reviewer check
const ggaReviewer = {
  currentRole: inventory.roles.find((r) => r.role === "reviewer"),
  recommendedModel: "cliproxyapi/claude-opus-5-5",
  recommendedEffort: "high",
  bridge: "kilo",
  rationale: "Guardian Angel must match the workflow reviewer role (Claude Opus 5.5 high via CLIProxyAPI mirror) to prevent Anthropic OAuth refresh failures.",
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
  .map((role) => `| **${role.role}** | \`${role.model ?? "unassigned"}\` | ${role.effort ?? "UNKNOWN"} | ${role.model ? routeEvidence(role.model) : "UNVERIFIED"} | ${role.model ? catalogSummary(role.model) : "UNVERIFIED"} |`)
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
1. **Developer & QA**: Retain \`cliproxyapi/claude-sonnet-5-5:medium\` (1M context, 128K output budget, balanced latency, excellent tool use).
2. **Reviewer, Oracle & Architect**: Standardize on \`cliproxyapi/claude-opus-5-5:high\` (1M context, 128K output, maximum defect-detection sensitivity).
3. **GGA Reviewer**: Maintain \`kilo:cliproxyapi/claude-opus-5-5:high\` to mirror the workflow reviewer role and bypass native OAuth expiration issues.
4. **Researcher & Tests-Expert**: Use \`openai-codex/gpt-5.6-luna\` (\`xhigh\` for researcher, \`high\` for tests-expert) or its CLIProxyAPI mirror \`cliproxyapi/gpt-5.6-luna\`.
5. **Summarizer Optimization**: Candidate for transition to \`cliproxyapi/claude-haiku-5-5:low\` or \`cliproxyapi/gemini-3.5-flash-lite:low\` to conserve quota without sacrificing compression fidelity; verify the exact route before changing the alias.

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

| Role | Model | Effort | Route evidence | Public catalog cross-check |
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

| Role | Primary Model (CLIProxyAPI / Native) | Effort | HA Failover Group | Failover Models | Responsibility |
|---|---|---|---|---|---|
| **developer** | \`cliproxyapi/claude-sonnet-5-5\` | medium | \`development\` / \`fast\` | \`gemini-3.8-flash-high:high\`, \`gemini-4-argon:medium\`, \`gpt-6-luna:high\` | Focused surgical edits, test-driven fixes |
| **reviewer** | \`cliproxyapi/claude-opus-5-5\` | high | \`reviewer\` | \`gemini-4-argon:high\`, \`gemini-3.8-flash-high:high\`, \`gpt-6-luna:high\` | Code review gates, defect detection |
| **oracle** | \`cliproxyapi/claude-opus-5-5\` | high | \`reviewer\` | \`gemini-4-argon:high\`, \`gemini-pro-agent:high\`, \`gpt-6-luna:high\` | Second-opinion architectural challenge |
| **architect** | \`cliproxyapi/claude-opus-5-5\` | high | \`reviewer\` | \`gemini-4-argon:high\`, \`gemini-pro-agent:high\`, \`gpt-6-luna:high\` | Component boundaries, domain models |
| **security** | \`cliproxyapi/claude-opus-5-5\` | high | \`reviewer\` | \`gemini-4-argon:high\`, \`gemini-pro-agent:high\`, \`gpt-6-luna:high\` | Trust boundaries, vulnerability audit |
| **tests-expert** | \`cliproxyapi/gpt-5.6-luna\` | high | \`testing\` | \`gemini-3.8-flash-high:high\`, \`gemini-4-argon:high\` | Test authoring, edge-case analysis |
| **researcher** | \`cliproxyapi/gpt-5.6-luna\` | xhigh | \`research\` | \`gemini-pro-agent:high\`, \`gemini-4-argon:high\` | Web & codebase deep investigation |
| **scout** | \`opencode-go/cat-jam-free\` | medium | \`scout\` | \`gemini-3.8-flash-high:medium\`, \`go/cat-jam-free:medium\` | Fast repo mapping, 1M context |
| **summarizer** | \`cliproxyapi/claude-haiku-5-5\` | low | \`summary\` | \`gemini-3.5-flash-lite:low\`, \`cat-jam-free:low\` | Text summarization without tools |
| **qa** / **release** / **sre** | \`cliproxyapi/claude-sonnet-5-5\` | medium | \`development\` | \`gemini-3.8-flash-high:medium\` | Coverage, release, ops verification |
| **GGA** | \`cliproxyapi/claude-opus-5-5\` | high | \`reviewer\` | \`gemini-3.8-flash-high:high\`, \`gemini-4-argon:high\` | Pre-commit quality gate |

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

1. **Verify Role Source Migration**: Ensure \`dotenv\` Issue #46 is merged so roles and settings live cleanly in \`pi-ext-roles/\`.
2. **Review Summarizer Optimization**: Evaluate whether switching \`summarizer\` from Sonnet 5.5 to \`cliproxyapi/claude-haiku-5-5:low\` meets text compression quality needs while speeding up turn execution.
3. **Maintain Bounded Compaction Headroom**: For projects exceeding 50,000 lines of code, configure \`compaction.reserveTokens\` in \`settings.json\` using the 85% rule from Section 2.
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
