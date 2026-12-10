#!/usr/bin/env node
// Derive the context-budget policy once and check every runtime copy against it.
// The policy lives in references/threshold-policy.json; this script never compacts.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { withFileLock, readSettingsConfig } from "./lib/runtime-refresh.mjs";
import { atomicWriteJson } from "./preflight.mjs";
import { getInventorySnapshot } from "./lib/inventory-snapshot.mjs";
import { buildContextPreview, formatContextPreview } from "./lib/config-preview.mjs";
import { isEntrypoint } from "./lib/entrypoint.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SETTINGS = join(homedir(), ".pi", "agent", "settings.json");

// Pi prints a window as an exact integer when it is a whole multiple of the
// unit and with one decimal otherwise (pi-coding-agent dist/cli/list-models.js
// formatTokenCount). The display is therefore an interval, never a point: "1M"
// is exactly 1000000, "1.0M" is anything in [950000, 1050000). The policy uses
// the upper bound for the reserve, so the derived trigger is a guarantee for
// every window the display could mean, and the lower bound to judge a reserve.
export function parseCountBounds(value) {
  const match = /^([0-9]+)(?:\.([0-9]+))?([KM])?$/.exec(String(value ?? "").trim());
  if (!match) return null;
  const [, whole, fraction = "", unit] = match;
  const scale = unit === "M" ? 1e6 : unit === "K" ? 1e3 : 1;
  const exact = Math.round(Number(`${whole}.${fraction || "0"}`) * scale);
  const half = fraction ? scale / (2 * 10 ** fraction.length) : 0;
  return { lower: exact - half, exact, upper: exact + half, rounded: half > 0 };
}

// Every threshold is prompt-token occupancy (the input context), never total
// context with the completion: the output side is what the reserve covers.
// The native window is preserved and the reserve is subtracted exactly once,
// so prompt + reserved generation can never exceed it. The hard ceiling only
// tightens that bound; it never widens it.
// A generation budget is only usable when it is a real number strictly below
// the native window: at or above it, the reserve swallows the whole window and
// the trigger collapses to zero (compaction on every turn).
export function deriveForModel({ native, maxOut = null, maxOutSource = null, policy }) {
  if (!(native > 0)) return null;
  const issues = [];
  let generation = maxOut;
  let generationSource = maxOutSource;
  if (generation != null && !(Number.isFinite(generation) && generation > 0)) {
    issues.push({ code: "maxOut-invalid", maxOut: generation, source: generationSource });
    generation = null;
    generationSource = null;
  }
  // The operational target bounds what any generation budget may reserve. A
  // claim above native - target cannot be protected without breaking the prompt
  // ceiling, so the effective budget is capped locally: the claim is recorded,
  // never reported as a vendor limit we believe.
  const protectable = Math.max(0, native - policy.targetTriggerTokens);
  if (generation != null && protectable > 0 && generation >= native) {
    issues.push({ code: "maxOut-capped", maxOut: generation, source: generationSource, cap: protectable, provenance: "local-operational-cap" });
    generation = protectable;
    generationSource = "local-operational-cap";
  }
  const reserveFloor = Math.max(generation ?? 0, policy.reserveFloorTokens ?? 0);
  const reserve = Math.max(reserveFloor, protectable);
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
    // A route whose window cannot be read is reported, never silently dropped.
    if (!Number.isInteger(model.context) || model.context <= 0) {
      rows.push({ route: model.route, native: model.context ?? null, applicable: true, valid: false, issues: [{ code: "native-invalid", native: model.context ?? null }] });
      continue;
    }
    const derived = deriveForModel({
      native: model.context,
      maxOut: model.maxOut,
      maxOutSource: model.maxOutSource,
      policy,
    });
    if (derived) rows.push({ route: model.route, ...derived, ...(model.contextLower != null && model.contextLower < model.context ? { nativeLower: model.contextLower, nativeDisplay: model.contextDisplay } : {}) });
  }
  return rows;
}

