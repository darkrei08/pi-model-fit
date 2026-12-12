// Single registry for the `model-fit` executable (MF-04, #127).
//
// Delegation map (proposal -> existing capability). Nothing here invents a
// result: a command either delegates to a validated script/function with
// identical flags, output and exit codes, composes thinly over existing
// library exports, or is registered as explicitly deferred (exit 2).
//
//   status            compose  inventory snapshot + preflight summary (lib/inventory-snapshot.mjs)
//   doctor            delegate doctor.mjs
//   models list       delegate inventory.mjs
//   models inspect    compose  one row of the inventory snapshot modelsMetadata
//   models compare    compose  two rows of the inventory snapshot modelsMetadata
//   fit               delegate matrix.mjs (the only script joining role -> route -> effort -> quota/price/speed; no separate fit scorer exists)
//   fit explain       compose  matrix.mjs --json spawned once + lib/fit-intents.mjs explainFit (MF-10 named-intent filter/explainer; pins from existing gentle-pi/pi-ext-roles authorities via agent-routing helpers, no new profile file)
//   fit select        compose  matrix.mjs --json + quota.mjs --json, each spawned once, + lib/quota-remaining.mjs adapters (Keeper quota observation primary, OpenCode Go /v1/usage for opencode-go; absent env -> no evidence, gate stays unknown) + lib/selector.mjs selectRoute (MF-13 gates before ranking; pins via the same authorities as fit explain). Zero writes unless --apply AND the per-family primary is quota-exhausted on fresh evidence: then the move is persisted through agent-routing's computeDesiredAssignments into gentle-pi models.json (dated backup) and a dated decision record is appended under the user reports dir (state-paths). The selector itself never writes.
//   explain           deferred no standalone explain engine (use `context explain` or `fit`)
//   routes list       delegate agent-routing.mjs (read-only gentle-pi route projection)
//   routes check      delegate agent-routing.mjs (same read-only drift report; no --apply unless `routes apply --apply`)
//   routes preview    delegate agent-routing.mjs --preview (MF-09 read-only diff; no models.json write, no .bak)
//   routes plan       delegate plan.mjs (subscription plans behind the routes)
//   routes apply      delegate agent-routing.mjs, --apply passed through only when the user passed --apply to model-fit
//   roles list        delegate inventory.mjs --table (the deterministic role view)
//   roles recommend   delegate matrix.mjs
//   quota             delegate quota.mjs
//   usage             delegate usage.mjs
//   usage audit       compose  observed-usage.mjs readEvents()+aggregate() in-process, without its file write
//   context check     delegate context-policy.mjs --check
//   context plan      delegate context-policy.mjs (default derived policy)
//   context preview   delegate context-policy.mjs --preview (MF-09 read-only diff; no settings write)
//   context apply     delegate context-policy.mjs, --apply passed through only when the user passed --apply to model-fit; otherwise --check and no writes
//   context explain   delegate context-policy.mjs --json (structured derived rows)
//   cache status      compose  preflight cache file status, no refresh, no writes
//   cache audit       delegate cache-audit.mjs
//   research          deferred no research CLI exists (the Pi prompt /model-fit-refresh drives an agent; `doctor` states stack readiness)
//   sources check     compose  sources.mjs loadCatalogs() status per public catalog
//   bench             delegate bench-baseline.mjs (not read-only: cases may write temp outputs)
//   report            compose  alias of `report latest` (CMIAR-13 primary six; bare `report` = newest dated report)
//   report latest     compose  newest dated report: user reports dir first (state-paths), legacy package reports/ fallback; never report.mjs (that generates and writes)
//   refresh           delegate preflight.mjs --refresh (cache file only; never weekly-refresh.mjs, which commits and pushes)
//   restore           deferred no in-repo restore engine exists (backups are host-level)
//   completions       compose  generated from this registry, the single source
//
// Aliases were evaluated and deliberately left empty: one canonical spelling
// per command keeps help, completions and docs mechanically identical.

import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync as defaultExecFileSync } from "node:child_process";
import { getInventorySnapshot } from "./inventory-snapshot.mjs";
import { assessFreshness } from "./cache-policy.mjs";
import { loadCatalogs as defaultLoadCatalogs, SOURCE_URLS } from "../sources.mjs";
import { aggregate as defaultAggregate, LOG_PATHS, readEvents as defaultReadEvents, buildObservations as defaultBuildObservations, telemetrySourcesFor as defaultTelemetrySourcesFor } from "../observed-usage.mjs";
import { collectSessionObservations as defaultCollectSessionObservations } from "../usage.mjs";
import { fetchKeeperObservations as defaultFetchKeeper } from "./telemetry-sources.mjs";
import { latestReportInDirs, reportsDir as resolveReportsDir, legacyReportsDir as resolveLegacyReportsDir } from "./state-paths.mjs";
import { explainFit, INTENTS } from "./fit-intents.mjs";
import { deriveLifecycle, lifecycleCounts } from "./lifecycle.mjs";
import { selectRoute, quotaFresh, BILLING_TYPES } from "./selector.mjs";
import { resolveQuotaRemainingEvidence as defaultResolveQuotaRemaining, getQuotaEvidenceSnapshot as defaultGetQuotaSnapshot } from "./quota-remaining.mjs";
import { computeDesiredAssignments, effectiveSavedRouting, parseRoute, readProfilePins, readProfilesStore, resolveProfileRouting } from "../agent-routing.mjs";
import { parseCountBounds } from "../context-policy.mjs";

const LIB_DIR = dirname(fileURLToPath(import.meta.url));
const SCRIPTS_DIR = join(LIB_DIR, "..");
const ROOT = join(SCRIPTS_DIR, "..");

const delegate = (script, extra = {}) => ({ kind: "delegate", script, ...extra });
const compose = (handler, extra = {}) => ({ kind: "compose", handler, ...extra });
const deferred = (reason) => ({ kind: "deferred", deferredReason: reason });

export const COMMANDS = [
  { name: "status", aliases: [], description: "Inventory snapshot and preflight summary", readOnly: true, ...compose("status") },
  { name: "doctor", aliases: [], description: "Research-stack readiness (doctor.mjs)", readOnly: true, ...delegate("doctor.mjs") },
  { name: "models list", aliases: [], description: "Installed/logged-in providers and usable models (inventory.mjs)", readOnly: true, ...delegate("inventory.mjs") },
  { name: "models inspect", aliases: [], description: "One model row from the inventory snapshot", readOnly: true, ...compose("modelsInspect") },
  { name: "models compare", aliases: [], description: "Two model rows from the inventory snapshot, side by side", readOnly: true, ...compose("modelsCompare") },
  { name: "fit", aliases: [], description: "Role/alias fit evidence: plan, quota, cost, speed (matrix.mjs)", readOnly: true, ...delegate("matrix.mjs") },
  { name: "fit explain", aliases: [], description: "Explain a matrix recommendation under a named fit intent (lib/fit-intents.mjs over matrix.mjs --json)", readOnly: true, ...compose("fitExplain") },
  { name: "fit select", aliases: [], description: "Deterministically select a route: eligibility gates before ranking, quota-safe (lib/selector.mjs over matrix.mjs + quota.mjs + remaining adapters); --apply persists a quota-exhaustion move", readOnly: false, applyCapable: true, ...compose("fitSelect") },
  { name: "explain", aliases: [], description: "Deferred: no standalone explain engine (see context explain)", readOnly: true, ...deferred("no standalone explain engine exists; use `context explain` for the derived context policy or `fit` for role fit evidence") },
  { name: "routes list", aliases: [], description: "gentle-pi route projection per agent (agent-routing.mjs, read-only)", readOnly: true, ...delegate("agent-routing.mjs") },
  { name: "routes check", aliases: [], description: "gentle-pi route drift report (agent-routing.mjs, read-only)", readOnly: true, ...delegate("agent-routing.mjs") },
  { name: "routes preview", aliases: [], description: "Read-only diff of the route assignments --apply would write (agent-routing.mjs --preview)", readOnly: true, ...delegate("agent-routing.mjs", { inject: ["--preview"], injectUnlessPresent: ["--preview"] }) },
  { name: "routes plan", aliases: [], description: "Subscription plans behind the routes (plan.mjs)", readOnly: true, ...delegate("plan.mjs") },
  { name: "routes apply", aliases: [], description: "Project routes into gentle-pi models.json; writes only with --apply", readOnly: false, applyCapable: true, ...delegate("agent-routing.mjs") },
  { name: "roles list", aliases: [], description: "Role, route, effort, context and max-output table (inventory.mjs --table)", readOnly: true, ...delegate("inventory.mjs", { inject: ["--table"], injectUnlessPresent: ["--table", "--json"] }) },
  { name: "roles recommend", aliases: [], description: "Recommended route per role with evidence (matrix.mjs)", readOnly: true, ...delegate("matrix.mjs") },
  { name: "quota", aliases: [], description: "Billing domain, plan and published allowance per route (quota.mjs)", readOnly: true, ...delegate("quota.mjs") },
  { name: "usage", aliases: [], description: "Observed token draw per route and plan window (usage.mjs)", readOnly: true, ...delegate("usage.mjs") },
  { name: "usage audit", aliases: [], description: "Observed spend per model from the Beacon log, in-process, no file written", readOnly: true, ...compose("usageAudit") },
  { name: "context check", aliases: [], description: "Derived context policy vs settings (context-policy.mjs --check)", readOnly: true, ...delegate("context-policy.mjs", { inject: ["--check"] }) },
  { name: "context plan", aliases: [], description: "Derived context policy (context-policy.mjs default)", readOnly: true, ...delegate("context-policy.mjs") },
  { name: "context preview", aliases: [], description: "Read-only diff of the compaction reserves --apply would write (context-policy.mjs --preview)", readOnly: true, ...delegate("context-policy.mjs", { inject: ["--preview"], injectUnlessPresent: ["--preview"] }) },
  { name: "context apply", aliases: [], description: "Apply the derived compaction policy; writes only with --apply", readOnly: false, applyCapable: true, noApplyInject: ["--check"], ...delegate("context-policy.mjs") },
  { name: "context explain", aliases: [], description: "Derived context policy as structured rows (context-policy.mjs --json)", readOnly: true, ...delegate("context-policy.mjs", { inject: ["--json"], injectUnlessPresent: ["--json"] }) },
  { name: "cache status", aliases: [], description: "Preflight cache file status; never refreshes, never writes", readOnly: true, ...compose("cacheStatus") },
  { name: "cache audit", aliases: [], description: "Session cache telemetry and prefix invalidations (cache-audit.mjs)", readOnly: true, ...delegate("cache-audit.mjs") },
  { name: "research", aliases: [], description: "Deferred: research is agent-driven (/model-fit-refresh); doctor states readiness", readOnly: true, ...deferred("no research CLI exists in this repo; run /model-fit-refresh in Pi for an agent-driven refresh, or `model-fit doctor` for stack readiness") },
  { name: "sources check", aliases: [], description: "Public catalog reachability and record counts (sources.mjs loadCatalogs)", readOnly: true, ...compose("sourcesCheck") },
  { name: "bench", aliases: [], description: "Performance baseline cases (bench-baseline.mjs)", readOnly: false, ...delegate("bench-baseline.mjs") },
  { name: "report latest", aliases: ["report"], description: "Newest dated report (user reports dir, legacy package reports/ fallback), read-only; bare `report` is the primary spelling", readOnly: true, ...compose("reportLatest") },
  { name: "refresh", aliases: [], description: "Refresh the preflight catalog snapshot (preflight.mjs --refresh; cache file only)", readOnly: false, ...delegate("preflight.mjs", { inject: ["--refresh"] }) },
  { name: "restore", aliases: [], description: "Deferred: no in-repo restore engine (backups are host-level)", readOnly: true, ...deferred("no in-repo restore engine exists; backups are host-level and owned by the runtime domain") },
  { name: "completions", aliases: [], description: "Shell completions generated from this registry: completions bash|zsh|fish|powershell", readOnly: true, ...compose("completions") },
];

