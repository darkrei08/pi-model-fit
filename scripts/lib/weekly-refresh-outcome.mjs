// Weekly-refresh outcome: classification, report section, and GitHub surfacing.
// Pure helpers plus an injectable gh runner, so tests never touch the network
// or a real `gh` binary. The runner mirrors the PI_BIN fake pattern: the binary
// is resolved from GH_BIN, and tests pass their own runner function instead.
import { execFileSync } from "node:child_process";
import { mkdirSync, appendFileSync } from "node:fs";
import { dirname } from "node:path";
import { compareSnapshots } from "../weekly-delta.mjs";

export const ISSUE_TITLE = "Weekly refresh failed";
export const ISSUE_LABEL = "weekly-refresh-failed";
// Canonical triage label (docs/agents/triage-labels.md) so the auto-filed failure enters triage.
const TRIAGE_LABEL = "needs-triage";
export const GATE_STEPS = ["sync", "overlay", "usage", "quota-move", "ingest", "report"];
// Continuous-research stages (#297): non-gating, run after ingest and before
// report so the dated report can carry their detail. A failure degrades
// visibly in researchStages and never changes outcome.status.
export const RESEARCH_STEPS = ["freshness", "retrieval", "delta"];
export const STEP_ORDER = ["sync", "overlay", "usage", "quota-move", "ingest", ...RESEARCH_STEPS, "report", "site"];

const STATUSES = new Set(["ok", "failed", "partial"]);

export function errorHeadOf(error, maxLength = 200) {
  const stderr = typeof error?.stderr === "string" ? error.stderr : "";
  const source = stderr.trim() ? stderr : String(error?.message ?? error ?? "");
  const line = source.split(/\r?\n/).map((part) => part.trim()).find(Boolean) ?? "unknown error";
  const collapsed = line.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  return collapsed.length > maxLength ? `${collapsed.slice(0, maxLength - 1)}…` : collapsed;
}

export function okOutcome(completedSteps = [], researchStages = null) {
  const outcome = { status: "ok", failedStep: null, errorHead: null, completedSteps: [...completedSteps] };
  if (researchStages) outcome.researchStages = researchStages;
  return outcome;
}

// No completed gate step means nothing refreshed ("failed"); any progress
// before the failure means the evidence on disk is a mix ("partial").
export function classifyOutcome(completedSteps, failedStep, error, researchStages = null) {
  const outcome = {
    status: completedSteps.length > 0 ? "partial" : "failed",
    failedStep,
    errorHead: errorHeadOf(error),
    completedSteps: [...completedSteps],
  };
  if (researchStages) outcome.researchStages = researchStages;
  return outcome;
}

const inlineCode = (value) => String(value ?? "").replace(/`/g, "'").replace(/\r?\n/g, " ");

export function formatOutcomeSection(outcome) {
  const lines = ["## Weekly refresh outcome", "", `- Status: \`${outcome.status}\``];
  if (outcome.failedStep) lines.push(`- Failed step: \`${inlineCode(outcome.failedStep)}\``);
  if (outcome.completedSteps?.length) {
    lines.push(`- Completed steps: ${outcome.completedSteps.filter((step) => step !== "site").map((step) => `\`${inlineCode(step)}\``).join(", ")}`);
  }
  if (outcome.errorHead) lines.push(`- Error: \`${inlineCode(outcome.errorHead)}\``);
  if (outcome.researchStages && typeof outcome.researchStages === "object") {
    for (const [name, stage] of Object.entries(outcome.researchStages)) {
      const bits = [`status: ${stage?.status ?? "unknown"}`];
      if (stage?.artifactPath) bits.push(`artifact: ${stage.artifactPath}`);
      if (stage?.detail) bits.push(inlineCode(stage.detail));
      lines.push(`- Research ${inlineCode(name)}: ${inlineCode(bits.join("; "))}`);
    }
  }
  return lines.join("\n");
}

// Fallback used only when report generation itself could not embed the section:
// appends the same section to the dated report instead of forking generation.
export function appendOutcomeSection(reportPath, outcome) {
  mkdirSync(dirname(reportPath), { recursive: true });
  appendFileSync(reportPath, `\n${formatOutcomeSection(outcome)}\n`);
}

