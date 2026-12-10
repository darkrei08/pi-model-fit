#!/usr/bin/env node
// gentle-pi (gentle-ai) never reads pi-ext-roles and resolves only `provider/model`,
// so a pi-ext-roles alias such as `developer-model` cannot be consumed directly: on
// this harness an alias without a provider silently degrades to "inherit the session
// model". gentle-pi keeps its own routing in `<configHome>/models.json`, which it
// re-applies on every session start into agent frontmatter and `subagents.json`
// (`applySavedModelConfig`), and which - unless a repository profile pin or an active
// profile wins - is what a reviewer or a launch reads first. This script projects the
// canonical pi-ext-roles alias behind each gentle-pi agent onto `models.json` and
// reports the drift, including the pinned/active-profile routing that outranks it.
// Read-only unless `--apply` is passed.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fitTable, terminalWidth } from "./lib/table.mjs";
import { buildRoutingPreview, formatRoutingPreview } from "./lib/config-preview.mjs";
import { isEntrypoint } from "./lib/entrypoint.mjs";

const EFFORT = /:(off|minimal|low|medium|high|xhigh|max)$/;
const ORCHESTRATOR_KEY = "orchestrator";

/** Split `provider/model:effort` into its route and effort parts. */
export function parseRoute(value) {
  const text = String(value ?? "").trim();
  const suffix = EFFORT.exec(text);
  return { model: suffix ? text.slice(0, -suffix[0].length) : text, thinking: suffix ? suffix[1] : null };
}

/** Follow a pi-ext-roles alias to its physical route; `null` when the name is unknown or stays unqualified. */
export function resolveAliasTarget(aliases, name) {
  if (!aliases || typeof aliases !== "object" || typeof name !== "string" || !name.trim()) return null;
  let ref = name;
  let thinking = null;
  for (let hops = 0; hops < 10 && Object.hasOwn(aliases, ref); hops++) {
    const target = parseRoute(aliases[ref]);
    thinking ??= target.thinking;
    ref = target.model;
  }
  return ref === name || !ref.includes("/") ? null : { model: ref, thinking };
}

/** Project a role's `model` value: an alias (an explicit `:effort` wins over the alias effort), or a physical route. */
export function resolveRoleRoute(aliases, value) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const { model, thinking } = parseRoute(text);
  const target = resolveAliasTarget(aliases, model);
  if (target) return { model: target.model, thinking: thinking ?? target.thinking };
  return model.includes("/") ? { model, thinking } : null;
}

/**
 * The route gentle-pi resolves. A saved entry (models.json, or a pinned/active
 * profile) that names the agent owns it completely: `readGlobalEffectiveModelConfig`
 * skips materialized routing for that agent, and `applySavedModelConfig` strips
 * `thinking:`/`effort` it no longer declares, so a saved entry without effort falls
 * back to `default_effort` rather than to a stale frontmatter or profile level.
 * Without a saved entry the materialized precedence applies: subagents.json model
 * profile, then agent frontmatter, then `default_model`.
 */
export function effectiveGentleRoute({ name, model, thinking }, { saved = {}, savedSource = "saved", ...config } = {}) {
  const owns = Object.hasOwn(saved, name);
  const savedEntry = (owns ? saved[name] : null) ?? {};
  const profile = config.model_profiles?.[name] ?? {};
  const route = owns ? savedEntry.model ?? null : profile.model ?? model ?? config.default_model ?? null;
  const effort = owns
    ? savedEntry.thinking ?? savedEntry.effort ?? config.default_effort ?? null
    : profile.effort ?? profile.thinking ?? thinking ?? config.default_effort ?? null;
  const source = owns
    ? savedEntry.model ? savedSource : "cleared"
    : profile.model ? "profile" : model ? "definition" : config.default_model ? "default" : "none";
  return { model: route, thinking: effort, source };
}

/** Rewrite one saved routing entry: a projection without effort clears a stale effort instead of inheriting it. */
export function projectEntry(previous, projected) {
  return {
    model: projected.model,
    ...(projected.thinking ? { thinking: projected.thinking } : {}),
    ...(previous?.tier ? { tier: previous.tier } : {}),
  };
}