export const SHELLS = ["bash", "zsh", "fish", "powershell"];

export function resolveCommand(tokens = []) {
  for (const width of [2, 1]) {
    if (tokens.length < width) continue;
    const candidate = tokens.slice(0, width).join(" ");
    const command = COMMANDS.find((c) => c.name === candidate || c.aliases.includes(candidate));
    if (command) return { command, consumed: width };
  }
  return null;
}

export function groupHint(tokens = []) {
  const group = tokens[0] ?? "";
  const members = COMMANDS.filter((c) => c.name.startsWith(`${group} `)).map((c) => c.name);
  return members.length ? `model-fit ${group}: choose one of ${members.join(", ")}` : null;
}

export const PRIMARY_COMMANDS = ["status", "refresh", "fit", "doctor", "bench", "report"];

export function formatHelp({ advanced = false } = {}) {
  const lines = [
    "model-fit - evaluate models, routes, context budgets and workflow-role fit",
    "",
    "Usage: model-fit <command> [options]",
    "       model-fit --help | --version",
    "",
    "Primary commands:",
  ];
  const lineFor = (c) => {
    const suffix = c.kind === "deferred" ? " (deferred)" : c.applyCapable ? " (writes only with --apply)" : "";
    return `  ${c.name.padEnd(18)} ${c.description}${suffix}`;
  };
  for (const name of PRIMARY_COMMANDS) {
    const c = COMMANDS.find((x) => x.name === name || x.aliases.includes(name));
    if (c) lines.push(lineFor(c));
  }
  if (advanced) {
    lines.push("", "Advanced commands:");
    for (const c of COMMANDS) if (!PRIMARY_COMMANDS.includes(c.name) && !c.aliases.some((a) => PRIMARY_COMMANDS.includes(a))) lines.push(lineFor(c));
  } else {
    lines.push("", "Advanced commands: model-fit --help advanced (all legacy commands keep identical behavior, flags and exit codes).");
  }
  lines.push("", "Registry flags: --help, --version, --json (passed through to delegates), --apply (only on apply commands).", "Unknown commands exit 2. Delegates keep their own flags, output and exit codes.");
  return `${lines.join("\n")}\n`;
}

export function commandHelp(command) {
  const lines = [`model-fit ${command.name} - ${command.description}`, ""];
  if (command.kind === "delegate") lines.push(`Delegates to: node scripts/${command.script} (flags, output and exit codes unchanged).`);
  else if (command.kind === "deferred") lines.push(`Not yet implemented (deferred): ${command.deferredReason}.`);
  else lines.push("Implemented in-process over existing library exports (see scripts/lib/command-registry.mjs).");
  if (command.applyCapable) lines.push("Writes nothing unless --apply is passed to model-fit.");
  if (command.readOnly) lines.push("Read-only: performs no settings or repository writes.");
  lines.push("Registry flags: --help, --json, --apply where applicable. Delegate flags pass through untouched.");
  return `${lines.join("\n")}\n`;
}

export function completions(shell) {
  const names = COMMANDS.map((c) => c.name);
  if (shell === "bash") {
    return [
      "# bash completions for model-fit (generated from scripts/lib/command-registry.mjs)",
      "_model_fit() {",
      `  local commands=(${names.map((n) => `"${n}"`).join(" ")})`,
      "  local cur=\"${COMP_WORDS[COMP_CWORD]}\" prev=\"${COMP_WORDS[COMP_CWORD-1]}\"",
      "  if [ \"$COMP_CWORD\" -eq 1 ]; then COMPREPLY=( $(compgen -W \"${commands[*]} --help --version\" -- \"$cur\") ); return; fi",
      "  if [ \"$prev\" = \"completions\" ]; then COMPREPLY=( $(compgen -W \"bash zsh fish powershell\" -- \"$cur\") ); return; fi",
      "  COMPREPLY=( $(compgen -W \"${commands[*]} --help --json --apply\" -- \"$cur\") )",
      "}",
      "complete -F _model_fit model-fit",
      "",
    ].join("\n");
  }
  if (shell === "zsh") {
    return [
      "#compdef model-fit",
      "# zsh completions for model-fit (generated from scripts/lib/command-registry.mjs)",
      "_model_fit() {",
      "  local -a commands",
      `  commands=(${names.map((n) => `'${n}'`).join(" ")})`,
      `  _arguments '1:command:(${names.map((n) => n.replace(/ /g, '\\ ')).join(' ')})' '*::arg:_values "options" --help --json --apply bash zsh fish powershell'`,
      "}",
      "_model_fit \"$@\"",
      "",
    ].join("\n");
  }
  if (shell === "fish") {
    return [
      "# fish completions for model-fit (generated from scripts/lib/command-registry.mjs)",
      "complete -c model-fit -f",
      ...names.map((n) => `complete -c model-fit -n "__fish_use_subcommand" -a "${n}"`),
      "complete -c model-fit -s h -l help -d 'Show help'",
      "complete -c model-fit -l version -d 'Show version'",
      "complete -c model-fit -l json -d 'JSON output (delegate passthrough)'",
      "complete -c model-fit -l apply -d 'Allow writes on apply commands'",
      "complete -c model-fit -n \"__fish_seen_subcommand_from completions\" -a \"bash zsh fish powershell\"",
      "",
    ].join("\n");
  }
  if (shell === "powershell") {
    return [
      "# powershell completions for model-fit (generated from scripts/lib/command-registry.mjs)",
      "Register-ArgumentCompleter -CommandName model-fit -ScriptBlock {",
      "  param($wordToComplete, $commandAst, $cursorPosition)",
      `  $commands = @(${names.map((n) => `'${n}'`).join(", ")})`,
      "  $all = @($commands) + @('--help', '--version', '--json', '--apply', 'bash', 'zsh', 'fish', 'powershell')",
      "  $all | Where-Object { $_ -like \"$wordToComplete*\" } | ForEach-Object { [System.Management.Automation.CompletionResult]::new($_, $_, 'ParameterValue', $_) }",
      "}",
      "",
    ].join("\n");
  }
  throw new Error(`unknown shell: ${shell}`);
}

// Flags whose following token is a value, never a positional (for compose handlers).
const VALUE_FLAGS = new Set(["--width", "--days", "--cache", "--ha-config", "--pi-dir", "--timeout-ms", "--session", "--out", "--role", "--intent", "--billing", "--min-context", "--min-output", "--layer", "--settings", "--threshold-policy", "--inventory", "--preflight", "--runs", "--only", "--deployed", "--root", "--backup-dir", "--url", "--token-env", "--input", "--view", "--diff"]);
export function positionals(args = []) {
  const out = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--apply" || arg.startsWith("--apply=")) continue;
    if (VALUE_FLAGS.has(arg)) { i += 1; continue; }
    if (arg.startsWith("--") && arg.includes("=")) continue;
    if (arg.startsWith("-")) continue;
    out.push(arg);
  }
  return out;
}
export function flagValue(args = [], name) {
  const eq = args.find((a) => a.startsWith(`${name}=`));
  if (eq) return eq.slice(name.length + 1);
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
}

function defaultCachePath() {
  return process.env.PI_MODEL_PREFLIGHT_CACHE
    ?? join(process.env.XDG_CACHE_HOME ?? join(homedir(), ".cache"), "pi-model-fit", "preflight.json");
}

function matchModel(modelsMetadata, query) {
  if (!query) return { match: null, ambiguous: false };
  if (Object.hasOwn(modelsMetadata, query)) return { match: { id: query, ...modelsMetadata[query] }, ambiguous: false };
  const suffix = Object.keys(modelsMetadata).filter((id) => id.endsWith(`/${query}`) || id.split("/").at(-1) === query);
  if (suffix.length === 1) return { match: { id: suffix[0], ...modelsMetadata[suffix[0]] }, ambiguous: false };
  return { match: null, ambiguous: suffix.length > 1 };
}

const modelLines = (label, row) => [
  `${label}: ${row.id}`,
  ...["provider", "model", "context", "maxOut", "thinking", "images"].map((k) => `  ${k}: ${row[k] ?? "UNKNOWN"}`),
];

export const STATUS_VIEWS = ["quota", "routes", "candidates", "usage"];

// Shared quota snapshot (wave-3 C): one TTL/single-flight/deadline-bounded
// acquisition path for status, fit select and fit explain. deps seams:
// getQuotaEvidenceSnapshot (tests) > resolveQuotaRemainingEvidence (legacy
// tests, wrapped as the snapshot resolveImpl) > default snapshot.
async function resolveSharedQuota(deps, { refresh } = {}) {
  const getSnap = deps.getQuotaEvidenceSnapshot ?? defaultGetQuotaSnapshot;
  const extra = { env: deps.env ?? process.env, ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}), ...(deps.now !== undefined ? { now: deps.now } : {}), ...(refresh !== undefined ? { refresh } : {}) };
  if (deps.getQuotaEvidenceSnapshot) return getSnap(extra);
  return getSnap({ ...extra, resolveImpl: deps.resolveQuotaRemainingEvidence ?? defaultResolveQuotaRemaining });
}

async function spawnStatusDelegateJson(deps, writeErr, script, view) {
  const { doc, code, error } = spawnDelegateJson(deps, script, ["--json"]);
  if (!doc) {
    writeErr(`model-fit status: --view ${view} delegate ${script} failed (${String(error?.message ?? error).split("\n", 1)[0]})\n`);
    return { code: typeof code === "number" ? code : 1 };
  }
  return { doc };
}

