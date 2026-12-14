#!/usr/bin/env node
// Role snapshot publisher (pi-model-fit#322, contract pi-herdr-orchestration#383).
//
// Publishes <agentDir>/pi-model-fit/snapshot.json {schemaVersion:1,
// generatedAt, ttlMs, roles:{<role>:{provider,model,eligible,effort?,
// entitlement,reason?}}} (object map, discovery order; pi-ext-roles
// consumer contract). Authorization reuses ONLY existing
// authorities: selectRoute gate 7 (quotaVerdict) decides quota entitlement,
// cache-policy quotaEntryFresh owns freshness, quota-remaining owns
// evidence acquisition, inventory-snapshot owns the one-acquisition
// inventory. buildQuotaSnapshot ceilings and catalog reachability are
// NEVER authorization here, and this script never writes a lease: held
// leases enter only as an optional read-only heldPctFromLeases input when
// a caller passes a leases source in.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { isEntrypoint } from "./lib/entrypoint.mjs";
import { selectRoute } from "./lib/selector.mjs";
import { deriveRuntimeHealth } from "./lib/command-registry.mjs";
import { getQuotaEvidenceSnapshot as defaultGetQuotaSnapshot, QUOTA_SNAPSHOT_TTL_MS } from "./lib/quota-remaining.mjs";
import { getInventorySnapshot as defaultGetInventorySnapshot } from "./lib/inventory-snapshot.mjs";
import { withFileLock } from "./lib/runtime-refresh.mjs";
import { heldPctFromLeases } from "./lib/reservations.mjs";
import { buildMatrixRows } from "./matrix.mjs";
import { parseCountBounds } from "./context-policy.mjs";
import { effectiveSavedRouting, readProfilePins, readProfilesStore, resolveProfileRouting } from "./agent-routing.mjs";

const ROOT = join(import.meta.dirname, "..");
function readJsonFile(path) { try { return JSON.parse(readFileSync(path, "utf8")); } catch { return null; } }
// Pins from the SAME authorities fit select uses (registry deriveFitPins):
// gentle-pi profile pins/saved models inverted through agent-routing.json.
function derivePins(deps, env) {
  if (deps.pins !== undefined) return deps.pins;
  try {
    const cwd = deps.cwd ?? process.cwd();
    const configHome = deps.configHome ?? env.GENTLE_PI_CONFIG_HOME ?? join(homedir(), ".pi", "gentle-ai");
    const store = readProfilesStore(configHome);
    const routing = resolveProfileRouting(readProfilePins(cwd), store);
    const savedPath = join(configHome, "models.json");
    const { saved } = effectiveSavedRouting({
      winner: routing.winner, store, modelsExists: existsSync(savedPath),
      project: readJsonFile(join(cwd, ".pi", "gentle-ai", "models.json")),
      global: readJsonFile(savedPath) ?? {},
    });
    const mapping = readJsonFile(join(ROOT, "references", "agent-routing.json"))?.agents ?? {};
    const pins = {};
    for (const [agent, role] of Object.entries(mapping)) {
      const entry = saved?.[agent];
      const model = typeof entry === "string" ? entry : entry?.model;
      if (model) pins[role] = model;
    }
    return pins;
  } catch { return {}; }
}

const THINKING_LEVELS = new Set(["off", "minimal", "low", "medium", "high", "xhigh", "max"]);
const toMs = (v) => {
  if (v == null) return null;
  if (v instanceof Date) return Number.isFinite(v.getTime()) ? v.getTime() : null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const ms = Date.parse(String(v));
  return Number.isFinite(ms) ? ms : null;
};
const iso = (ms) => (ms == null ? null : new Date(ms).toISOString());

function parseExpiry(raw, where) {
  if (raw == null || raw === "") return null;
  const ms = typeof raw === "number" && Number.isFinite(raw) ? raw : toMs(raw);
  if (ms == null) throw new Error(`invalid evidence expiry (${where}): ${String(raw)}`);
  return ms;
}

