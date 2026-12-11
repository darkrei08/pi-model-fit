#!/usr/bin/env node
// Generate a periodic model/effort recommendation without modifying canonical files.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadThresholdPolicy } from "./threshold-policy.mjs";
import { isEntrypoint } from "./lib/entrypoint.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const thresholdPolicy = loadThresholdPolicy();
const ROLE_TYPE = {
  scout: "scout",
  developer: "developer", "data-engineer": "developer", debugger: "developer", qa: "developer",
  "tests-expert": "developer", "product-designer": "developer", "visual-designer": "developer",
  architect: "architect-group", security: "architect-group", sre: "architect-group", release: "architect-group",
  reviewer: "reviewer", oracle: "reviewer", verifier: "reviewer",
  researcher: "researcher", "market-researcher": "researcher", "marketing-strategist": "researcher",
  companion: "summarizer", summarizer: "summarizer", "technical-writer": "summarizer",
};
const CONTROL_ROLES = new Set(["reviewer", "oracle", "verifier", "security"]);
const WRITER_ROLES = Object.keys(ROLE_TYPE).filter((role) => !CONTROL_ROLES.has(role));
const RUBRIC_ROLES = new Set(["scout", "developer", "tests-expert", "reviewer", "oracle", "researcher", "architect", "security", "sre", "release", "summarizer"]);
const CONTROL_MIN_CONTEXT = thresholdPolicy.defaults.contextFloor;
const CONTROL_MIN_OUTPUT = thresholdPolicy.defaults.outputFloor;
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
// Provider identity comes from model-name prefixes backed by indexed catalogs, not from name tokens alone.
function providerIdentity(route, catalogById) {
  const id = String(route ?? "").replace(/^cliproxyapi\//, "").replace(/:.*$/, "");
  const name = id.split("/").pop();
  const goBilled = id.includes("/go/");
  if (!catalogById.has(`cliproxyapi/${id}`)) {
    return { vendor: "UNKNOWN", billingDomain: "UNKNOWN", verified: false, source: "none", reason: "route not in indexed gateway catalog" };
  }
  const catalogRow = catalogById.get(`cliproxyapi/${id}`);
  const family = (/^(gpt-|codex-auto-review)/).test(name) ? { vendor: "OpenAI", billingDomain: "openai-codex", source: "openai-models" }
    : (/^gemini-/).test(name) ? { vendor: "Google", billingDomain: "google-antigravity", source: "google-gemini-models" }
    : (/^claude-/).test(name) ? { vendor: "Anthropic", billingDomain: "anthropic", source: "anthropic-models" }
    : (/^deepseek-/).test(name) ? { vendor: "DeepSeek", billingDomain: "opencode-go", source: "opencode-go-models" }
    : null;
  if (!family) {
    return { vendor: "UNKNOWN", billingDomain: "UNKNOWN", verified: false, source: "none", reason: "no indexed vendor mapping" };
  }
  const providerType = catalogRow?.providerType;
  if (providerType === "opencode-go" && family.vendor === "DeepSeek") {
    return { vendor: family.vendor, billingDomain: "opencode-go", billingVerified: true, verified: false, source: `${family.source}; references/gateway-sync/${MEASUREMENT_DATE}/catalog.json`, reason: "Go catalog providerType and model name suggest DeepSeek/OpenCode Go, but exact gateway route not verified upstream" };
  }
  return { vendor: family.vendor, billingDomain: "UNVERIFIED", billingVerified: false, verified: false, source: `${family.source}; references/gateway-sync/${MEASUREMENT_DATE}/catalog.json`, reason: "gateway catalog proves route listing, not upstream provider or billing" };
}
function writerProviders(roles, identity) {
  const pairs = new Map();
  const unverified = [];
  for (const role of WRITER_ROLES) {
    const alias = roles.modelAliases?.[`${role}-model`];
    if (!alias) continue;
    const provider = identity(alias);
    if (!provider.verified) { unverified.push(alias); continue; }
    pairs.set(`${provider.vendor}|${provider.billingDomain}`, { vendor: provider.vendor, billingDomain: provider.billingDomain, billingVerified: provider.billingVerified === true });
  }
  const sorted = [...pairs.values()].sort((a, b) => a.vendor.localeCompare(b.vendor));
  return { pairs: sorted, unverified: [...new Set(unverified)].sort(), blocked: unverified.length > 0 };
}
function controlCandidates(summary, catalogById) {
  const number = (value) => (typeof value === "number" ? value : Number.POSITIVE_INFINITY);
  const rows = [];
  for (const row of summary) {
    if (row.tasks?.exact !== "PASS" || row.tasks?.review !== "PASS") continue;
    const catalogRow = catalogById.get(row.route);
    if (!catalogRow || !Array.isArray(catalogRow.effort) || !catalogRow.effort.includes(row.effort)) continue;
    if (!(catalogRow.context >= CONTROL_MIN_CONTEXT)) continue;
    // Unknown maxOutput fails closed: a control role cannot run without a declared output budget.
    if (!(catalogRow.maxOutput >= CONTROL_MIN_OUTPUT)) continue;
    rows.push({
      route: row.route, effort: row.effort, passes: row.passes, median_sec: row.median_sec,
      total_cost: row.total_cost, total_tokens: row.total_tokens, context: catalogRow.context,
      maxOutput: catalogRow.maxOutput, identity: providerIdentity(row.route, catalogById),
    });
  }
  return rows.sort((a, b) => b.passes - a.passes
    || number(a.median_sec) - number(b.median_sec)
    || number(a.total_cost) - number(b.total_cost)
    || number(a.total_tokens) - number(b.total_tokens)
    || a.route.localeCompare(b.route) || a.effort.localeCompare(b.effort));
}
function mergeWriterPairs(writers, routes, identity) {
  const pairs = new Map(writers.pairs.map((pair) => [`${pair.vendor}|${pair.billingDomain}`, pair]));
  for (const route of routes) {
    const provider = identity(route);
    if (provider.verified) pairs.set(`${provider.vendor}|${provider.billingDomain}`, { vendor: provider.vendor, billingDomain: provider.billingDomain, billingVerified: provider.billingVerified === true });
  }
  return { ...writers, pairs: [...pairs.values()].sort((a, b) => a.vendor.localeCompare(b.vendor)) };
}
function pairsFromRoutes(routes, identity) {
  const pairs = new Map();
  for (const route of routes) {
    const provider = identity(route);
    if (!provider.verified) continue;
    pairs.set(`${provider.vendor}|${provider.billingDomain}`, { vendor: provider.vendor, billingDomain: provider.billingDomain, billingVerified: provider.billingVerified === true });
  }
  return [...pairs.values()];
}
function sharesProvider(provider, pairs) {
  return pairs.find((pair) => pair.vendor === provider.vendor
    || (pair.billingVerified && provider.billingVerified && pair.billingDomain === provider.billingDomain));
}
function pairLabel(pair) { return `${pair.vendor} (${pair.billingVerified ? pair.billingDomain : "billing UNVERIFIED"})`; }
function selectControl(role, candidates, writers, current) {
  if (writers.blocked || writers.pairs.length === 0) {
    return { proposed: null, independence: writers.unverified.length
      ? `CONFLICT UNVERIFIED writer provider (${writers.unverified.join(", ")}); human decision required`
      : "CONFLICT no configured writer provider; human decision required" };
  }
  const rejected = [];
  for (const candidate of candidates) {
    const identity = candidate.identity;
    if (!identity.verified) { rejected.push(`${candidate.route} ${identity.reason}`); continue; }
    const clash = writers.pairs.find((pair) => pair.vendor === identity.vendor
      || (pair.billingVerified && identity.billingVerified && pair.billingDomain === identity.billingDomain));
    if (clash) { rejected.push(`${candidate.route} shares ${pairLabel(clash)} with writer`); continue; }
    return {
      proposed: `${candidate.route}:${candidate.effort}`,
      independence: `different vendor ${pairLabel(identity)} from writer ${writers.pairs.map(pairLabel).join(", ")}`,
    };
  }
  return { proposed: null, independence: `CONFLICT no verified independent ${role} candidate (${rejected[0] ?? "none measured"}); human decision required` };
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
    if (!r.proposed) continue;
    if (!groups.has(r.proposed)) groups.set(r.proposed, []);
    groups.get(r.proposed).push(r.role);
  }
  const rows = ["| Target | Route:effort | Evidence state | Why | Overturned by |", "|---|---|---|---|---|"];
  for (const [route, roles] of groups) {
    const sources = recommendations.filter((r) => r.proposed === route);
    const targets = roles.map((role) => `\`${role}\``).join(", ");
    const changed = sources.some((r) => r.proposed !== r.current);
    const kept = sources.some((r) => r.proposed === r.current);
    const evidenceState = changed && kept
      ? "MIXED: changed roles use 2026-11-21 measured evidence; kept roles were not re-probed; entitlement and quota UNVERIFIED"
      : changed
        ? "Pi-listed; inference-verified in the 2026-11-21 bounded benchmark; entitlement and quota UNVERIFIED"
        : "CURRENT ROUTE KEPT; evidence not re-probed in this proposal; entitlement and quota UNVERIFIED";
    const provenance = [...new Set(sources.map((r) => `${r.sourceKind}; source ${r.source}; access ${r.accessDate}`))].join(" | ");
    const independence = [...new Set(sources.map((r) => r.independence).filter((x) => x !== "not applicable"))].join(" | ");
    rows.push(`| ${targets} | \`${route}\` | ${evidenceState} | ${provenance}${independence ? `; independence: ${independence}` : ""} | new measured evidence or a user-authorized policy change |`);
  }
  rows.push("| aliases | Role-named aliases only; no native/provider-family compatibility aliases | Configuration-only evidence | Alias names describe workflow roles, not provider families | explicit policy change |");
  lines.splice(start + 1, end - start - 1, ...rows, "");
  return lines.join("\n");
}
function socialRows(sourceIndex, sourceMd) {
  const rows = sourceIndex.sources.filter((s) => s.evidenceType === "community" || /reddit|forum/i.test(s.provider)).map((s) => [s.provider, s.url ?? "none", "WEAK", s.verification?.status ?? "UNKNOWN"]);
  for (const line of sourceMd.split("\n")) {
    if (line.startsWith("| X official accounts")) rows.push(["X official accounts", "no post opened", "WEAK", "excluded"]);
    else if (line.startsWith("| https://x.com/opencode/status/")) {
      const cells = line.split("|").map((cell) => cell.trim()).filter(Boolean);
      if (cells.length >= 6) rows.push([cells[2] === "X" ? "X @opencode" : cells[0], cells[0], "WEAK", cells[5]]);
    }
  }
  return rows;
}