async function composeStatus({ args, json, deps, writeOut, writeErr }) {
  const viewEq = args.find((a) => a.startsWith("--view="));
  const at = args.indexOf("--view");
  const view = viewEq ? viewEq.slice("--view=".length) : (at >= 0 ? args[at + 1] : undefined);
  const hasView = viewEq !== undefined || at >= 0;
  if (hasView) {
    if (typeof view !== "string" || view === "" || view.startsWith("--")) { writeErr(`model-fit status: --view requires a value (expected one of: ${STATUS_VIEWS.join(", ")})\n`); return 2; }
    if (!STATUS_VIEWS.includes(view)) { writeErr(`model-fit status: unknown --view ${view} (expected one of: ${STATUS_VIEWS.join(", ")})\n`); return 2; }
    if (view === "quota") {
      const { doc, code } = await spawnStatusDelegateJson(deps, writeErr, "quota.mjs", view);
      if (!doc) return code;
      // Wave-3 C + GGA defect 3: status is read-only; reuse the cached
      // snapshot with refresh:false, never force a live Keeper refresh
      // (Keeper POST mutates its observation state). Cold cache reports
      // availability "cold" with no fetch.
      let quotaRemaining = null;
      try { quotaRemaining = await resolveSharedQuota(deps, { refresh: false }); } catch { quotaRemaining = null; }
      if (json) writeOut(`${JSON.stringify({ ...doc, quotaRemaining: quotaRemaining ? { evidence: quotaRemaining.evidence ?? {}, byBillingPool: quotaRemaining.byBillingPool ?? {}, sources: quotaRemaining.sources ?? {}, acquiredAt: quotaRemaining.acquiredAt ?? null, fromCache: quotaRemaining.fromCache ?? null, persisted: quotaRemaining.persisted ?? null, persistError: quotaRemaining.persistError ?? null, supersededBy: quotaRemaining.supersededBy ?? null } : null }, null, 2)}\n`);
      else {
        writeOut(`status quota: capturedAt=${doc.capturedAt ?? "unknown"} domains=${Object.keys(doc.domains ?? {}).length} roles=${(doc.roles ?? []).length}\n`);
        for (const [domain, d] of Object.entries(doc.domains ?? {})) writeOut(`  ${domain} plan=${d.plan ?? "unknown"} kind=${d.kind ?? "unknown"} accounts=${d.accounts ?? "unknown"} chokepoint=${d.chokepoint ?? "unknown"}\n`);
        for (const r of (doc.roles ?? []).slice(0, 21)) writeOut(`  ${r.role} domain=${r.domain ?? "unknown"} model=${r.model ?? "unknown"} allowance=${r.allowance?.kind ?? "unknown"} monthlyUsd=${r.allowance?.monthlyUsd ?? "unknown"}\n`);
        const rem = quotaRemaining?.evidence ?? {};
        for (const [domain, e] of Object.entries(rem)) writeOut(`  remaining ${domain} remaining=${e.remaining ?? "unknown"} exhausted=${e.exhausted ?? "unknown"} source=${e.source ?? "unknown"}${e.multiPool ? ` pools=${(e.billingPools ?? []).join(",")}` : ""}\n`);
        if (!Object.keys(rem).length) writeOut(`  remaining: none (no remaining-quota evidence; sources=${JSON.stringify(quotaRemaining?.sources ?? {})})\n`);
        // #234: surface the snapshot commit outcome additively (text path
        // only when the snapshot reported one); freshness derives from
        // stale top-level only, never downgraded by a persist failure.
        if (quotaRemaining && (quotaRemaining.persisted != null || quotaRemaining.persistError != null || quotaRemaining.supersededBy != null)) writeOut(`  quotaCommit persisted=${quotaRemaining.persisted ?? "unknown"}${quotaRemaining.persistError != null ? ` persistError=${JSON.stringify(quotaRemaining.persistError)}` : ""}${quotaRemaining.supersededBy != null ? ` supersededBy=${quotaRemaining.supersededBy}` : ""}\n`);
      }
      return 0;
    }
    if (view === "routes") {
      const { doc, code } = await spawnStatusDelegateJson(deps, writeErr, "agent-routing.mjs", view);
      if (!doc) return code;
      if (json) writeOut(`${JSON.stringify(doc, null, 2)}\n`);
      else {
        const rows = doc.rows ?? [];
        const counts = {};
        for (const r of rows) counts[r.status ?? "unknown"] = (counts[r.status ?? "unknown"] ?? 0) + 1;
        writeOut(`status routes: rows=${rows.length} ${Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(" ") || "none"} unmapped=${(doc.unmapped ?? []).length} mode=${doc.routingMode ?? "unknown"}\n`);
        for (const r of rows.slice(0, 21)) writeOut(`  ${r.agent} role=${r.role} status=${r.status} projected=${r.projected?.model ?? "-"} gentle=${r.gentle?.model ?? "-"}\n`);
      }
      return 0;
    }
    if (view === "candidates") {
      const { doc, code } = await spawnStatusDelegateJson(deps, writeErr, "matrix.mjs", view);
      if (!doc) return code;
      // Wave-3 Track 4: lifecycle derived over the SAME matrix rows (no
      // second catalog). Evidence sets come from row fields: indexed =
      // route present, priced = non-placeholder price, benchmarked =
      // measured tps/coding, capable = context declared and floor not
      // FAIL. validated/approved stay empty here (no replay evidence in
      // matrix rows), so rows cap at candidate until a refresh records
      // replay evidence — assignment alone never validates.
      const rawRows = doc.rows ?? [];
      const ids = rawRows.map((r, i) => String(r.route ?? `row-${i}`));
      const lifecycle = deriveLifecycle({
        previous: rawRows.map((r, i) => ({ id: ids[i] })),
        current: rawRows.map((r, i) => ({ id: ids[i], assigned: false, routed: false })),
        indexedIds: new Set(ids),
        pricedIds: new Set(ids.filter((_, i) => rawRows[i].price && !/^[—-]$/.test(String(rawRows[i].price).trim()) && String(rawRows[i].price).toUpperCase() !== "UNKNOWN")),
        benchmarkedIds: new Set(ids.filter((_, i) => /[0-9]/.test(String(rawRows[i].tps ?? "")) || /[0-9]/.test(String(rawRows[i].coding ?? "")))),
        capableIds: new Set(ids.filter((_, i) => (rawRows[i].contextWindow != null || rawRows[i].context != null) && !/FAIL/i.test(String(rawRows[i].floor ?? "")))),
        validatedIds: new Set(),
        approvedIds: new Set(),
        confirmedRemovedIds: new Set(),
      });
      const rows = rawRows.map((r, i) => ({ ...r, lifecycle: lifecycle[ids[i]] ?? "unknown" }));
      if (json) writeOut(`${JSON.stringify({ view, capturedAt: doc.capturedAt ?? null, speedCapturedAt: doc.speedCapturedAt ?? null, evidence: doc.evidence ?? null, lifecycleCounts: lifecycleCounts(lifecycle), rows }, null, 2)}\n`);
      else {
        writeOut(`status candidates: rows=${rows.length} capturedAt=${doc.capturedAt ?? "unknown"} lifecycle=${JSON.stringify(lifecycleCounts(lifecycle))}\n`);
        for (const r of rows.slice(0, 21)) writeOut(`  ${r.role ?? "unknown"} route=${r.route ?? "unknown"} effort=${r.effort ?? "unknown"} domain=${r.domain ?? "unknown"} plan=${r.plan ?? "unknown"} lifecycle=${r.lifecycle}\n`);
      }
      return 0;
    }
    // usage
    const { doc, code } = await spawnStatusDelegateJson(deps, writeErr, "usage.mjs", view);
    if (!doc) return code;
    if (json) writeOut(`${JSON.stringify(doc, null, 2)}\n`);
    else {
      writeOut(`status usage: days=${doc.days ?? "unknown"} entries=${doc.entries ?? "unknown"} routes=${(doc.routes ?? []).length} domains=${Object.keys(doc.domains ?? {}).length}\n`);
      for (const p of (doc.planFit ?? []).slice(0, 10)) writeOut(`  ${p.domain} plan=${p.plan ?? "unknown"} kind=${p.kind ?? "unknown"} 5h=${p.cell5h ?? "unknown"} week=${p.cellWeek ?? "unknown"}\n`);
    }
    return 0;
  }
  const getSnapshot = deps.getSnapshot ?? getInventorySnapshot;
  const cachePath = flagValue(args, "--cache");
  const { inventory, preflight } = await getSnapshot({ refresh: false, ...(cachePath ? { cachePath } : {}) });
  const ready = Object.values(preflight?.matrix ?? {}).filter((g) => g.state === "ready").length;
  const summary = {
    probe: preflight?.probe?.status ?? "unknown",
    modelCount: preflight?.probe?.modelCount ?? Object.keys(inventory?.modelsMetadata ?? {}).length,
    readyGroups: ready,
    generatedAt: preflight?.generatedAt ?? null,
    cache: preflight?.cache ?? null,
    providers: inventory?.loggedInProviders ?? [],
    harnesses: inventory?.harnesses ?? {},
    roles: Array.isArray(inventory?.roles) ? inventory.roles.length : Object.keys(inventory?.roles ?? {}).length,
    aliases: Object.keys(inventory?.aliases ?? {}).length,
  };
  if (json) writeOut(`${JSON.stringify(summary, null, 2)}\n`);
  else {
    writeOut(`model-fit status: probe=${summary.probe} models=${summary.modelCount} ready-groups=${summary.readyGroups}\n`);
    writeOut(`cache=${summary.cache?.hit ? "hit" : "refreshed"} path=${summary.cache?.path ?? "unknown"} generatedAt=${summary.generatedAt ?? "unknown"}\n`);
    writeOut(`providers=${summary.providers.join(",") || "none"} roles=${summary.roles} aliases=${summary.aliases}\n`);
  }
  return 0;
}

async function composeModelsInspect({ args, json, deps, writeOut, writeErr }) {
  const query = positionals(args)[0];
  if (!query) { writeErr("model-fit models inspect: a model id or unique model name is required\n"); return 2; }
  const getSnapshot = deps.getSnapshot ?? getInventorySnapshot;
  const { inventory } = await getSnapshot({ refresh: false });
  const { match, ambiguous } = matchModel(inventory?.modelsMetadata ?? {}, query);
  if (!match) { writeErr(`model-fit models inspect: ${ambiguous ? `ambiguous model ${query}` : `model not found: ${query}`}\n`); return 1; }
  if (json) writeOut(`${JSON.stringify(match, null, 2)}\n`);
  else writeOut(`${modelLines("model", match).join("\n")}\n`);
  return 0;
}

async function composeModelsCompare({ args, json, deps, writeOut, writeErr }) {
  const [qa, qb] = positionals(args);
  if (!qa || !qb) { writeErr("model-fit models compare: two model ids are required\n"); return 2; }
  const getSnapshot = deps.getSnapshot ?? getInventorySnapshot;
  const { inventory } = await getSnapshot({ refresh: false });
  const a = matchModel(inventory?.modelsMetadata ?? {}, qa);
  const b = matchModel(inventory?.modelsMetadata ?? {}, qb);
  if (!a.match || !b.match) { writeErr(`model-fit models compare: ${!a.match ? qa : qb} not found (or ambiguous)\n`); return 1; }
  if (json) writeOut(`${JSON.stringify({ a: a.match, b: b.match }, null, 2)}\n`);
  else writeOut(`${[...modelLines("a", a.match), ...modelLines("b", b.match)].join("\n")}\n`);
  return 0;
}

