#!/usr/bin/env node
// Generate a periodic model/effort recommendation without modifying canonical files.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ROLE_TYPE = {
  scout: "scout",
  developer: "developer", "data-engineer": "developer", debugger: "developer", qa: "developer",
  "tests-expert": "developer", "product-designer": "developer", "visual-designer": "developer",
  architect: "architect-group", security: "architect-group", sre: "architect-group", release: "architect-group",
  reviewer: "reviewer", oracle: "reviewer", verifier: "reviewer",
  researcher: "researcher", "market-researcher": "researcher", "marketing-strategist": "researcher",
  companion: "summarizer", summarizer: "summarizer", "technical-writer": "summarizer",
};
const RUBRIC_ROLES = new Set(["scout", "developer", "tests-expert", "reviewer", "oracle", "researcher", "architect", "security", "sre", "release", "summarizer"]);
const MEASUREMENT_DATE = "2026-11-21";
const WEIGHTS = [
  ["Official vendor model and pricing pages", "1.00", "OpenAI, Anthropic, Google, OpenCode", "defines vendor context, output, effort and list price"],
  ["Official JSON catalogs", "0.90", "models.dev, LiteLLM, OpenCode Go, Pi.dev", "machine metadata and deprecation, not entitlement"],
  ["Authenticated local route/probe evidence", "0.85", "pi --list-models, gateway sync, bounded probes", "authoritative for route shape and observed answer"],
  ["Benchmark operators", "0.70", "Artificial Analysis, Terminal-Bench, llmbenchmark, Arena", "requires version, board date, filter state and effort"],
  ["Published plan and quota docs", "0.60", "OpenCode Go plan and vendor plan pages", "published windows only, no invented token quota"],
  ["User feedback and social signals, WEAK", "0.20", "Reddit, X, forums", "hypothesis only, never overrides official or measured evidence"],
  ["Unopened or snippet-only sources", "0.00", "search snippets, blocked bodies", "excluded until opened"],
];

function json(path) { return JSON.parse(readFileSync(path, "utf8")); }
function text(path) { return readFileSync(path, "utf8"); }
function hash(path) { return createHash("sha256").update(readFileSync(path)).digest("hex"); }
function args(argv) {
  const value = (flag, fallback) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : fallback; };
  return {
    cadence: argv.includes("--monthly") ? "monthly" : "weekly",
    date: value("--date", new Date().toISOString().slice(0, 10)),
    outDir: resolve(value("--out-dir", join(ROOT, "reports"))),
    roles: resolve(value("--roles", "/root/.pi/agent/pi-ext-roles/settings.json")),
  };
}
function roleFromAlias(alias) { return alias.endsWith("-model") ? alias.slice(0, -6) : null; }
function modelFamily(route) {
  const id = String(route ?? "").split(":")[0];
  for (const family of ["luna", "sol", "terra", "astra", "deepseek", "claude", "gemini", "qwen", "kimi", "mimo", "glm", "grok", "hy4", "beam", "iceman"]) {
    if (id.includes(family)) return family;
  }
  return id;
}
function table(headers, rows) {
  const line = (cells) => `| ${cells.join(" | ")} |`;
  return [line(headers), `|${headers.map(() => "---").join("|")}|`, ...rows.map(line)].join("\n");
}
function diffLines(a, b) {
  const n = a.length, m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ops = []; let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { ops.push([" ", a[i++]]); j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) ops.push(["-", a[i++]]);
    else ops.push(["+", b[j++]]);
  }
  while (i < n) ops.push(["-", a[i++]]);
  while (j < m) ops.push(["+", b[j++]]);
  return ops;
}
function unified(path, before, after) {
  const a = before.split("\n"), b = after.split("\n");
  const ops = diffLines(a, b);
  if (!ops.some(([kind]) => kind !== " ")) return `--- a/${path}\n+++ b/${path}\n(no changes)\n`;
  const out = [`--- a/${path}`, `+++ b/${path}`, `@@ -1,${a.length} +1,${b.length} @@`];
  for (const [kind, line] of ops) out.push(`${kind}${line}`);
  return out.join("\n") + "\n";
}
function proposeCanon(canonText, recommendations) {
  const lines = canonText.split("\n");
  const start = lines.findIndex((l) => l.startsWith("## 3."));
  const end = lines.findIndex((l, i) => i > start && l.startsWith("## 4."));
  if (start < 0 || end < 0) throw new Error("canon decision section not found");
  const groups = new Map();
  for (const r of recommendations) {
    if (!groups.has(r.proposed)) groups.set(r.proposed, []);
    groups.get(r.proposed).push(r.role);
  }
  const rows = ["| Target | Route:effort | Evidence state | Why | Overturned by |", "|---|---|---|---|---|"];
  for (const [route, roles] of groups) {
    const src = recommendations.find((r) => r.proposed === route);
    const targets = roles.map((role) => `\`${role}\``).join(", ");
    rows.push(`| ${targets} | \`${route}\` | Pi-listed; inference-verified in the 2026-11-21 bounded benchmark; entitlement and quota UNVERIFIED | Proposed from ${src.source}, access ${src.accessDate}${src.independence === "not applicable" ? "" : `; independence: ${src.independence}`} | new measured evidence or a user-authorized policy change |`);
  }
  rows.push("| aliases | Role-named aliases only; no native/provider-family compatibility aliases | Configuration-only evidence | Alias names describe workflow roles, not provider families | explicit policy change |");
  lines.splice(start + 1, end - start - 1, ...rows, "");
  return lines.join("\n");
}
function socialRows(sourceIndex, sourceMd) {
  const rows = sourceIndex.sources.filter((s) => s.evidenceType === "community" || /reddit|forum/i.test(s.provider)).map((s) => [s.provider, s.url ?? "none", "WEAK", s.verification?.status ?? "UNKNOWN"]);
  for (const line of sourceMd.split("\n")) if (line.startsWith("| X official accounts")) rows.push(["X official accounts", "no post opened", "WEAK", "excluded"]);
  return rows;
}

