#!/usr/bin/env node
// Read the live role-to-HA-group map. Missing or malformed input is an error, never an empty map.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export function loadRoleGroups(piDir, path = join(piDir, "pi-ha-role-groups.json")) {
  let raw;
  try {
    raw = readFileSync(path, "utf8");
  } catch (error) {
    throw new Error(`cannot read ${path}: ${error.code ?? error.message}`, { cause: error });
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`malformed JSON in ${path}: ${error.message}`, { cause: error });
  }
  const groups = parsed?.roleGroups;
  if (!groups || typeof groups !== "object" || Array.isArray(groups)) {
    throw new Error(`malformed ${path}: missing roleGroups object`);
  }
  for (const [role, group] of Object.entries(groups)) {
    if (typeof group !== "string" || group.length === 0) {
      throw new Error(`malformed ${path}: role "${role}" must map to a group name`);
    }
  }
  return groups;
}