export function buildProposedAliases(roles, recommendations) {
  const next = JSON.parse(JSON.stringify(roles));
  const aliases = next.modelAliases ?? {};
  const finalByAlias = new Map();
  for (const r of recommendations) if (r.alias in aliases) finalByAlias.set(r.alias, r.proposed);
  for (const [alias, proposed] of finalByAlias) if (proposed) aliases[alias] = proposed;
  return next;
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
  const catalog = json(join(ROOT, "references/gateway-sync", MEASUREMENT_DATE, "catalog.json")).rows;
  const catalogById = new Map(catalog.map((row) => [row.route, row]));
  const roles = json(opts.roles);
  const canonicalHashes = {
    "references/comparison-canon.md": hash(canonPath),
    "references/model-observations.json": hash(join(ROOT, "references/model-observations.json")),
    "references/plan-allowances.json": hash(join(ROOT, "references/plan-allowances.json")),
    [opts.roles]: hash(opts.roles),
  };

  const staleMeasurement = opts.date !== MEASUREMENT_DATE;
  const identity = (route) => providerIdentity(route, catalogById);
  const currentWriters = writerProviders(roles, identity);
  const controlPool = controlCandidates(summary, catalogById);
  const recommendations = [];
  for (const [role, type] of Object.entries(ROLE_TYPE)) {
    const current = roles.modelAliases?.[`${role}-model`] ?? "UNKNOWN";
    const isControl = CONTROL_ROLES.has(role);
    const best = isControl ? null : (mapping[type] ?? [])[0];
    const bestRoute = staleMeasurement || !best || currentWriters.blocked ? null : `${best.route}:${best.effort}`;
    const selected = isControl
      ? selectControl(role, controlPool, currentWriters, current)
      : { proposed: current, independence: "not applicable" };
    const proposed = staleMeasurement ? current : (isControl ? selected.proposed : (bestRoute ?? current));
    const changed = Boolean(proposed) && proposed !== current;
    const evidence = isControl ? `${benchmarkDir}/mapping.json + references/gateway-sync/${MEASUREMENT_DATE}/catalog.json` : `${benchmarkDir}/mapping.json`;
    recommendations.push({
      role, alias: `${role}-model`, type,
      current, proposed,
      source: staleMeasurement ? `STALE ${MEASUREMENT_DATE} ${benchmarkDir}/mapping.json + references/rubric.md` : (changed ? `${evidence} + references/rubric.md` : "references/rubric.md only"),
      accessDate: MEASUREMENT_DATE,
      sourceKind: staleMeasurement ? `STALE measurement ${MEASUREMENT_DATE}; manual refresh required` : (currentWriters.blocked && !isControl ? "current route kept because a writer provider is UNVERIFIED" : changed ? "local measured benchmark" : isControl ? "no independent measured candidate; current route kept" : "rubric fallback"),
      rubricReuse: !RUBRIC_ROLES.has(role),
      independence: selected.independence,
      contextLimitKind: "route Pi/CLIProxyAPI and vendor API are separate; see D1 resolution",
    });
  }
  const controlProposed = recommendations.filter((r) => CONTROL_ROLES.has(r.role) && r.proposed && !r.independence.startsWith("CONFLICT")).map((r) => r.proposed);
  const controlPairs = pairsFromRoutes(controlProposed, identity);
  for (const r of recommendations) {
    if (CONTROL_ROLES.has(r.role) || staleMeasurement || r.proposed === r.current || controlPairs.length === 0) continue;
    const provider = identity(r.proposed);
    if (provider.verified && sharesProvider(provider, controlPairs)) {
      r.proposed = r.current;
      r.sourceKind = "writer change rejected to preserve reviewer independence";
    }
  }
  const writers = writerProviders(buildProposedAliases(roles, recommendations), identity);
  for (const r of recommendations) {
    if (!CONTROL_ROLES.has(r.role) || staleMeasurement) continue;
    if (writers.blocked || writers.unverified.length) {
      r.proposed = null;
      r.independence = `CONFLICT UNVERIFIED writer provider in final proposal (${writers.unverified.join(", ")}); human decision required`;
      continue;
    }
    if (r.independence.startsWith("CONFLICT")) continue;
    const provider = identity(r.proposed);
    if (!provider.verified || sharesProvider(provider, writers.pairs)) {
      r.proposed = null;
      r.independence = `CONFLICT final proposal shares reviewer provider; human decision required`;
    }
  }
  const unresolvedControls = recommendations.some((r) => CONTROL_ROLES.has(r.role) && !staleMeasurement && !r.proposed);
  if (unresolvedControls) {
    for (const r of recommendations) {
      if (CONTROL_ROLES.has(r.role)) continue;
      r.proposed = r.current;
      r.sourceKind = "proposal withheld: no verified independent control candidate";
    }
  }
  const proposedAliases = buildProposedAliases(roles, recommendations);
  const finalWriters = writerProviders(proposedAliases, identity);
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
      .map((r) => [r.type, r.proposed ?? "KEEP CURRENT (UNRESOLVED)", r.source, r.accessDate, r.sourceKind, r.independence]));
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
    "## Independence check", "", table(["Role", "Proposed", "Independence"], recommendations.filter((r) => CONTROL_ROLES.has(r.role)).map((r) => [r.role, r.proposed ?? "KEEP CURRENT (UNRESOLVED)", r.independence])), "",
    "## Canonical hashes before generation", "", table(["File", "SHA-256"], Object.entries(canonicalHashes)), "",
    "## Proposed diffs", "", "See `reports/<date>-periodic-recommendation.diff`. Apply manually with `/pi-model-fit`.", "",
  ].join("\n");
  const payload = { schemaVersion: 1, cadence: opts.cadence, date: opts.date, measurementDate: MEASUREMENT_DATE, staleMeasurement, sourceWeights: WEIGHTS, resolutions, writerProviders: finalWriters, recommendations, canonicalHashes, canonicalFilesUnchanged: true };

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

if (isEntrypoint(import.meta.url)) main();
