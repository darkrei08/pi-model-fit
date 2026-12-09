// Pure runtime-refresh decision logic, shared by the Pi extension and the CLI.
// Behavior is ported from extensions/runtime-model-refresh.mjs on the
// feat/runtime-model-refresh-extension branch; the Pi wiring stays in the
// extension so this part is deterministic and testable without a runtime.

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
