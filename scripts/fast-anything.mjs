#!/usr/bin/env node
// Read-only profiling wrapper: only doctor, scan and list-candidates, never port/verify/enable/bench.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

export const ALLOWED_COMMANDS = Object.freeze(["doctor", "scan", "list-candidates"]);
export const MAX_CAPTURE_BYTES = 64 * 1024;
export const DEFAULT_TIMEOUT_MS = 180_000;

// Each candidate is a deterministic repo script that calls no provider, opens no network
// connection and writes no state. Inspect a script before adding it here.
export const CANDIDATES = Object.freeze({
  "table-renderers": {
    id: "table-renderers",
    command: Object.freeze(["node", "scripts/table.test.mjs"]),
    purpose: "Width-aware table renderer tests; pure computation.",
  },
  "cache-audit": {
    id: "cache-audit",
    command: Object.freeze(["node", "scripts/cache-audit.test.mjs"]),
    purpose: "Prompt-prefix invalidation analysis on synthetic entries; pure computation.",
  },
});

const root = resolve(import.meta.dirname, "..");

export function resolveCandidate(id) {
  const candidate = CANDIDATES[id];
  if (!candidate) throw new Error(`not an allowlisted candidate: ${id}; allowed: ${Object.keys(CANDIDATES).join(", ")}`);
  return candidate;
}

export function scanArgv(candidate) {
  return ["scan", "--", ...candidate.command];
}

export function parseArgs(argv) {
  const command = argv[0];
  if (!ALLOWED_COMMANDS.includes(command)) {
    throw new Error(`command not allowlisted: ${command ?? "(none)"}; allowed: ${ALLOWED_COMMANDS.join(", ")}`);
  }
  const options = { command, json: false, out: null, candidate: null };
  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--json") options.json = true;
    else if (arg === "--out") {
      options.out = argv[++index];
      if (!options.out) throw new Error("--out needs a path");
    } else if (command === "scan" && !options.candidate && !arg.startsWith("-")) options.candidate = resolveCandidate(arg);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (command === "scan" && !options.candidate) throw new Error("scan candidate is required");
  return options;
}

export function defaultReportPath(command, date) {
  return join(root, "reports", `${date}-fast-anything-${command}.md`);
}

// Bounded capture: a chatty or hung profiler never grows the wrapper's memory or blocks the call.
export function runBounded(bin, args, { cwd = root, timeoutMs = DEFAULT_TIMEOUT_MS, maxBytes = MAX_CAPTURE_BYTES, spawnImpl = spawn } = {}) {
  return new Promise((done) => {
    const started = Date.now();
    const child = spawnImpl(bin, args, { cwd, shell: false, stdio: ["ignore", "pipe", "pipe"] });
    const stdout = [];
    const stderr = [];
    let bytes = 0;
    let truncated = false;
    let timedOut = false;
    let settled = false;
    let timer = null;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      done(result);
    };
    const collect = (sink, chunk) => {
      if (truncated) return;
      const remaining = maxBytes - bytes;
      if (chunk.length >= remaining) {
        if (remaining > 0) sink.push(chunk.subarray(0, remaining));
        bytes = maxBytes;
        truncated = true;
        child.kill("SIGKILL");
        return;
      }
      sink.push(chunk);
      bytes += chunk.length;
    };
    timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    timer.unref?.();
    child.stdout.on("data", (chunk) => collect(stdout, chunk));
    child.stderr.on("data", (chunk) => collect(stderr, chunk));
    child.once("error", (error) => finish({ code: null, signal: null, error: error.message, stdout: Buffer.concat(stdout).toString("utf8"), stderr: Buffer.concat(stderr).toString("utf8"), durationMs: Date.now() - started, truncated, timedOut }));
    child.once("close", (code, signal) => finish({
      code: timedOut ? 124 : code,
      signal,
      stdout: Buffer.concat(stdout).toString("utf8"),
      stderr: Buffer.concat(stderr).toString("utf8"),
      durationMs: Date.now() - started,
      truncated,
      timedOut,
    }));
  });
}

export function buildReport({ command, candidate, argv, result, now = new Date() }) {
  return {
    schemaVersion: 1,
    generatedAt: now.toISOString(),
    tool: "fast-anything",
    command,
    candidate: candidate ? { id: candidate.id, purpose: candidate.purpose } : null,
    argv,
    exitCode: result.code,
    signal: result.signal ?? null,
    durationMs: result.durationMs,
    timedOut: Boolean(result.timedOut),
    truncated: Boolean(result.truncated),
    error: result.error ?? null,
    output: {
      stdout: result.stdout ?? "",
      stderr: result.stderr ?? "",
    },
  };
}

export function renderReport(report) {
  const candidate = report.candidate ? `\`${report.candidate.id}\` (${report.candidate.purpose})` : "none";
  const capture = report.truncated ? `truncated at ${MAX_CAPTURE_BYTES} bytes` : `complete (${MAX_CAPTURE_BYTES} byte cap)`;
  const stderr = report.output.stderr.trim() || "None.";
  return `# fast-anything ${report.command} report (${report.generatedAt.slice(0, 10)})

Generated: \`${report.generatedAt}\`
Candidate: ${candidate}
Exit code: ${report.exitCode}${report.timedOut ? " (timeout)" : ""}
Duration: ${report.durationMs} ms
Capture: ${capture}

## Command

\`\`\`
${report.argv.join(" ")}
\`\`\`

## Output

\`\`\`
${report.output.stdout.trim() || "None."}
\`\`\`

## Standard error

\`\`\`
${stderr}
\`\`\`
`;
}

function writeReport(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

export function listCandidates() {
  return Object.values(CANDIDATES).map((candidate) => ({ id: candidate.id, command: candidate.command.join(" "), purpose: candidate.purpose }));
}

export async function main(argv, { run = runBounded, now = () => new Date(), write = writeReport, stdout = process.stdout, stderr = process.stderr } = {}) {
  const options = parseArgs(argv);
  if (options.command === "list-candidates") {
    const rows = listCandidates();
    if (options.json) stdout.write(`${JSON.stringify(rows, null, 2)}\n`);
    else for (const row of rows) stdout.write(`${row.id}: ${row.command} (${row.purpose})\n`);
    return 0;
  }
  const bin = process.env.FAST_ANYTHING_BIN ?? "fast-anything";
  const args = options.command === "doctor" ? ["doctor"] : scanArgv(options.candidate);
  const result = await run(bin, args, { cwd: root, timeoutMs: DEFAULT_TIMEOUT_MS, maxBytes: MAX_CAPTURE_BYTES });
  const report = buildReport({ command: options.command, candidate: options.candidate, argv: [bin, ...args], result, now: now() });
  write(options.out ?? defaultReportPath(options.command, report.generatedAt.slice(0, 10)), renderReport(report));
  if (options.json) stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  else {
    stdout.write(result.stdout ?? "");
    stderr.write(result.stderr ?? "");
  }
  return result.timedOut ? 124 : result.code ?? 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
