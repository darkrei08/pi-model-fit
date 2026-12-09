#!/usr/bin/env node
// Derive the context-budget policy once and check every runtime copy against it.
// The policy lives in references/threshold-policy.json; this script never compacts.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SETTINGS = join(homedir(), ".pi", "agent", "settings.json");

// pi --list-models prints decimal suffixes; the policy works in exact tokens.
export function parseCount(value) {
  const match = /^([0-9]+(?:\.[0-9]+)?)([KM])?$/.exec(String(value ?? "").trim());
  if (!match) return null;
  const n = Number(match[1]);
  return Math.round(match[2] === "M" ? n * 1e6 : match[2] === "K" ? n * 1e3 : n);
}

// Every threshold is prompt-token occupancy (the input context), never total
// context with the completion: the output side is what the reserve covers.
// The native window is preserved and the reserve is subtracted exactly once,
// so prompt + reserved generation can never exceed it. The hard ceiling only
// tightens that bound; it never widens it.
export function deriveForModel({ native, maxOut = null, policy }) {
  if (!(native > 0)) return null;
  const reserveFloor = Math.max(maxOut ?? 0, policy.reserveFloorTokens ?? 0);
  const reserve = Math.max(reserveFloor, native - policy.targetTriggerTokens);
  const trigger = native - reserve;
  return {
    native,
    ceiling: Math.min(trigger, policy.hardCeilingTokens),
    trigger,
    reserve,
    preferred: trigger >= policy.preferredOperationalTokens,
    delegable: trigger >= policy.delegationThresholdTokens,
  };
}

export function deriveContextPolicy({ policy, models }) {
  const rows = [];
  for (const model of models) {
    const derived = deriveForModel({ native: model.context, maxOut: model.maxOut, policy });
    if (derived) rows.push({ route: model.route, ...derived });
  }
  return rows;
}

// The installed settings carry one reserve per model; a missing override uses
// the global reserve. Compare, never write.
export function compareWithSettings(rows, settings) {
  const compaction = settings?.compaction ?? {};
  const globalReserve = compaction.reserveTokens ?? null;
  const overrides = compaction.modelOverrides ?? {};
  return rows.map((row) => {
    const current = overrides[row.route]?.reserveTokens ?? globalReserve;
    const state = current == null ? "unknown" : current === row.reserve ? "match" : "drift";
    return { route: row.route, expected: row.reserve, current, state };
  });
}

// Rewrite only the per-model reserves of known routes; every other setting,
// and every override of a route the inventory no longer lists, is preserved.
export function renderCompaction(rows, current) {
  const compaction = { ...(current?.compaction ?? {}) };
  const overrides = { ...(compaction.modelOverrides ?? {}) };
  for (const row of rows) overrides[row.route] = { ...(overrides[row.route] ?? {}), reserveTokens: row.reserve };
  return { ...compaction, modelOverrides: overrides };
}

export function readPolicy(root = ROOT) {
  const policy = JSON.parse(readFileSync(join(root, "references", "threshold-policy.json"), "utf8"));
  const orchestration = policy.localOrchestration ?? {};
  return { ...orchestration, hardCeilingTokens: orchestration.maxContextTokens, reserveFloorTokens: policy.defaults?.reserveFloor ?? 0 };
}

// The inventory prints rounded suffixes ("1M" for 1048576); the dated gateway
// catalog carries the exact values, so it wins where it has the route.
function newestCatalog(root = ROOT) {
  const dir = join(root, "references", "gateway-sync");
  const dates = readdirSync(dir).filter((date) => existsSync(join(dir, date, "catalog.json"))).sort();
  const latest = dates[dates.length - 1];
  return latest ? JSON.parse(readFileSync(join(dir, latest, "catalog.json"), "utf8")) : [];
}

function liveModels() {
  const inventory = JSON.parse(execFileSync(process.execPath, [join(ROOT, "scripts", "inventory.mjs"), "--json"], { encoding: "utf8" }));
  const exact = new Map(newestCatalog().map((row) => [row.route, row]));
  return Object.entries(inventory.modelsMetadata ?? {}).map(([route, meta]) => ({
    route,
    context: exact.get(route)?.context ?? parseCount(meta.context),
    maxOut: exact.get(route)?.maxOutput ?? parseCount(meta.maxOut),
  })).filter((model) => model.context);
}

function parseArgs(args) {
  const value = (flag) => {
    const index = args.indexOf(flag);
    return index >= 0 ? args[index + 1] : undefined;
  };
  return { json: args.includes("--json"), check: args.includes("--check"), apply: args.includes("--apply"), settings: value("--settings") ?? SETTINGS };
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const policy = readPolicy();
  const rows = deriveContextPolicy({ policy, models: liveModels() });
  const checked = options.check || options.apply
    ? compareWithSettings(rows, JSON.parse(readFileSync(options.settings, "utf8")))
    : [];
  if (options.apply) {
    const current = JSON.parse(readFileSync(options.settings, "utf8"));
    const backup = `${options.settings}.bak-context-policy-${new Date().toISOString().replace(/[:.]/g, "")}`;
    writeFileSync(backup, JSON.stringify(current, null, 2) + "\n");
    writeFileSync(options.settings, JSON.stringify({ ...current, compaction: renderCompaction(rows, current) }, null, 2) + "\n");
    console.log(`applied  ${rows.length} model overrides; backup ${backup}`);
  }
  if (options.json) {
    console.log(JSON.stringify({ policy, rows, checked }, null, 2));
    return;
  }
  console.log(`policy  ceiling=${policy.hardCeilingTokens} trigger=${policy.targetTriggerTokens} preferred=${policy.preferredOperationalTokens} delegation=${policy.delegationThresholdTokens} measure=${policy.measure ?? "promptTokens"}`);
  for (const row of rows) {
    const check = checked.find((item) => item.route === row.route);
    const suffix = check ? `  settings=${check.current ?? "null"} ${check.state}` : "";
    console.log(`${row.route}  native=${row.native} ceiling=${row.ceiling} trigger=${row.trigger} reserve=${row.reserve}${suffix}`);
  }
  const drift = checked.filter((item) => item.state !== "match");
  if (options.check) console.log(`check   ${drift.length} model overrides differ from the policy (advisory)`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