export function parseOutcomeEnv(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!STATUSES.has(parsed?.status)) return null;
    const outcome = {
      status: parsed.status,
      failedStep: typeof parsed.failedStep === "string" ? parsed.failedStep : null,
      errorHead: typeof parsed.errorHead === "string" ? parsed.errorHead : null,
      completedSteps: Array.isArray(parsed.completedSteps) ? parsed.completedSteps.filter((s) => typeof s === "string") : [],
    };
    if (parsed.researchStages && typeof parsed.researchStages === "object" && !Array.isArray(parsed.researchStages)) outcome.researchStages = parsed.researchStages;
    return outcome;
  } catch {
    return null;
  }
}

export function formatIssueBody(outcome, dateStr) {
  const lines = [
    `Weekly refresh \`${dateStr}\` outcome: **${outcome.status}**`,
    "",
    `- Failed step: \`${inlineCode(outcome.failedStep ?? "unknown")}\``,
  ];
  if (outcome.completedSteps?.length) {
    lines.push(`- Completed steps: ${outcome.completedSteps.map((step) => `\`${inlineCode(step)}\``).join(", ")}`);
  }
  if (outcome.errorHead) lines.push(`- Error: \`${inlineCode(outcome.errorHead)}\``);
  lines.push(
    "",
    "Generated by `scripts/weekly-refresh.mjs`. The site keeps the last good build: a non-green refresh skips the site build and pushes no commit.",
  );
  return lines.join("\n");
}