// An active reserve that leaves no room for generation is invalid, independently
// of whether the derived policy itself could be resolved: a reserve at or above
// the native window collapses the trigger to zero and compacts on every turn.
// Only a known native window can judge a reserve; anything else stays unjudged.
export function invalidActiveReason(row, reserve) {
  if (row.applicable === false || reserve == null) return null;
  // The displayed window is an interval: judge against its lower bound, so a
  // reserve that could equal any possible window is never reported as safe.
  const native = Number.isFinite(row.nativeLower) && row.nativeLower > 0 ? row.nativeLower : row.native;
  if (!Number.isFinite(native) || native <= 0) return null;
  if (typeof reserve !== "number" || !Number.isFinite(reserve)) return "reserve-not-finite";
  if (reserve <= 0) return "reserve-not-positive";
  if (reserve >= native) return "reserve-not-below-native";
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
  let raw;
  try {
    raw = JSON.parse(readFileSync(join(root, "references", "threshold-policy.json"), "utf8"));
  } catch (error) {
    throw new Error(`threshold-policy is unreadable or not JSON: ${error.message}`);
  }
  const orchestration = raw.localOrchestration ?? {};
  const policy = { ...orchestration, hardCeilingTokens: orchestration.maxContextTokens, reserveFloorTokens: raw.defaults?.reserveFloor ?? 0 };
  // A malformed policy must never silently derive a trigger from undefined bounds.
  for (const key of ["hardCeilingTokens", "targetTriggerTokens", "preferredOperationalTokens", "delegationThresholdTokens", "reserveFloorTokens"]) {
    const value = policy[key];
    if (!Number.isInteger(value) || value < 0) throw new Error(`threshold-policy ${key} must be a non-negative integer, got ${JSON.stringify(value)}`);
  }
  if (policy.targetTriggerTokens >= policy.hardCeilingTokens) throw new Error(`threshold-policy targetTriggerTokens ${policy.targetTriggerTokens} must be below maxContextTokens ${policy.hardCeilingTokens}`);
  if (policy.minimumTriggerTokens != null && (!Number.isInteger(policy.minimumTriggerTokens) || policy.minimumTriggerTokens > policy.targetTriggerTokens)) {
    throw new Error(`threshold-policy minimumTriggerTokens ${policy.minimumTriggerTokens} must be an integer at or below targetTriggerTokens ${policy.targetTriggerTokens}`);
  }
  return policy;
}

// One metadata source for the policy: the runtime inventory. The dated gateway
// catalog holds exact windows, but the npm package excludes it, so preferring it
// made the same machine derive different reserves from a source checkout and from
// an installed package. The inventory is the runtime's own view and exists in
// both, so it is the only evidence the policy is allowed to read. Its display
// values are rounded ("1M" for 1048576); that loss is recorded, not corrected by
// a second source, and a normalized exact artifact needs the #62 decision first.
export function modelsFromInventory(inventory) {
  const models = Object.entries(inventory?.modelsMetadata ?? {}).map(([route, meta]) => {
    const context = parseCountBounds(meta.context);
    const maxOut = parseCountBounds(meta.maxOut);
    return {
      route,
      // The upper bound is the window the policy protects; the lower bound only judges a reserve.
      context: context?.upper ?? null,
      contextLower: context?.lower ?? null,
      contextDisplay: meta.context ?? null,
      maxOut: maxOut?.upper ?? null,
      maxOutSource: maxOut == null ? null : "pi --list-models",
    };
  });
  for (const model of models) model.nonGenerative = /(^|[-_/])embedding([-_/]|$)/i.test(model.route);
  return models;
}

async function liveModels({ refresh = true } = {}) {
  try {
    const { inventory } = await getInventorySnapshot({ refresh });
    return { status: "ok", models: modelsFromInventory(inventory) };
  } catch (error) {
    const detail = String(error?.stderr || error?.message || error).trim().split(/\r?\n/).at(-1);
    return { status: "unknown", models: [], reason: `the runtime inventory could not be read: ${detail}` };
  }
}

function remediation(route) {
  return `set a real output limit below the context window for ${route} in the runtime model registry or the gateway catalog, then re-run --apply`;
}

function parseArgs(args) {
  const value = (flag) => {
    const index = args.indexOf(flag);
    return index >= 0 ? args[index + 1] : undefined;
  };
  return { json: args.includes("--json"), check: args.includes("--check"), apply: args.includes("--apply"), preview: args.includes("--preview"), settings: value("--settings") ?? SETTINGS };
}

// One verdict per state, so text and JSON can never disagree about the exit code.
export function summarize(checked) {
  const count = (state) => checked.filter((item) => item.state === state).length;
  return {
    match: count("match"),
    drift: count("drift"),
    invalid: count("invalid"),
    unresolved: count("unresolved"),
    unknown: count("unknown"),
    notApplicable: count("not-applicable"),
  };
}

const summaryLine = (label, summary) => `${label}  match=${summary.match} drift=${summary.drift} invalid=${summary.invalid} unresolved=${summary.unresolved} unknown=${summary.unknown} not-applicable=${summary.notApplicable}`;

