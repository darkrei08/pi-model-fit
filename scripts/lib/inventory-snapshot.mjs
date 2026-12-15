// One inventory acquisition per logical operation, in-process.
//
// Every CLI below this layer used to spawn `node scripts/inventory.mjs`
// (and report also spawned preflight --refresh), so one operation paid for
// the multi-second `pi --list-models` probe once per child. This module is
// the shared core: it acquires the catalog exactly once per operation via
// the existing preflight machinery (same cache file, same snapshot shape,
// same atomic write) and derives the inventory payload from those rows.
// Concurrent or duplicate requests with the same options share the one
// in-flight/acquired promise (single-flight); the memo lives for the
// process, which for a CLI invocation is the operation. Callers pass
// refresh: true (the default) to keep the historical live-probe semantics
// of inventory/matrix/quota/context-policy/report; refresh: false reuses
// the preflight file cache while it is fresh. Interactive importers that
// need a new probe must call resetInventorySnapshots() first.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { runPreflight } from "../preflight.mjs";
import { assessFreshness } from "./cache-policy.mjs";

const readJson = (path) => { try { return JSON.parse(readFileSync(path, "utf8")); } catch { return null; } };
// Bounded like doctor.mjs's command lookup (timeoutMs = 2_000): a hung `sh`
// must never stall an inventory acquisition. Semantics unchanged.
const defaultHasCommand = (cmd) => { try { execFileSync("sh", ["-c", `command -v ${cmd}`], { stdio: "ignore", timeout: 2_000 }); return true; } catch { return false; } };
const effortSuffix = (ref) => {
  const match = /^(.*):(off|minimal|low|medium|high|xhigh|max)$/.exec(ref);
  return match ? { base: match[1], effort: match[2] } : null;
};
function globRegex(pattern) {
  let source = "^";
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i];
    if (char === "*") source += ".*";
    else if (char === "?") source += ".";
    else if (char === "[") {
      const end = pattern.indexOf("]", i + 1);
      if (end < 0) return null;
      else {
        let body = pattern.slice(i + 1, end);
        if (body.startsWith("!")) body = `^${body.slice(1)}`;
        source += `[${body}]`;
        i = end;
      }
    } else source += char.replace(/[\\^$+{}().|]/g, "\\$&");
  }
  try {
    return new RegExp(`${source}$`, "i");
  } catch {
    return null;
  }
}