export function defaultGhRunner(bin, ghArgs) {
  return execFileSync(bin, ghArgs, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

// Opens or updates the ONE stable issue on failure, closes it on recovery.
// Never throws: a missing/failing `gh` degrades to a log line so it can never
// mask the original refresh failure.
export function surfaceOutcome(outcome, { runner = defaultGhRunner, ghBin = process.env.GH_BIN ?? "gh", repo = process.env.GH_REPO ?? "darkrei08/pi-model-fit", log = (line) => console.log(line), dateStr = new Date().toISOString().slice(0, 10) } = {}) {
  const withRepo = (ghArgs) => [ghArgs[0], ghArgs[1], "--repo", repo, ...ghArgs.slice(2)];
  try {
    const listOutput = runner(ghBin, withRepo([
      "issue", "list", "--search", `in:title "${ISSUE_TITLE}"`, "--state", "open", "--json", "number,title", "--limit", "10",
    ]));
    let issues;
    try {
      issues = JSON.parse(listOutput);
    } catch {
      throw new Error("unparsable gh issue list output");
    }
    const existing = Array.isArray(issues) ? issues.find((issue) => issue.title === ISSUE_TITLE && Number.isFinite(issue.number)) : undefined;

    if (outcome.status === "ok") {
      if (!existing) return { action: "noop" };
      runner(ghBin, withRepo(["issue", "close", String(existing.number), "--comment", `Weekly refresh ${dateStr} recovered: all steps green.`]));
      return { action: "closed", number: existing.number };
    }

    // `gh label create --force` updates an existing label in place, so it is
    // idempotent-safe; if it still fails, create the issue without the label.
    // `gh label create --force` updates an existing label in place, so it is
    // idempotent-safe. Both labels are required: if either cannot be ensured,
    // surfacing degrades instead of filing an issue outside triage.
    const labels = [ISSUE_LABEL, TRIAGE_LABEL];
    for (const label of labels) {
      try {
        runner(ghBin, withRepo(["label", "create", label, "--force", "--description", label === ISSUE_LABEL ? "Weekly evidence refresh failed" : "Canonical triage label"]));
      } catch (error) {
        throw new Error(`label ${label} unavailable: ${errorHeadOf(error)}`);
      }
    }

    const body = formatIssueBody(outcome, dateStr);
    if (existing) {
      runner(ghBin, withRepo(["issue", "comment", String(existing.number), "--body", body]));
      // A canonical triage label is required on updates too: if it cannot be
      // applied, the outer catch degrades surfacing instead of reporting success.
      runner(ghBin, withRepo(["issue", "edit", String(existing.number), "--add-label", TRIAGE_LABEL]));
      return { action: "updated", number: existing.number };
    }
    const createArgs = withRepo(["issue", "create", "--title", ISSUE_TITLE, "--body", body]);
    createArgs.push("--label", labels.join(","));
    const created = runner(ghBin, createArgs);
    return { action: "created", output: typeof created === "string" ? created.trim() : "" };
  } catch (error) {
    const reason = error?.code === "ENOENT" ? `gh not found (${ghBin})` : errorHeadOf(error);
    log(`weekly-refresh: GitHub surfacing degraded: ${reason}; original outcome (${outcome.status}) preserved.`);
    return { action: "degraded", degraded: true, reason };
  }
}

// #19 C10 quota-move evaluation: env-gated, never fails the refresh.
// Spawn (not in-process reuse): weekly steps are subprocess commands and
// fit select's composing handler is not exported; spawning the existing
// owner `model-fit fit select --apply` reuses its guarded move + decision
// records without forking selector/apply logic into the refresh.
export const QUOTA_MOVE_ENV = "PI_MODEL_FIT_WEEKLY_QUOTA_MOVE";

// Strict opt-in: only explicit truthy values enable automatic writes;
// "0"/"false"/"" (an operator disabling) must never trigger --apply.
const quotaMoveEnabled = (value) => ["1", "true", "yes", "on"].includes(String(value ?? "").trim().toLowerCase());

export function evaluateQuotaMove({ env = process.env, run } = {}) {
  if (!quotaMoveEnabled(env?.[QUOTA_MOVE_ENV])) {
    return { outcome: "unknown", ran: false, detail: `env ${QUOTA_MOVE_ENV} unset; no quota source evaluated (no-op)` };
  }
  try {
    const output = typeof run === "function" ? run() : "";
    let parsed = null;
    try { parsed = JSON.parse(String(output ?? "")); } catch { parsed = null; }
    const move = parsed?.quotaMove ?? null;
    const sourcesClear = parsed?.quotaRemainingSources && Object.values(parsed.quotaRemainingSources).every((s) => s?.availability === "absent");
    if (move && (move.action === "move" || move.action === "return" || move.action === "blocked")) {
      return { outcome: move.action, ran: true, detail: `action=${move.action} role=${move.role ?? "unknown"} family=${move.family ?? "unknown"}` };
    }
    return { outcome: "unknown", ran: true, detail: sourcesClear ? "no quota evidence from any adapter leg (absent); selector verdict recorded by fit select" : `fit select status=${parsed?.status ?? "unknown"}; no move evaluated` };
  } catch (error) {
    // fit select exits 1 on a blocked move while still printing its JSON;
    // an absent source exits 0 unknown. Either way: recorded, never fatal.
    let parsed = null;
    try { parsed = JSON.parse(String(error?.stdout ?? "")); } catch { parsed = null; }
    // No-role apply: quotaMove is the first move/return, but a blocked
    // sibling still exits 1; the blocked outcome must win the record.
    const blockedMove = (Array.isArray(parsed?.quotaMoves) ? parsed.quotaMoves.find((m) => m?.action === "blocked") : null)
      ?? (parsed?.quotaMove?.action === "blocked" ? parsed.quotaMove : null);
    if (blockedMove) {
      return { outcome: "blocked", ran: true, detail: `action=blocked role=${blockedMove.role ?? "unknown"} family=${blockedMove.family ?? "unknown"}` };
    }
    return { outcome: "unknown", ran: true, detail: `quota-move evaluation unavailable: ${errorHeadOf(error)}` };
  }
}

// Step entry point used by weekly-refresh.mjs: a dry run NEVER evaluates
// quota moves (fit select --apply can write routing), whatever the env.
export function quotaMoveStepOutcome({ dryRun = false, env = process.env, run } = {}) {
  if (dryRun) return { outcome: "unknown", ran: false, detail: "dry-run: quota-move evaluation skipped (no routing change)" };
  return evaluateQuotaMove({ env, run });
}

// --- Continuous research (#297): freshness, targeted retrieval, delta -----
// Pure/injectable helpers so the weekly script stays thin wiring. Nothing
// here mutates production routing: read-only probes and shadow-only delta.
export const SOURCE_MAX_AGE_ENV = "PI_MODEL_FIT_SOURCE_MAX_AGE_DAYS";
export const DEFAULT_SOURCE_MAX_AGE_DAYS = 30;
const DAY_MS = 86_400_000;
const PROBE_TIMEOUT_MS = 10_000;
const isPlain = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

export function sourceMaxAgeDays(env = process.env) {
  const parsed = Number(env?.[SOURCE_MAX_AGE_ENV]);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_SOURCE_MAX_AGE_DAYS;
}

const toMs = (value) => {
  if (value == null) return null;
  const ms = value instanceof Date ? value.getTime() : Date.parse(String(value));
  return Number.isFinite(ms) ? ms : null;
};

// Source-index adaptation: entries are a list under `sources` (or a bare
// list / id map); checkedAt lives at verification.checkedAt in the registry.
function sourceEntries(sources) {
  const list = Array.isArray(sources) ? sources : Array.isArray(sources?.sources) ? sources.sources : isPlain(sources) ? Object.entries(sources).map(([id, entry]) => ({ id, ...(isPlain(entry) ? entry : {}) })) : [];
  return list.map((entry, index) => {
    const src = isPlain(entry) ? entry : {};
    return {
      id: src.id != null ? String(src.id) : `source-${index}`,
      url: typeof src.url === "string" && src.url.trim() ? src.url : null,
      checkedAt: src.verification?.checkedAt ?? src.checkedAt ?? src.capturedAt ?? src.accessed ?? null,
      status: src.verification?.status ?? src.status ?? null,
      raw: src,
    };
  });
}

export function assessSourceFreshness(sources, now = new Date(), maxAgeDays) {
  const maxAge = Number.isFinite(maxAgeDays) && maxAgeDays >= 0 ? maxAgeDays : sourceMaxAgeDays();
  const nowMs = toMs(now) ?? Date.now();
  const out = {};
  for (const entry of sourceEntries(sources)) {
    const checkedMs = toMs(entry.checkedAt);
    if (!entry.url || checkedMs === null) {
      out[entry.id] = { status: "unavailable", checkedAt: entry.checkedAt != null ? String(entry.checkedAt) : null, ageDays: null, url: entry.url };
      continue;
    }
    const ageDays = (nowMs - checkedMs) / DAY_MS;
    out[entry.id] = { status: ageDays <= maxAge ? "fresh" : "stale", checkedAt: String(entry.checkedAt), ageDays, url: entry.url };
  }
  return out;
}

export async function probeSourceUrls(sources, fetchImpl) {
  const doFetch = typeof fetchImpl === "function" ? fetchImpl : globalThis.fetch;
  const signal = typeof globalThis.AbortSignal?.timeout === "function" ? globalThis.AbortSignal.timeout(PROBE_TIMEOUT_MS) : undefined;
  const entries = await Promise.all(sourceEntries(sources).map(async (entry) => {
    if (!entry.url || typeof doFetch !== "function") {
      return [entry.id, { status: "source-unavailable", httpStatus: null, url: entry.url, reason: entry.url ? "fetch unavailable" : "missing-url" }];
    }
    try {
      const res = await doFetch(entry.url, { method: "GET", signal });
      const httpStatus = typeof res?.status === "number" ? res.status : null;
      return [entry.id, httpStatus !== null && httpStatus < 400 ? { status: "ok", httpStatus, url: entry.url } : { status: "source-unavailable", httpStatus, url: entry.url, reason: httpStatus === null ? "no http status" : `http ${httpStatus}` }];
    } catch (error) {
      return [entry.id, { status: "source-unavailable", httpStatus: null, url: entry.url, reason: errorHeadOf(error) }];
    }
  }));
  return Object.fromEntries(entries);
}

// Delta adapter: plan-allowances domains and source-index entries become the
// compareSnapshots sections allowances/sources keyed by domain/id. Only the
// comparable fields weekly-delta reads are carried (status, price/context/
// output/efforts passthrough, checkedAt, url); nothing is invented.
export function adaptSnapshot(allowancesData, sourceIndexData) {
  const domains = isPlain(allowancesData?.domains) ? allowancesData.domains : {};
  const allowances = {};
  for (const [domain, raw] of Object.entries(domains)) {
    const entry = isPlain(raw) ? raw : {};
    const picked = { status: entry.status ?? null, checkedAt: entry.evidenceRefreshedAt ?? entry.checkedAt ?? allowancesData?.capturedAt ?? null };
    for (const key of ["priceUsd", "price", "contextWindow", "context", "maxOutput", "maxTokens", "efforts"]) {
      if (entry[key] !== undefined) picked[key] = entry[key];
    }
    allowances[domain] = picked;
  }
  const sources = {};
  for (const entry of sourceEntries(sourceIndexData)) {
    sources[entry.id] = { status: entry.status, checkedAt: entry.checkedAt != null ? String(entry.checkedAt) : null, url: entry.url };
  }
  return { allowances, sources };
}

const DELTA_REASONS = new Map([
  ["confirmed-change", "confirmed-change"],
  ["announced-deprecation", "announced-deprecation"],
  ["verified-retirement", "verified-retirement"],
  ["new-conflict", "new-conflict"],
  ["source-unavailable", "source-unavailable"],
]);

export function deriveResearchNeeded({ freshness = {}, probes = {}, delta = null } = {}) {
  const seen = new Set();
  const needed = [];
  const add = (id, reason) => {
    if (id == null || seen.has(`${id} ${reason}`)) return;
    seen.add(`${id} ${reason}`);
    needed.push({ id: String(id), reason });
  };
  for (const [id, entry] of Object.entries(freshness ?? {})) {
    if (entry?.status === "stale") add(id, "stale-source");
    else if (entry?.status === "unavailable") add(id, "source-unavailable");
  }
  for (const [id, entry] of Object.entries(probes ?? {})) {
    if (entry?.status === "source-unavailable") add(id, "source-unavailable");
  }
  for (const change of Array.isArray(delta?.changes) ? delta.changes : []) {
    const reason = DELTA_REASONS.get(change?.class);
    if (reason) add(change.id, reason);
    else if (change?.stale === true) add(change.id, "stale-source");
  }
  needed.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : a.reason < b.reason ? -1 : a.reason > b.reason ? 1 : 0));
  return needed;
}