async function composeUsageAudit({ args, json, deps, writeOut }) {
  const daysRaw = Number(flagValue(args, "--days"));
  const days = Number.isFinite(daysRaw) && daysRaw > 0 ? daysRaw : 7;
  const now = deps.now ?? Date.now();
  const readEvents = deps.readEvents ?? defaultReadEvents;
  const aggregate = deps.aggregate ?? defaultAggregate;
  const events = readEvents();
  const since = now - days * 24 * 60 * 60 * 1000;
  const rows = aggregate(events, since);
  // MF-12 additive telemetry: normalized observations from existing owners.
  // Beacon rows reuse `events`; Pi rows reuse the usage.mjs scanner.
  // NOTE: when a test injects readEvents without a Pi collector dep, the Pi
  // scan is skipped (injected-events seam) instead of scanning the live host.
  const buildObservations = deps.buildObservations ?? defaultBuildObservations;
  const telemetrySourcesFor = deps.telemetrySourcesFor ?? defaultTelemetrySourcesFor;
  const collectPi = deps.collectSessionObservations ?? (deps.readEvents ? null : defaultCollectSessionObservations);
  let pi = null;
  if (collectPi) { try { pi = collectPi({ days, now }); } catch { pi = null; } }
  const fetchKeeper = deps.fetchKeeperObservations ?? defaultFetchKeeper;
  let keeper = null;
  try { keeper = await fetchKeeper({ env: deps.env ?? process.env, range: days <= 1 ? "today" : days <= 7 ? "7d" : "30d", ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}) }); } catch { keeper = null; }
  const observations = buildObservations({ events, pi, keeper: keeper?.availability === "present" ? keeper : null, since });
  const telemetrySources = telemetrySourcesFor({ env: deps.env ?? process.env, pi, keeperAvailability: keeper?.availability ?? null });
  if (json) writeOut(`${JSON.stringify({ generatedAt: new Date(now).toISOString(), windowDays: days, source: LOG_PATHS, note: "Observed local usage from the Beacon endpoint log; audit only, no file written.", models: rows, observations, telemetrySources }, null, 2)}\n`);
  else {
    writeOut(`observed usage audit: ${rows.length} models over ${days} days (no file written)\n`);
    for (const row of rows.slice(0, 5)) writeOut(`  ${String(row.model).padEnd(28)} $${Number(row.costUsd).toFixed(4)}  ${row.sessions} sessions  ${row.inputTokens} in / ${row.outputTokens} out\n`);
  }
  return 0;
}

async function composeCacheStatus({ json, deps, writeOut }) {
  const path = deps.cachePath ?? defaultCachePath();
  const now = deps.now ?? Date.now();
  if (!existsSync(path)) {
    if (json) writeOut(`${JSON.stringify({ path, exists: false, fresh: false, class: "live-availability", state: "missing", ageMs: null, expiresAt: null, reusableForRouting: false, invalidationReason: "missing" }, null, 2)}\n`);
    else writeOut(`cache status: missing (${path})\n`);
    return 1;
  }
  let snapshot = null;
  try { snapshot = JSON.parse(readFileSync(path, "utf8")); } catch { snapshot = null; }
  if (!snapshot || typeof snapshot !== "object") {
    if (json) writeOut(`${JSON.stringify({ path, exists: true, fresh: false, error: "unreadable cache", class: "live-availability", state: "unknown", ageMs: null, expiresAt: null, reusableForRouting: false, invalidationReason: "corrupt/unreadable" }, null, 2)}\n`);
    else writeOut(`cache status: unreadable (${path})\n`);
    return 1;
  }
  const freshness = assessFreshness({
    generatedAt: snapshot.generatedAt ?? null,
    expiresAt: snapshot.expiresAt ?? null,
    now,
    class: "live-availability",
  });
  const fresh = freshness.state === "fresh";
  const status = {
    path, exists: true, fresh,
    generatedAt: snapshot.generatedAt ?? null,
    probe: snapshot.probe?.status ?? "unknown",
    modelCount: snapshot.probe?.modelCount ?? null,
    class: freshness.class,
    state: freshness.state,
    ageMs: freshness.ageMs,
    expiresAt: freshness.expiresAt,
    reusableForRouting: freshness.reusableForRouting,
    invalidationReason: freshness.invalidationReason,
  };
  if (json) writeOut(`${JSON.stringify(status, null, 2)}\n`);
  else writeOut(`cache status: ${freshness.state} probe=${status.probe} models=${status.modelCount ?? "unknown"} generatedAt=${status.generatedAt ?? "unknown"} path=${path}\n`);
  return fresh ? 0 : 1;
}

async function composeReportLatest({ args = [], json, deps, writeOut, writeErr }) {
  // Unknown positionals/flags never silently succeed (PR #191 review #1):
  // `report bogus` and `report --diff models` exit 2 until implemented.
  const unknownPos = positionals(args);
  if (unknownPos.length) { writeErr(`model-fit report: unknown subcommand ${unknownPos[0]} (expected: report | report latest)\n`); return 2; }
  const unsupported = args.find((a) => a.startsWith("--") && !["--json", "--apply"].includes(a.split("=")[0]));
  if (unsupported) { writeErr(`model-fit report: unsupported flag ${unsupported.split("=")[0]} (not implemented; use report | report latest)\n`); return 2; }
  // Explicit deps pin the search dirs for tests; otherwise the user reports
  // dir (state-paths) is searched first and the legacy package reports/ is a
  // read-only fallback. Nothing here ever writes.
  const dirs = deps.reportsDirs
    ?? (deps.reportsDir
      ? [deps.reportsDir, ...(deps.legacyReportsDir ? [deps.legacyReportsDir] : [])]
      : [resolveReportsDir({ env: deps.env ?? process.env, packageRoot: ROOT }), resolveLegacyReportsDir({ packageRoot: deps.packageRoot ?? ROOT })]);
  let found;
  try {
    found = latestReportInDirs(dirs);
  } catch (error) {
    // Bounded, redacted diagnostics: path + error code only, never env values or messages.
    const code = typeof error?.code === "string" ? error.code : "UNKNOWN";
    const path = dirs.find((d) => typeof d === "string" && d) ?? "unknown";
    if (json) writeOut(`${JSON.stringify({ date: null, path: null, content: "", error: "unreadable reports dir", code, reportsDir: path }, null, 2)}\n`);
    else writeErr(`model-fit report latest: unreadable reports dir ${path} (${code})\n`);
    return 1;
  }
  if (!found) {
    // Clean no-report state (e.g. installed package, fresh HOME): exit 0, never a write attempt.
    if (json) writeOut(`${JSON.stringify({ date: null, path: null, content: "", state: "no-report", reportsDir: dirs[0] ?? null, legacyReportsDir: dirs[1] ?? null }, null, 2)}\n`);
    else writeErr(`model-fit report latest: no report yet (looked in ${dirs.join(", then ")})\n`);
    return 0;
  }
  const { name, path, dir } = found;
  let content;
  try {
    content = readFileSync(path, "utf8");
  } catch (error) {
    const code = typeof error?.code === "string" ? error.code : "UNKNOWN";
    if (json) writeOut(`${JSON.stringify({ date: null, path: null, content: "", error: "unreadable report", code, reportsDir: dir }, null, 2)}\n`);
    else writeErr(`model-fit report latest: unreadable report ${path} (${code})\n`);
    return 1;
  }
  if (json) writeOut(`${JSON.stringify({ date: name.slice(0, 10), path, content }, null, 2)}\n`);
  else writeOut(content.endsWith("\n") ? content : `${content}\n`);
  return 0;
}

async function composeSourcesCheck({ json, deps, writeOut }) {
  const loadCatalogs = deps.loadCatalogs ?? defaultLoadCatalogs;
  const catalogs = await loadCatalogs();
  const rows = [
    { name: catalogs.modelsDev?.name ?? "models.dev", url: SOURCE_URLS.modelsDev, status: catalogs.modelsDev?.status ?? "unavailable", records: catalogs.modelsDev?.records ?? 0, error: catalogs.modelsDev?.error ?? null },
    { name: catalogs.litellm?.name ?? "LiteLLM", url: SOURCE_URLS.litellm, status: catalogs.litellm?.status ?? "unavailable", records: catalogs.litellm?.records ?? 0, error: catalogs.litellm?.error ?? null },
    { name: catalogs.piDev?.name ?? "Pi.dev", url: SOURCE_URLS.piDevBase, status: catalogs.piDev?.status ?? "unavailable", records: catalogs.piDev?.records ?? 0, error: catalogs.piDev?.error ?? null },
  ];
  if (json) writeOut(`${JSON.stringify(rows, null, 2)}\n`);
  else for (const r of rows) writeOut(`${r.status.padEnd(11)} ${r.name} records=${r.records}${r.error ? ` error=${r.error}` : ""}\n`);
  return rows.some((r) => r.status === "ok") ? 0 : 1;
}

function readJsonFile(path) {
  try { return JSON.parse(readFileSync(path, "utf8")); } catch { return null; }
}

// Pins for fit-intents: role -> route built from the SAME authorities
// agent-routing.mjs reads (its exported helpers): gentle-pi profile pins /
// active profile / saved models.json via effectiveSavedRouting, inverted
// through references/agent-routing.json (agent -> role). No new file or
// settings key is introduced; deps.pins is the test seam for the same map.
function deriveFitPins(deps) {
  if (deps.pins) return deps.pins;
  try {
    const cwd = deps.cwd ?? process.cwd();
    const configHome = deps.configHome ?? process.env.GENTLE_PI_CONFIG_HOME ?? join(homedir(), ".pi", "gentle-ai");
    const store = readProfilesStore(configHome);
    const routing = resolveProfileRouting(readProfilePins(cwd), store);
    const savedPath = join(configHome, "models.json");
    const { saved } = effectiveSavedRouting({
      winner: routing.winner,
      store,
      modelsExists: existsSync(savedPath),
      project: readJsonFile(join(cwd, ".pi", "gentle-ai", "models.json")),
      global: readJsonFile(savedPath) ?? {},
    });
    const mapping = readJsonFile(join(ROOT, "references", "agent-routing.json"))?.agents ?? {};
    const pins = {};
    for (const [agent, role] of Object.entries(mapping)) {
      const entry = saved?.[agent];
      const model = typeof entry === "string" ? entry : entry?.model;
      if (model) pins[role] = model;
    }
    return pins;
  } catch { return {}; }
}

async function deriveContextWindows(deps) {
  if (deps.contextWindows) return deps.contextWindows;
  const getSnapshot = deps.getSnapshot ?? getInventorySnapshot;
  try {
    const { inventory } = await getSnapshot({ refresh: false });
    const out = {};
    for (const [route, meta] of Object.entries(inventory?.modelsMetadata ?? {})) {
      const bounds = parseCountBounds(meta?.context);
      if (bounds) out[route] = bounds.upper;
    }
    return out;
  } catch { return {}; }
}

