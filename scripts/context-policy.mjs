#!/usr/bin/env node
// Derive the context-budget policy once and check every runtime copy against it.
// The policy lives in references/threshold-policy.json; this script never compacts.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { withFileLock, readSettingsConfig } from "./lib/runtime-refresh.mjs";
import { atomicWriteJson } from "./preflight.mjs";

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
// A generation budget is only usable when it is a real number strictly below
// the native window: at or above it, the reserve swallows the whole window and
// the trigger collapses to zero (compaction on every turn).
export function deriveForModel({ native, maxOut = null, maxOutSource = null, fallbackMaxOut = null, fallbackMaxOutSource = null, policy }) {
  if (!(native > 0)) return null;
  const usable = (value) => Number.isFinite(value) && value > 0 && value < native;
  const issues = [];
  let generation = maxOut;
  let generationSource = maxOutSource;
  if (generation != null && !(Number.isFinite(generation) && generation > 0)) {
    issues.push({ code: "maxOut-invalid", maxOut: generation, source: generationSource });
    generation = null;
    generationSource = null;
  }
  if (generation != null && generation >= native) {
    if (usable(fallbackMaxOut)) {
      issues.push({ code: "maxOut-not-below-native", maxOut: generation, source: generationSource, resolution: "fallback", fallbackMaxOut, fallbackMaxOutSource });
      generation = fallbackMaxOut;
      generationSource = fallbackMaxOutSource;
    } else {
      issues.push({ code: "maxOut-not-below-native", maxOut: generation, source: generationSource, resolution: "unresolved" });
      return { native, maxOut: generation, maxOutSource: generationSource, valid: false, issues };
    }
  }
  const reserveFloor = Math.max(generation ?? 0, policy.reserveFloorTokens ?? 0);
  const reserve = Math.max(reserveFloor, native - policy.targetTriggerTokens);
  const trigger = native - reserve;
  if (!(trigger > 0) || reserve >= native) {
    issues.push({ code: "trigger-not-positive", native, reserve, trigger });
    return { native, maxOut: generation, maxOutSource: generationSource, valid: false, issues };
  }
  const derived = {
    native,
    maxOut: generation,
    maxOutSource: generationSource,
    ceiling: Math.min(trigger, policy.hardCeilingTokens),
    trigger,
    reserve,
    preferred: trigger >= policy.preferredOperationalTokens,
    delegable: trigger >= policy.delegationThresholdTokens,
    valid: true,
  };
  if (issues.length) derived.issues = issues;
  return derived;
}

export function deriveContextPolicy({ policy, models }) {
  const rows = [];
  for (const model of models) {
    // The catalog has no capability field: a non-generative route is recognised
    // by the vendor's own name. It gets no compaction policy at all.
    if (model.nonGenerative) {
      rows.push({ route: model.route, native: model.context ?? null, applicable: false, valid: false, issues: [{ code: "non-generative" }] });
      continue;
    }
    const derived = deriveForModel({
      native: model.context,
      maxOut: model.maxOut,
      maxOutSource: model.maxOutSource,
      fallbackMaxOut: model.fallbackMaxOut,
      fallbackMaxOutSource: model.fallbackMaxOutSource,
      policy,
    });
    if (derived) rows.push({ route: model.route, ...derived });
  }
  return rows;
}

// An active reserve that leaves no room for generation is invalid, independently
// of whether the derived policy itself could be resolved: a reserve at or above
// the native window collapses the trigger to zero and compacts on every turn.
// Only a known native window can judge a reserve; anything else stays unjudged.
export function invalidActiveReason(row, reserve) {
  if (row.applicable === false || reserve == null) return null;
  if (!Number.isFinite(row.native) || row.native <= 0) return null;
  if (typeof reserve !== "number" || !Number.isFinite(reserve)) return "reserve-not-finite";
  if (reserve <= 0) return "reserve-not-positive";
  if (reserve >= row.native) return "reserve-not-below-native";
  return null;
}