// Builds the weekly-delta artifact. gitShow(path) returns file text or throws
// (injected in tests); a failed previous read degrades visibly and marks
// delta.previousUnavailable instead of failing the refresh. Shadow: matrix
// rows carry no selector passes/gates evidence, so shadowRouting (which
// requires a selection with gate-passing candidates) is not wired; the note
// records that mismatch honestly rather than forcing a fake selection.
export function buildWeeklyDelta({ gitShow, currentAllowances, currentSources, freshness = {}, probes = {}, now = new Date(), runMatrix, maxAgeDays } = {}) {
  const degraded = [];
  const readPrevious = (path, label) => {
    try { return JSON.parse(gitShow(path)); } catch (error) { degraded.push(`delta: previous ${label} unavailable: ${errorHeadOf(error)}`); return null; }
  };
  const previous = adaptSnapshot(readPrevious("references/plan-allowances.json", "allowances"), readPrevious("references/source-index.json", "sources"));
  const next = adaptSnapshot(currentAllowances, currentSources);
  // Same age bound as freshness (env or 30d), not weekly-delta's own 7d default.
  const delta = compareSnapshots(previous, next, { now, maxAgeDays: Number.isFinite(maxAgeDays) && maxAgeDays >= 0 ? maxAgeDays : sourceMaxAgeDays() });
  delta.previousUnavailable = degraded.length > 0;

  let shadow = { rows: 0, note: "shadow-routing lib not wired: signature mismatch" };
  try {
    const raw = typeof runMatrix === "function" ? runMatrix() : null;
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    const rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.rows) ? parsed.rows : [];
    shadow = { rows: rows.length, note: "shadow-routing lib not wired: signature mismatch" };
  } catch (error) {
    degraded.push(`delta: matrix shadow unavailable: ${errorHeadOf(error)}`);
  }

  const nowMs = toMs(now);
  return {
    generatedAt: nowMs !== null ? new Date(nowMs).toISOString() : String(now),
    freshness,
    probes,
    researchNeeded: deriveResearchNeeded({ freshness, probes, delta }),
    delta,
    shadow,
    degraded,
  };
}

