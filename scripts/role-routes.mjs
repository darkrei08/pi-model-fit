// Role route normalization and runtime role-to-HA-group binding lookup.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const EFFORT = /:(off|minimal|low|medium|high|xhigh|max)$/;

export function normalizeRoleRoute(role) {
  const model = String(role?.model ?? "");
  const suffix = model.match(EFFORT)?.[1];
  return {
    ...role,
    model: suffix ? model.slice(0, -(suffix.length + 1)) : model,
    effort: role?.effort && role.effort !== "UNKNOWN" ? role.effort : suffix ?? role?.effort ?? null,
  };
}

export function normalizeRoleRoutes(roles = []) {
  return roles.map(normalizeRoleRoute);
}

export function loadRoleGroupMap(piDir) {
  if (!piDir) return {};
  try {
    const parsed = JSON.parse(readFileSync(join(piDir, "pi-ha-role-groups.json"), "utf8"));
    if (parsed?.roleGroups && typeof parsed.roleGroups === "object") return parsed.roleGroups;
  } catch {}
  return {};
}
