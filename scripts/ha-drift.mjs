#!/usr/bin/env node
// Cross-reference role alias targets, the live HA matrix, the tracked example matrix and the Pi catalog.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseModelList, parseRoute } from "./preflight.mjs";

export function resolveAlias(aliases, name) {
  let ref = name;
  let effort;
  for (let i = 0; i < 10 && ref in aliases; i += 1) {
    const [target, aliasEffort] = String(aliases[ref]).split(/:(?=[^:/]*$)/);
    ref = target;
    effort ??= aliasEffort; // outermost effort wins, same as inventory.mjs
  }
  const route = effort ? `${ref}:${effort}` : ref;
  const parsed = parseRoute(route);
  return {
    alias: name,
    route,
    id: parsed?.id ?? null,
    provider: parsed?.provider ?? null,
    model: parsed?.model ?? null,
    effort: parsed?.effort ?? null,
  };
}

export function collectRoleTargets({ piDir, settings }) {
  const roleDir = [join(piDir, "pi-ext-roles", "roles"), join(piDir, "pi-extensible-workflows", "roles")]
    .find((candidate) => existsSync(candidate));
  if (!roleDir) return [];
  const aliases = settings?.modelAliases ?? {};
  return readdirSync(roleDir)
    .filter((file) => file.endsWith(".md"))
    .map((file) => {
      const match = /^model:\s*(.+)$/m.exec(readFileSync(join(roleDir, file), "utf8"));
      const alias = match?.[1].trim() ?? null;
      return {
        role: file.slice(0, -3),
        alias,
        target: alias ? resolveAlias(aliases, alias) : null,
      };
    });
}

const entryRoutes = (group) => (group?.entries ?? []).map((entry) => String(entry?.id ?? entry));

export function checkRoleGroups({ roleTargets, roleGroups, ha }) {
  const drift = [];
  for (const { role, alias, target } of roleTargets) {
    if (!alias) {
      drift.push({ kind: "role-alias-missing", role });
      continue;
    }
    if (!target?.id) {
      drift.push({ kind: "role-alias-unresolved", role, alias, target: target?.route ?? null });
      continue;
    }
    const groupId = roleGroups[role];
    if (!groupId) {
      drift.push({ kind: "role-group-missing", role, target: target.route });
      continue;
    }
    const routes = entryRoutes(ha?.groups?.[groupId]);
    const ids = routes.map((route) => parseRoute(route)?.id).filter(Boolean);
    if (!ids.includes(target.id)) {
      drift.push({
        kind: "role-target-not-in-group",
        role,
        group: groupId,
        target: target.route,
        entries: routes,
      });
    }
  }
  return drift;
}

export function compareFailoverOrder({ live, example }) {
  const drift = [];
  for (const [groupId, group] of Object.entries(live?.groups ?? {})) {
    const liveRoutes = entryRoutes(group);
    const exampleGroup = example?.groups?.[groupId];
    if (!exampleGroup) {
      drift.push({ kind: "example-group-missing", group: groupId, live: liveRoutes });
      continue;
    }
    const exampleRoutes = entryRoutes(exampleGroup);
    if (liveRoutes.join("\u0000") !== exampleRoutes.join("\u0000")) {
      drift.push({ kind: "example-order-drift", group: groupId, live: liveRoutes, example: exampleRoutes });
    }
  }
  return drift;
}

export function checkCatalog({ ha, catalogText }) {
  if (typeof catalogText !== "string") {
    return { status: "SKIPPED", reason: "no pi --list-models catalog provided", drift: [] };
  }
  const { rows } = parseModelList(catalogText);
  if (rows.length === 0) {
    return { status: "SKIPPED", reason: "pi --list-models catalog is empty or unparseable", drift: [] };
  }
  const available = new Set(rows.map((row) => row.id));
  const drift = [];
  for (const [groupId, group] of Object.entries(ha?.groups ?? {})) {
    for (const route of entryRoutes(group)) {
      const parsed = parseRoute(route);
      if (!parsed) {
        drift.push({ kind: "invalid-route", group: groupId, route });
        continue;
      }
      if (!available.has(parsed.id)) drift.push({ kind: "route-not-in-catalog", group: groupId, route });
    }
  }
  return { status: "CHECKED", drift };
}