// The inventory payload formerly built inline by scripts/inventory.mjs from
// a freshly probed catalog. `models` are preflight rows
// ({provider, model, id, context, maxOut, thinking, images}); everything
// else is read from the Pi directory exactly as before.
export function buildInventory({ piDir, models = [], hasCommand = defaultHasCommand }) {
  const dir = piDir;
  const available = new Set();
  const modelsMetadata = {};
  for (const row of models) {
    available.add(row.id);
    modelsMetadata[row.id] = {
      provider: row.provider,
      model: row.model,
      context: row.context,
      maxOut: row.maxOut,
      thinking: row.thinking,
      images: row.images,
    };
  }

  // Support both new pi-ext-roles standard and legacy pi-extensible-workflows paths
  const extRolesDir = join(dir, "pi-ext-roles");
  const legacyWorkflowsDir = join(dir, "pi-extensible-workflows");

  let rolesSource = null;
  let settingsSource = null;

  let roleDir = join(extRolesDir, "roles");
  if (existsSync(roleDir)) {
    rolesSource = roleDir;
  } else if (existsSync(join(legacyWorkflowsDir, "roles"))) {
    roleDir = join(legacyWorkflowsDir, "roles");
    rolesSource = roleDir;
  }

  let settings = {};
  const extRolesSettings = readJson(join(extRolesDir, "settings.json"));
  const legacySettings = readJson(join(legacyWorkflowsDir, "settings.json"));

  if (extRolesSettings) {
    settings = { ...extRolesSettings };
    settingsSource = join(extRolesDir, "settings.json");
    if (legacySettings?.modelAliases) {
      settings.modelAliases = { ...extRolesSettings.modelAliases, ...legacySettings.modelAliases };
    }
  } else if (legacySettings) {
    settings = { ...legacySettings };
    settingsSource = join(legacyWorkflowsDir, "settings.json");
  }

  const aliases = settings.modelAliases ?? {};
  const catalogByLower = new Map([...available].map((id) => [String(id).toLowerCase(), id]));
  const catalog = models.map((row) => ({
    id: String(row.id),
    model: String(row.model ?? ""),
    name: row.name == null ? null : String(row.name),
    rank: typeof row.rank === "number" ? row.rank : 0,
  }));
  const catalogMatch = (ref) => catalogByLower.get(String(ref).toLowerCase()) ?? null;
  // #320: Pi settings gate which catalog models a workflow child may use.
  // Missing/null/empty arrays are unscoped in Pi. Malformed settings fail
  // closed here rather than crashing on mixed array entries or enabling all.
  const settingsDocument = readJson(join(dir, "settings.json"));
  const configuredEnabledModels = settingsDocument?.enabledModels;
  const enabledModels = Array.isArray(configuredEnabledModels) ? configuredEnabledModels : [];
  const scope = configuredEnabledModels === undefined || configuredEnabledModels === null || (Array.isArray(configuredEnabledModels) && configuredEnabledModels.length === 0)
    ? { state: "unscoped", patterns: [] }
    : !Array.isArray(configuredEnabledModels)
      ? { state: "invalid", patterns: [] }
      : { state: "scoped", patterns: configuredEnabledModels.filter((pattern) => typeof pattern === "string" && pattern.length > 0) };
  if (scope.state === "scoped" && scope.patterns.length === 0) scope.state = "invalid";
  const scopedRoutes = new Set();
  const addScoped = (entry) => scopedRoutes.add(entry.id.toLowerCase());
  const exactRouteEntries = (pattern) => {
    const lower = pattern.toLowerCase();
    return catalog.filter((entry) => entry.id.toLowerCase() === lower);
  };
  const exactBareEntries = (pattern) => {
    const lower = pattern.toLowerCase();
    return catalog.filter((entry) => entry.model.toLowerCase() === lower);
  };
  const bestFuzzyMatch = (matches) => {
    if (!matches.length) return null;
    const lowestRank = Math.min(...matches.map((entry) => entry.rank));
    const ranked = matches.filter((entry) => entry.rank === lowestRank);
    const aliases = ranked.filter((entry) => entry.model.endsWith("-latest") || !/-\d{8}$/.test(entry.model));
    return [...(aliases.length ? aliases : ranked)].sort((a, b) => b.model.localeCompare(a.model))[0];
  };
  if (scope.state === "scoped") {
    for (const rawPattern of scope.patterns) {
      const hasGlob = /[*?\\[]/.test(rawPattern);
      if (hasGlob) {
        const thinking = effortSuffix(rawPattern);
        const pattern = thinking?.base ?? rawPattern;
        const literal = exactRouteEntries(pattern);
        const literalBare = literal.length ? [] : exactBareEntries(pattern);
        if (literal.length || literalBare.length) {
          [...literal, ...literalBare].forEach(addScoped);
          continue;
        }
        const matcher = globRegex(pattern);
        if (!matcher) continue;
        catalog
          .filter((entry) => matcher.test(entry.id) || matcher.test(entry.model))
          .forEach(addScoped);
        continue;
      }
      const exact = exactRouteEntries(rawPattern);
      if (exact.length) {
        exact.forEach(addScoped);
        continue;
      }
      const exactBare = exactBareEntries(rawPattern);
      if (exactBare.length) {
        exactBare.forEach(addScoped);
        continue;
      }
      const pattern = effortSuffix(rawPattern)?.base ?? rawPattern;
      const baseExact = exactRouteEntries(pattern);
      const baseBare = baseExact.length ? [] : exactBareEntries(pattern);
      if (baseExact.length || baseBare.length) {
        [...baseExact, ...baseBare].forEach(addScoped);
        continue;
      }
      const needle = pattern.toLowerCase();
      const fuzzy = catalog.filter((entry) => entry.model.toLowerCase().includes(needle) || entry.name?.toLowerCase().includes(needle));
      const best = bestFuzzyMatch(fuzzy);
      if (best) {
        fuzzy.filter((entry) => entry.model.toLowerCase() === best.model.toLowerCase()).forEach(addScoped);
      }
    }
  }
  const enabledFor = (route) => {
    if (!available.has(route)) return false;
    if (scope.state === "unscoped") return true;
    if (scope.state === "invalid") return false;
    return scopedRoutes.has(String(route).toLowerCase());
  };
  const finish = (ref, effort = null) => {
    const model = catalogMatch(ref) ?? ref;
    const meta = modelsMetadata[model];
    const isAvailable = catalogMatch(ref) !== null;
    return {
      model,
      effort: isAvailable ? effort : null,
      available: isAvailable,
      enabled: enabledFor(model),
      context: meta?.context ?? null,
      maxOut: meta?.maxOut ?? null,
      thinking: meta?.thinking ?? null,
    };
  };
  const resolve = (name) => {
    let ref = String(name ?? "");
    let effort = null;
    for (let i = 0; i < 10; i++) {
      const exact = catalogMatch(ref);
      if (exact) return finish(exact, effort);
      const suffixed = effortSuffix(ref);
      if (suffixed && catalogMatch(suffixed.base)) {
        effort ??= suffixed.effort;
        return finish(suffixed.base, effort);
      }
      if (ref in aliases) {
        ref = String(aliases[ref]);
        continue;
      }
      if (suffixed && suffixed.base in aliases) {
        effort ??= suffixed.effort;
        ref = suffixed.base;
        continue;
      }
      return finish(ref);
    }
    return finish(ref);
  };

  const roles = (roleDir && existsSync(roleDir)) ? readdirSync(roleDir).filter((f) => f.endsWith(".md")).map((f) => {
    const m = /^model:\s*(.+)$/m.exec(readFileSync(join(roleDir, f), "utf8"));
    return { role: f.slice(0, -3), model: m?.[1].trim() ?? null };
  }) : [];

  return {
    piDir: dir,
    harnesses: Object.fromEntries(["pi", "claude", "codex", "opencode", "gemini"].map((c) => [c, hasCommand(c)])),
    loggedInProviders: Object.keys(readJson(join(dir, "auth.json")) ?? {}),
    packages: {
      workflows: existsSync(join(dir, "npm", "node_modules", "pi-extensible-workflows")),
      extRoles: existsSync(join(dir, "npm", "node_modules", "@piewf", "pi-ext-roles")),
      gentlePi: existsSync(join(dir, "npm", "node_modules", "gentle-pi")),
      cliproxyapiProvider: existsSync(join(dir, "npm", "node_modules", "@router-for-me", "pi-cliproxyapi-provider")),
    },
    sources: {
      roles: rolesSource,
      settings: settingsSource,
    },
    availableModels: [...available],
    enabledModels,
    modelsMetadata,
    aliases: Object.fromEntries(Object.keys(aliases).map((a) => [a, resolve(a)])),
    aliasDiagnostics: Object.keys(aliases).sort().map((alias) => {
      const r = resolve(alias);
      return {
        alias,
        role: alias.replace(/-model$/, ""),
        route: r.model,
        effort: r.effort,
        code: !r.available ? "UNKNOWN_MODEL" : !r.enabled ? "MODEL_DISABLED" : r.effort && r.thinking === false ? "UNSUPPORTED_EFFORT" : "OK",
        available: r.available,
        enabled: r.enabled,
      };
    }),
    roles: roles.map((r) => ({ ...r, ...(r.model ? resolve(r.model) : {}) })),
  };
}

const inFlight = new Map();
const execIds = new WeakMap();
let nextExecId = 0;
function implId(impl) {
  if (!impl) return 0;
  if (!execIds.has(impl)) execIds.set(impl, ++nextExecId);
  return execIds.get(impl);
}

export function resetInventorySnapshots() {
  inFlight.clear();
}

// Acquire { inventory, preflight, provenance } with one probe. `preflight`
// is the runPreflight snapshot verbatim (including cache {path, hit});
// `inventory` is derived from its catalog rows without a second probe.
// provenance.source is the preflight source object, acquiredAt its
// generatedAt, cacheHit whether the preflight file cache served the rows.
export function getInventorySnapshot({
  piDir = process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent"),
  cachePath,
  haConfigPath,
  refresh = true,
  cacheOnly = false,
  ttlMs,
  timeoutMs,
  execImpl,
  hasCommand,
  now,
} = {}) {
  const resolvedCachePath = cachePath ?? process.env.PI_MODEL_PREFLIGHT_CACHE ?? join(process.env.XDG_CACHE_HOME ?? join(homedir(), ".cache"), "pi-model-fit", "preflight.json");
  const resolvedHaConfigPath = haConfigPath ?? process.env.PI_MODEL_PREFLIGHT_HA_CONFIG ?? join(piDir, "ha.json");
  const key = JSON.stringify([piDir, resolvedCachePath, resolvedHaConfigPath, refresh, cacheOnly, ttlMs ?? null, timeoutMs ?? null, implId(execImpl), implId(hasCommand), now ?? null]);
  let pending = inFlight.get(key);
  if (!pending) {
    pending = (async () => {
      const preflight = await runPreflight({
        piDir,
        cachePath: resolvedCachePath,
        haConfigPath: resolvedHaConfigPath,
        refresh,
        cacheOnly,
        ...(ttlMs !== undefined ? { ttlMs } : {}),
        ...(timeoutMs !== undefined ? { timeoutMs } : {}),
        ...(execImpl ? { execImpl } : {}),
        ...(now !== undefined ? { now } : {}),
      });
      if (preflight == null) throw new Error("preflight cache miss (cacheOnly): no fresh cached catalog available");
      const inventory = buildInventory({ piDir, models: preflight.models ?? [], ...(hasCommand ? { hasCommand } : {}) });
      // Provenance wrapper only: the inventory/preflight payloads above stay
      // byte-identical to MF-03. Age/freshness come from cache-policy against
      // the snapshot's own expiresAt (live-availability class).
      const freshness = assessFreshness({
        generatedAt: preflight.generatedAt,
        expiresAt: preflight.expiresAt ?? null,
        now: now ?? Date.now(),
        class: "live-availability",
      });
      return {
        inventory,
        preflight,
        provenance: {
          source: preflight.source,
          acquiredAt: preflight.generatedAt,
          cacheHit: preflight.cache.hit,
          cachePath: preflight.cache.path,
          cacheAgeMs: freshness.ageMs,
          freshnessState: freshness.state,
          reusableForRouting: freshness.reusableForRouting,
          invalidationReason: freshness.invalidationReason,
        },
      };
    })();
    inFlight.set(key, pending);
    // A failed acquisition must not poison later requests in this process.
    pending.catch(() => { if (inFlight.get(key) === pending) inFlight.delete(key); });
  }
  return pending;
}
