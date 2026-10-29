#!/usr/bin/env node
// Compare local routing configuration against its authorities.
// Usage:
//   drift.mjs <path/to/models.json>            compare declared models against pi.dev
//   drift.mjs --ha [--pi-dir DIR] [--catalog FILE | --pi-catalog]
//                                               cross-check aliases, HA groups and the example matrix
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { checkCatalog, checkRoleGroups, collectRoleTargets, compareFailoverOrder } from "./ha-drift.mjs";
import { loadRoleGroups } from "./role-groups.mjs";

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function parseArgs(argv) {
  const options = { ha: false, piCatalog: false, piDir: process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent") };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const value = () => argv[++i];
    if (arg === "--ha") options.ha = true;
    else if (arg === "--pi-catalog") options.piCatalog = true;
    else if (arg === "--pi-dir") options.piDir = value();
    else if (arg === "--catalog") options.catalogPath = value();
    else if (!arg.startsWith("--") && !options.file) options.file = arg;
    else throw new Error(`unknown argument: ${arg}`);
  }
  return options;
}

function readCatalog(options) {
  if (options.catalogPath) {
    try {
      return { text: readFileSync(options.catalogPath, "utf8") };
    } catch (error) {
      return { skipped: `catalog file unreadable (${error.code ?? "error"})` };
    }
  }
  if (options.piCatalog) {
    try {
      return {
        text: execFileSync(process.env.PI_BIN ?? "pi", ["--list-models"], {
          encoding: "utf8",
          timeout: 30_000,
          maxBuffer: 2 * 1024 * 1024,
          stdio: ["ignore", "pipe", "pipe"],
        }),
      };
    } catch (error) {
      return { skipped: `pi --list-models failed (${error.code ?? "error"})` };
    }
  }
  return { skipped: "no catalog provided (use --catalog <file> or --pi-catalog)" };
}

function printHaDrift({ roleDrift, exampleDrift, catalog }) {
  for (const row of roleDrift) {
    const detail = row.kind === "role-target-not-in-group"
      ? `target ${row.target} not in group ${row.group} [${row.entries.join(", ")}]`
      : row.kind === "role-group-missing"
        ? `target ${row.target} has no bound HA group`
        : row.kind === "role-alias-missing"
          ? "role file has no model alias"
          : `alias ${row.alias} does not resolve to provider/model`;
    console.log(`DRIFT role ${row.role}: ${detail}`);
  }
  for (const row of exampleDrift) {
    if (row.kind === "example-group-missing") {
      console.log(`DRIFT ha-failover.example.json ${row.group}: group missing [live: ${row.live.join(", ")}]`);
      continue;
    }
    console.log(`DRIFT ha-failover.example.json ${row.group}: order [${row.example.join(", ")}] -> live [${row.live.join(", ")}]`);
  }
  for (const row of catalog.drift) {
    console.log(`DRIFT catalog ${row.group}: ${row.route} is not listed by pi --list-models`);
  }
  if (catalog.status !== "CHECKED") console.log(`SKIPPED catalog route check: ${catalog.reason}`);
  const total = roleDrift.length + exampleDrift.length + catalog.drift.length;
  if (total) console.log(`${total} HA drift(s)`);
  else if (catalog.status === "CHECKED") console.log("no HA drift");
  else console.log("no role/example drift; catalog check SKIPPED");
  return total;
}

function runHaDrift(options) {
  const extRoles = readJson(join(options.piDir, "pi-ext-roles", "settings.json"));
  const legacyRoles = (() => {
    try {
      return readJson(join(options.piDir, "pi-extensible-workflows", "settings.json"));
    } catch {
      return null;
    }
  })();
  const settings = {
    ...extRoles,
    modelAliases: { ...(extRoles?.modelAliases ?? {}), ...(legacyRoles?.modelAliases ?? {}) },
  };
  const ha = readJson(join(options.piDir, "ha.json"));
  const example = readJson(join(options.piDir, "ha-failover.example.json"));
  const roleGroups = loadRoleGroups(options.piDir);
  const roleTargets = collectRoleTargets({ piDir: options.piDir, settings });

  const roleDrift = checkRoleGroups({ roleTargets, roleGroups, ha });
  const exampleDrift = compareFailoverOrder({ live: ha, example });
  const catalogRead = readCatalog(options);
  const catalog = catalogRead.skipped
    ? { status: "SKIPPED", reason: catalogRead.skipped, drift: [] }
    : checkCatalog({ ha, catalogText: catalogRead.text });

  console.log(`HA role targets: ${roleTargets.length}; groups: ${Object.keys(ha?.groups ?? {}).length}`);
  const total = printHaDrift({ roleDrift, exampleDrift, catalog });
  return total === 0 ? 0 : 1;
}

async function runModelsDrift(file) {
  const providers = JSON.parse(readFileSync(file, "utf8")).providers ?? {};
  let drift = 0;
  for (const [provider, { models = [] }] of Object.entries(providers)) {
    if (!models.length) continue;
    const res = await fetch(`https://pi.dev/api/models/providers/${provider}`, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) { console.log(`${provider}: pi.dev HTTP ${res.status}, skipped`); continue; }
    const official = await res.json();
    for (const m of models) {
      const o = official[m.id];
      if (!o) { console.log(`DRIFT ${provider}/${m.id}: not on pi.dev`); drift++; continue; }
      const diffs = [];
      for (const k of ["input", "output", "cacheRead", "cacheWrite"]) if (m.cost && m.cost[k] !== o.cost[k]) diffs.push(`cost.${k} ${m.cost[k]} -> ${o.cost[k]}`);
      if (!m.cost) diffs.push(`cost missing (official ${o.cost.input}/${o.cost.output})`);
      if (m.contextWindow !== o.contextWindow) diffs.push(`contextWindow ${m.contextWindow} -> ${o.contextWindow}`);
      const lv = (map) => Object.entries(map ?? {}).filter(([, v]) => v !== null).map(([k]) => k).sort().join(",");
      if (m.thinkingLevelMap && lv(m.thinkingLevelMap) !== lv(o.thinkingLevelMap)) diffs.push(`levels [${lv(m.thinkingLevelMap)}] -> [${lv(o.thinkingLevelMap)}]`);
      if (diffs.length) { console.log(`DRIFT ${provider}/${m.id}: ${diffs.join("; ")}`); drift++; }
    }
  }
  console.log(drift ? `${drift} model(s) drift from pi.dev` : "no drift from pi.dev");
  return drift ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options.ha) {
      process.exit(runHaDrift(options));
    }
    if (!options.file) {
      console.error("usage: drift.mjs <models.json> | drift.mjs --ha [--pi-dir DIR] [--catalog FILE | --pi-catalog]");
      process.exit(2);
    }
    process.exit(await runModelsDrift(options.file));
  } catch (error) {
    console.error(`drift check failed: ${error instanceof Error ? error.message : "unknown error"}`);
    process.exit(2);
  }
}