function formatFitExplain(result) {
  const lines = [];
  lines.push(`fit explain: intent=${result.intent}${result.role ? ` role=${result.role}` : ""}`);
  lines.push("");
  lines.push("Selected");
  if (result.selected) {
    const s = result.selected;
    lines.push(`  ${s.route}  role=${s.role} effort=${s.effort}${s.pinned ? " pinned=true" : ""}${result.selectedByPin ? " selected-by-pin" : ""}`);
    lines.push(`  billingDomain=${s.billingDomain} plan=${s.plan} price=${s.price}`);
    lines.push(`  eligibility: effort=${s.eligibility.effort} context=${s.eligibility.context} output=${s.eligibility.output} (floor=${s.eligibility.floor})`);
  } else {
    lines.push(`  none — unavailable: no eligible row for intent ${result.intent} (no safe candidate; every candidate fails or has unknown evidence on at least one gate)`);
  }
  lines.push("");
  lines.push("Why");
  lines.push(`  ${result.selected ? result.selected.explanation : `no row passes every gate of intent ${result.intent} in matrix order; see Gates and Rejected alternatives`}`);
  if (result.selected) lines.push(`  intent: ${result.description}`);
  lines.push("");
  lines.push("Gates");
  const shown = result.selected ? [result.selected] : result.candidates;
  if (!shown.length) lines.push("  (no matrix rows for this selection)");
  for (const c of shown) {
    lines.push(`  ${c.role} ${c.route}:`);
    for (const g of c.gates) lines.push(`    ${g.gate}=${g.status} — ${g.evidence}`);
  }
  lines.push("");
  lines.push("Rejected alternatives");
  if (!result.rejected.length) lines.push("  none");
  for (const c of result.rejected) lines.push(`  ${c.role} ${c.route} — ${c.primaryReason ?? "not selected"}`);
  lines.push("");
  lines.push("Fallback");
  lines.push(`  ${typeof result.fallback === "string" ? result.fallback : `${result.fallback.route} role=${result.fallback.role} effort=${result.fallback.effort}`}`);
  lines.push("");
  lines.push("Pin notice");
  lines.push(`  ${result.pinNotice ?? "none — no explicit pin applies to this selection"}`);
  return `${lines.join("\n")}\n`;
}