// Every effective evidence expiry: explicit entry expiries, window
// resets, the shared quota snapshot cache expiry, inventory provenance.
function collectExpiries({ quotaEvidenceByDomain, quotaByBillingPool, quotaSnapshot, provenance, evidenceExpiresAt }) {
  const out = [];
  const push = (raw, where) => { const ms = parseExpiry(raw, where); if (ms != null) out.push(ms); };
  for (const [domain, entry] of Object.entries(quotaEvidenceByDomain ?? {})) {
    if (!entry || typeof entry !== "object") continue;
    push(entry.expiresAt ?? entry.expires_at ?? entry.resetAt, `domain=${domain}`);
    push(entry.expiresAtMs, `domain=${domain}`);
    for (const w of entry.windows ?? []) push(w?.resetAt ?? w?.reset_at ?? w?.resetsAt, `domain=${domain} window=${w?.key ?? "?"}`);
  }
  for (const [key, entry] of Object.entries(quotaByBillingPool ?? {})) {
    if (!entry || typeof entry !== "object") continue;
    push(entry.expiresAt ?? entry.expires_at ?? entry.resetAt, `pool=${key}`);
    push(entry.expiresAtMs, `pool=${key}`);
    for (const w of entry.windows ?? []) push(w?.resetAt ?? w?.reset_at ?? w?.resetsAt, `pool=${key} window=${w?.key ?? "?"}`);
  }
  if (quotaSnapshot) {
    push(quotaSnapshot.cacheExpiresAt ?? quotaSnapshot.expiresAt, "quota-snapshot");
    const acq = toMs(quotaSnapshot.acquiredAt);
    if (acq != null) out.push(acq + QUOTA_SNAPSHOT_TTL_MS);
    else if (quotaSnapshot.acquiredAt != null) throw new Error(`invalid evidence expiry (quota-snapshot acquiredAt): ${String(quotaSnapshot.acquiredAt)}`);
  }
  push(provenance?.expiresAt, "provenance");
  for (const raw of evidenceExpiresAt ?? []) push(raw, "evidenceExpiresAt");
  return out;
}

// Read-only held-lease input, only when a leases source is passed in.
// A verdict object may be supplied directly (heldPctFromLeases result);
// a raw leases array is reduced through heldPctFromLeases, never written.
function deriveQuotaReservations(deps, nowMs) {
  if (deps.quotaReservations !== undefined) return deps.quotaReservations;
  if (deps.heldPctFromLeases !== undefined) return deps.heldPctFromLeases;
  if (deps.leases !== undefined) {
    const verdict = heldPctFromLeases(deps.leases, nowMs);
    return verdict.valid ? { valid: true, heldPct: verdict.heldPct } : verdict;
  }
  return undefined;
}

function supportedEffortOf(row) {
  const raw = row?.supportedEfforts ?? row?.thinkingLevels ?? row?.supportedThinkingLevels ?? row?.thinking_levels;
  if (!Array.isArray(raw)) return undefined;
  const levels = raw.filter((l) => typeof l === "string" && THINKING_LEVELS.has(l));
  const requested = row?.effort;
  return typeof requested === "string" && THINKING_LEVELS.has(requested) && levels.includes(requested) ? requested : undefined;
}

const entitlementOf = (status) => (status === "pass" ? "PASS" : status === "fail" ? "FAIL" : "UNKNOWN");

function boundRoleNames({ roles, rows, pins }) {
  if (Array.isArray(roles) && roles.length) {
    return roles.map((r) => (typeof r === "string" ? r : r?.role)).filter(Boolean);
  }
  const names = [];
  for (const row of rows ?? []) {
    const name = String(row?.role ?? "").replace(/^alias:/, "");
    if (name && !names.includes(name)) names.push(name);
  }
  for (const name of Object.keys(pins ?? {})) if (!names.includes(name)) names.push(name);
  return names;
}

