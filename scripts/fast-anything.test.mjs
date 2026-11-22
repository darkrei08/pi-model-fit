import test from "node:test";
import assert from "node:assert/strict";
import {
  ALLOWED_COMMANDS,
  CANDIDATES,
  MAX_CAPTURE_BYTES,
  buildReport,
  defaultReportPath,
  main,
  parseArgs,
  renderReport,
  resolveCandidate,
  runBounded,
  scanArgv,
} from "./fast-anything.mjs";

test("only read-only fast-anything commands are allowlisted", () => {
  assert.deepEqual(ALLOWED_COMMANDS, ["doctor", "scan", "list-candidates"]);
  for (const command of ["port", "verify", "enable", "disable", "bench", "go", "mcp", "report", "status", "build", "--help"]) {
    assert.throws(() => parseArgs([command]), /not allowlisted/);
  }
});

test("scan accepts only a named, allowlisted candidate and no extra arguments", () => {
  for (const id of Object.keys(CANDIDATES)) {
    assert.equal(parseArgs(["scan", id]).candidate.id, id);
  }
  assert.throws(() => resolveCandidate("table-renderers; rm -rf /"), /not an allowlisted candidate/);
  assert.throws(() => resolveCandidate("--"), /not an allowlisted candidate/);
  assert.throws(() => parseArgs(["scan"]), /candidate is required/);
  assert.throws(() => parseArgs(["scan", "table-renderers", "--", "node", "app.mjs"]), /Unknown argument/);
  assert.throws(() => parseArgs(["scan", "table-renderers", "node"]), /Unknown argument/);
});

test("the scan argv is an array with the candidate command, never a shell string", () => {
  const argv = scanArgv(resolveCandidate("table-renderers"));
  assert.deepEqual(argv, ["scan", "--", "node", "scripts/table.test.mjs"]);
  assert.ok(argv.every((part) => typeof part === "string"));
});

test("spawn receives an argument array and shell metacharacters stay literal", async () => {
  const literal = "a; echo injected $(id) `id` | cat";
  const result = await runBounded(process.execPath, ["-e", "process.stdout.write(process.argv[1])", literal]);
  assert.equal(result.code, 0);
  assert.equal(result.stdout, literal);
});

test("a non-zero tool exit code propagates", async () => {
  const result = await runBounded(process.execPath, ["-e", "process.exit(7)"]);
  assert.equal(result.code, 7);
});

test("capture is bounded and reports truncation", async () => {
  const result = await runBounded(process.execPath, ["-e", "process.stdout.write('x'.repeat(10000))"], { maxBytes: 100 });
  assert.equal(result.truncated, true);
  assert.ok(result.stdout.length <= 100);
});

test("report has a stable shape and carries the bounded output", () => {
  const candidate = resolveCandidate("table-renderers");
  const report = buildReport({
    command: "scan",
    candidate,
    argv: ["fast-anything", ...scanArgv(candidate)],
    result: { code: 0, signal: null, durationMs: 78, truncated: false, timedOut: false, stdout: "✓ fitTable", stderr: "" },
    now: new Date("2026-11-22T12:00:00.000Z"),
  });
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.generatedAt, "2026-11-22T12:00:00.000Z");
  assert.equal(report.command, "scan");
  assert.equal(report.candidate.id, "table-renderers");
  assert.deepEqual(report.argv, ["fast-anything", "scan", "--", "node", "scripts/table.test.mjs"]);
  assert.equal(report.exitCode, 0);
  assert.equal(report.output.stdout, "✓ fitTable");
  assert.ok(report.output.stdout.length <= MAX_CAPTURE_BYTES);
  const markdown = renderReport(report);
  assert.match(markdown, /^# fast-anything scan report \(2026-11-22\)/);
  assert.match(markdown, /Exit code: 0/);
  assert.match(markdown, /```/);
});

test("the default scan report path is dated under reports", () => {
  assert.match(defaultReportPath("scan", "2026-11-22"), /reports\/2026-11-22-fast-anything-scan\.md$/);
});

test("the CLI propagates the tool exit code and passes an argv array to spawn", async () => {
  const calls = [];
  const code = await main(["scan", "table-renderers"], {
    run: async (...args) => { calls.push(args); return { code: 9, signal: null, durationMs: 1, truncated: false, timedOut: false, stdout: "", stderr: "" }; },
    write: () => {},
    now: () => new Date("2026-11-22T12:00:00.000Z"),
  });
  assert.equal(code, 9);
  assert.deepEqual(calls[0][1], ["scan", "--", "node", "scripts/table.test.mjs"]);
});
