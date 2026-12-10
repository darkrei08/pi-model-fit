#!/usr/bin/env node
// Build a redacted, fail-closed model availability snapshot for Pi routing.
// Catalog visibility is not entitlement or inference verification.
import { execFile as execFileCallback } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { isEntrypoint } from "./lib/entrypoint.mjs";

const execFile = promisify(execFileCallback);
export const DEFAULT_TIMEOUT_MS = 30_000;
export const DEFAULT_TTL_MS = 15 * 60 * 1000;
const CACHE_VERSION = 1;

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

function piDirFrom(env = process.env) {
  return env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent");
}

// One resolution for the artifact producer and every consumer that persists it.
export function haConfigPathFrom(env = process.env) {
  return env.PI_MODEL_PREFLIGHT_HA_CONFIG ?? join(piDirFrom(env), "ha.json");
}

export function parseModelList(text) {
  const rows = [];
  const warnings = [];
  const linePattern = /^(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(yes|no)\s+(yes|no)\s*$/;
  for (const rawLine of String(text ?? "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("provider ")) continue;
    const match = line.match(linePattern);
    if (!match) {
      if (line.startsWith("Warning:")) warnings.push(line.replace(/\s+/g, " "));
      continue;
    }
    const [, provider, model, context, maxOut, thinking, images] = match;
    rows.push({
      provider,
      model,
      id: `${provider}/${model}`,
      context,
      maxOut,
      thinking: thinking === "yes",
      images: images === "yes",
    });
  }
  return { rows, warnings };
}

export function parseRoute(value) {
  const raw = String(value ?? "").trim();
  const match = raw.match(/^(.*?)(?::([A-Za-z][A-Za-z0-9_-]*))?$/);
  if (!match || !match[1].includes("/")) return null;
  const split = match[1].indexOf("/");
  return {
    route: raw,
    id: match[1],
    provider: match[1].slice(0, split),
    model: match[1].slice(split + 1),
    effort: match[2] ?? null,
  };
}

function configuredProviders(piDir, modelsPath = join(piDir, "models.json"), authPath = join(piDir, "auth.json")) {
  const models = readJson(modelsPath);
  const auth = readJson(authPath);
  return new Set([
    ...Object.keys(models?.providers ?? {}),
    ...Object.keys(auth ?? {}),
  ]);
}

export function buildProviderStates({ rows, configured, probeStatus }) {
  const providers = new Set([...configured, ...rows.map((row) => row.provider)]);
  return [...providers].sort().map((provider) => {
    const modelCount = rows.filter((row) => row.provider === provider).length;
    const state = probeStatus !== "ok"
      ? "unknown"
      : modelCount > 0
        ? "reachable"
        : configured.has(provider)
          ? "unavailable"
          : "unknown";
    return {
      provider,
      configured: configured.has(provider),
      modelCount,
      state,
    };
  });
}

export function buildFailoverMatrix(config, rows, probeStatus) {
  const available = new Set(rows.map((row) => row.id));
  const groups = {};
  for (const [groupId, group] of Object.entries(config?.groups ?? {})) {
    const entries = (group.entries ?? []).map((entry) => {
      const parsed = parseRoute(typeof entry === "string" ? entry : entry?.id);
      if (!parsed) return { route: String(entry?.id ?? entry), state: "invalid" };
      const state = probeStatus !== "ok"
        ? "unknown"
        : available.has(parsed.id)
          ? "reachable"
          : "unavailable";
      return { ...parsed, state };
    });
    const selected = entries.find((entry) => entry.state === "reachable") ?? null;
    groups[groupId] = {
      name: group?.name ?? groupId,
      selected,
      entries,
      state: selected ? "ready" : probeStatus === "ok" ? "blocked" : "unknown",
    };
  }
  return groups;
}

function safeProbeFailure(error) {
  const code = typeof error?.code === "string" ? error.code : "EXEC_FAILED";
  return code === "ETIMEDOUT" || code === "TIMEOUT" ? "timeout" : "unavailable";
}

export async function collectPiCatalog({
  piBin = process.env.PI_BIN ?? "pi",
  timeoutMs = DEFAULT_TIMEOUT_MS,
  execImpl = execFile,
} = {}) {
  try {
    const result = await execImpl(piBin, ["--list-models"], {
      encoding: "utf8",
      timeout: timeoutMs,
      maxBuffer: 2 * 1024 * 1024,
      windowsHide: true,
    });
    const parsed = parseModelList(result.stdout ?? result);
    return { status: "ok", ...parsed };
  } catch (error) {
    return {
      status: "unknown",
      rows: parseModelList(error?.stdout ?? "").rows,
      warnings: [],
      reason: safeProbeFailure(error),
    };
  }
}

export function buildSnapshot({ catalog, piDir, haConfig, generatedAt = new Date().toISOString(), ttlMs = DEFAULT_TTL_MS }) {
  const configured = configuredProviders(piDir);
  const providers = buildProviderStates({ rows: catalog.rows, configured, probeStatus: catalog.status });
  const matrix = buildFailoverMatrix(haConfig, catalog.rows, catalog.status);
  const expiresAt = new Date(Date.parse(generatedAt) + ttlMs).toISOString();
  // The runtime selection is what a consumer applies to a live session; it is
  // derived here so the artifact is self-describing and no consumer invents it.
  const defaultGroup = haConfig?.defaultGroup ?? null;
  const selection = defaultGroup == null ? null : matrix[defaultGroup]?.selected ?? null;
  return {
    version: CACHE_VERSION,
    generatedAt,
    expiresAt,
    source: {
      command: "pi --list-models",
      timeoutMs: DEFAULT_TIMEOUT_MS,
      catalogVisibilityOnly: true,
    },
    probe: {
      status: catalog.status,
      reason: catalog.reason ?? null,
      warnings: catalog.warnings ?? [],
      modelCount: catalog.rows.length,
    },
    runtime: { defaultGroup, selection },
    providers,
    models: catalog.rows,
    matrix,
  };
}

function cacheIsFresh(snapshot, now = Date.now()) {
  return snapshot?.version === CACHE_VERSION
    && snapshot?.probe?.status === "ok"
    && Number.isFinite(Date.parse(snapshot.expiresAt))
    && Date.parse(snapshot.expiresAt) > now;
}

export function atomicWriteJson(path, value) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temp = `${path}.${process.pid}.tmp`;
  const mode = existsSync(path) ? statSync(path).mode & 0o777 : 0o600;
  try {
    writeFileSync(temp, `${JSON.stringify(value, null, 1)}\n`, { encoding: "utf8", mode: 0o600 });
    chmodSync(temp, mode);
    renameSync(temp, path);
  } catch (error) {
    try {
      unlinkSync(temp);
    } catch (cleanup) {
      if (cleanup?.code !== "ENOENT") throw new Error(`${error?.message ?? "write failed"}; temporary cleanup failed`);
    }
    throw error;
  }
}

export async function runPreflight({
  piDir = piDirFrom(),
  cachePath = process.env.PI_MODEL_PREFLIGHT_CACHE ?? join(process.env.XDG_CACHE_HOME ?? join(homedir(), ".cache"), "pi-model-fit", "preflight.json"),
  haConfigPath = process.env.PI_MODEL_PREFLIGHT_HA_CONFIG ?? join(piDir, "ha.json"),
  refresh = false,
  cacheOnly = false,
  ttlMs = Number(process.env.PI_MODEL_PREFLIGHT_TTL_MS ?? DEFAULT_TTL_MS),
  timeoutMs = DEFAULT_TIMEOUT_MS,
  execImpl,
  now = Date.now(),
} = {}) {
  const cached = readJson(cachePath);
  if (!refresh && cacheIsFresh(cached, now)) return { ...cached, cache: { path: cachePath, hit: true } };
  // cacheOnly: a caller that must not pay for a probe (session startup) gets the cache or nothing.
  if (cacheOnly) return null;
  const catalog = await collectPiCatalog({ timeoutMs, execImpl });
  const snapshot = buildSnapshot({
    catalog,
    piDir,
    haConfig: readJson(haConfigPath) ?? {},
    generatedAt: new Date(now).toISOString(),
    ttlMs: Number.isFinite(ttlMs) && ttlMs > 0 ? ttlMs : DEFAULT_TTL_MS,
  });
  atomicWriteJson(cachePath, snapshot);
  return { ...snapshot, cache: { path: cachePath, hit: false } };
}

function parseArgs(argv) {
  const options = { json: false, refresh: false, strict: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const value = () => argv[++i];
    if (arg === "--json") options.json = true;
    else if (arg === "--refresh") options.refresh = true;
    else if (arg === "--strict") options.strict = true;
    else if (arg === "--cache") options.cachePath = resolve(value());
    else if (arg === "--ha-config") options.haConfigPath = resolve(value());
    else if (arg === "--pi-dir") options.piDir = resolve(value());
    else if (arg === "--timeout-ms") options.timeoutMs = Number(value());
    else throw new Error(`unknown argument: ${arg}`);
  }
  return options;
}

function summary(snapshot) {
  const ready = Object.values(snapshot.matrix).filter((group) => group.state === "ready").length;
  return `model preflight: ${snapshot.probe.status}; models=${snapshot.probe.modelCount}; ready-groups=${ready}; cache=${snapshot.cache.hit ? "hit" : "refreshed"}`;
}

if (isEntrypoint(import.meta.url)) {
  try {
    const options = parseArgs(process.argv.slice(2));
    const snapshot = await runPreflight(options);
    process.stdout.write(options.json ? `${JSON.stringify(snapshot, null, 1)}\n` : `${summary(snapshot)}\n`);
    if (options.strict && (snapshot.probe.status !== "ok" || !Object.values(snapshot.matrix).some((group) => group.state === "ready"))) process.exitCode = 1;
  } catch (error) {
    process.stderr.write(`model preflight failed: ${error instanceof Error ? error.message : "unknown error"}\n`);
    process.exitCode = 1;
  }
}