// Pure build over already-acquired evidence (deps seams mirror neighboring
// tests: injected rows/quota evidence, quotaFreshThisOperation default
// false because injected evidence was not acquired this operation).
export function buildRoleSnapshot({
  rows = [],
  roles = undefined,
  pins = {},
  plans = undefined,
  provenance = null,
  quotaEvidenceByDomain = {},
  quotaByBillingPool = undefined,
  quotaSnapshot = null,
  quotaFreshThisOperation = false,
  quotaReservations = undefined,
  leases = undefined,
  heldPctFromLeases: heldVerdict = undefined,
  requirements = undefined,
  contextWindows = undefined,
  capabilitiesByRoute = undefined,
  benchmarks = undefined,
  runtimeHealthByDomain = undefined,
  runtimeHealthByRoute = undefined,
  evidenceExpiresAt = undefined,
  generatedAt = undefined,
  now = undefined,
} = {}) {
  const nowMs = toMs(now) ?? Date.now();
  const generatedMs = generatedAt !== undefined ? toMs(generatedAt) : nowMs;
  if (generatedMs == null) throw new Error(`invalid generatedAt: ${String(generatedAt)}`);
  if (generatedMs > nowMs) throw new Error(`future generatedAt rejected: ${iso(generatedMs)} is after now ${iso(nowMs)}`);
  const expiries = collectExpiries({ quotaEvidenceByDomain, quotaByBillingPool, quotaSnapshot, provenance, evidenceExpiresAt });
  let ttlMs = QUOTA_SNAPSHOT_TTL_MS;
  // Past expiries from stale-marked evidence (old acquiredAt + TTL, passed
  // window resets: quota-remaining refresh-failure shape) must not abort
  // the publish: gate 7 surfaces them as UNKNOWN. Malformed expiries still
  // throw in collectExpiries. With no future expiry, ttlMs keeps the
  // positive cap instead of 0.
  const futureExpiries = expiries.filter((ms) => ms > generatedMs);
  if (futureExpiries.length) {
    // Effective quota evidence also expires at the shared snapshot TTL, so
    // an explicit later expiry caps at it, never replaces it.
    ttlMs = Math.min(Math.min(...futureExpiries), generatedMs + QUOTA_SNAPSHOT_TTL_MS) - generatedMs;
  }
  const reservations = deriveQuotaReservations({ quotaReservations, leases, heldPctFromLeases: heldVerdict }, nowMs);
  const names = boundRoleNames({ roles, rows, pins });
  const generatedIso = iso(generatedMs);

  const entries = names.map((role) => {
    const result = selectRoute({
      rows,
      role,
      requirements: requirements ?? { billing: "any" },
      pins,
      plans,
      provenance,
      quotaEvidenceByDomain,
      quotaFreshThisOperation,
      contextWindows,
      capabilitiesByRoute,
      benchmarks,
      ...(runtimeHealthByDomain !== undefined ? { runtimeHealthByDomain } : {}),
      ...(runtimeHealthByRoute !== undefined ? { runtimeHealthByRoute } : {}),
      now: nowMs,
      ...(quotaByBillingPool !== undefined ? { quotaByBillingPool } : {}),
      ...(reservations !== undefined ? { quotaReservations: reservations } : {}),
    });
    const candidates = result.candidates ?? [];
    const gate7Of = (c) => c?.gates?.find((g) => g.gate === "quota-policy");
    const pinRoute = typeof pins?.[role] === "string" ? pins[role] : pins?.[role]?.route ?? pins?.[role]?.model ?? null;
    const pinCandidate = pinRoute != null ? candidates.find((c) => String(c.route) === String(pinRoute)) ?? null : null;
    // Diverges from selectRoute (absent pin => pinNotice, selection proceeds
    // from rows): a publisher must never silently substitute another route
    // for a named pin, so an absent pin blocks with a typed negative entry.
    if (pinRoute != null && !pinCandidate) {
      return [role, { provider: null, model: null, eligible: false, entitlement: "UNKNOWN", reason: `pin-route-absent: pin route ${String(pinRoute)} not found among candidates for role ${role}` }];
    }
    // A pin never authorizes: eligible only when the pin candidate itself
    // passes every mandatory gate (gate 7 included).
    const subject = pinCandidate ?? candidates[0] ?? null;
    const passes = (c) => Boolean(c) && c.passes === true && gate7Of(c)?.status === "pass";
    const eligibleCandidate = pinCandidate
      ? (passes(pinCandidate) ? pinCandidate : null)
      : (result.selected ? candidates.find((c) => String(c.route) === String(result.selected.route) && passes(c)) ?? null : null);

    if (!subject) {
      const reason = `no-candidate: no candidate rows for role ${role}`;
      return [role, { provider: null, model: null, eligible: false, entitlement: "UNKNOWN", reason }];
    }
    const entryCandidate = eligibleCandidate ?? subject;
    const quotaGate = gate7Of(entryCandidate);
    if (!eligibleCandidate) {
      return [role, {
        provider: null, model: null, eligible: false,
        entitlement: entitlementOf(quotaGate?.status),
        reason: subject.primaryReason ?? `${quotaGate?.gate ?? "quota-policy"}: ${quotaGate?.status ?? "unknown"} \u2014 ${quotaGate?.evidence ?? "unknown"}`,
      }];
    }
    const route = String(eligibleCandidate.route ?? "");
    const provider = typeof eligibleCandidate.row?.provider === "string" && eligibleCandidate.row.provider
      ? eligibleCandidate.row.provider
      : route.includes("/") ? route.slice(0, route.indexOf("/")) : route;
    const effort = supportedEffortOf(eligibleCandidate.row);
    return [role, {
      provider,
      model: eligibleCandidate.model,
      eligible: true,
      ...(effort !== undefined ? { effort } : {}),
      entitlement: entitlementOf(gate7Of(eligibleCandidate)?.status),
    }];
  });

  // Object map keyed by role name, insertion order = discovery order.
  return { schemaVersion: 1, generatedAt: generatedIso, ttlMs, roles: Object.fromEntries(entries) };
}

