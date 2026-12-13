// Quota-move transaction (#221, #201): extracted verbatim from
// command-registry.mjs. Owns the move/return hysteresis planning and the
// guarded, backed-up, atomic persist through agent-routing plus the dated
// JSONL decision record. The command registry keeps parsing, help,
// dispatch, --apply gating and exit codes; this module never parses CLI.

import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { reportsDir as resolveReportsDir } from "./state-paths.mjs";
import { quotaFresh } from "./selector.mjs";
import { computeDesiredAssignments, parseRoute, readProfilePins, readProfilesStore, resolveProfileRouting } from "../agent-routing.mjs";

const LIB_DIR = dirname(fileURLToPath(import.meta.url));
const SCRIPTS_DIR = join(LIB_DIR, "..");
const ROOT = join(SCRIPTS_DIR, "..");

function readJsonFile(path) {
  try { return JSON.parse(readFileSync(path, "utf8")); } catch { return null; }
}

// --- Quota-exhaustion move (#19): composing handler only; selector stays
// pure. A move fires ONLY under --apply, when the verdict selected a
// different eligible route because the per-family primary (pin if present,
// else first matrix row for the role) fails quota-policy with an explicit
// quota-exhausted verdict on FRESH evidence (selector's own quotaFresh
// rule). With --role at most that role is evaluated; without --role every
// family's current primary is evaluated (#19 C10) and only explicitly
// exhausted primaries move (same guards/cooldown/log). Persistence goes
// through agent-routing's exported computeDesiredAssignments into gentle-pi
// models.json with the same dated-backup and pin/active-profile guards its
// --apply main enforces.
// Every applied/blocked outcome appends one dated JSONL
// decision record under the user reports dir (state-paths, never the
// repo). Hysteresis: every role on an exhausted family moves its own
// agents, but a family is never returned in the same operation as a move
// away from it (families written this operation are tracked); the record
// carries movesThisOperation and lastMoveAt read back from prior records.
// Executed recovery (#19 C11): fresh restored evidence executes
// the return move write-back (action=return) through the same owner ONLY
// when decision records exist, the last switch for the family is strictly
// older than this operation, and fewer than 3 move/return alternations are
// recorded for the family — the >=3-alternation hysteresis trigger named
// in selector.mjs. Absent/thin history, same-operation, or >=3 alternations
// blocks the return with no write.
function quotaDecisionsPath(deps) {
  return deps.quotaDecisionRecordsPath ?? join(resolveReportsDir({ env: deps.env ?? process.env, packageRoot: ROOT }), "quota-move-decisions.jsonl");
}
function readDecisionRecords(path) {
  try {
    return readFileSync(path, "utf8").split("\n").filter(Boolean).map((line) => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}
function pinRouteOf(pin) {
  if (pin == null) return null;
  return typeof pin === "string" ? pin : pin.route ?? pin.model ?? null;
}
function quotaEntrySummary(entry) {
  if (!entry || typeof entry !== "object") return null;
  return { remaining: entry.remaining ?? null, exhausted: entry.exhausted ?? null, source: entry.source ?? null, provider: entry.provider ?? null, authIndex: entry.authIndex ?? null, acquiredAt: entry.acquiredAt ?? entry.capturedAt ?? null };
}
function planQuotaMove({ result, role, pins, evidence, freshThisOperation, records, nowMs = undefined, movedFamiliesThisOperation = [] }) {
  const mine = result.candidates.filter((c) => !role || c.role === role || c.role === `alias:${role}`);
  const primaryRoute = pinRouteOf(pins?.[role]) ?? mine[0]?.route ?? null;
  const from = primaryRoute ? mine.find((c) => String(c.route) === String(primaryRoute)) ?? mine[0] : mine[0];
  if (!from) return { action: "none", reason: "no candidate for role" };
  const family = from.domain;
  const entry = evidence?.[family] ?? null;
  const fresh = quotaFresh(entry, freshThisOperation);
  const quotaGate = from.gates.find((g) => g.gate === "quota-policy");
  const lastMoveAt = records.filter((r) => r.action === "move" && r.role === role && r.family === family).map((r) => r.recordedAt).filter(Boolean).sort().at(-1) ?? null;
  const switches = records.filter((r) => (r.action === "move" || r.action === "return") && r.role === role && r.family === family).map((r) => r.recordedAt).filter(Boolean).sort();
  const lastSwitchAt = switches.at(-1) ?? null;
  const now = nowMs ?? Date.now();
  const base = { role, family, from: from.route, lastMoveAt, lastSwitchAt, alternations: switches.length, movesThisOperation: 0 };
  const familyWritten = movedFamiliesThisOperation.includes(family);
  // Record-based recovery (#19 C11): after a move, saved models.json names
  // the replacement and pins derive from it, so the current primary is the
  // move target. The authoritative restored route is the last move
  // record's `from` for this role; recover that route when its family
  // evidence is fresh-positive again, under the same hysteresis guards.
  const roleSwitches = records.filter((r) => (r.action === "move" || r.action === "return") && r.role === role && r.recordedAt).sort((a, b) => String(a.recordedAt).localeCompare(String(b.recordedAt)));
  const lastSwitchRec = roleSwitches.at(-1) ?? null;
  if (lastSwitchRec?.action === "move" && lastSwitchRec.from) {
    const target = mine.find((c) => String(c.route) === String(lastSwitchRec.from));
    if (target) {
      const targetFamily = target.domain;
      const targetEntry = evidence?.[targetFamily] ?? null;
      const targetGate = target.gates.find((g) => g.gate === "quota-policy");
      const targetSwitches = roleSwitches.filter((r) => r.family === targetFamily);
      const targetBase = { role, family: targetFamily, from: lastSwitchRec.to ?? from.route, lastMoveAt: lastSwitchRec.recordedAt, lastSwitchAt: targetSwitches.at(-1)?.recordedAt ?? null, alternations: targetSwitches.length, movesThisOperation: 0 };
      if (quotaFresh(targetEntry, freshThisOperation) && typeof targetEntry?.remaining === "number" && targetEntry.remaining > 0 && targetGate?.status === "pass") {
        // Recovery must restore a route that answers on EVERY gate, not
        // only quota: a former primary failing health/listing/etc. stays moved.
        if (!target.gates.every((g) => g.status === "pass")) return { ...targetBase, action: "none", reason: "former primary does not pass all eligibility gates; no return" };
        if (movedFamiliesThisOperation.includes(targetFamily)) return { ...targetBase, action: "none", reason: "family already moved this operation; no return in the same operation as a move away" };
        const lastMs = Date.parse(targetBase.lastSwitchAt ?? "");
        if (!Number.isFinite(lastMs) || lastMs >= now) return { ...targetBase, action: "none", reason: "last recorded switch is not older than this operation; no return" };
        if (targetSwitches.length >= 3) return { ...targetBase, action: "none", reason: ">=3 move/return alternations in decision history; hysteresis blocks return" };
        return { ...targetBase, action: "return", to: target.route, quotaGate: targetGate, entry: targetEntry, reason: "fresh evidence shows the moved primary restored; return executed through the same apply owner" };
      }
    }
  }
  if (quotaGate?.status === "fail" && /quota-exhausted/.test(quotaGate.evidence)) {
    if (!fresh) return { ...base, action: "none", reason: "primary quota-exhausted evidence is not fresh this operation; no move" };
    // No per-family write ban for moves: every role on an exhausted family
    // must move its own agents (C10). The same-operation ban applies only
    // to returns (never return in the operation of a move away, C11).
    if (result.status !== "selected" || !result.selected) return { ...base, action: "none", reason: `primary is quota-exhausted but no eligible replacement was selected (status=${result.status})` };
    if (String(result.selected.route) === String(from.route)) return { ...base, action: "none", reason: "selected route is the exhausted primary (pin override); no move without a selected replacement" };
    return { ...base, action: "move", to: result.selected.route, quotaGate, entry };
  }
  if (fresh && typeof entry?.remaining === "number" && entry.remaining > 0 && quotaGate?.status === "pass") {
    // Executed recovery (#19 C11) hysteresis: a prior move record must exist,
    // the last switch must be strictly older than this operation, and fewer
    // than 3 recorded alternations may exist for this family (selector.mjs
    // >=3-alternation trigger). Never return in the operation of a move away.
    if (familyWritten) return { ...base, action: "none", reason: "family already moved this operation; no return in the same operation as a move away" };
    if (!from.gates.every((g) => g.status === "pass")) return { ...base, action: "none", reason: "primary does not pass all eligibility gates; no return" };
    if (lastMoveAt === null) return { ...base, action: "none", reason: "no prior move record for this family; no return without decision-record history" };
    const lastSwitchMs = Date.parse(lastSwitchAt ?? "");
    if (!Number.isFinite(lastSwitchMs) || lastSwitchMs >= now) return { ...base, action: "none", reason: "last recorded switch is not older than this operation; no return" };
    if (switches.length >= 3) return { ...base, action: "none", reason: ">=3 move/return alternations in decision history; hysteresis blocks return" };
    if (switches.at(-1) && records.filter((r) => (r.action === "move" || r.action === "return") && r.role === role && r.family === family).sort((a, b) => String(a.recordedAt).localeCompare(String(b.recordedAt))).at(-1)?.action === "return") return { ...base, action: "none", reason: "primary already returned by the last recorded switch; no return" };
    return { ...base, action: "return", to: from.route, quotaGate, entry, reason: "fresh evidence shows the primary restored; return executed through the same apply owner" };
  }
  return { ...base, action: "none", reason: "primary is not quota-exhausted on fresh evidence" };
}
export function persistQuotaMove({ result, role, pins, evidence, freshThisOperation, deps, nowMs, movedFamiliesThisOperation = [] }) {
  const now = nowMs ?? deps.now ?? Date.now();
  const recordedAt = new Date(now).toISOString();
  const path = quotaDecisionsPath(deps);
  const records = readDecisionRecords(path);
  const plan = planQuotaMove({ result, role, pins, evidence, freshThisOperation, records, nowMs: now, movedFamiliesThisOperation });
  if (plan.action === "none") return { action: "none", role: plan.role ?? role, family: plan.family ?? null, from: plan.from ?? null, to: null, reason: plan.reason };
  const fromCandidate = result.candidates.find((c) => String(c.route) === String(plan.from));
  const selectedCandidate = result.candidates.find((c) => result.selected && String(c.route) === String(result.selected.route));
  const record = {
    recordedAt,
    date: recordedAt.slice(0, 10),
    action: plan.action,
    role,
    family: plan.family,
    domain: plan.family,
    from: plan.from,
    to: plan.to ?? null,
    applyGate: "--apply",
    writer: "agent-routing computeDesiredAssignments -> gentle-pi models.json",
    backup: null,
    why: {
      detector: plan.quotaGate ? `quota-policy ${plan.quotaGate.status}: ${plan.quotaGate.evidence}` : null,
      quotaEvidence: quotaEntrySummary(plan.entry),
      reason: plan.reason ?? null,
    },
    gateResults: (selectedCandidate?.gates ?? fromCandidate?.gates ?? []).map((g) => ({ gate: g.gate, status: g.status })),
    cooldown: { movesThisOperation: plan.action === "move" || plan.action === "return" ? 1 : 0, maxMovesPerFamilyPerOperation: 1, lastMoveAt: plan.lastMoveAt, lastSwitchAt: plan.lastSwitchAt ?? null, alternations: plan.alternations ?? 0 },
  };
  const writeRecord = () => { mkdirSync(dirname(path), { recursive: true }); appendFileSync(path, `${JSON.stringify(record)}\n`); };
  const configHome = deps.configHome ?? process.env.GENTLE_PI_CONFIG_HOME ?? join(homedir(), ".pi", "gentle-ai");
  const cwd = deps.cwd ?? process.cwd();
  const store = readProfilesStore(configHome);
  const routing = resolveProfileRouting(readProfilePins(cwd), store);
  const savedPath = join(configHome, "models.json");
  const savedFile = readJsonFile(savedPath);
  const modelsMalformed = existsSync(savedPath) && savedFile === null;
  const blocked = modelsMalformed
    ? `${savedPath} is not valid JSON; fix or remove it, then retry`
    : routing.winner
    ? `gentle-pi routes through pick ${routing.winner.source} "${routing.winner.profile}"; models.json is inert here`
    : store.active
      ? `gentle-pi has the active profile "${store.active}"; models.json is inert here`
      : savedFile !== null && (typeof savedFile !== "object" || Array.isArray(savedFile))
        ? `${savedPath} is not a JSON object; fix or remove it, then retry`
        : null;
  const mapping = readJsonFile(join(ROOT, "references", "agent-routing.json"))?.agents ?? {};
  const agents = Object.entries(mapping).filter(([, r]) => r === role).map(([agent]) => agent);
  const parsed = parseRoute(String(plan.to));
  const targetCandidate = result.candidates.find((c) => String(c.route) === String(plan.to));
  const fallbackEffort = plan.action === "return" ? (targetCandidate?.row?.effort ?? fromCandidate?.row?.effort ?? result.selected?.effort) : result.selected?.effort;
  const effort = parsed.thinking ?? (fallbackEffort && fallbackEffort !== "unknown" ? fallbackEffort : null);
  if (!blocked && !agents.length) record.why.reason = `no gentle-pi agent maps to role ${role} in references/agent-routing.json; ${plan.action === "return" ? "return" : "move"} not persisted`;
  if (blocked || !agents.length) {
    record.action = "blocked";
    record.cooldown.movesThisOperation = 0;
    record.why.reason = blocked ?? record.why.reason;
    record.writer = null;
    writeRecord();
    return { ...record, record: path, reason: record.why.reason };
  }
  const { next } = computeDesiredAssignments(agents.map((agent) => ({ agent, projected: { model: parsed.model, thinking: effort } })), savedFile ?? {});
  mkdirSync(configHome, { recursive: true });
  if (existsSync(savedPath)) {
    record.backup = `${savedPath}.bak-agent-routing-${recordedAt.replace(/[:.]/g, "")}`;
    writeFileSync(record.backup, `${JSON.stringify(savedFile, null, 2)}\n`);
  }
  // Transaction: atomic publish (temp + rename, never a partial file),
  // then the decision record append. If the append fails, the routing
  // change is rolled back from the dated backup (or removed when there
  // was no prior file) and the outcome reports blocked: no recorded move
  // that did not occur, and no unrecorded move left in place.
  const tempPath = `${savedPath}.tmp-${process.pid}`;
  try {
    writeFileSync(tempPath, `${JSON.stringify(next, null, 2)}\n`);
    renameSync(tempPath, savedPath);
  } catch (error) {
    try { unlinkSync(tempPath); } catch { /* temp may not exist */ }
    throw error;
  }
  try {
    writeRecord();
  } catch (error) {
    let rolledBack = false;
    try {
      if (record.backup && existsSync(record.backup)) {
        const rollbackTemp = `${savedPath}.tmp-${process.pid}`;
        writeFileSync(rollbackTemp, readFileSync(record.backup));
        renameSync(rollbackTemp, savedPath);
      } else if (!record.backup) {
        unlinkSync(savedPath);
      }
      rolledBack = true;
    } catch { rolledBack = false; }
    return { ...record, action: "blocked", record: null, reason: `decision record append failed (${String(error?.message ?? error).split("\n", 1)[0]}); routing change ${rolledBack ? "rolled back" : "rollback FAILED - restore from " + (record.backup ?? "scratch")}` };
  }
  return { ...record, record: path };
}