async function main() {
  const options = parseArgs(process.argv.slice(2));
  // In JSON mode every human line goes to stderr, so stdout stays one parseable document.
  const out = options.json ? console.error : console.log;
  const fail = (code, message) => {
    if (options.json) console.log(JSON.stringify({ ok: false, exitCode: 2, error: code, message }, null, 2));
    else console.error(`error  ${message}`);
    process.exitCode = 2;
  };

  // --preview is read-only: it must never reach the apply path. --preview +
  // --apply is a contradiction and fails before any inventory or settings read
  // that could write (the inventory snapshot may refresh the preflight cache,
  // the pre-existing MF-03 semantic; the settings file is never touched).
  if (options.preview && options.apply) {
    return fail("preview-apply-conflict", "--preview and --apply cannot be combined; preview writes nothing");
  }

  let policy;
  try {
    policy = readPolicy();
  } catch (error) {
    return fail("policy-invalid", error.message);
  }
  // --preview prefers a fresh inventory cache (no probe, no cache write);
  // only a stale/missing cache falls through to the live MF-03 acquisition,
  // which may refresh the preflight cache file — never the settings file.
  // Check/apply keep the historical live-probe semantics unchanged.
  const inventory = await liveModels({ refresh: !options.preview });
  if (inventory.status !== "ok") return fail("inventory-failed", inventory.reason);
  const rows = deriveContextPolicy({ policy, models: inventory.models });
  // An empty or unusable inventory is not a pass: nothing was verified.
  if (!rows.some((row) => row.applicable !== false && Number.isFinite(row.native) && row.native > 0)) {
    return fail("no-models", "no model with a usable context window was discovered; a green check would be a false negative");
  }

  let checked = [];
  let settingsConfig;
  if (options.check || options.apply || options.preview) {
    try {
      settingsConfig = readSettingsConfig(options.settings);
      checked = compareWithSettings(rows, settingsConfig);
    } catch (error) {
      return fail("settings-unreadable", `${error.message}: ${options.settings}`);
    }
  }

  let applied;
  let postApply;
  if (options.apply) {
    try {
      applied = await applyCompaction(options.settings, rows);
      postApply = compareWithSettings(rows, readSettingsConfig(options.settings));
    } catch (error) {
      return fail("apply-failed", `${error.message}: ${options.settings}`);
    }
    out(`applied  ${rows.filter((row) => row.valid !== false).length} model overrides; ${applied.repaired.length} unsafe overrides replaced; ${applied.removed.length} invalid overrides removed; ${applied.unresolved.length} unresolved left untouched; backup ${applied.backup}`);
    for (const route of applied.repaired) out(`repaired  ${route}  installed reserve left no generation headroom; set to the derived reserve`);
    for (const route of applied.removed) out(`removed  ${route}  reserve was at or above the native window; the global reserve applies again`);
    for (const route of applied.stillUnsafe) out(`unsafe  ${route}  the global reserve ${applied.globalReserve} leaves no generation headroom; fix settings.compaction.reserveTokens by hand`);
    for (const row of applied.unresolved) out(`unresolved  ${row.route}  ${row.issues?.[0]?.code ?? "invalid-metadata"}  ${remediation(row.route)}`);
  }

  const summary = summarize(checked);
  const postSummary = postApply ? summarize(postApply) : null;
  // The verdict is the state after --apply, the current state otherwise.
  const verdict = postSummary ?? summary;
  const preview = options.preview ? buildContextPreview({ checked, settings: settingsConfig }) : undefined;
  let exitCode;
  if (options.check || options.apply || options.preview) {
    exitCode = verdict.invalid > 0 ? 1 : 0;
    process.exitCode = exitCode;
  }

  if (options.json) {
    console.log(JSON.stringify({
      ok: exitCode === undefined || exitCode === 0,
      ...(exitCode === undefined ? {} : { exitCode }),
      policy,
      summary,
      rows,
      checked,
      ...(preview ? { preview } : {}),
      ...(applied ? { applied, postApply, postSummary } : {}),
    }, null, 2));
    return;
  }

  if (options.preview) {
    for (const line of formatContextPreview(preview).split("\n")) out(line);
    out(summaryLine("summary", summary));
    out(`check   ${exitCode === 0 ? "PASS" : "FAIL"} exit=${exitCode}${exitCode === 1 ? " (an active reserve leaves no generation headroom)" : ""}`);
    return;
  }

  out(`policy  ceiling=${policy.hardCeilingTokens} trigger=${policy.targetTriggerTokens} preferred=${policy.preferredOperationalTokens} delegation=${policy.delegationThresholdTokens} measure=${policy.measure ?? "promptTokens"}`);
  for (const row of rows) {
    const check = checked.find((item) => item.route === row.route);
    const suffix = check ? `  settings=${check.current ?? "null"} ${check.state}` : "";
    const provenance = `out=${row.maxOut ?? "unknown"}@${row.maxOutSource ?? "unknown"}`;
    if (row.applicable === false) {
      out(`${row.route}  native=${row.native}  N/A non-generative${suffix}`);
      continue;
    }
    if (row.valid === false) {
      out(`${row.route}  native=${row.native} ${provenance}  UNRESOLVED ${row.issues?.[0]?.code ?? "invalid-metadata"}${suffix}`);
      continue;
    }
    out(`${row.route}  native=${row.native} ${provenance} ceiling=${row.ceiling} trigger=${row.trigger} reserve=${row.reserve}${suffix}`);
  }
  out(summaryLine("summary", summary));
  if (postSummary) out(summaryLine("after", postSummary));
  if (options.check || options.apply || options.preview) out(`check   ${exitCode === 0 ? "PASS" : "FAIL"} exit=${exitCode}${exitCode === 1 ? " (an active reserve leaves no generation headroom)" : ""}`);
}

if (isEntrypoint(import.meta.url)) await main();