// The installed settings carry one reserve per model; a missing override uses
// the global reserve. Compare, never write.
export function compareWithSettings(rows, settings) {
  const compaction = settings?.compaction ?? {};
  const globalReserve = compaction.reserveTokens ?? null;
  const overrides = compaction.modelOverrides ?? {};
  return rows.map((row) => {
    const override = overrides[row.route];
    const current = override?.reserveTokens ?? globalReserve;
    if (row.applicable === false) {
      return { route: row.route, expected: null, current, state: "not-applicable", reason: "non-generative" };
    }
    // Unsafe installed settings outrank policy ambiguity: they are a real
    // runtime failure even when the provider metadata does not resolve.
    const unsafe = invalidActiveReason(row, current);
    if (unsafe) {
      return { route: row.route, expected: row.valid === false ? null : row.reserve, current, state: "invalid", reason: unsafe };
    }
    // An invalid row has no expected reserve: never report it as matching,
    // even when the installed override happens to equal the native window.
    if (row.valid === false) {
      return { route: row.route, expected: null, current, state: "unresolved", reason: row.issues?.[0]?.code ?? "invalid-metadata" };
    }
    const state = current == null ? "unknown" : current === row.reserve ? "match" : "drift";
    return { route: row.route, expected: row.reserve, current, state };
  });
}

// Rewrite only the per-model reserves of known routes; every other setting,
// and every override of a route the inventory no longer lists, is preserved.
// An invalid reserve is removed field by field: the rest of the override is
// the operator's configuration, so the object goes only when it is left empty.
export function renderCompaction(rows, current) {
  const compaction = { ...(current?.compaction ?? {}) };
  const overrides = { ...(compaction.modelOverrides ?? {}) };
  for (const row of rows) {
    const override = overrides[row.route];
    if (row.valid === false) {
      // Drop an active invalid override so the global reserve applies again;
      // a valid override is never touched, and a second run removes nothing.
      if (override && typeof override === "object" && invalidActiveReason(row, override.reserveTokens)) {
        const next = { ...override };
        delete next.reserveTokens;
        if (Object.keys(next).length === 0) delete overrides[row.route];
        else overrides[row.route] = next;
      }
      continue;
    }
    overrides[row.route] = { ...(override ?? {}), reserveTokens: row.reserve };
  }
  return { ...compaction, modelOverrides: overrides };
}

// One transaction: lock, read, validate, back up, atomically replace. A failed
// validation or write leaves the original settings untouched.
export async function applyCompaction(settingsPath, rows, { now = new Date(), lock } = {}) {
  let summary;
  await withFileLock(settingsPath, (current) => {
    const backup = `${settingsPath}.bak-context-policy-${now.toISOString().replace(/[:.]/g, "")}`;
    atomicWriteJson(backup, current);
    const before = current.compaction?.modelOverrides ?? {};
    const unsafe = rows.filter((row) => invalidActiveReason(row, before[row.route]?.reserveTokens) != null);
    const next = { ...current, compaction: renderCompaction(rows, current) };
    const effective = (route) => next.compaction?.modelOverrides?.[route]?.reserveTokens ?? next.compaction?.reserveTokens;
    summary = {
      backup,
      repaired: unsafe.filter((row) => row.valid !== false).map((row) => row.route),
      removed: unsafe.filter((row) => row.valid === false).map((row) => row.route),
      unresolved: rows.filter((row) => row.valid === false && row.applicable !== false),
      stillUnsafe: rows.filter((row) => invalidActiveReason(row, effective(row.route)) != null).map((row) => row.route),
      globalReserve: next.compaction?.reserveTokens ?? null,
    };
    return next;
  }, { read: readSettingsConfig, ...lock });
  return summary;
}

export function readPolicy(root = ROOT) {
  const policy = JSON.parse(readFileSync(join(root, "references", "threshold-policy.json"), "utf8"));
  const orchestration = policy.localOrchestration ?? {};
  return { ...orchestration, hardCeilingTokens: orchestration.maxContextTokens, reserveFloorTokens: policy.defaults?.reserveFloor ?? 0 };
}

// The inventory prints rounded suffixes ("1M" for 1048576); the dated gateway
// catalog carries the exact values, so it wins where it has the route.
export function newestCatalog(root = ROOT) {
  const dir = join(root, "references", "gateway-sync");
  // The npm package excludes the dated gateway sync; the inventory alone is enough there.
  if (!existsSync(dir)) return [];
  const dates = readdirSync(dir).filter((date) => existsSync(join(dir, date, "catalog.json"))).sort();
  const latest = dates[dates.length - 1];
  return latest ? JSON.parse(readFileSync(join(dir, latest, "catalog.json"), "utf8")) : [];
}

