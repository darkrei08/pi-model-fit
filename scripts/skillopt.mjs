#!/usr/bin/env node
// Run only read-only SkillOpt dry-runs and emit safe model-fit memory directives.
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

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

export async function runSkillOptDryRun({ runner = discoverSkillOptRunner(), project = process.cwd(), targetSkillPath = join(project, "SKILL.md"), backend = "mock", source = "pi", execImpl = exec } = {}) {
  if (!runner) return { status: "UNAVAILABLE", reason: "SkillOpt runner not found" };
  const args = buildSkillOptCommand({ runner, project, targetSkillPath, backend, source });
  try {
    const result = await execImpl("bash", args, { encoding: "utf8", timeout: 120_000, maxBuffer: 4 * 1024 * 1024 });
    return { status: "OK", command: args, stdout: result.stdout, stderr: result.stderr };
  } catch (error) {
    return { status: "FAILED", command: args, reason: error.code === "ETIMEDOUT" ? "timeout" : "runner failed" };
  }
}

export function buildMemoryDirective({ route, gates = [], dimensions = ["correctness", "efficiency", "latency", "consumption"] }) {
  const safeRoute = String(route ?? "UNKNOWN").replace(/(?:bearer|token|secret|password)\s*[^\s]*/gi, "[redacted]");
  return `# Model-fit evidence directive\n\n- Route: \`${safeRoute}\`\n- Evidence gates: ${gates.join(", ") || "UNKNOWN"}\n- Benchmark dimensions: ${dimensions.join(", ")}\n- Rule: never infer entitlement, inference success, quota, or cost boundary from catalog visibility.\n- Rule: SkillOpt proposals remain staged until explicitly adopted; do not mutate live skills, credentials, aliases, or provider configuration.\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = await runSkillOptDryRun();
  process.stdout.write(`${JSON.stringify(result, null, 1)}\n`);
}
