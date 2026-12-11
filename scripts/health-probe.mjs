#!/usr/bin/env node
// Read-only, bounded health probe for canonical role primaries.
// It never writes to the role matrix, settings, HA groups, or credentials.
// Its only write is the opt-in artifact (--out, default state-paths health
// snapshot location): per-family verdicts with no route evidence/payload.
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { attributeDomain } from "./quota.mjs";
import { fitTable, terminalWidth, wrapBlock } from "./lib/table.mjs";
import { healthSnapshotPath } from "./lib/state-paths.mjs";
import { isEntrypoint } from "./lib/entrypoint.mjs";

const EFFORT = /^(.*?)(?::(off|minimal|low|medium|high|xhigh|max))?$/;
const DEFAULT_PI_DIR = () => join(homedir(), ".pi", "agent");
const DEFAULT_CLIPROXY_EXTENSION = "/root/.pi/agent/npm/node_modules/@router-for-me/pi-cliproxyapi-provider/extensions/index.ts";
const DEAD_PATTERN = /(usage limit|rate.?limit|429|RESOURCE_EXHAUSTED|model_cooldown|cooldown|auth_unavailable|invalid_grant|unauthorized|forbidden|quota exceeded|exhausted)/i;
const TOOL_CALL_PATTERN = /<｜DSML｜\s*(invoke|calls)|<\|DSML\|/;

function uniquePush(list, value) {
  if (value && !list.includes(value)) list.push(value);
}

export function parseProbeRoute(value) {
  const match = EFFORT.exec(String(value ?? "").trim());
  if (!match || !match[1].includes("/")) return null;
  const id = match[1];
  return { id, model: id.slice(id.indexOf("/") + 1), effort: match[2] ?? null };
}

export function canonicalRoutesFromSettings(settings, roleGroups = {}) {
  const routes = [];
  const byKey = new Map();
  for (const [alias, value] of Object.entries(settings?.modelAliases ?? {})) {
    const parsed = parseProbeRoute(value);
    if (!parsed) continue;
    const role = alias.replace(/-model$/, "");
    const group = roleGroups?.[role] ?? null;
    const key = `${parsed.id}:${parsed.effort ?? ""}`;
    if (!byKey.has(key)) {
      const route = {
        ...parsed,
        route: value,
        aliases: [],
        groups: [],
        family: attributeDomain(parsed.id).domain,
      };
      byKey.set(key, route);
      routes.push(route);
    }
    uniquePush(byKey.get(key).aliases, alias);
    uniquePush(byKey.get(key).groups, group);
  }
  return routes;
}

export function parseProbeStream(stdout) {
  const messages = [];
  for (const line of String(stdout ?? "").split(/\r?\n/)) {
    if (!line.trim() || !line.startsWith("{")) continue;
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (event.type !== "message_end" || event.message?.role !== "assistant") continue;
    const message = event.message;
    const text = (message.content ?? [])
      .filter((block) => block?.type === "text" && typeof block.text === "string")
      .map((block) => block.text)
      .join("");
    messages.push({
      text,
      model: message.model ?? null,
      effort: message.thinkingLevel ?? null,
      stopReason: message.stopReason ?? message.rawStopReason ?? null,
      usage: message.usage ?? null,
      responseId: message.responseId ?? null,
      durationMs: message.durationMs ?? null,
    });
  }
  return messages.at(-1) ?? null;
}

export function redactEvidence(value) {
  return String(value ?? "")
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]")
    .replace(/(https?:\/\/)[^/@\s]+:[^/@\s]+@/gi, "$1[REDACTED]@")
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[EMAIL REDACTED]")
    .replace(/\b(sk|pk|api|token|key)[-_][A-Za-z0-9]{12,}/gi, "[REDACTED]");
}

function modelEchoMatches(observed, expected) {
  if (!observed || !expected) return false;
  if (observed === expected) return true;
  if (expected.includes("/")) return observed === expected || observed.endsWith(`/${expected}`);
  return observed === expected || observed.endsWith(`/${expected}`);
}

