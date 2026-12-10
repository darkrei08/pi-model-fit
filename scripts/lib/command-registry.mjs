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
//   report latest     compose  newest dated report: user reports dir first (state-paths), legacy package reports/ fallback; never report.mjs (that generates and writes)
//   refresh           delegate preflight.mjs --refresh (cache file only; never weekly-refresh.mjs, which commits and pushes)
//   restore           deferred no in-repo restore engine exists (backups are host-level)
//   completions       compose  generated from this registry, the single source
//
// Aliases were evaluated and deliberately left empty: one canonical spelling
// per command keeps help, completions and docs mechanically identical.

import { existsSync, readFileSync } from "node:fs";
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
import { effectiveSavedRouting, readProfilePins, readProfilesStore, resolveProfileRouting } from "../agent-routing.mjs";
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
  { name: "report latest", aliases: [], description: "Newest dated report (user reports dir, legacy package reports/ fallback), read-only", readOnly: true, ...compose("reportLatest") },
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

export function formatHelp() {
  const lines = [
    "model-fit - evaluate models, routes, context budgets and workflow-role fit",
    "",
    "Usage: model-fit <command> [options]",
    "       model-fit --help | --version",
    "",
    "Commands:",
  ];
  for (const c of COMMANDS) {
    const suffix = c.kind === "deferred" ? " (deferred)" : c.applyCapable ? " (writes only with --apply)" : "";
    lines.push(`  ${c.name.padEnd(18)} ${c.description}${suffix}`);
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
const VALUE_FLAGS = new Set(["--width", "--days", "--cache", "--ha-config", "--pi-dir", "--timeout-ms", "--session", "--out", "--role", "--intent", "--layer", "--settings", "--threshold-policy", "--inventory", "--preflight", "--runs", "--only", "--deployed", "--root", "--backup-dir", "--url", "--token-env", "--input"]);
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

async function composeStatus({ args, json, deps, writeOut, writeErr }) {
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
  try { keeper = await fetchKeeper({ env: deps.env ?? process.env, ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}) }); } catch { keeper = null; }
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

async function composeReportLatest({ json, deps, writeOut, writeErr }) {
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
  const result = explainFit({
    rows,
    role,
    intent,
    pins: deriveFitPins(deps),
    provenance: provenanceFreshness,
    plans,
    benchmarks: deps.benchmarks,
    contextWindows,
    now,
  });
  if (json) writeOut(`${JSON.stringify({ ...result, evidence: doc.evidence ?? null, capturedAt: doc.capturedAt ?? null, speedCapturedAt: doc.speedCapturedAt ?? null }, null, 2)}\n`);
  else writeOut(formatFitExplain(result));
  // The explain succeeded even when no row is eligible: exit 0, text says unavailable.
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
