import { existsSync, readFileSync } from "node:fs";
import { open, unlink } from "node:fs/promises";
import { atomicWriteJson } from "../preflight.mjs";

const LOCK_ATTEMPTS = 20;
const LOCK_WAIT_MS = 25;
const LOCK_STALE_MS = 10 * 60 * 1000;

/**
 * Read the HA config; a missing or malformed file is an error, never an empty object.
 * @param {string} path
 */
export function readHaConfig(path) {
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

// Ownership is the pid inside the lock file: a foreign or unreadable lock is never removed.
async function acquireLock(path, { attempts = LOCK_ATTEMPTS, waitMs = LOCK_WAIT_MS, staleMs = LOCK_STALE_MS } = {}) {
  const lockPath = `${path}.lock`;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const handle = await open(lockPath, "wx", 0o600);
      await handle.writeFile(`${process.pid}\n`);
      return { handle, lockPath };
    } catch (error) {
      if (error?.code !== "EEXIST") throw error;
      const stat = await open(lockPath, "r").then((h) => h.stat().finally(() => h.close())).catch(() => null);
      if (stat && Date.now() - stat.mtimeMs > staleMs) throw new Error(`HA config lock is stale: ${lockPath}`);
      if (attempt + 1 < attempts) await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
  throw new Error("HA config lock is busy");
}

/**
 * Serialize a read-modify-write of the HA config across processes.
 * @template T
 * @param {string} path
 * @param {(current: Record<string, any>) => T | Promise<T>} update
 * @returns {Promise<T>}
 */
export async function withFileLock(path, update, options) {
  const { handle, lockPath } = await acquireLock(path, options);
  try {
    const current = readHaConfig(path);
    const updated = await update(current);
    if (updated && typeof updated === "object") atomicWriteJson(path, updated);
    return updated;
  } finally {
    await handle.close();
    try {
      await unlink(lockPath);
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }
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
  if (!Array.isArray(group.entries) || !group.entries.some((entry) => entry?.state === "reachable" && entry.route === selection.route)) return "malformed artifact: selection is not in the selected group";
  return null;
}

/**
 * Merge an artifact's reachable routes into the HA config groups, keeping every
 * unrelated group and every unrelated field of a touched group.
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