export function classifyProbe({ route, nonce, exitCode, stdout, stderr, command = "not recorded", observedAt = new Date().toISOString() }) {
  const combined = `${stdout ?? ""}\n${stderr ?? ""}`;
  const parsed = parseProbeStream(stdout);
  const errorLine = String(stderr ?? "").split(/\r?\n/).find((line) => DEAD_PATTERN.test(line))
    ?? String(stdout ?? "").split(/\r?\n/).find((line) => DEAD_PATTERN.test(line))
    ?? null;
  const error = errorLine ? redactEvidence(errorLine.trim().slice(0, 300)) : null;
  const evidence = {
    observedAt,
    command: redactEvidence(command),
    exitCode: exitCode ?? null,
    error,
    modelEcho: parsed?.model ?? null,
    effortEcho: parsed?.effort ?? null,
    finishReason: parsed?.stopReason ?? null,
    output: parsed ? redactEvidence(parsed.text.slice(0, 300)) : null,
    tokenUsage: parsed?.usage ?? null,
    responseId: parsed?.responseId ?? null,
    durationMs: parsed?.durationMs ?? null,
  };
  let state = "unknown";
  let reason = "inconclusive response";

  if (error && (exitCode !== 0 || !parsed)) {
    state = "dead";
    reason = `quota or authorization error: ${error}`;
  } else if (exitCode !== 0) {
    reason = `probe exited ${exitCode} without a recognized quota error`;
  } else if (!parsed) {
    reason = "no assistant message in probe stream";
  } else if (TOOL_CALL_PATTERN.test(parsed.text)) {
    reason = "assistant tried to call a tool";
  } else if (parsed.text.trim() !== String(nonce)) {
    reason = "assistant output did not match the fresh nonce";
  } else if (!modelEchoMatches(parsed.model, route.model)) {
    reason = `model echo ${parsed.model ?? "missing"} does not match ${route.model}`;
  } else if (route.effort && parsed.effort !== route.effort) {
    reason = `effort echo ${parsed.effort ?? "missing"} does not match ${route.effort}`;
  } else if (parsed.stopReason !== "stop") {
    reason = `finish reason ${parsed.stopReason ?? "missing"} is not complete`;
  } else {
    state = "healthy";
    reason = "exact nonce, model, effort and finish reason validated";
  }

  return { state, reason, evidence };
}

function familyState(states) {
  if (states.includes("unknown")) return "unknown";
  if (states.includes("dead")) return "dead";
  return "healthy";
}

export function buildHealthSnapshot({ routes = [], runner, nonce = `PING-${randomUUID().slice(0, 8).toUpperCase()}`, now = new Date().toISOString() } = {}) {
  if (typeof runner !== "function") throw new TypeError("runner is required");
  const checked = [];
  for (const route of routes) {
    const observedAt = new Date().toISOString();
    const result = runner({ route, nonce, observedAt });
    if (result && typeof result.then === "function") throw new TypeError("runner must be synchronous");
    const verdict = classifyProbe({ route, nonce, ...result, observedAt });
    checked.push({ ...route, state: verdict.state, reason: verdict.reason, evidence: verdict.evidence });
  }
  const families = {};
  for (const row of checked) {
    const family = families[row.family] ?? { family: row.family, routes: [], state: "healthy" };
    family.routes.push({ id: row.id, route: row.route, state: row.state });
    family.state = familyState(family.routes.map((item) => item.state));
    families[row.family] = family;
  }
  const counts = { healthy: 0, dead: 0, unknown: 0 };
  for (const row of checked) counts[row.state] += 1;
  return {
    schemaVersion: 1,
    generatedAt: now,
    nonce,
    methodology: "One short no-tool probe per canonical primary; exact nonce, model, effort and finish reason are required. No retries.",
    counts,
    routes: checked,
    families,
  };
}

// #19 C8 artifact: the ONLY shape the probe persists. Per-family verdict
// (healthy->alive, dead->dead, else unknown) plus a counts-only detail;
// route identifiers + verdicts persist; outputs, nonce and token usage
// never persist.
export function buildHealthArtifact(snapshot) {
  const verdictOf = (state) => (state === "healthy" ? "alive" : state === "dead" ? "dead" : "unknown");
  const families = {};
  for (const [family, value] of Object.entries(snapshot?.families ?? {})) {
    const routes = Array.isArray(value?.routes) ? value.routes : [];
    const healthy = routes.filter((r) => r.state === "healthy").length;
    const dead = routes.filter((r) => r.state === "dead").length;
    const unknown = routes.length - healthy - dead;
    families[family] = {
      verdict: verdictOf(value?.state),
      detail: `routes=${routes.length} healthy=${healthy} dead=${dead} unknown=${unknown}`,
    };
  }
  const routes = [];
  for (const r of Array.isArray(snapshot?.routes) ? snapshot.routes : []) {
    const route = typeof r?.route === "string" && r.route ? r.route : null;
    const id = typeof r?.id === "string" && r.id ? r.id : null;
    if (!route && !id) continue;
    routes.push({ ...(route ? { route } : {}), ...(id ? { id } : {}), verdict: verdictOf(r?.state) });
  }
  return { schemaVersion: 1, generatedAt: snapshot?.generatedAt ?? null, families, routes };
}