function liveModels() {
  const inventory = JSON.parse(execFileSync(process.execPath, [join(ROOT, "scripts", "inventory.mjs"), "--json"], { encoding: "utf8" }));
  const exact = new Map(newestCatalog().map((row) => [row.route, row]));
  const models = Object.entries(inventory.modelsMetadata ?? {}).map(([route, meta]) => {
    const catalog = exact.get(route);
    // The inventory is the runtime's view (rounded suffixes) and a second
    // metadata source for the generation budget when the catalog's vendor
    // claim is not below the window. It is not vendor-independent: the runtime
    // registry and the catalog can both derive from the same upstream.
    const runtimeMaxOut = parseCount(meta.maxOut);
    const runtimeSource = runtimeMaxOut == null ? null : "pi --list-models";
    if (!catalog) return { route, context: parseCount(meta.context), maxOut: runtimeMaxOut, maxOutSource: runtimeSource };
    if (catalog.maxOutput == null) return { route, context: catalog.context, maxOut: runtimeMaxOut, maxOutSource: runtimeSource };
    return {
      route,
      context: catalog.context,
      maxOut: catalog.maxOutput,
      maxOutSource: "gateway-catalog",
      fallbackMaxOut: runtimeMaxOut,
      fallbackMaxOutSource: runtimeSource,
    };
  }).filter((model) => model.context);
  for (const model of models) model.nonGenerative = /(^|[-_/])embedding([-_/]|$)/i.test(model.route);
  return models;
}

function remediation(route) {
  return `set a real output limit below the context window for ${route} in the runtime model registry or the gateway catalog, then re-run --apply`;
}

function parseArgs(args) {
  const value = (flag) => {
    const index = args.indexOf(flag);
    return index >= 0 ? args[index + 1] : undefined;
  };
  return { json: args.includes("--json"), check: args.includes("--check"), apply: args.includes("--apply"), settings: value("--settings") ?? SETTINGS };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const policy = readPolicy();
  const rows = deriveContextPolicy({ policy, models: liveModels() });
  const checked = options.check || options.apply
    ? compareWithSettings(rows, readSettingsConfig(options.settings))
    : [];
  let applied;
  if (options.apply) {
    applied = await applyCompaction(options.settings, rows);
    console.log(`applied  ${rows.filter((row) => row.valid !== false).length} model overrides; ${applied.repaired.length} unsafe overrides replaced; ${applied.removed.length} invalid overrides removed; ${applied.unresolved.length} unresolved left untouched; backup ${applied.backup}`);
    for (const route of applied.repaired) console.log(`repaired  ${route}  installed reserve left no generation headroom; set to the derived reserve`);
    for (const route of applied.removed) console.log(`removed  ${route}  reserve was at or above the native window; the global reserve applies again`);
    for (const route of applied.stillUnsafe) console.log(`unsafe  ${route}  the global reserve ${applied.globalReserve} leaves no generation headroom; fix settings.compaction.reserveTokens by hand`);
    for (const row of applied.unresolved) console.log(`unresolved  ${row.route}  ${row.issues?.[0]?.code ?? "invalid-metadata"}  ${remediation(row.route)}`);
  }
  if (options.json) {
    console.log(JSON.stringify({ policy, rows, checked, ...(applied ? { applied } : {}) }, null, 2));
    return;
  }
  console.log(`policy  ceiling=${policy.hardCeilingTokens} trigger=${policy.targetTriggerTokens} preferred=${policy.preferredOperationalTokens} delegation=${policy.delegationThresholdTokens} measure=${policy.measure ?? "promptTokens"}`);
  for (const row of rows) {
    const check = checked.find((item) => item.route === row.route);
    const suffix = check ? `  settings=${check.current ?? "null"} ${check.state}` : "";
    const provenance = `out=${row.maxOut ?? "unknown"}@${row.maxOutSource ?? "unknown"}`;
    if (row.applicable === false) {
      console.log(`${row.route}  native=${row.native}  N/A non-generative${suffix}`);
      continue;
    }
    if (row.valid === false) {
      console.log(`${row.route}  native=${row.native} ${provenance}  UNRESOLVED ${row.issues?.[0]?.code ?? "invalid-metadata"}${suffix}`);
      continue;
    }
    console.log(`${row.route}  native=${row.native} ${provenance} ceiling=${row.ceiling} trigger=${row.trigger} reserve=${row.reserve}${suffix}`);
  }
  const drift = checked.filter((item) => item.state !== "match" && item.state !== "not-applicable");
  const unresolved = checked.filter((item) => item.state === "unresolved");
  const invalid = checked.filter((item) => item.state === "invalid");
  if (options.check) {
    console.log(`check   ${drift.length} model overrides differ from the policy (advisory), ${unresolved.length} unresolved, ${invalid.length} invalid active`);
    if (invalid.length) process.exitCode = 1;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
