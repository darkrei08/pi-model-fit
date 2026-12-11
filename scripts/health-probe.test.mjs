import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  buildHealthArtifact,
  buildHealthSnapshot,
  canonicalRoutesFromSettings,
  classifyProbe,
  healthExitCode,
  parseProbeStream,
  redactEvidence,
  writeHealthArtifact,
} from "./health-probe.mjs";

const assistantEvent = (text, model, thinkingLevel = "high") => JSON.stringify({
  type: "message_end",
  message: {
    role: "assistant",
    content: [{ type: "text", text }],
    model,
    thinkingLevel,
    stopReason: "stop",
    usage: { input: 12, output: 2, totalTokens: 14, cost: { total: 0.001 } },
    responseId: "resp-1",
  },
});

test("artifact writer persists per-family verdicts only, no upstream payload (#19 C8)", () => {
  const routes = [
    { id: "opencode-go/deepseek-v4.1-flash", model: "deepseek-v4.1-flash", effort: "high", family: "opencode-go" },
    { id: "cliproxyapi/gpt-5.6-luna", model: "gpt-5.6-luna", effort: "high", family: "openai-codex" },
    { id: "cliproxyapi/bad/x", model: "bad/x", effort: null, family: "unknown" },
  ];
  const runner = ({ route }) => {
    if (route.family === "opencode-go") return { exitCode: 0, stdout: assistantEvent("PING-123", "deepseek-v4.1-flash", "high"), stderr: "" };
    if (route.family === "openai-codex") return { exitCode: 1, stdout: "", stderr: "429 quota exceeded Bearer sk-should-not-persist-123456" };
    return { exitCode: 1, stdout: "", stderr: "ECONNREFUSED" };
  };
  const snapshot = buildHealthSnapshot({ routes, runner, nonce: "PING-123", now: "2026-12-10T00:00:00.000Z" });
  const artifact = buildHealthArtifact(snapshot);
  assert.equal(artifact.schemaVersion, 1);
  assert.equal(artifact.generatedAt, "2026-12-10T00:00:00.000Z");
  assert.deepEqual(Object.keys(artifact).sort(), ["families", "generatedAt", "routes", "schemaVersion"]);
  assert.equal(artifact.families["opencode-go"].verdict, "alive");
  assert.equal(artifact.families["opencode-go"].detail, "routes=1 healthy=1 dead=0 unknown=0");
  assert.equal(artifact.families["openai-codex"].verdict, "dead");
  assert.equal(artifact.families.unknown.verdict, "unknown");
  assert.deepEqual(artifact.routes, [
    { id: "opencode-go/deepseek-v4.1-flash", verdict: "alive" },
    { id: "cliproxyapi/gpt-5.6-luna", verdict: "dead" },
    { id: "cliproxyapi/bad/x", verdict: "unknown" },
  ]);
  for (const entry of artifact.routes) assert.deepEqual(Object.keys(entry).sort(), ["id", "verdict"]);
  const serialized = JSON.stringify(artifact);
  assert.doesNotMatch(serialized, /sk-should-not-persist/);
  assert.doesNotMatch(serialized, /evidence|tokenUsage|responseId|PING-123|output/);
  const dir = mkdtempSync(join(tmpdir(), "mf-health-out-"));
  try {
    const path = join(dir, "nested", "health-snapshot.json");
    writeHealthArtifact(snapshot, path);
    assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), artifact);
    assert.equal(statSync(path).mode & 0o777, 0o600);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("artifact routes keep only route/id strings and verdict, never nonce/output/usage (#19 C8)", () => {
  const snapshot = {
    generatedAt: "2026-12-10T00:00:00.000Z",
    nonce: "PING-SECRET",
    families: { "opencode-go": { state: "healthy", routes: [{ id: "opencode-go/deepseek-v4.1-flash", route: "opencode-go/deepseek-v4.1-flash:high", state: "healthy" }] } },
    routes: [
      { route: "opencode-go/deepseek-v4.1-flash:high", id: "opencode-go/deepseek-v4.1-flash", state: "healthy", evidence: { output: "upstream output", tokenUsage: { totalTokens: 9 } } },
      { route: "cliproxyapi/gpt-5.6-luna:high", id: "cliproxyapi/gpt-5.6-luna", state: "dead", evidence: { output: "upstream output" } },
      { route: 123, id: "only-id/model", state: "mystery" },
      { route: "only-route/model", id: null, state: "healthy" },
      { route: "", id: "", state: "healthy" },
      { route: 123, id: null, state: "dead" },
      { state: "healthy" },
      null,
    ],
  };
  const artifact = buildHealthArtifact(snapshot);
  assert.deepEqual(artifact.routes, [
    { route: "opencode-go/deepseek-v4.1-flash:high", id: "opencode-go/deepseek-v4.1-flash", verdict: "alive" },
    { route: "cliproxyapi/gpt-5.6-luna:high", id: "cliproxyapi/gpt-5.6-luna", verdict: "dead" },
    { id: "only-id/model", verdict: "unknown" },
    { route: "only-route/model", verdict: "alive" },
  ]);
  assert.deepEqual(Object.keys(artifact.routes[0]).sort(), ["id", "route", "verdict"]);
  assert.deepEqual(Object.keys(artifact.routes[2]).sort(), ["id", "verdict"]);
  assert.deepEqual(Object.keys(artifact.routes[3]).sort(), ["route", "verdict"]);
  const serialized = JSON.stringify(artifact);
  assert.doesNotMatch(serialized, /PING-SECRET|upstream output|tokenUsage|evidence|nonce/);
});

test("no canonical routes found fails closed with exit 2 (#19 C8)", () => {
  assert.equal(healthExitCode({ routes: [], counts: { healthy: 0, dead: 0, unknown: 0 } }), 2);
  assert.equal(healthExitCode({ counts: { healthy: 0, dead: 0, unknown: 0 } }), 2);
  assert.equal(healthExitCode(null), 2);
});

test("canonical routes are deduplicated and grouped by billing family", () => {
  const routes = canonicalRoutesFromSettings({
    modelAliases: {
      "developer-model": "opencode-go/deepseek-v4.1-flash:high",
      "scout-model": "opencode-go/deepseek-v4.1-flash:high",
      "reviewer-model": "cliproxyapi/gemini-4-hydrogen-xhigh",
    },
  }, { developer: "development", scout: "scout", reviewer: "reviewer" });
  assert.equal(routes.length, 2);
  assert.deepEqual(routes[0].aliases, ["developer-model", "scout-model"]);
  assert.equal(routes[0].family, "opencode-go");
  assert.equal(routes[1].family, "google-antigravity");
});

test("parse probe stream reads the last assistant message only", () => {
  const stream = [
    JSON.stringify({ type: "message_start", message: { role: "custom", content: "system note" } }),
    assistantEvent("PING-123", "deepseek-v4.1-flash"),
  ].join("\n");
  const parsed = parseProbeStream(stream);
  assert.equal(parsed.text, "PING-123");
  assert.equal(parsed.model, "deepseek-v4.1-flash");
  assert.equal(parsed.stopReason, "stop");
});

test("classifies exact nonce echo as healthy", () => {
  const result = classifyProbe({
    route: { id: "opencode-go/deepseek-v4.1-flash", model: "deepseek-v4.1-flash", effort: "high" },
    nonce: "PING-123",
    exitCode: 0,
    stdout: assistantEvent("PING-123", "deepseek-v4.1-flash", "high"),
    stderr: "",
  });
  assert.equal(result.state, "healthy");
  assert.equal(result.evidence.modelEcho, "deepseek-v4.1-flash");
});

test("classifies quota errors as dead", () => {
  const result = classifyProbe({
    route: { id: "cliproxyapi/gpt-5.6-luna", model: "gpt-5.6-luna", effort: "high" },
    nonce: "PING-123",
    exitCode: 1,
    stdout: "",
    stderr: "429 RESOURCE_EXHAUSTED: You have hit your ChatGPT usage limit",
  });
  assert.equal(result.state, "dead");
  assert.match(result.evidence.error, /usage limit/i);
});

test("classifies token mismatch, tool use and degraded finish as unknown", () => {
  const route = { id: "opencode-go/deepseek-v4.1-flash", model: "deepseek-v4.1-flash", effort: "high" };
  assert.equal(classifyProbe({ route, nonce: "PING-123", exitCode: 0, stdout: assistantEvent("WRONG", "deepseek-v4.1-flash"), stderr: "" }).state, "unknown");
  assert.equal(classifyProbe({ route, nonce: "PING-123", exitCode: 0, stdout: assistantEvent("PING-123 <invoke name=\"bash\">", "deepseek-v4.1-flash"), stderr: "" }).state, "unknown");
  const truncated = JSON.parse(assistantEvent("PING-123", "deepseek-v4.1-flash"));
  truncated.message.stopReason = "length";
  assert.equal(classifyProbe({ route, nonce: "PING-123", exitCode: 0, stdout: JSON.stringify(truncated), stderr: "" }).state, "unknown");
});

test("classifies the three historical L13 quota errors as dead", () => {
  const routes = [
    { id: "cliproxyapi/gpt-5.6-luna", model: "gpt-5.6-luna", effort: "high" },
    { id: "cliproxyapi/claude-sonnet-4-6", model: "claude-sonnet-4-6", effort: "high" },
    { id: "cliproxyapi/claude-opus-4-6-thinking", model: "claude-opus-4-6-thinking", effort: "high" },
  ];
  const runner = ({ route }) => ({ exitCode: 1, stdout: "", stderr: `429 You have hit your ChatGPT usage limit on ${route.model}` });
  const snapshot = buildHealthSnapshot({ routes, runner, nonce: "PING-123" });
  assert.deepEqual(snapshot.routes.map((row) => row.state), ["dead", "dead", "dead"]);
  assert.equal(healthExitCode(snapshot), 1);
});

test("redacts credential material from evidence", () => {
  const text = "Authorization: Bearer sk-secret-123 email=me@example.com https://user:pass@host/path";
  const redacted = redactEvidence(text);
  assert.doesNotMatch(redacted, /sk-secret-123/);
  assert.doesNotMatch(redacted, /me@example\.com/);
  assert.doesNotMatch(redacted, /user:pass/);
});

test("snapshot preserves per-family state and fail-closed exit codes", () => {
  const routes = [
    { id: "opencode-go/deepseek-v4.1-flash", model: "deepseek-v4.1-flash", effort: "high", family: "opencode-go" },
    { id: "cliproxyapi/gpt-5.6-luna", model: "gpt-5.6-luna", effort: "high", family: "openai-codex" },
    { id: "cliproxyapi/bad/unreachable", model: "bad/unreachable", effort: null, family: "unknown" },
  ];
  let calls = 0;
  const runner = ({ route }) => {
    calls += 1;
    if (route.family === "opencode-go") return { exitCode: 0, stdout: assistantEvent("PING-123", "deepseek-v4.1-flash", "high"), stderr: "" };
    if (route.family === "openai-codex") return { exitCode: 1, stdout: "", stderr: "429 usage limit" };
    return { exitCode: 1, stdout: "", stderr: "ECONNREFUSED" };
  };
  const snapshot = buildHealthSnapshot({ routes, runner, nonce: "PING-123", now: "2026-11-29T19:00:00.000Z" });
  assert.equal(calls, 3);
  assert.equal(snapshot.routes[0].state, "healthy");
  assert.equal(snapshot.routes[1].state, "dead");
  assert.equal(snapshot.routes[2].state, "unknown");
  assert.equal(snapshot.families["opencode-go"].state, "healthy");
  assert.equal(snapshot.families["openai-codex"].state, "dead");
  assert.equal(healthExitCode(snapshot), 2);
});
