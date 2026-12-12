import { existsSync, readFileSync } from "node:fs";
import { open, stat, unlink } from "node:fs/promises";
import { atomicWriteJson } from "../preflight.mjs";

const LOCK_ATTEMPTS = 20;
const LOCK_WAIT_MS = 25;
const LOCK_STALE_MS = 10 * 60 * 1000;
// Mirrors Pi's ThinkingLevel: a level outside it would be silently ignored or rejected.
const THINKING_LEVELS = new Set(["off", "minimal", "low", "medium", "high", "xhigh", "max"]);

/**
 * Read a JSON object config; a missing or malformed file is an error, never an empty object.
 * @param {string} path
 * @param {string} label
 */
function readJsonObject(path, label) {
  if (!existsSync(path)) throw new Error(`${label} is unavailable`);
  let value;
  try {
    value = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new Error(`${label} is malformed`);
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} is malformed`);
  return value;
}

/**
 * Read the HA config; a missing or malformed file is an error, never an empty object.
 * @param {string} path
 */
export function readHaConfig(path) {
  const value = readJsonObject(path, "HA config");
  if (value.groups != null && (typeof value.groups !== "object" || Array.isArray(value.groups))) throw new Error("HA groups are malformed");
  return value;
}

/**
 * Read the Pi settings; a missing or malformed file is an error, never an empty object.
 * @param {string} path
 */
export function readSettingsConfig(path) {
  return readJsonObject(path, "Pi settings");
}

// Ownership is the pid inside the lock file: a foreign or unreadable lock is never removed.
// shortcut: a crashed writer's lock is reported with its owner, not broken, because
// breaking it races with another process creating a new lock; the operator removes it.
// Opt-in exception (#234, quota snapshot commit only): reclaimStaleDeadOwner
// unlinks a stale lock whose owner pid is verifiably dead and whose identity
// (mtime+inode) is unchanged on re-stat, then retries once. Default OFF:
// the HA paths above keep reporting stale locks for the operator to remove.
function pidIsDead(pid) {
  try {
    process.kill(pid, 0);
    return false;
  } catch (error) {
    return error?.code === "ESRCH";
  }
}
async function acquireLock(path, { attempts = LOCK_ATTEMPTS, waitMs = LOCK_WAIT_MS, staleMs = LOCK_STALE_MS, reclaimStaleDeadOwner = false } = {}) {
  const lockPath = `${path}.lock`;
  let reclaimed = false;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    let handle;
    try {
      handle = await open(lockPath, "wx", 0o600);
    } catch (error) {
      if (error?.code !== "EEXIST") throw error;
      const info = await stat(lockPath).catch(() => null);
      if (info && Date.now() - info.mtimeMs > staleMs) {
        if (reclaimStaleDeadOwner && !reclaimed) {
          const owner = readLockOwner(lockPath);
          if (owner !== null && owner !== process.pid && pidIsDead(owner)) {
            const again = await stat(lockPath).catch(() => null);
            if (again && again.mtimeMs === info.mtimeMs && again.ino === info.ino) {
              await unlink(lockPath).catch((unlinkError) => { if (unlinkError?.code !== "ENOENT") throw unlinkError; });
              reclaimed = true;
              continue;
            }
          }
        }
        throw new Error(`HA config lock is stale: ${lockPath} (owner pid ${readLockOwner(lockPath) ?? "unknown"})`);
      }
      if (attempt + 1 < attempts) await new Promise((resolve) => setTimeout(resolve, waitMs));
      continue;
    }
    try {
      await handle.writeFile(`${process.pid}\n`);
    } catch (error) {
      // The lock file exists but is unusable: close the handle and drop our own file.
      await handle.close().catch(() => {});
      await unlink(lockPath).catch(() => {});
      throw error;
    }
    return { handle, lockPath };
  }
  throw new Error("HA config lock is busy");
}

function readLockOwner(lockPath) {
  try {
    const pid = Number.parseInt(readFileSync(lockPath, "utf8"), 10);
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

/**
 * Serialize a read-modify-write of a JSON config across processes.
 * `read` validates the current file under the lock; a malformed file is never replaced.
 * @template T
 * @param {string} path
 * @param {(current: Record<string, any>) => T | Promise<T>} update
 * @param {{ read?: (path: string) => Record<string, any>, reclaimStaleDeadOwner?: boolean }} [options]
 * @returns {Promise<T>}
 */
export async function withFileLock(path, update, options) {
  const { read = readHaConfig, ...lockOptions } = options ?? {};
  const { handle, lockPath } = await acquireLock(path, lockOptions);
  let result;
  let failure;
  try {
    const current = read(path);
    result = await update(current);
    if (result && typeof result === "object") atomicWriteJson(path, result);
  } catch (error) {
    failure = error;
  }
  // Cleanup always runs and never replaces the first error with a later one.
  try {
    await handle.close();
  } catch (error) {
    failure ??= error;
  }
  try {
    await unlink(lockPath);
  } catch (error) {
    if (error?.code !== "ENOENT") failure ??= error;
  }
  if (failure) throw failure;
  return result;
}

/**
 * Validate a preflight artifact before it may touch the session or the HA config.
 * @param {unknown} artifact
 * @param {number} now
 * @returns {string|null} the reason it is unusable, or null when it is valid
 */
export function validationError(artifact, now) {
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
  if (selection.effort != null && !THINKING_LEVELS.has(selection.effort)) return `invalid effort: ${selection.effort}`;
  // The route is the id plus an optional effort suffix (see parseRoute): a
  // selection that disagrees with it would apply one model and persist another.
  const [, routeId = selection.route, routeEffort = null] = selection.route.match(/^(.*?)(?::([A-Za-z][A-Za-z0-9_-]*))?$/);
  if (routeId !== `${selection.provider}/${selection.model}` || routeEffort !== (selection.effort ?? null)) return "malformed artifact: selection does not match its route";
  if (!Array.isArray(group.entries) || !group.entries.some((entry) => entry?.state === "reachable" && entry.route === selection.route)) return "malformed artifact: selection is not in the selected group";
  return null;
}

/**
 * Merge an artifact's routes into the HA config groups, keeping every unrelated
 * group and every unrelated field of a touched group. Entries keep the artifact
 * order, so the curated failover priority survives; a route that is only
 * temporarily unreachable stays as a backup, and invalid or missing routes drop.
 * @param {Record<string, unknown>} config
 * @param {{ matrix?: Record<string, any> }} artifact
 */
export function applyMatrixToConfig(config, artifact) {
  if (!config || typeof config !== "object" || Array.isArray(config)) throw new Error("HA config is malformed");
  if (!artifact?.matrix || typeof artifact.matrix !== "object" || Array.isArray(artifact.matrix) || Object.keys(artifact.matrix).length === 0) {
    throw new Error("model matrix is empty or malformed");
  }
  const groups = { ...(config.groups ?? {}) };
  for (const [groupId, group] of Object.entries(artifact.matrix)) {
    if (!group || typeof group !== "object" || group.state !== "ready") throw new Error(`blocked failover group: ${groupId}`);
    const valid = (Array.isArray(group.entries) ? group.entries : [])
      .filter((entry) => entry?.state !== "invalid" && typeof entry?.route === "string" && entry.route.length > 0);
    if (!valid.some((entry) => entry.state === "reachable")) throw new Error(`failover group has no reachable routes: ${groupId}`);
    const entries = [...new Set(valid.map((entry) => entry.route))].map((id) => ({ id }));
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

/**
 * One refresh at a time per process: a concurrent call joins the running one
 * instead of starting a second probe.
 * @template T
 * @param {() => Promise<T>} fn
 */
export function createSingleFlight() {
  let current = null;
  return (fn) => {
    if (current) return current;
    current = Promise.resolve().then(fn).finally(() => { current = null; });
    return current;
  };
}

/**
 * Apply one validated snapshot to the session and the HA config.
 * Transaction: validate, apply model and effort, persist the matrix, and on a
 * persistence failure roll the session back to the values captured before it.
 * @param {{
 *   pi: { setModel: Function, setThinkingLevel?: Function, getThinkingLevel?: Function },
 *   context?: { modelRegistry?: { find?: Function }, model?: unknown, thinkingLevel?: unknown, ui?: { notify?: Function } },
 *   loadArtifact: Function,
 *   persist: (update: (current: Record<string, any>) => Record<string, any>) => Promise<unknown>,
 *   now?: () => number,
 * }} deps
 */
export async function refreshRuntime({ pi, context, loadArtifact, persist, now = () => Date.now() }) {
  let artifact;
  try {
    artifact = await loadArtifact({ refresh: true });
  } catch (error) {
    return { applied: false, reason: `load failed: ${error?.message ?? error}` };
  }
  const error = validationError(artifact, now());
  if (error) return { applied: false, reason: error };

  const { provider, model: modelId, effort } = artifact.runtime.selection;
  const model = context?.modelRegistry?.find?.(provider, modelId);
  if (!model) return { applied: false, reason: `model unavailable in Pi registry: ${provider}/${modelId}` };

  const previousModel = context?.model;
  // The event context is a snapshot that may omit the level: the live getter is the fallback.
  const previousThinkingLevel = context?.thinkingLevel ?? pi.getThinkingLevel?.();
  let appliedModel = false;
  try {
    if (!(await pi.setModel(model))) throw new Error(`Pi rejected model: ${provider}/${modelId}`);
    appliedModel = true;
    if (effort != null) pi.setThinkingLevel?.(effort);
    await persist((current) => applyMatrixToConfig(current, artifact));
  } catch (error) {
    if (appliedModel) {
      // NOTE: the extension context is a snapshot, so an intervening manual
      // selection is not observable; the rollback restores the captured values.
      try {
        if (previousModel && !(await pi.setModel(previousModel))) throw new Error("previous model was rejected");
        if (previousThinkingLevel != null) pi.setThinkingLevel?.(previousThinkingLevel);
      } catch (rollbackError) {
        return { applied: false, reason: `refresh blocked: ${error?.message ?? error}; session rollback failed: ${rollbackError?.message ?? rollbackError}` };
      }
    }
    return { applied: false, reason: `refresh blocked: ${error?.message ?? error}` };
  }
  context?.ui?.notify?.(`model-fit applied: ${artifact.runtime.selection.route}`, "info");
  return { applied: true };
}