function rowsFromInventory(inventory) {
  const metadata = inventory?.modelsMetadata ?? {};
  const rows = buildMatrixRows({ inventory }).map((row) => {
    const meta = metadata[row.route];
    const levels = meta?.thinkingLevels ?? meta?.supportedThinkingLevels ?? meta?.supportedEfforts;
    return { ...row, ...(Array.isArray(levels) ? { supportedEfforts: levels } : {}) };
  });
  const plans = Object.fromEntries(rows.filter((r) => r.domain && r.plan && String(r.plan).toUpperCase() !== "UNKNOWN").map((r) => [r.domain, r.plan]));
  const contextWindows = {};
  const capabilitiesByRoute = {};
  for (const [route, meta] of Object.entries(metadata)) {
    const bounds = parseCountBounds(meta?.context);
    if (bounds) contextWindows[route] = bounds.upper;
    if (meta?.thinking != null || meta?.images != null) capabilitiesByRoute[route] = { thinking: meta.thinking, images: meta.images };
  }
  return { rows, plans, contextWindows, capabilitiesByRoute };
}

function readDocOrEmpty(path) {
  try {
    if (!existsSync(path)) return {};
    const v = JSON.parse(readFileSync(path, "utf8"));
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch { return {}; }
}

export function snapshotPathFor(agentDir) {
  return join(agentDir, "pi-model-fit", "snapshot.json");
}

// Acquire (unless injected) then build and publish under the file lock
// with the existing atomic write. Quota evidence is acquired in this
// operation (refresh:true); stale snapshot evidence => quotaFresh false
// so gate 7 can only be UNKNOWN from it, never PASS.
export async function publishRoleSnapshot(deps = {}) {
  const env = deps.env ?? process.env;
  const agentDir = deps.agentDir ?? env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent");
  const path = deps.outputPath ?? deps.path ?? snapshotPathFor(agentDir);
  const nowMs = toMs(deps.now) ?? Date.now();

  let rows = deps.rows;
  let roles = deps.roles;
  let provenance = deps.provenance ?? null;
  let plans = deps.plans;
  let contextWindows = deps.contextWindows;
  let capabilitiesByRoute = deps.capabilitiesByRoute;
  if (rows === undefined || (roles === undefined && deps.inventory)) {
    let inventory = deps.inventory;
    let preflight = null;
    if (!inventory) {
      const getSnapshot = deps.getSnapshot ?? defaultGetInventorySnapshot;
      const snap = await getSnapshot({
        refresh: deps.refresh ?? true,
        piDir: agentDir,
        ...(deps.cachePath ? { cachePath: deps.cachePath } : {}),
        ...(deps.execImpl ? { execImpl: deps.execImpl } : {}),
        ...(deps.now !== undefined ? { now: deps.now } : {}),
      });
      inventory = snap?.inventory;
      preflight = snap?.preflight ?? null;
      provenance ??= snap?.provenance ?? null;
    }
    const derived = rowsFromInventory(inventory ?? {});
    rows ??= derived.rows;
    plans ??= derived.plans;
    contextWindows ??= derived.contextWindows;
    capabilitiesByRoute ??= derived.capabilitiesByRoute;
    roles ??= (inventory?.roles ?? []).map((r) => r.role).filter(Boolean);
    if (preflight?.expiresAt && !provenance?.expiresAt) provenance = { ...(provenance ?? {}), expiresAt: preflight.expiresAt };
  }

  let quotaEvidenceByDomain = deps.quotaEvidenceByDomain;
  let quotaByBillingPool = deps.quotaByBillingPool;
  let quotaSnapshot = deps.quotaSnapshot ?? null;
  let quotaFreshThisOperation = deps.quotaFreshThisOperation;
  if (quotaEvidenceByDomain === undefined) {
    const getSnap = deps.getQuotaEvidenceSnapshot ?? defaultGetQuotaSnapshot;
    const extra = {
      env,
      refresh: true,
      ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
      ...(deps.now !== undefined ? { now: deps.now } : {}),
      ...(deps.snapshotPath !== undefined ? { snapshotPath: deps.snapshotPath } : {}),
    };
    // An injected resolver is the memory-only seam (registry parity);
    // the default path passes no resolveImpl so the snapshot commit runs.
    const remaining = deps.resolveQuotaRemainingEvidence
      ? await getSnap({ ...extra, resolveImpl: deps.resolveQuotaRemainingEvidence })
      : await getSnap(extra);
    quotaEvidenceByDomain = remaining?.evidence ?? {};
    quotaByBillingPool ??= remaining?.byBillingPool ?? undefined;
    quotaSnapshot = remaining ?? null;
    quotaFreshThisOperation ??= remaining != null && remaining.stale !== true;
  } else {
    quotaFreshThisOperation ??= false;
  }

  // Gate 8 (#322): reuse the registry's existing health authority
  // (health-probe artifact via injected seams or PI_MODEL_FIT_HEALTH_SNAPSHOT
  // file, freshness-checked there). Absent/stale evidence stays undefined
  // so selectRoute gate 8 remains UNKNOWN fail-closed; never invented here
  // and no probe is run by this publisher.
  const { runtimeHealthByDomain, runtimeHealthByRoute } = deriveRuntimeHealth({ ...deps, env, now: nowMs });

  const snapshot = buildRoleSnapshot({
    rows: rows ?? [],
    roles,
    pins: derivePins(deps, env),
    plans,
    provenance,
    quotaEvidenceByDomain: quotaEvidenceByDomain ?? {},
    quotaByBillingPool,
    quotaSnapshot,
    quotaFreshThisOperation: quotaFreshThisOperation === true,
    quotaReservations: deps.quotaReservations,
    leases: deps.leases,
    heldPctFromLeases: deps.heldPctFromLeases,
    requirements: deps.requirements,
    contextWindows,
    capabilitiesByRoute,
    benchmarks: deps.benchmarks,
    ...(runtimeHealthByDomain !== undefined ? { runtimeHealthByDomain } : {}),
    ...(runtimeHealthByRoute !== undefined ? { runtimeHealthByRoute } : {}),
    evidenceExpiresAt: deps.evidenceExpiresAt,
    generatedAt: deps.generatedAt,
    now: nowMs,
  });

  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  await withFileLock(path, () => snapshot, { read: readDocOrEmpty, attempts: 40, waitMs: 25, staleMs: 30000, reclaimStaleDeadOwner: true });
  return { snapshot, path };
}

export async function main(argv = process.argv.slice(2), deps = {}) {
  const opts = { json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--json") opts.json = true;
    else if (arg === "--out" || arg === "--agent-dir" || arg === "--pi-dir") {
      const value = argv[++i];
      if (!value) { process.stderr.write(`publish-role-snapshot: ${arg} requires a value\n`); return 2; }
      if (arg === "--out") opts.outputPath = value; else opts.agentDir = value;
    } else if (arg.startsWith("--out=") || arg.startsWith("--agent-dir=") || arg.startsWith("--pi-dir=")) {
      const name = arg.slice(0, arg.indexOf("="));
      const value = arg.slice(name.length + 1);
      if (!value) { process.stderr.write(`publish-role-snapshot: ${name} requires a value\n`); return 2; }
      if (name === "--out") opts.outputPath = value; else opts.agentDir = value;
    }
    else { process.stderr.write(`publish-role-snapshot: unknown argument: ${arg}\n`); return 2; }
  }
  try {
    const { snapshot, path } = await publishRoleSnapshot({ ...deps, ...(opts.outputPath ? { outputPath: opts.outputPath } : {}), ...(opts.agentDir ? { agentDir: opts.agentDir } : {}) });
    if (opts.json) process.stdout.write(`${JSON.stringify(snapshot, null, 2)}\n`);
    else { const values = Object.values(snapshot.roles); process.stdout.write(`roles snapshot: published ${path} roles=${values.length} eligible=${values.filter((r) => r.eligible).length}\n`); }
    return 0;
  } catch (error) {
    process.stderr.write(`publish-role-snapshot: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}

if (isEntrypoint(import.meta.url)) {
  main().then((code) => { process.exitCode = code; }, (error) => {
    process.stderr.write(`publish-role-snapshot: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