function main() {
  const opts = args(process.argv.slice(2));
  const canonPath = join(ROOT, "references/comparison-canon.md");
  const canonText = text(canonPath);
  const sourceIndex = json(join(ROOT, "references/source-index.json"));
  const sourceMd = text(join(ROOT, "references/source-index.md"));
  const benchmarkDir = "references/benchmarks/2026-11-21";
  const summary = json(join(ROOT, benchmarkDir, "summary.json"));
  const mapping = json(join(ROOT, benchmarkDir, "mapping.json"));
  const resolutions = json(join(ROOT, "references/contradiction-resolutions/2026-11-21.json"));
  const roles = json(opts.roles);
  const canonicalHashes = {
    "references/comparison-canon.md": hash(canonPath),
    "references/model-observations.json": hash(join(ROOT, "references/model-observations.json")),
    "references/plan-allowances.json": hash(join(ROOT, "references/plan-allowances.json")),
    [opts.roles]: hash(opts.roles),
  };

  const staleMeasurement = opts.date !== MEASUREMENT_DATE;
  const writerModel = mapping.developer?.[0]?.route ?? null;
  const writerFamily = modelFamily(writerModel);
  const controlRoles = new Set(["reviewer", "oracle", "security"]);
  const recommendations = [];
  for (const [role, type] of Object.entries(ROLE_TYPE)) {
    const candidates = mapping[type] ?? [];
    const best = candidates[0];
    const independent = controlRoles.has(role) ? candidates.find((c) => modelFamily(c.route) !== writerFamily) : null;
    const chosen = staleMeasurement ? null : (independent ?? best);
    const current = roles.modelAliases?.[`${role}-model`] ?? "UNKNOWN";
    recommendations.push({
      role, alias: `${role}-model`, type,
      current, proposed: chosen ? `${chosen.route}:${chosen.effort}` : current,
      source: staleMeasurement ? `STALE ${MEASUREMENT_DATE} ${benchmarkDir}/mapping.json + references/rubric.md` : (chosen ? `${benchmarkDir}/mapping.json + references/rubric.md` : "references/rubric.md only"),
      accessDate: MEASUREMENT_DATE,
      sourceKind: staleMeasurement ? `STALE measurement ${MEASUREMENT_DATE}; manual refresh required` : (chosen ? "local measured benchmark" : "rubric fallback"),
      rubricReuse: !RUBRIC_ROLES.has(role),
      independence: controlRoles.has(role)
        ? (independent ? `different family ${modelFamily(independent.route)} from writer family ${writerFamily}` : `CONFLICT with writer family ${writerFamily}; human decision required`)
        : "not applicable",
      contextLimitKind: "route Pi/CLIProxyAPI and vendor API are separate; see D1 resolution",
    });
  }
  const proposedAliases = JSON.parse(JSON.stringify(roles));
  for (const r of recommendations) if (r.alias in (proposedAliases.modelAliases ?? {})) proposedAliases.modelAliases[r.alias] = r.proposed;
  const proposedAliasText = JSON.stringify(proposedAliases, null, 2) + "\n";
  const canonDiff = unified("references/comparison-canon.md", canonText, proposeCanon(canonText, recommendations));
  const aliasDiff = unified(".pi/agent/pi-ext-roles/settings.json", text(opts.roles), proposedAliasText);
  const diffs = `${canonDiff}\n${aliasDiff}`;
  const social = socialRows(sourceIndex, sourceMd);

  const modelEffortTable = table(
    ["Route", "Effort", "exact", "code", "review", "summary", "Passes", "Median s", "Tokens", "Cost"],
    summary.map((r) => [r.route, r.effort, r.tasks.exact, r.tasks.code, r.tasks.review, r.tasks.summary,
      `${r.passes}/4`, r.median_sec, r.total_tokens ?? "UNKNOWN", r.total_cost ?? "UNKNOWN"]).map((row) => row.map(String)),
  );
  const typeTable = table(["Type", "Proposed route:effort", "Source", "Access date", "Source kind", "Independence"],
    recommendations.filter((r, i, arr) => arr.findIndex((x) => x.type === r.type) === i)
      .map((r) => [r.type, r.proposed, r.source, r.accessDate, r.sourceKind, r.independence]));
  const dTable = table(["Item", "Status", "Source", "Access date", "Action"],
    resolutions.resolutions.map((d) => [d.id, d.status, d.source.join(", "), d.accessDate, d.action]));
  const weightTable = table(["Class", "Weight", "Examples", "Rule"], WEIGHTS);
  const socialTable = table(["Owner", "URL", "Label", "Verification"], social);
  const report = [
    `# Periodic recommendation proposal - ${opts.date} (${opts.cadence})`,
    "", "Generated by `scripts/recommend-periodic.mjs`. Proposal only; canonical files were not modified.",
    staleMeasurement ? `WARNING: requested date ${opts.date} is newer than measurement date ${MEASUREMENT_DATE}. This proposal keeps current routes and marks the measurement STALE; refresh it manually before accepting a change.` : `Measurement date: ${MEASUREMENT_DATE}.`,
    "", "## Source weights", "", weightTable, "",
    "## D1-D6 outcomes", "", dTable, "",
    "## Type to model + effort", "", typeTable, "",
    "## Model x effort", "", modelEffortTable, "",
    "## Weak social signals", "", socialTable, "",
    "## Independence check", "", table(["Role", "Proposed", "Independence"], recommendations.filter((r) => r.independence !== "not applicable").map((r) => [r.role, r.proposed, r.independence])), "",
    "## Canonical hashes before generation", "", table(["File", "SHA-256"], Object.entries(canonicalHashes)), "",
    "## Proposed diffs", "", "See `reports/<date>-periodic-recommendation.diff`. Apply manually with `/pi-model-fit`.", "",
  ].join("\n");
  const payload = { schemaVersion: 1, cadence: opts.cadence, date: opts.date, measurementDate: MEASUREMENT_DATE, staleMeasurement, sourceWeights: WEIGHTS, resolutions, recommendations, canonicalHashes, canonicalFilesUnchanged: true };

  mkdirSync(opts.outDir, { recursive: true });
  writeFileSync(join(opts.outDir, `${opts.date}-periodic-recommendation.md`), report + "\n");
  writeFileSync(join(opts.outDir, `${opts.date}-periodic-recommendation.json`), JSON.stringify(payload, null, 2) + "\n");
  writeFileSync(join(opts.outDir, `${opts.date}-periodic-recommendation.diff`), diffs);
  const after = {
    "references/comparison-canon.md": hash(canonPath),
    "references/model-observations.json": hash(join(ROOT, "references/model-observations.json")),
    "references/plan-allowances.json": hash(join(ROOT, "references/plan-allowances.json")),
    [opts.roles]: hash(opts.roles),
  };
  if (JSON.stringify(after) !== JSON.stringify(canonicalHashes)) throw new Error("canonical file changed during generation");
  console.log(`recommendation written to ${opts.outDir}; canonical files unchanged`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