export function writeHealthArtifact(snapshot, path) {
  const artifact = buildHealthArtifact(snapshot);
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, `${JSON.stringify(artifact, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  return artifact;
}

export function healthExitCode(snapshot) {
  if (!Array.isArray(snapshot?.routes) || snapshot.routes.length === 0) return 2;
  if ((snapshot?.counts?.unknown ?? 0) > 0) return 2;
  if ((snapshot?.counts?.dead ?? 0) > 0) return 1;
  return 0;
}

export function renderHealthSnapshot(snapshot, width = terminalWidth()) {
  const lines = [];
  const table = fitTable(
    [
      { header: "State", max: 9 },
      { header: "Family", max: 20 },
      { header: "Route:effort", max: 42 },
      { header: "Reason", max: 54, priority: 1 },
    ],
    snapshot.routes.map((row) => [row.state, row.family, row.route, row.reason]),
    width,
  );
  lines.push(`Health probe ${snapshot.generatedAt} nonce=${snapshot.nonce}`);
  lines.push(...table);
  lines.push("Families:");
  for (const family of Object.values(snapshot.families)) {
    lines.push(`- ${family.family}: ${family.state} (${family.routes.map((row) => `${row.id} ${row.state}`).join(", ")})`);
  }
  if (snapshot.counts.unknown > 0) {
    lines.push(...wrapBlock(`UNKNOWN PRIMARY: ${snapshot.counts.unknown} route(s) could not be classified; the check fails closed.`, width));
  }
  lines.push(`Summary: ${snapshot.counts.healthy} healthy, ${snapshot.counts.dead} dead, ${snapshot.counts.unknown} unknown`);
  return lines.join("\n");
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function makeRunner({ piBin, extensionPath, timeoutMs }) {
  return ({ route, nonce, observedAt }) => {
    const args = [
      "-p", "--mode", "json", "--no-session", "--no-tools", "--no-mcp",
      "--no-skills", "--no-context-files", "--no-extensions",
      "--model", route.id,
    ];
    if (route.effort) args.push("--thinking", route.effort);
    if (route.id.startsWith("cliproxyapi/")) args.push("--extension", extensionPath);
    args.push("--system-prompt", `Reply only with the exact token ${nonce}. Do not use tools.`, nonce);
    const command = [piBin, ...args].map((part) => String(part).includes(" ") ? JSON.stringify(part) : part).join(" ");
    const proc = spawnSync(piBin, args, { encoding: "utf8", timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 });
    return {
      exitCode: proc.status ?? (proc.error ? -1 : 1),
      stdout: proc.stdout ?? "",
      stderr: proc.stderr ?? (proc.error ? proc.error.message : ""),
      command,
      observedAt,
    };
  };
}

function parseArgs(argv) {
  const value = (flag) => {
    const index = argv.indexOf(flag);
    return index >= 0 ? argv[index + 1] : undefined;
  };
  return {
    help: argv.includes("--help") || argv.includes("-h"),
    json: argv.includes("--json"),
    piDir: value("--pi-dir") ?? process.env.PI_CODING_AGENT_DIR ?? DEFAULT_PI_DIR(),
    settings: value("--settings"),
    roleGroups: value("--role-groups"),
    piBin: value("--pi-bin") ?? process.env.PI_BIN ?? "pi",
    extensionPath: value("--extension") ?? process.env.PI_CLIPROXY_EXTENSION ?? DEFAULT_CLIPROXY_EXTENSION,
    timeoutMs: Number(value("--timeout-ms") ?? 20_000),
    width: Number(value("--width") ?? terminalWidth()),
    out: value("--out") ?? healthSnapshotPath(),
  };
}

function help() {
  return [
    "Usage: node scripts/health-probe.mjs [--json] [--out PATH] [--settings PATH] [--role-groups PATH]",
    "       [--pi-dir PATH] [--pi-bin PATH] [--extension PATH] [--timeout-ms N] [--width N]",
    "",
    "Classifies every canonical primary from the live role matrix as healthy, dead or unknown.",
    "Writes only the per-family verdict artifact (--out PATH, default: state-paths health snapshot);",
    "no matrix, settings, HA, credential or provider configuration file is written. Probe execution",
    "spends real inference and stays an explicit operator act."
  ].join("\n");
}

if (isEntrypoint(import.meta.url)) {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(help());
  } else {
    try {
      const piDir = options.piDir;
      const settings = readJson(options.settings ?? join(piDir, "pi-ext-roles", "settings.json"));
      const roleGroups = readJson(options.roleGroups ?? join(piDir, "pi-ha-role-groups.json"));
      const routes = canonicalRoutesFromSettings(settings, roleGroups?.roleGroups ?? roleGroups);
      const snapshot = buildHealthSnapshot({ routes, runner: makeRunner(options) });
      writeHealthArtifact(snapshot, options.out);
      console.error(`health-probe: wrote health snapshot artifact to ${options.out}`);
      console.log(options.json ? JSON.stringify(snapshot, null, 2) : renderHealthSnapshot(snapshot, options.width));
      process.exitCode = healthExitCode(snapshot);
    } catch (error) {
      console.error(`health probe failed: ${redactEvidence(error instanceof Error ? error.message : String(error))}`);
      process.exitCode = 2;
    }
  }
}