export function buildRoutingReport({ mapping = {}, roles = {}, aliases = {}, agents = {}, config = {}, saved = {}, savedSource = "saved" }) {
  return Object.entries(mapping).map(([agent, role]) => {
    const projected = resolveRoleRoute(aliases, roles[role]);
    const gentle = effectiveGentleRoute({ name: agent, ...(agents[agent] ?? {}) }, { ...config, saved, savedSource });
    const status = !projected
      ? "no-route"
      : !gentle.model
        ? "unrouted"
        : gentle.model === projected.model && (!projected.thinking || gentle.thinking === projected.thinking)
          ? "match"
          : "mismatch";
    return { agent, role, projected, gentle, status };
  });
}

/**
 * The models.json content the --apply path writes, computed without writing:
 * every row with a projected route replaces its saved entry (see
 * projectEntry). Shared by --apply and --preview so the preview diff is
 * exactly the diff apply would write.
 */
export function computeDesiredAssignments(rows, savedFile) {
  const next = structuredClone(savedFile ?? {});
  let written = 0;
  for (const row of rows) {
    if (!row.projected) continue;
    next[row.agent] = projectEntry(next[row.agent], row.projected);
    written += 1;
  }
  return { next, written };
}

function frontmatter(text) {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  const data = {};
  for (const line of (block?.[1] ?? "").split(/\r?\n/)) {
    const pair = /^([A-Za-z0-9_-]+):\s*(.+)$/.exec(line);
    if (pair) data[pair[1]] = pair[2].trim().replace(/^["']|["']$/g, "");
  }
  return data;
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

const readdir = (path) => (existsSync(path) ? readdirSync(path).filter((file) => file.endsWith(".md")) : []);

/** `<configHome>/profiles.json`: named routing snapshots plus the globally active one. */
export function readProfilesStore(configHome) {
  const raw = readJson(join(configHome, "profiles.json"));
  const profiles = {};
  for (const [name, config] of Object.entries(raw?.profiles ?? {})) {
    if (!config || typeof config !== "object" || Array.isArray(config)) continue;
    profiles[name] = Object.fromEntries(Object.entries(config).filter(([agent]) => agent !== ORCHESTRATOR_KEY));
  }
  const active = typeof raw?.active === "string" && Object.hasOwn(profiles, raw.active) ? raw.active : null;
  return { active, profiles };
}

/**
 * Repository profile pins, in gentle-pi's precedence order: the unversioned local
 * pin inside the Git common directory, then the repository declaration. Outside a
 * repository only the declaration under `cwd` can exist, which is exactly what
 * `resolveUnversionedProjectProfile` reads.
 */
export function readProfilePins(cwd) {
  const git = (args) => {
    try {
      return execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    } catch {
      return null;
    }
  };
  const top = git(["rev-parse", "--show-toplevel"]);
  const common = git(["rev-parse", "--git-common-dir"]);
  const layers = [
    ...(common ? [{ source: "local", path: join(resolve(cwd, common), "gentle-ai", "profile-pin.json") }] : []),
    { source: "repo", path: join(top ?? cwd, ".pi", "gentle-ai", "profile.json") },
  ];
  return layers.filter((layer) => existsSync(layer.path)).map((layer) => {
    const profile = readJson(layer.path)?.profile;
    return typeof profile === "string" && profile.trim() ? { ...layer, profile: profile.trim() } : { ...layer, profile: null };
  });
}

/** The first pin layer whose file holds a profile the store still defines wins; the rest are reported. */
export function resolveProfileRouting(pins, store) {
  const stale = [];
  for (const layer of pins) {
    if (layer.profile === null) stale.push({ ...layer, state: "invalid" });
    else if (!Object.hasOwn(store.profiles, layer.profile)) stale.push({ ...layer, state: "stale" });
    else return { winner: { source: layer.source, profile: layer.profile, path: layer.path, routing: store.profiles[layer.profile] }, stale };
  }
  return { winner: undefined, stale };
}

/** gentle-pi merges the project store under the global one, global winning per agent. */
export function mergeSaved(project, global) {
  return { ...(project ?? {}), ...(global ?? {}) };
}

/**
 * The routing gentle-pi reads before the materialized stores: a winning pin always,
 * else an active profile when `models.json` is absent (a profile snapshot is
 * complete, so the legacy project file is not merged), else `models.json` alone.
 */
export function effectiveSavedRouting({ winner, store, modelsExists, project, global }) {
  if (winner) return { saved: winner.routing, savedSource: `pin:${winner.profile}`, mode: "pin" };
  if (modelsExists) return { saved: mergeSaved(store.active ? undefined : project, global), savedSource: "saved", mode: "models" };
  if (store.active) return { saved: store.profiles[store.active] ?? {}, savedSource: `profile:${store.active}`, mode: "profile" };
  return { saved: mergeSaved(project, undefined), savedSource: "saved", mode: "project" };
}

function walkAgentFiles(dir, files = []) {
  if (!existsSync(dir)) return files;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "skills") walkAgentFiles(path, files);
    } else if (entry.isFile() && entry.name.endsWith(".md") && !entry.name.endsWith(".chain.md")) files.push(path);
  }
  return files;
}

