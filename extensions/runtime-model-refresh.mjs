#!/usr/bin/env node
// Provider-neutral Pi extension for fail-closed runtime model/effort refresh.
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { open, unlink } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { runPreflight } from "../scripts/preflight.mjs";

export const DEFAULT_HA_CONFIG_PATH = join(homedir(), ".pi", "agent", "ha.json");
const LOCK_ATTEMPTS = 20;
const LOCK_WAIT_MS = 25;

function readHaConfig(path) {
  if (!existsSync(path)) throw new Error("HA config is unavailable");
  let value;
  try {
    value = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new Error("HA config is malformed");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("HA config is malformed");
  if (value.groups != null && (typeof value.groups !== "object" || Array.isArray(value.groups))) throw new Error("HA groups are malformed");
  return value;
}

function atomicWriteJson(path, value) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temporaryPath = `${path}.${process.pid}.tmp`;
  const mode = existsSync(path) ? statSync(path).mode & 0o777 : 0o600;
  try {
    writeFileSync(temporaryPath, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
    chmodSync(temporaryPath, mode);
    renameSync(temporaryPath, path);
  } catch (error) {
    try { unlinkSync(temporaryPath); } catch (cleanupError) {
      if (cleanupError?.code !== "ENOENT") throw new Error(`${error?.message ?? "HA config write failed"}; temporary cleanup failed`);
    }
    throw error;
  }
}

async function acquireLock(path) {
  const lockPath = `${path}.lock`;
  for (let attempt = 0; attempt < LOCK_ATTEMPTS; attempt += 1) {
    try {
      return { handle: await open(lockPath, "wx", 0o600), lockPath };
    } catch (error) {
      if (error?.code !== "EEXIST") throw error;
      await new Promise((resolve) => setTimeout(resolve, LOCK_WAIT_MS));
    }
  }
  throw new Error("HA config lock is busy");
}

async function withFileLock(path, update) {
  const { handle, lockPath } = await acquireLock(path);
  try {
    const current = readHaConfig(path);
    const updated = await update(current);
    if (!updated || typeof updated !== "object" || Array.isArray(updated)) throw new Error("HA config update is malformed");
    atomicWriteJson(path, updated);
    return updated;
  } finally {
    await handle.close();
    try { await unlink(lockPath); } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }
}

export function applyMatrixToConfig(config, artifact) {
  if (!config || typeof config !== "object" || Array.isArray(config)) throw new Error("HA config is malformed");
  if (!artifact?.matrix || typeof artifact.matrix !== "object" || Array.isArray(artifact.matrix) || Object.keys(artifact.matrix).length === 0) {
    throw new Error("model matrix is empty or malformed");
  }
  const groups = { ...(config.groups ?? {}) };
  for (const [groupId, group] of Object.entries(artifact.matrix)) {
    if (!group || typeof group !== "object" || group.state !== "ready") throw new Error(`blocked failover group: ${groupId}`);
    const entries = (Array.isArray(group.entries) ? group.entries : [])
      .filter((entry) => entry?.state === "reachable" && typeof entry.route === "string" && entry.route.length > 0)
      .map((entry) => ({ id: entry.route }));
    if (entries.length === 0) throw new Error(`failover group has no reachable routes: ${groupId}`);
    const existing = config.groups?.[groupId] ?? {};
    groups[groupId] = {
      ...existing,
      name: group.name ?? existing.name ?? groupId,
      entries,
    };
    if (group.cooldownMs != null) groups[groupId].cooldownMs = group.cooldownMs;
  }
  return { ...config, groups };
}

function validationError(artifact, now) {
  if (!artifact || typeof artifact !== "object" || Array.isArray(artifact)) return "malformed artifact";
  const expiresAt = Date.parse(artifact.expiresAt ?? "");
  if (!Number.isFinite(expiresAt) || expiresAt <= now) return "stale artifact: expired or invalid expiry";
  if (artifact.probe?.status !== "ok") return `unknown probe status: ${artifact.probe?.status ?? "missing"}`;
  if (!artifact.matrix || typeof artifact.matrix !== "object" || Array.isArray(artifact.matrix)) return "malformed artifact: missing matrix";
  const runtime = artifact.runtime;
  if (!runtime || typeof runtime !== "object" || Array.isArray(runtime) || typeof runtime.defaultGroup !== "string" || runtime.defaultGroup.length === 0 || !("selection" in runtime)) {
    return "malformed artifact: missing runtime selection";
  }
  const group = artifact.matrix[runtime.defaultGroup];
  if (!group || typeof group !== "object" || Array.isArray(group)) return `malformed artifact: missing group ${runtime.defaultGroup}`;
  if (runtime.selection === null) return group.state === "blocked" ? `blocked group: ${runtime.defaultGroup}` : "no reachable selection";
  const selection = runtime.selection;
  if (!selection || typeof selection !== "object" || Array.isArray(selection)) return "malformed artifact: invalid selection";
  if (group.state !== "ready") return `blocked group: ${runtime.defaultGroup}`;
  if (selection.state !== "reachable") return `unavailable route: ${selection.state ?? "missing"}`;
  if (typeof selection.provider !== "string" || selection.provider.length === 0 || typeof selection.model !== "string" || selection.model.length === 0 || typeof selection.route !== "string" || selection.route.length === 0) {
    return "malformed artifact: incomplete selection";
  }
  if (!Array.isArray(group.entries) || !group.entries.some((entry) => entry?.state === "reachable" && entry.route === selection.route)) return "malformed artifact: selection is not in the selected group";
  return null;
}

/**
 * Register the /model-fit-refresh command and session_start hook on a Pi instance.
 * Dependencies are injectable so the artifact and persistence boundaries remain deterministic in tests.
 * @param {object} pi Pi extension host
 * @param {{ now?: number|(() => number), haPath?: string, loadArtifact?: Function, withLock?: Function }} options
 */
export default function registerRuntimeModelRefresh(pi, {
  now = () => Date.now(),
  haPath = DEFAULT_HA_CONFIG_PATH,
  loadArtifact = (options) => runPreflight(options),
  withLock,
} = {}) {
  const clock = typeof now === "function" ? now : () => now;
  const persist = withLock ?? withFileLock;

  async function refresh(context) {
    let artifact;
    try {
      artifact = await loadArtifact({ refresh: true });
    } catch (error) {
      return { applied: false, reason: `load failed: ${error?.message ?? error}` };
    }

    const error = validationError(artifact, clock());
    if (error) return { applied: false, reason: error };

    const { provider, model: modelId, effort } = artifact.runtime.selection;
    const model = context?.modelRegistry?.find?.(provider, modelId);
    if (!model) return { applied: false, reason: `model unavailable in Pi registry: ${provider}/${modelId}` };

    const previousModel = context?.model;
    const previousThinkingLevel = context?.thinkingLevel;
    let sessionApplied = false;
    try {
      await persist(haPath, async (current) => {
        const updated = applyMatrixToConfig(current, artifact);
        if (!(await pi.setModel(model))) throw new Error(`Pi rejected model: ${provider}/${modelId}`);
        sessionApplied = true;
        if (effort != null) pi.setThinkingLevel(effort);
        return updated;
      });
    } catch (error) {
      if (sessionApplied) {
        try {
          if (previousModel) {
            const restored = await pi.setModel(previousModel);
            if (restored === false) throw new Error("previous model was rejected");
          }
          if (previousThinkingLevel != null) pi.setThinkingLevel(previousThinkingLevel);
        } catch (rollbackError) {
          return {
            applied: false,
            reason: `refresh blocked: ${error?.message ?? error}; session rollback failed: ${rollbackError?.message ?? rollbackError}`,
          };
        }
      }
      return { applied: false, reason: `refresh blocked: ${error?.message ?? error}` };
    }

    context?.ui?.notify?.(`model-fit-refresh applied: ${artifact.runtime.selection.route}`, "info");
    return { applied: true };
  }

  pi.registerCommand("model-fit-refresh", {
    description: "Refresh the model-fit artifact and apply the canonical HA selection to the active session.",
    handler: (_message, context) => refresh(context),
  });

  pi.on("session_start", (_event, context) => refresh(context));
}