// Runs the refresh steps in order, stopping at the first gate failure. The
// site (scratch build) step runs only when every gate step is green. Research
// stages are failure-isolated: a throw or degraded return is recorded in
// outcome.researchStages and never fails the refresh. Async because the
// retrieval stage awaits bounded fetch probes; sync step fns still work.
// On failure before a usable report, or when the site step fails after one,
// the report step is re-run best-effort with the outcome so the dated report
// carries it; if that also fails the caller appends (needsOutcomeAppend).
export async function runRefreshSteps(stepFns) {
  const ran = [];
  const completed = [];
  const researchStages = {};
  let reportEmbedded = false;
  let outcome = null;
  let quotaMoveOutcome = null;

  const invoke = async (name, arg) => {
    ran.push(name);
    return await stepFns[name](arg);
  };

  for (const name of STEP_ORDER) {
    if (name === "quota-move") {
      if (typeof stepFns[name] !== "function") {
        quotaMoveOutcome = { outcome: "unknown", ran: false, detail: "no quota-move step configured (no-op)" };
      } else {
        try {
          quotaMoveOutcome = await invoke(name) ?? { outcome: "unknown", ran: true, detail: "quota-move step returned no outcome" };
        } catch (error) {
          quotaMoveOutcome = { outcome: "unknown", ran: true, detail: `quota-move evaluation unavailable: ${errorHeadOf(error)}` };
        }
      }
      completed.push(name);
      continue;
    }
    if (RESEARCH_STEPS.includes(name)) {
      if (typeof stepFns[name] !== "function") {
        researchStages[name] = { status: "degraded", detail: `no ${name} step configured (no-op)` };
      } else {
        try {
          const returned = await invoke(name);
          const detail = isPlain(returned) ? returned : {};
          researchStages[name] = { status: detail.status === "degraded" ? "degraded" : "ok", ...detail };
          if (researchStages[name].status === "degraded") console.log(`weekly-refresh: research stage ${name} degraded: ${researchStages[name].errorHead ?? researchStages[name].detail ?? "see artifact"}`);
        } catch (error) {
          researchStages[name] = { status: "degraded", errorHead: errorHeadOf(error) };
          console.log(`weekly-refresh: research stage ${name} degraded: ${errorHeadOf(error)}`);
        }
      }
      completed.push(name);
      continue;
    }
    if (name === "site") {
      if (!GATE_STEPS.every((step) => completed.includes(step))) {
        outcome ??= classifyOutcome(completed, "site", new Error("gate steps incomplete"), { ...researchStages });
        break;
      }
      try {
        await invoke("site");
        completed.push("site");
      } catch (error) {
        outcome = classifyOutcome(completed, "site", error, { ...researchStages });
      }
      break;
    }
    try {
      if (name === "report") {
        await invoke("report", okOutcome(completed, { ...researchStages }));
        reportEmbedded = true;
      } else {
        await invoke(name);
      }
      completed.push(name);
    } catch (error) {
      outcome = classifyOutcome(completed, name, error, { ...researchStages });
      break;
    }
  }

  outcome ??= okOutcome(completed, { ...researchStages });

  if (outcome.status !== "ok") {
    const needsEmbeddedReport = !completed.includes("report") || outcome.failedStep === "site";
    if (needsEmbeddedReport) {
      try {
        await invoke("report", outcome);
        reportEmbedded = true;
        if (!completed.includes("report")) completed.push("report");
      } catch {
        reportEmbedded = false;
      }
    }
  }

  return { outcome, ran, completed, needsOutcomeAppend: outcome.status !== "ok" && !reportEmbedded, quotaMoveOutcome, researchStages };
}