/** Agent definitions discoverable by gentle-pi, recursively, named by `name:` frontmatter like its own parser. */
export function collectAgentRoutes(dirs) {
  const agents = {};
  for (const dir of dirs) {
    for (const path of walkAgentFiles(dir)) {
      const data = frontmatter(readFileSync(path, "utf8"));
      const name = data.name ? (data.package ? `${data.package}.${data.name}` : data.name) : basename(path, ".md");
      agents[name] = { model: data.model ?? null, thinking: data.thinking ?? data.effort ?? null };
    }
  }
  return agents;
}

export function collectRoleModels(roleDirs) {
  const roles = {};
  for (const dir of roleDirs) {
    for (const file of readdir(dir)) {
      roles[file.slice(0, -3)] = frontmatter(readFileSync(join(dir, file), "utf8")).model ?? null;
    }
  }
  return roles;
}

export function renderTable(rows, width = terminalWidth()) {
  return fitTable(
    [
      { header: "Gentle agent", max: 20 },
      { header: "Role", max: 16 },
      { header: "Projected", max: 34, priority: 1 },
      { header: "Gentle", max: 30, priority: 2 },
      { header: "From", max: 10, priority: 3 },
      { header: "Status", max: 9 },
    ],
    rows.map((row) => [row.agent, row.role, row.projected?.model ?? "-", row.gentle.model ?? "-", row.gentle.source, row.status]),
    width,
  ).join("\n");
}

