#!/usr/bin/env node
// Run only read-only SkillOpt dry-runs and emit safe model-fit memory directives.
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { isEntrypoint } from "./lib/entrypoint.mjs";

const exec = promisify(execFile);

export function discoverSkillOptRunner(env = process.env) {
  const candidates = [
    env.SKILLOPT_SLEEP_RUNNER,
    env.SKILLOPT_SLEEP_REPO ? join(env.SKILLOPT_SLEEP_REPO, "plugins", "run-sleep.sh") : null,
    join(homedir(), "git", "personale", "upstream", "plugins", "run-sleep.sh"),
  ].filter(Boolean);
  return candidates.find((path) => existsSync(path)) ?? null;
}

export function buildSkillOptCommand({ runner, project, targetSkillPath, backend = "mock", source = "pi" }) {
  return [runner, "dry-run", "--project", project, "--source", source, "--target-skill-path", targetSkillPath, "--backend", backend, "--json"];
}

// The runner streams are untrusted text; only the mapped evidence survives.
export function redactEvidence(text) {
  return String(text).replace(/(bearer|token|api[_-]?key|secret|password)\s*[:=]?\s*[^\s,;]+/gi, "$1 [redacted]");
}

function emptyEvidence(status, reason = null) {
  return {
    schemaVersion: 1,
    status,
    ok: status === "OK",
    action: "dry-run",
    night: null,
    accepted: null,
    gateAction: null,
    baseline: null,
    candidate: null,
    tasks: null,
    sessions: null,
    acceptedEdits: null,
    rejectedEdits: null,
    gateNoRegression: null,
    stagingDir: null,
    stagedSkills: [],
    adopted: null,
    reason,
    notes: [],
  };
}

const numberOrNull = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const stringOrNull = (value) => (typeof value === "string" && value ? value : null);
const booleanOrNull = (value) => (typeof value === "boolean" ? value : null);

// Shapes one SkillOpt-Sleep dry-run into scripts/skillopt-evidence.json.
export function parseSkillOptEvidence(stdout) {
  let payload;
  try {
    payload = JSON.parse(String(stdout).trim());
  } catch {
    return emptyEvidence("FAILED", "runner output is not JSON");
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return emptyEvidence("FAILED", "runner output is not a JSON object");
  if (payload.ok === false) return emptyEvidence("FAILED", redactEvidence([payload.error, payload.message].filter(Boolean).join(": ") || "runner failed"));
  if (payload.night === undefined) return emptyEvidence("FAILED", "runner output has no dry-run report");
  return {
    ...emptyEvidence("OK"),
    night: numberOrNull(payload.night),
    accepted: booleanOrNull(payload.accepted),
    gateAction: stringOrNull(payload.gate_action),
    baseline: numberOrNull(payload.baseline),
    candidate: numberOrNull(payload.candidate),
    tasks: numberOrNull(payload.n_tasks),
    sessions: numberOrNull(payload.n_sessions),
    acceptedEdits: numberOrNull(payload.n_accepted_edits),
    rejectedEdits: numberOrNull(payload.n_rejected_edits),
    gateNoRegression: booleanOrNull(payload.gate_no_regression),
    stagingDir: stringOrNull(payload.staging_dir),
    stagedSkills: Array.isArray(payload.staged_skills) ? payload.staged_skills.map((name) => redactEvidence(name)) : [],
    adopted: booleanOrNull(payload.adopted),
    notes: Array.isArray(payload.notes) ? payload.notes.map((note) => redactEvidence(note)) : [],
  };
}

export async function runSkillOptDryRun({ runner = discoverSkillOptRunner(), project = process.cwd(), targetSkillPath = join(project, "SKILL.md"), backend = "mock", source = "pi", execImpl = exec } = {}) {
  if (!runner) return emptyEvidence("UNAVAILABLE", "SkillOpt runner not found");
  try {
    const result = await execImpl("bash", buildSkillOptCommand({ runner, project, targetSkillPath, backend, source }), { encoding: "utf8", timeout: 120_000, maxBuffer: 4 * 1024 * 1024 });
    return parseSkillOptEvidence(result.stdout);
  } catch (error) {
    return emptyEvidence("FAILED", error.code === "ETIMEDOUT" ? "timeout" : "runner failed");
  }
}

export function buildMemoryDirective({ route, gates = [], dimensions = ["correctness", "efficiency", "latency", "consumption"] }) {
  const safeRoute = String(route ?? "UNKNOWN").replace(/(?:bearer|token|secret|password)\s*[^\s]*/gi, "[redacted]");
  return `# Model-fit evidence directive\n\n- Route: \`${safeRoute}\`\n- Evidence gates: ${gates.join(", ") || "UNKNOWN"}\n- Benchmark dimensions: ${dimensions.join(", ")}\n- Rule: never infer entitlement, inference success, quota, or cost boundary from catalog visibility.\n- Rule: SkillOpt proposals remain staged until explicitly adopted; do not mutate live skills, credentials, aliases, or provider configuration.\n`;
}

if (isEntrypoint(import.meta.url)) {
  const result = await runSkillOptDryRun();
  process.stdout.write(`${JSON.stringify(result, null, 1)}\n`);
}