async function composeFitExplain({ args, json, deps, writeOut, writeErr }) {
  const intent = flagValue(args, "--intent");
  const role = flagValue(args, "--role") ?? null;
  if (!intent || !INTENTS[intent]) {
    writeErr(`model-fit fit explain: unknown intent${intent ? `: ${intent}` : ""} (expected one of: ${Object.keys(INTENTS).join(", ")})\n`);
    return 2;
  }
  const execImpl = deps.execImpl ?? defaultExecFileSync;
  let stdout;
  try {
    const spawned = execImpl(process.execPath, [join(SCRIPTS_DIR, "matrix.mjs"), "--json", ...(role ? ["--role", role] : [])], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
    stdout = typeof spawned === "string" ? spawned : spawned?.stdout ?? spawned?.output?.[1];
  } catch (error) {
    stdout = error?.stdout?.toString?.() ?? error?.stdout;
    if (!stdout) {
      writeErr(`model-fit fit explain: matrix delegate failed (${String(error?.message ?? error).split("\n", 1)[0]})\n`);
      return typeof error?.status === "number" ? error.status : 1;
    }
  }
  let doc;
  try { doc = JSON.parse(String(stdout)); } catch {
    writeErr("model-fit fit explain: matrix delegate output is not JSON\n");
    return 1;
  }
  const rows = Array.isArray(doc.rows) ? doc.rows : [];
  const plans = { ...Object.fromEntries(rows.filter((r) => r.domain && r.plan && String(r.plan).toUpperCase() !== "UNKNOWN").map((r) => [r.domain, r.plan])), ...(deps.plans ?? {}) };
  const now = deps.now ?? Date.now();
  const provenanceFreshness = deps.provenanceFreshness ?? assessFreshness({ class: "quota", generatedAt: doc.capturedAt ?? null, now });
  const contextWindows = await deriveContextWindows(deps);
  // #19 C3: consult quota-remaining adapter evidence when supplied via deps
  // (tests) or resolved here exactly as fit select does; absent env emits
  // nothing and explainFit keeps its legacy provenance verdict.
  let quotaEvidenceByDomain = deps.quotaEvidenceByDomain ?? undefined;
  let quotaByBillingPool = deps.quotaByBillingPool ?? undefined;
  let quotaSnapshotStaleExplain = false;
  let quotaPersistOutcomeExplain = null;
  if (quotaEvidenceByDomain === undefined) {
    try {
      const remaining = await resolveSharedQuota(deps, { refresh: false });
      const ev = remaining?.evidence ?? {};
      if (Object.keys(ev).length) quotaEvidenceByDomain = ev;
      quotaByBillingPool ??= remaining?.byBillingPool ?? undefined;
      quotaSnapshotStaleExplain = remaining?.stale === true;
      // #234: surface the commit outcome additively; quotaFreshThisOperation
      // still derives from stale only (not downgraded on persist failure).
      quotaPersistOutcomeExplain = { persisted: remaining?.persisted ?? null, persistError: remaining?.persistError ?? null, supersededBy: remaining?.supersededBy ?? null };
    } catch { quotaEvidenceByDomain = undefined; }
  }
  const result = explainFit({
    rows,
    role,
    intent,
    pins: deriveFitPins(deps),
    provenance: provenanceFreshness,
    plans,
    benchmarks: deps.benchmarks,
    contextWindows,
    ...(quotaEvidenceByDomain !== undefined ? { quotaEvidenceByDomain, quotaFreshThisOperation: deps.quotaFreshThisOperation ?? !quotaSnapshotStaleExplain } : {}),
    ...(quotaByBillingPool !== undefined ? { quotaByBillingPool } : {}),
    now,
  });
  if (json) writeOut(`${JSON.stringify({ ...result, evidence: doc.evidence ?? null, capturedAt: doc.capturedAt ?? null, speedCapturedAt: doc.speedCapturedAt ?? null, persisted: quotaPersistOutcomeExplain?.persisted ?? null, persistError: quotaPersistOutcomeExplain?.persistError ?? null, supersededBy: quotaPersistOutcomeExplain?.supersededBy ?? null }, null, 2)}\n`);
  else writeOut(formatFitExplain(result));
  // The explain succeeded even when no row is eligible: exit 0, text says unavailable.
  return 0;
}

// MF-13 quota evidence mapping: ONLY fields quota.mjs literally emits may
// cross into quotaEvidenceByDomain. Today's quota --json schema emits, per
// domain, {kind, plan, accounts, chokepoint, localState, billingBoundary,
// source} and per role allowance {kind, monthlyUsd, window5hUsd, weekUsd,
// publishedTokens, price, ...} -- no `remaining`, no `exhausted`, no
// costEquivUsd anywhere (MF-12). So the mapped result on live data is {}
// and the selector's quota gate stays unknown: no number is invented.
// `remaining`/`exhausted`/`costEquivUsd` are copied only when a future
// quota schema literally emits them; capturedAt passes through untouched
// (the allowances file's old date stays visible, never refreshed here).
function mapQuotaEvidence(doc, deps) {
  if (deps.quotaEvidenceByDomain) return deps.quotaEvidenceByDomain;
  const out = {};
  const pick = (target, source) => {
    if (!source || typeof source !== "object") return;
    if (typeof source.remaining === "number" && Number.isFinite(source.remaining)) target.remaining = source.remaining;
    if (typeof source.exhausted === "boolean") target.exhausted = source.exhausted;
    if (source.costEquivUsd !== undefined) target.costEquivUsd = source.costEquivUsd;
  };
  for (const [domain, entry] of Object.entries(doc?.domains ?? {})) {
    const mapped = { source: "quota-command-same-operation", capturedAt: entry?.capturedAt ?? doc?.capturedAt ?? null };
    pick(mapped, entry);
    if ("remaining" in mapped || "exhausted" in mapped) out[domain] = mapped;
  }
  for (const r of doc?.roles ?? []) {
    if (!r?.domain) continue;
    const mapped = out[r.domain] ?? { source: "quota-command-same-operation", capturedAt: doc?.capturedAt ?? null };
    pick(mapped, r.allowance);
    pick(mapped, r);
    if ("remaining" in mapped || "exhausted" in mapped) out[r.domain] = mapped;
  }
  return out;
}

async function deriveSelectContext(deps) {
  // Inventory-snapshot provenance (cache-policy live-availability verdict)
  // for gate 2, plus the ctx maps the MF-10 handler derives from the same
  // snapshot. Explicit deps seams win (tests pin provenance/contextWindows).
  let provenance = deps.provenance ?? deps.provenanceFreshness ?? undefined;
  let contextWindows = deps.contextWindows;
  let capabilitiesByRoute = deps.capabilitiesByRoute;
  if (provenance !== undefined && contextWindows !== undefined && capabilitiesByRoute !== undefined) {
    return { provenance, contextWindows, capabilitiesByRoute };
  }
  try {
    const getSnapshot = deps.getSnapshot ?? getInventorySnapshot;
    const snap = await getSnapshot({ refresh: false });
    provenance ??= snap?.provenance ?? null;
    if (contextWindows === undefined) {
      contextWindows = {};
      for (const [route, meta] of Object.entries(snap?.inventory?.modelsMetadata ?? {})) {
        const bounds = parseCountBounds(meta?.context);
        if (bounds) contextWindows[route] = bounds.upper;
      }
    }
    if (capabilitiesByRoute === undefined) {
      capabilitiesByRoute = {};
      for (const [route, meta] of Object.entries(snap?.inventory?.modelsMetadata ?? {})) {
        if (meta?.thinking != null || meta?.images != null) capabilitiesByRoute[route] = { thinking: meta?.thinking, images: meta?.images };
      }
    }
  } catch {
    provenance ??= null;
    contextWindows ??= {};
    capabilitiesByRoute ??= {};
  }
  return { provenance: provenance ?? null, contextWindows: contextWindows ?? {}, capabilitiesByRoute: capabilitiesByRoute ?? {} };
}

function spawnDelegateJson(deps, script, args) {
  const execImpl = deps.execImpl ?? defaultExecFileSync;
  let stdout;
  try {
    const spawned = execImpl(process.execPath, [join(SCRIPTS_DIR, script), ...args], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
    stdout = typeof spawned === "string" ? spawned : spawned?.stdout ?? spawned?.output?.[1];
  } catch (error) {
    // A delegate that exited unsuccessfully is a failure even if it wrote
    // partial stdout: never parse-and-succeed on a failed spawn.
    return { code: typeof error?.status === "number" ? error.status : 1, error };
  }
  try { return { doc: JSON.parse(String(stdout)) }; } catch { return { code: 1, error: new Error("delegate output is not JSON") }; }
}

function formatFitSelect(result) {
  const lines = [];
  lines.push(`fit select: status=${result.status}${result.role ? ` role=${result.role}` : ""}${result.intent ? ` intent=${result.intent}` : ""} billing=${result.requirements?.billing ?? "any"}`);
  lines.push("");
  lines.push("Selected");
  if (result.selected) {
    lines.push(`  ${result.selected.route}  role=${result.selected.role} effort=${result.selected.effort ?? "unknown"}${result.selectedByPin ? " selected-by-pin" : ""}`);
  } else {
    lines.push(`  none — status=${result.status}: ${result.status === "unknown" ? "evidence is unknown on at least one gate, so nothing is auto-selected" : "every candidate fails at least one gate"}`);
  }
  lines.push("");
  lines.push("Why");
  lines.push(`  status=${result.status} priority=[${result.priority.join(", ")}]; eligible=${result.eligible.length} rejected=${result.rejected.length}`);
  if (result.pinRejected) lines.push(`  pin rejected: ${result.pinRejected.reason}`);
  lines.push("");
  lines.push("Gates");
  const shown = result.selected ? result.candidates.filter((c) => String(c.route) === String(result.selected.route)) : result.candidates;
  if (!shown.length) lines.push("  (no matrix rows for this selection)");
  for (const c of shown) {
    lines.push(`  ${c.role} ${c.route}:`);
    for (const g of c.gates) lines.push(`    ${g.gate}=${g.status} — ${g.evidence}`);
  }
  lines.push("");
  lines.push("Rejected alternatives");
  if (!result.rejected.length) lines.push("  none");
  for (const c of result.rejected) lines.push(`  ${c.role} ${c.route} — ${c.primaryReason ?? "not selected"}`);
  lines.push("");
  lines.push("Fallback");
  lines.push(`  ${typeof result.fallback === "string" ? result.fallback : `${result.fallback.route} role=${result.fallback.role} effort=${result.fallback.effort}`}`);
  lines.push("");
  lines.push("Pin notice");
  lines.push(`  ${result.pinNotice ?? "none — no explicit pin applies to this selection"}`);
  lines.push("");
  lines.push("Explanation");
  const e = result.explanation;
  lines.push(`  effort=${e.effort} billingDomain=${e.billingDomain}`);
  lines.push(`  contextEligibility: ${e.contextEligibility}`);
  lines.push(`  outputEligibility: ${e.outputEligibility}`);
  lines.push(`  availabilityEvidence: ${e.availabilityEvidence}`);
  lines.push(`  quotaEvidence: ${typeof e.quotaEvidence === "string" ? e.quotaEvidence : JSON.stringify(e.quotaEvidence)}`);
  lines.push(`  performanceEvidence: ${typeof e.performanceEvidence === "string" ? e.performanceEvidence : JSON.stringify(e.performanceEvidence)}`);
  if (result.quotaMove) {
    lines.push("");
    lines.push("Quota move");
    const showMove = (m) => {
      lines.push(`  action=${m.action} role=${m.role ?? "unknown"} family=${m.family ?? "unknown"} from=${m.from ?? "none"} to=${m.to ?? "none"}`);
      if (m.reason) lines.push(`  reason: ${m.reason}`);
      if (m.record) lines.push(`  decision record: ${m.record}`);
      if (m.backup) lines.push(`  backup: ${m.backup}`);
    };
    if (Array.isArray(result.quotaMoves) && result.quotaMoves.length) result.quotaMoves.forEach(showMove); else showMove(result.quotaMove);
  }
  return `${lines.join("\n")}\n`;
}

// #19 C8 runtime-health feed: health-probe.mjs writes a per-family verdict
// artifact (--out, default state-paths health snapshot location; shape
// {schemaVersion, generatedAt, families:{<family>:{verdict: alive|dead|
// unknown}}}) and its stdout --json snapshot keeps the older
// {families:{domain:{state}}, routes:[{route,id,state}]} shape. This handler
// never runs a probe. It consumes a caller-supplied snapshot object
// (deps.healthProbeSnapshot) or a snapshot file via
// deps.healthProbeSnapshotPath / env PI_MODEL_FIT_HEALTH_SNAPSHOT, and
// passes normalized per-domain/per-route verdicts to selector gate 8 via
// ctx. Freshness (#19 C8, cache-policy live-availability class): a snapshot
// carrying generatedAt is consumed only within LIVE_AVAILABILITY_TTL_MS
// (assessFreshness); stale/future/absent-timestamp-from-file snapshots
// yield no ctx evidence, so gate 8 stays unknown. A snapshot object
// injected via deps without generatedAt is the hermetic ctx seam and is
// consumed as-is. Absent/malformed snapshot => gate stays unknown.
function runtimeHealthFromSnapshot(snapshot) {
  const byDomain = {}; const byRoute = {};
  if (!snapshot || typeof snapshot !== "object") return { runtimeHealthByDomain: byDomain, runtimeHealthByRoute: byRoute };
  for (const [family, v] of Object.entries(snapshot.families && typeof snapshot.families === "object" ? snapshot.families : {})) {
    const state = v?.verdict ?? v?.state ?? v?.status ?? v;
    if (state == null) continue;
    // Accuracy bound (#19 C8): a family-wide ALIVE verdict must not pass a
    // different, unprobed route in that family -- alive evidence applies
    // only per-route (routes loop below). A family DEAD verdict fails the
    // whole family closed (probed primaries dead is strong evidence).
    if (/dead|fail|error|unhealthy|exhausted/i.test(String(state)) || String(state).trim().toLowerCase() === "unknown") byDomain[family] = String(state);
  }
  for (const r of Array.isArray(snapshot.routes) ? snapshot.routes : []) {
    const state = r?.verdict ?? r?.state ?? r?.status;
    if (state == null) continue;
    if (r.route) byRoute[r.route] = String(state);
    if (r.id && r.id !== r.route) byRoute[r.id] = String(state);
  }
  return { runtimeHealthByDomain: byDomain, runtimeHealthByRoute: byRoute };
}
function deriveRuntimeHealth(deps) {
  if (deps.runtimeHealthByDomain !== undefined || deps.runtimeHealthByRoute !== undefined) {
    return { runtimeHealthByDomain: deps.runtimeHealthByDomain, runtimeHealthByRoute: deps.runtimeHealthByRoute };
  }
  let snapshot = deps.healthProbeSnapshot ?? null;
  let fromFile = false;
  if (!snapshot) {
    const env = deps.env ?? process.env;
    const path = deps.healthProbeSnapshotPath ?? env?.PI_MODEL_FIT_HEALTH_SNAPSHOT ?? null;
    if (path) { snapshot = readJsonFile(path); fromFile = true; }
  }
  if (!snapshot) return { runtimeHealthByDomain: undefined, runtimeHealthByRoute: undefined };
  // File snapshots must carry a fresh generatedAt (artifact writer always
  // stamps it); deps-injected objects without one keep the hermetic seam.
  if (snapshot.generatedAt != null || fromFile) {
    const verdict = assessFreshness({ generatedAt: snapshot.generatedAt ?? null, now: typeof deps.now === "number" ? deps.now : Date.now(), class: "live-availability" });
    if (!verdict.reusableForRouting) return { runtimeHealthByDomain: undefined, runtimeHealthByRoute: undefined };
  }
  return runtimeHealthFromSnapshot(snapshot);
}

// --- Quota-exhaustion move (#19): composing handler only; selector stays
// pure. A move fires ONLY under --apply, when the verdict selected a
// different eligible route because the per-family primary (pin if present,
// else first matrix row for the role) fails quota-policy with an explicit
// quota-exhausted verdict on FRESH evidence (selector's own quotaFresh
// rule). With --role at most that role is evaluated; without --role every
// family's current primary is evaluated (#19 C10) and only explicitly
// exhausted primaries move (same guards/cooldown/log). Persistence goes
// through agent-routing's exported computeDesiredAssignments into gentle-pi
// models.json with the same dated-backup and pin/active-profile guards its
// --apply main enforces.
// Every applied/blocked outcome appends one dated JSONL
// decision record under the user reports dir (state-paths, never the
// repo). Hysteresis: every role on an exhausted family moves its own
// agents, but a family is never returned in the same operation as a move
// away from it (families written this operation are tracked); the record
// carries movesThisOperation and lastMoveAt read back from prior records.
// Executed recovery (#19 C11): fresh restored evidence executes
// the return move write-back (action=return) through the same owner ONLY
// when decision records exist, the last switch for the family is strictly
// older than this operation, and fewer than 3 move/return alternations are
// recorded for the family — the >=3-alternation hysteresis trigger named
// in selector.mjs. Absent/thin history, same-operation, or >=3 alternations
// blocks the return with no write.
function quotaDecisionsPath(deps) {
  return deps.quotaDecisionRecordsPath ?? join(resolveReportsDir({ env: deps.env ?? process.env, packageRoot: ROOT }), "quota-move-decisions.jsonl");
}
function readDecisionRecords(path) {
  try {
    return readFileSync(path, "utf8").split("\n").filter(Boolean).map((line) => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}
function pinRouteOf(pin) {
  if (pin == null) return null;
  return typeof pin === "string" ? pin : pin.route ?? pin.model ?? null;
}
function quotaEntrySummary(entry) {
  if (!entry || typeof entry !== "object") return null;
  return { remaining: entry.remaining ?? null, exhausted: entry.exhausted ?? null, source: entry.source ?? null, provider: entry.provider ?? null, authIndex: entry.authIndex ?? null, acquiredAt: entry.acquiredAt ?? entry.capturedAt ?? null };
}
function planQuotaMove({ result, role, pins, evidence, freshThisOperation, records, nowMs = undefined, movedFamiliesThisOperation = [] }) {
  const mine = result.candidates.filter((c) => !role || c.role === role || c.role === `alias:${role}`);
  const primaryRoute = pinRouteOf(pins?.[role]) ?? mine[0]?.route ?? null;
  const from = primaryRoute ? mine.find((c) => String(c.route) === String(primaryRoute)) ?? mine[0] : mine[0];
  if (!from) return { action: "none", reason: "no candidate for role" };
  const family = from.domain;
  const entry = evidence?.[family] ?? null;
  const fresh = quotaFresh(entry, freshThisOperation);
  const quotaGate = from.gates.find((g) => g.gate === "quota-policy");
  const lastMoveAt = records.filter((r) => r.action === "move" && r.role === role && r.family === family).map((r) => r.recordedAt).filter(Boolean).sort().at(-1) ?? null;
  const switches = records.filter((r) => (r.action === "move" || r.action === "return") && r.role === role && r.family === family).map((r) => r.recordedAt).filter(Boolean).sort();
  const lastSwitchAt = switches.at(-1) ?? null;
  const now = nowMs ?? Date.now();
  const base = { role, family, from: from.route, lastMoveAt, lastSwitchAt, alternations: switches.length, movesThisOperation: 0 };
  const familyWritten = movedFamiliesThisOperation.includes(family);
  // Record-based recovery (#19 C11): after a move, saved models.json names
  // the replacement and pins derive from it, so the current primary is the
  // move target. The authoritative restored route is the last move
  // record's `from` for this role; recover that route when its family
  // evidence is fresh-positive again, under the same hysteresis guards.
  const roleSwitches = records.filter((r) => (r.action === "move" || r.action === "return") && r.role === role && r.recordedAt).sort((a, b) => String(a.recordedAt).localeCompare(String(b.recordedAt)));
  const lastSwitchRec = roleSwitches.at(-1) ?? null;
  if (lastSwitchRec?.action === "move" && lastSwitchRec.from) {
    const target = mine.find((c) => String(c.route) === String(lastSwitchRec.from));
    if (target) {
      const targetFamily = target.domain;
      const targetEntry = evidence?.[targetFamily] ?? null;
      const targetGate = target.gates.find((g) => g.gate === "quota-policy");
      const targetSwitches = roleSwitches.filter((r) => r.family === targetFamily);
      const targetBase = { role, family: targetFamily, from: lastSwitchRec.to ?? from.route, lastMoveAt: lastSwitchRec.recordedAt, lastSwitchAt: targetSwitches.at(-1)?.recordedAt ?? null, alternations: targetSwitches.length, movesThisOperation: 0 };
      if (quotaFresh(targetEntry, freshThisOperation) && typeof targetEntry?.remaining === "number" && targetEntry.remaining > 0 && targetGate?.status === "pass") {
        // Recovery must restore a route that answers on EVERY gate, not
        // only quota: a former primary failing health/listing/etc. stays moved.
        if (!target.gates.every((g) => g.status === "pass")) return { ...targetBase, action: "none", reason: "former primary does not pass all eligibility gates; no return" };
        if (movedFamiliesThisOperation.includes(targetFamily)) return { ...targetBase, action: "none", reason: "family already moved this operation; no return in the same operation as a move away" };
        const lastMs = Date.parse(targetBase.lastSwitchAt ?? "");
        if (!Number.isFinite(lastMs) || lastMs >= now) return { ...targetBase, action: "none", reason: "last recorded switch is not older than this operation; no return" };
        if (targetSwitches.length >= 3) return { ...targetBase, action: "none", reason: ">=3 move/return alternations in decision history; hysteresis blocks return" };
        return { ...targetBase, action: "return", to: target.route, quotaGate: targetGate, entry: targetEntry, reason: "fresh evidence shows the moved primary restored; return executed through the same apply owner" };
      }
    }
  }
  if (quotaGate?.status === "fail" && /quota-exhausted/.test(quotaGate.evidence)) {
    if (!fresh) return { ...base, action: "none", reason: "primary quota-exhausted evidence is not fresh this operation; no move" };
    // No per-family write ban for moves: every role on an exhausted family
    // must move its own agents (C10). The same-operation ban applies only
    // to returns (never return in the operation of a move away, C11).
    if (result.status !== "selected" || !result.selected) return { ...base, action: "none", reason: `primary is quota-exhausted but no eligible replacement was selected (status=${result.status})` };
    if (String(result.selected.route) === String(from.route)) return { ...base, action: "none", reason: "selected route is the exhausted primary (pin override); no move without a selected replacement" };
    return { ...base, action: "move", to: result.selected.route, quotaGate, entry };
  }
  if (fresh && typeof entry?.remaining === "number" && entry.remaining > 0 && quotaGate?.status === "pass") {
    // Executed recovery (#19 C11) hysteresis: a prior move record must exist,
    // the last switch must be strictly older than this operation, and fewer
    // than 3 recorded alternations may exist for this family (selector.mjs
    // >=3-alternation trigger). Never return in the operation of a move away.
    if (familyWritten) return { ...base, action: "none", reason: "family already moved this operation; no return in the same operation as a move away" };
    if (!from.gates.every((g) => g.status === "pass")) return { ...base, action: "none", reason: "primary does not pass all eligibility gates; no return" };
    if (lastMoveAt === null) return { ...base, action: "none", reason: "no prior move record for this family; no return without decision-record history" };
    const lastSwitchMs = Date.parse(lastSwitchAt ?? "");
    if (!Number.isFinite(lastSwitchMs) || lastSwitchMs >= now) return { ...base, action: "none", reason: "last recorded switch is not older than this operation; no return" };
    if (switches.length >= 3) return { ...base, action: "none", reason: ">=3 move/return alternations in decision history; hysteresis blocks return" };
    if (switches.at(-1) && records.filter((r) => (r.action === "move" || r.action === "return") && r.role === role && r.family === family).sort((a, b) => String(a.recordedAt).localeCompare(String(b.recordedAt))).at(-1)?.action === "return") return { ...base, action: "none", reason: "primary already returned by the last recorded switch; no return" };
    return { ...base, action: "return", to: from.route, quotaGate, entry, reason: "fresh evidence shows the primary restored; return executed through the same apply owner" };
  }
  return { ...base, action: "none", reason: "primary is not quota-exhausted on fresh evidence" };
}
function persistQuotaMove({ result, role, pins, evidence, freshThisOperation, deps, nowMs, movedFamiliesThisOperation = [] }) {
  const now = nowMs ?? deps.now ?? Date.now();
  const recordedAt = new Date(now).toISOString();
  const path = quotaDecisionsPath(deps);
  const records = readDecisionRecords(path);
  const plan = planQuotaMove({ result, role, pins, evidence, freshThisOperation, records, nowMs: now, movedFamiliesThisOperation });
  if (plan.action === "none") return { action: "none", role: plan.role ?? role, family: plan.family ?? null, from: plan.from ?? null, to: null, reason: plan.reason };
  const fromCandidate = result.candidates.find((c) => String(c.route) === String(plan.from));
  const selectedCandidate = result.candidates.find((c) => result.selected && String(c.route) === String(result.selected.route));
  const record = {
    recordedAt,
    date: recordedAt.slice(0, 10),
    action: plan.action,
    role,
    family: plan.family,
    domain: plan.family,
    from: plan.from,
    to: plan.to ?? null,
    applyGate: "--apply",
    writer: "agent-routing computeDesiredAssignments -> gentle-pi models.json",
    backup: null,
    why: {
      detector: plan.quotaGate ? `quota-policy ${plan.quotaGate.status}: ${plan.quotaGate.evidence}` : null,
      quotaEvidence: quotaEntrySummary(plan.entry),
      reason: plan.reason ?? null,
    },
    gateResults: (selectedCandidate?.gates ?? fromCandidate?.gates ?? []).map((g) => ({ gate: g.gate, status: g.status })),
    cooldown: { movesThisOperation: plan.action === "move" || plan.action === "return" ? 1 : 0, maxMovesPerFamilyPerOperation: 1, lastMoveAt: plan.lastMoveAt, lastSwitchAt: plan.lastSwitchAt ?? null, alternations: plan.alternations ?? 0 },
  };
  const writeRecord = () => { mkdirSync(dirname(path), { recursive: true }); appendFileSync(path, `${JSON.stringify(record)}\n`); };
  const configHome = deps.configHome ?? process.env.GENTLE_PI_CONFIG_HOME ?? join(homedir(), ".pi", "gentle-ai");
  const cwd = deps.cwd ?? process.cwd();
  const store = readProfilesStore(configHome);
  const routing = resolveProfileRouting(readProfilePins(cwd), store);
  const savedPath = join(configHome, "models.json");
  const savedFile = readJsonFile(savedPath);
  const modelsMalformed = existsSync(savedPath) && savedFile === null;
  const blocked = modelsMalformed
    ? `${savedPath} is not valid JSON; fix or remove it, then retry`
    : routing.winner
    ? `gentle-pi routes through pick ${routing.winner.source} "${routing.winner.profile}"; models.json is inert here`
    : store.active
      ? `gentle-pi has the active profile "${store.active}"; models.json is inert here`
      : savedFile !== null && (typeof savedFile !== "object" || Array.isArray(savedFile))
        ? `${savedPath} is not a JSON object; fix or remove it, then retry`
        : null;
  const mapping = readJsonFile(join(ROOT, "references", "agent-routing.json"))?.agents ?? {};
  const agents = Object.entries(mapping).filter(([, r]) => r === role).map(([agent]) => agent);
  const parsed = parseRoute(String(plan.to));
  const targetCandidate = result.candidates.find((c) => String(c.route) === String(plan.to));
  const fallbackEffort = plan.action === "return" ? (targetCandidate?.row?.effort ?? fromCandidate?.row?.effort ?? result.selected?.effort) : result.selected?.effort;
  const effort = parsed.thinking ?? (fallbackEffort && fallbackEffort !== "unknown" ? fallbackEffort : null);
  if (!blocked && !agents.length) record.why.reason = `no gentle-pi agent maps to role ${role} in references/agent-routing.json; ${plan.action === "return" ? "return" : "move"} not persisted`;
  if (blocked || !agents.length) {
    record.action = "blocked";
    record.cooldown.movesThisOperation = 0;
    record.why.reason = blocked ?? record.why.reason;
    record.writer = null;
    writeRecord();
    return { ...record, record: path, reason: record.why.reason };
  }
  const { next } = computeDesiredAssignments(agents.map((agent) => ({ agent, projected: { model: parsed.model, thinking: effort } })), savedFile ?? {});
  mkdirSync(configHome, { recursive: true });
  if (existsSync(savedPath)) {
    record.backup = `${savedPath}.bak-agent-routing-${recordedAt.replace(/[:.]/g, "")}`;
    writeFileSync(record.backup, `${JSON.stringify(savedFile, null, 2)}\n`);
  }
  // Transaction: atomic publish (temp + rename, never a partial file),
  // then the decision record append. If the append fails, the routing
  // change is rolled back from the dated backup (or removed when there
  // was no prior file) and the outcome reports blocked: no recorded move
  // that did not occur, and no unrecorded move left in place.
  const tempPath = `${savedPath}.tmp-${process.pid}`;
  try {
    writeFileSync(tempPath, `${JSON.stringify(next, null, 2)}\n`);
    renameSync(tempPath, savedPath);
  } catch (error) {
    try { unlinkSync(tempPath); } catch { /* temp may not exist */ }
    throw error;
  }
  try {
    writeRecord();
  } catch (error) {
    let rolledBack = false;
    try {
      if (record.backup && existsSync(record.backup)) {
        const rollbackTemp = `${savedPath}.tmp-${process.pid}`;
        writeFileSync(rollbackTemp, readFileSync(record.backup));
        renameSync(rollbackTemp, savedPath);
      } else if (!record.backup) {
        unlinkSync(savedPath);
      }
      rolledBack = true;
    } catch { rolledBack = false; }
    return { ...record, action: "blocked", record: null, reason: `decision record append failed (${String(error?.message ?? error).split("\n", 1)[0]}); routing change ${rolledBack ? "rolled back" : "rollback FAILED - restore from " + (record.backup ?? "scratch")}` };
  }
  return { ...record, record: path };
}

async function composeFitSelect({ args, json, apply, deps, writeOut, writeErr }) {
  const intent = flagValue(args, "--intent") ?? undefined;
  const role = flagValue(args, "--role") ?? null;
  const billingRaw = flagValue(args, "--billing");
  const billing = billingRaw ?? "any";
  const minContextRaw = flagValue(args, "--min-context");
  const minOutputRaw = flagValue(args, "--min-output");
  const usage = (msg) => { writeErr(`model-fit fit select: ${msg}\n`); return 2; };
  if (intent !== undefined && !INTENTS[intent]) return usage(`unknown intent: ${intent} (expected one of: ${Object.keys(INTENTS).join(", ")})`);
  if (!BILLING_TYPES.includes(billing)) return usage(`unknown billing: ${billing} (expected one of: ${BILLING_TYPES.join(", ")})`);
  const parseFloor = (raw, flag) => {
    if (raw === undefined) return { value: undefined };
    const n = Number(raw);
    return Number.isInteger(n) && n > 0 ? { value: n } : { error: `${flag} expects a positive integer token count, got: ${raw}` };
  };
  const minContext = parseFloor(minContextRaw, "--min-context");
  if (minContext.error) return usage(minContext.error);
  const minOutput = parseFloor(minOutputRaw, "--min-output");
  if (minOutput.error) return usage(minOutput.error);

  const matrix = spawnDelegateJson(deps, "matrix.mjs", ["--json", ...(role ? ["--role", role] : [])]);
  if (!matrix.doc) {
    writeErr(`model-fit fit select: matrix delegate failed (${String(matrix.error?.message ?? matrix.error).split("\n", 1)[0]})\n`);
    return typeof matrix.code === "number" ? matrix.code : 1;
  }
  const quota = spawnDelegateJson(deps, "quota.mjs", ["--json"]);
  if (!quota.doc) {
    writeErr(`model-fit fit select: quota delegate failed (${String(quota.error?.message ?? quota.error).split("\n", 1)[0]})\n`);
    return typeof quota.code === "number" ? quota.code : 1;
  }
  const rows = Array.isArray(matrix.doc.rows) ? matrix.doc.rows : [];
  const plans = { ...Object.fromEntries(rows.filter((r) => r.domain && r.plan && String(r.plan).toUpperCase() !== "UNKNOWN").map((r) => [r.domain, r.plan])), ...(deps.plans ?? {}) };
  const { provenance, contextWindows, capabilitiesByRoute } = await deriveSelectContext(deps);
  const pins = deriveFitPins(deps);
  // Remaining-quota adapters (#19): Keeper quota observation primary,
  // OpenCode Go /v1/usage for opencode-go. Absent env on either leg emits
  // no evidence, so the selector gate stays unknown; a present leg wins
  // over the quota.mjs-literal mapping for its domain. deps seams keep
  // tests hermetic (injected evidence or fetchImpl, never live network).
  const mappedQuota = mapQuotaEvidence(quota.doc, deps);
  let quotaEvidenceByDomain = mappedQuota;
  let quotaRemainingSources = null;
  let quotaByBillingPool = undefined;
  let quotaSnapshotStale = false;
  let quotaPersistOutcome = null;
  if (!deps.quotaEvidenceByDomain) {
    try {
      const remaining = await resolveSharedQuota(deps);
      quotaEvidenceByDomain = { ...mappedQuota, ...(remaining?.evidence ?? {}) };
      quotaRemainingSources = remaining?.sources ?? null;
      quotaByBillingPool = remaining?.byBillingPool ?? undefined;
      quotaSnapshotStale = remaining?.stale === true; // cold snapshot contributes no evidence; mappedQuota (spawned this operation) keeps its own freshness
      // #234: surface the commit outcome additively; quotaFreshThisOperation
      // below still derives from stale only (not downgraded on persist failure).
      quotaPersistOutcome = { persisted: remaining?.persisted ?? null, persistError: remaining?.persistError ?? null, supersededBy: remaining?.supersededBy ?? null };
    } catch { quotaEvidenceByDomain = mappedQuota; }
  }
  const { runtimeHealthByDomain, runtimeHealthByRoute } = deriveRuntimeHealth(deps);
  const selectFor = (forRole) => selectRoute({
    rows,
    role: forRole,
    intent,
    requirements: {
      billing,
      ...(minContext.value !== undefined ? { minContextTokens: minContext.value } : {}),
      ...(minOutput.value !== undefined ? { minOutputTokens: minOutput.value } : {}),
    },
    pins,
    plans,
    provenance,
    quotaEvidenceByDomain,
    // This handler spawned quota.mjs in this same operation, so any
    // emitted remaining field is same-operation fresh (capturedAt still
    // passes through untouched). Live quota emits no remaining field,
    // so the mapped evidence is {} and the gate stays unknown.
    quotaFreshThisOperation: deps.quotaFreshThisOperation ?? !quotaSnapshotStale,
    ...(deps.quotaReservations !== undefined ? { quotaReservations: deps.quotaReservations } : {}),
    contextWindows,
    capabilitiesByRoute,
    benchmarks: deps.benchmarks,
    ...(runtimeHealthByDomain !== undefined ? { runtimeHealthByDomain } : {}),
    ...(runtimeHealthByRoute !== undefined ? { runtimeHealthByRoute } : {}),
    ...(quotaByBillingPool !== undefined ? { quotaByBillingPool } : {}),
    now: deps.now,
  });
  let result;
  try {
    result = selectFor(role);
  } catch (error) {
    return usage(String(error?.message ?? error).split("\n", 1)[0]);
  }
  // --apply move (#19): with --role only that role is evaluated; without
  // --role every family's current primary is evaluated (C10), moving or
  // returning only explicitly exhausted/restored primaries through the same
  // persistQuotaMove owner (guards, cooldown, decision log). Without
  // Without --apply fit select performs no routing writes: the quota
  // adapter may acquire evidence and update the shared snapshot cache file
  // (quota-snapshot.json), which is evidence cache, not routing state.
  // Routing moves happen only in the --apply block below.
  let quotaMove = null;
  let quotaMoves = null;
  if (apply) {
    // Write gate is stricter than the selector gate (C12): a move/return
    // requires entry-level same-operation freshness markers from the
    // adapters; the handler-wide flag is honored only when explicitly
    // asserted via deps, never assumed from spawning quota.mjs.
    const freshThisOperation = deps.quotaFreshThisOperation ?? false;
    const nowMs = typeof deps.now === "number" ? deps.now : undefined;
    if (role) {
      quotaMove = persistQuotaMove({ result, role, pins, evidence: quotaEvidenceByDomain, freshThisOperation, deps, nowMs });
    } else {
      quotaMoves = [];
      const movedFamiliesThisOperation = [];
      const roles = [...new Set(rows.map((r) => String(r.role ?? "").replace(/^alias:/, "")).filter(Boolean))];
      for (const r of roles) {
        let perRole;
        try { perRole = selectFor(r); } catch { continue; }
        const outcome = persistQuotaMove({ result: perRole, role: r, pins, evidence: quotaEvidenceByDomain, freshThisOperation, deps, nowMs, movedFamiliesThisOperation });
        quotaMoves.push(outcome);
        if ((outcome.action === "move" || outcome.action === "return") && outcome.family) movedFamiliesThisOperation.push(outcome.family);
      }
      quotaMove = quotaMoves.find((m) => m.action === "move" || m.action === "return") ?? quotaMoves.find((m) => m.action === "blocked") ?? quotaMoves[0] ?? { action: "none", role: null, family: null, from: null, to: null, reason: "no matrix rows to evaluate" };
    }
    if (quotaMove) result = { ...result, quotaMove, ...(quotaMoves ? { quotaMoves } : {}) };
  }
  if (json) writeOut(`${JSON.stringify({ ...result, evidence: matrix.doc.evidence ?? null, capturedAt: matrix.doc.capturedAt ?? null, speedCapturedAt: matrix.doc.speedCapturedAt ?? null, quotaCapturedAt: quota.doc.capturedAt ?? null, quotaEvidenceByDomain, quotaRemainingSources, quotaByBillingPool: quotaByBillingPool ?? null, persisted: quotaPersistOutcome?.persisted ?? null, persistError: quotaPersistOutcome?.persistError ?? null, supersededBy: quotaPersistOutcome?.supersededBy ?? null }, null, 2)}\n`);
  else writeOut(formatFitSelect(result));
  // Selection completed (selected, pinned, unavailable and unknown are all
  // verdicts, not failures): exit 0. Exit 2 is usage errors only (above,
  // before any spawn); exit 1 is a delegate spawn/parse failure or a
  // blocked --apply move (no write persisted, decision recorded).
  if (quotaMoves?.some((m) => m.action === "blocked")) { const b = quotaMoves.find((m) => m.action === "blocked"); writeErr(`model-fit fit select: quota move blocked: ${b.reason ?? "see decision record"}\n`); return 1; }
  if (quotaMove?.action === "blocked") { writeErr(`model-fit fit select: quota move blocked: ${quotaMove.reason ?? "see decision record"}\n`); return 1; }
  return 0;
}

async function composeCompletions({ args, writeOut, writeErr }) {
  const shell = positionals(args)[0];
  if (!SHELLS.includes(shell)) { writeErr(`model-fit completions: expected one of ${SHELLS.join(", ")}\n`); return 2; }
  writeOut(completions(shell));
  return 0;
}

const COMPOSERS = {
  status: composeStatus,
  modelsInspect: composeModelsInspect,
  modelsCompare: composeModelsCompare,
  usageAudit: composeUsageAudit,
  fitExplain: composeFitExplain,
  fitSelect: composeFitSelect,
  cacheStatus: composeCacheStatus,
  reportLatest: composeReportLatest,
  sourcesCheck: composeSourcesCheck,
  completions: composeCompletions,
};

function delegateArgsFor(command, args, apply) {
  let out = args.filter((a) => a !== "--apply" && !a.startsWith("--apply="));
  if (command.applyCapable && apply) out = [...out, "--apply"];
  if (command.applyCapable && !apply && command.noApplyInject) {
    for (const flag of command.noApplyInject) if (!out.includes(flag)) out = [...out, flag];
  }
  if (command.inject && !(command.injectUnlessPresent ?? []).some((f) => out.includes(f))) {
    for (const flag of command.inject) if (!out.includes(flag)) out = [...out, flag];
  }
  return out;
}

export async function runCommand({ command, args = [], apply = false, json = false, deps = {} }) {
  const writeOut = deps.writeOut ?? ((text) => process.stdout.write(text));
  const writeErr = deps.writeErr ?? ((text) => process.stderr.write(text));
  if (apply && !command.applyCapable) {
    writeErr(`model-fit ${command.name}: --apply is only valid on apply commands (routes apply, context apply)\n`);
    return 2;
  }
  if (command.kind === "deferred") {
    const message = `model-fit ${command.name}: not yet implemented (deferred): ${command.deferredReason}`;
    if (json) writeOut(`${JSON.stringify({ ok: false, error: "not-implemented", command: command.name, message: command.deferredReason }, null, 2)}\n`);
    else writeErr(`${message}\n`);
    return 2;
  }
  if (command.kind === "delegate") {
    const delegateArgs = delegateArgsFor(command, args, apply);
    if (command.applyCapable && !apply) writeErr("model-fit: no writes were made (pass --apply to model-fit to allow writes)\n");
    const execImpl = deps.execImpl ?? defaultExecFileSync;
    try {
      const result = execImpl(process.execPath, [join(SCRIPTS_DIR, command.script), ...delegateArgs], { stdio: "inherit" });
      return typeof result?.status === "number" ? result.status : 0;
    } catch (error) {
      return typeof error?.status === "number" ? error.status : 1;
    }
  }
  if (command.applyCapable && !apply) writeErr("model-fit: no writes were made (pass --apply to model-fit to allow writes)\n");
  return COMPOSERS[command.handler]({ args, json, apply, deps, writeOut, writeErr });
}