function main() {
  const argv = process.argv.slice(2);
  // --preview never writes; --preview + --apply is a contradiction (exit 2).
  if (argv.includes("--preview") && argv.includes("--apply")) {
    console.error("error  --preview and --apply cannot be combined; preview writes nothing");
    process.exitCode = 2;
    return;
  }
  const cwd = process.cwd();
  const dir = process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent");
  const configHome = process.env.GENTLE_PI_CONFIG_HOME ?? join(homedir(), ".pi", "gentle-ai");
  const savedPath = join(configHome, "models.json");
  const projectSavedPath = join(cwd, ".pi", "gentle-ai", "models.json");
  const mapping = readJson(fileURLToPath(new URL("../references/agent-routing.json", import.meta.url)))?.agents ?? {};
  const aliases = readJson(join(dir, "pi-ext-roles", "settings.json"))?.modelAliases ?? {};
  const roles = collectRoleModels([join(dir, "pi-ext-roles", "roles")]);
  const agents = collectAgentRoutes([
    join(dir, "agents"), join(dir, "subagents"), join(homedir(), ".agents"),
    join(cwd, ".agents"), join(cwd, ".pi", "agents"), join(cwd, ".pi", "subagents"),
  ]);
  const config = readJson(join(dir, "subagents.json")) ?? {};
  const savedFile = readJson(savedPath);
  const store = readProfilesStore(configHome);
  const pins = readProfilePins(cwd);
  const routing = resolveProfileRouting(pins, store);
  const { saved, savedSource, mode } = effectiveSavedRouting({
    winner: routing.winner, store, modelsExists: existsSync(savedPath), project: readJson(projectSavedPath), global: savedFile ?? {},
  });
  let rows = buildRoutingReport({ mapping, roles, aliases, agents, config, saved, savedSource });
  // Keys no mapping and no agent definition owns: gentle-pi routes them, but nothing here knows them.
  const unmapped = [...new Set([...Object.keys(saved), ...Object.keys(config.model_profiles ?? {})])]
    .filter((name) => !Object.hasOwn(agents, name) && !Object.hasOwn(mapping, name)).sort();

  if (argv.includes("--preview")) {
    // Mirror the --apply guards: when a pin or an active profile owns routing,
    // models.json is inert and there is no diff apply would write.
    if (routing.winner) { console.error(`error  gentle-pi routes ${cwd} through pick ${routing.winner.source} "${routing.winner.profile}" (${routing.winner.path}); models.json is not what a launch reads here. Project that profile, or remove the pin, first.`); process.exitCode = 2; return; }
    if (store.active) { console.error(`error  gentle-pi has the active profile "${store.active}" in ${join(configHome, "profiles.json")}; a launch reads that snapshot, not models.json. Project that profile, or clear it, first.`); process.exitCode = 2; return; }
    if (savedFile !== null ? typeof savedFile !== "object" || Array.isArray(savedFile) : existsSync(savedPath)) { console.error(`error  ${savedPath} is not a JSON object; fix or remove it, then retry`); process.exitCode = 2; return; }
    const { next } = computeDesiredAssignments(rows, savedFile);
    const preview = buildRoutingPreview({ current: savedFile ?? {}, desired: rows });
    if (argv.includes("--json")) {
      console.log(JSON.stringify({
        aliasesSource: join(dir, "pi-ext-roles", "settings.json"),
        savedSource: savedPath,
        projectSavedSource: projectSavedPath,
        profilesSource: join(configHome, "profiles.json"),
        gentleConfigSource: join(dir, "subagents.json"),
        routingMode: mode,
        profilePins: routing.stale.length > 0 ? routing.stale : pins,
        activeProfile: store.active,
        rows,
        unmapped,
        preview,
        desired: next,
      }, null, 1));
    } else {
      console.log(formatRoutingPreview(preview));
      if (argv.includes("--table")) console.log(renderTable(rows, terminalWidth(argv)));
    }
    return;
  }

  if (process.argv.includes("--apply")) {
    // A pin or an active profile is what a launch reads there, so models.json would be inert.
    if (routing.winner) throw new Error(`gentle-pi routes ${cwd} through pick ${routing.winner.source} "${routing.winner.profile}" (${routing.winner.path}); models.json is not what a launch reads here. Project that profile, or remove the pin, first.`);
    if (store.active) throw new Error(`gentle-pi has the active profile "${store.active}" in ${join(configHome, "profiles.json")}; a launch reads that snapshot, not models.json. Project that profile, or clear it, first.`);
    if (savedFile !== null ? typeof savedFile !== "object" || Array.isArray(savedFile) : existsSync(savedPath)) throw new Error(`${savedPath} is not a JSON object; fix or remove it, then retry`);
    const { next, written } = computeDesiredAssignments(rows, savedFile);
    const existed = existsSync(savedPath);
    mkdirSync(dirname(savedPath), { recursive: true });
    if (existed) writeFileSync(`${savedPath}.bak-agent-routing-${new Date().toISOString().replace(/[:.]/g, "")}`, `${JSON.stringify(savedFile, null, 2)}\n`);
    writeFileSync(savedPath, `${JSON.stringify(next, null, 2)}\n`);
    // gentle-pi re-applies this file into agent frontmatter and subagents.json on session start.
    console.error(`projected ${written} route(s) into ${savedPath}; restart Pi so gentle-pi materializes them`);
    // Report the state the next session will read, not the one just replaced.
    rows = buildRoutingReport({ mapping, roles, aliases, agents, config, saved: mergeSaved(store.active ? undefined : readJson(projectSavedPath), next), savedSource });
  }

  if (process.argv.includes("--table")) console.log(renderTable(rows, terminalWidth(process.argv.slice(2))));
  else console.log(JSON.stringify({
    aliasesSource: join(dir, "pi-ext-roles", "settings.json"),
    savedSource: savedPath,
    projectSavedSource: projectSavedPath,
    profilesSource: join(configHome, "profiles.json"),
    gentleConfigSource: join(dir, "subagents.json"),
    routingMode: mode,
    profilePins: routing.stale.length > 0 ? routing.stale : pins,
    activeProfile: store.active,
    rows,
    unmapped,
  }, null, 1));
}

if (isEntrypoint(import.meta.url)) main();
