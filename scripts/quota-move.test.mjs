// Characterization tests for the quota-move transaction seam (#221, #201).
// These pin CURRENT behavior of persistQuotaMove (extracted verbatim from
// command-registry.mjs) at the new module boundary: plan guards, blocked
// paths, atomic publish + backup, decision records, and rollback when the
// record append fails. No new semantics are introduced here.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { persistQuotaMove } from "./lib/quota-move.mjs";

const NOW = Date.parse("2026-12-10T00:00:00.000Z");
const gates = (quotaStatus, quotaEvidence) => [
  { gate: "quota-policy", status: quotaStatus, evidence: quotaEvidence },
  { gate: "runtime-listing", status: "pass", evidence: "fresh" },
];
const candidate = (route, domain, quotaStatus, quotaEvidence, effort = "high") => ({
  role: "developer", route, domain, effort, gates: gates(quotaStatus, quotaEvidence), row: { effort },
});
const primary = () => candidate("cliproxyapi/go/deepseek-v4.1-flash", "opencode-go", "fail", "quota-exhausted: remaining 0");
const fallback = () => candidate("openai-codex/gpt-x", "openai-codex", "pass", "remaining 75");
const moveResult = () => ({
  status: "selected",
  selected: { route: "openai-codex/gpt-x", effort: "high" },
  candidates: [primary(), fallback()],
});
const exhaustedEvidence = { "opencode-go": { remaining: 0, exhausted: true, acquiredInThisOperation: true, source: "opencode-go-usage" } };

function setup(dir, { records = null, models = null } = {}) {
  const recordsPath = join(dir, "reports", "quota-move-decisions.jsonl");
  if (records !== null) { mkdirSync(join(dir, "reports"), { recursive: true }); writeFileSync(recordsPath, records); }
  const modelsPath = join(dir, "models.json");
  if (models !== null) writeFileSync(modelsPath, models);
  return {
    recordsPath, modelsPath,
    deps: { configHome: dir, cwd: dir, env: {}, now: NOW, quotaDecisionRecordsPath: recordsPath },
  };
}
const moveArgs = (deps, over = {}) => ({
  result: moveResult(), role: "developer", pins: {}, evidence: exhaustedEvidence,
  freshThisOperation: true, deps, nowMs: NOW, ...over,
});
const savedModels = () => `${JSON.stringify({ "gentle-ai-worker": { model: "cliproxyapi/go/deepseek-v4.1-flash" } }, null, 2)}\n`;
// Mirrors readDecisionRecords: unparseable lines are skipped, never fatal.
const readRecords = (p) => readFileSync(p, "utf8").split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);

test("persistQuotaMove: no candidate for role is a none with no writes", () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-qmove-"));
  try {
    const { recordsPath, modelsPath, deps } = setup(dir, { models: savedModels() });
    const before = readFileSync(modelsPath, "utf8");
    const out = persistQuotaMove(moveArgs(deps, { role: "ghost", result: { status: "unavailable", selected: null, candidates: [] } }));
    assert.equal(out.action, "none");
    assert.equal(out.reason, "no candidate for role");
    assert.equal(readFileSync(modelsPath, "utf8"), before);
    assert.equal(existsSync(recordsPath), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("persistQuotaMove: non-exhausted primary is a none with no writes", () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-qmove-"));
  try {
    const { recordsPath, modelsPath, deps } = setup(dir, { models: savedModels() });
    const before = readFileSync(modelsPath, "utf8");
    const result = {
      status: "selected", selected: { route: "cliproxyapi/go/deepseek-v4.1-flash", effort: "high" },
      candidates: [candidate("cliproxyapi/go/deepseek-v4.1-flash", "opencode-go", "pass", "remaining 75"), fallback()],
    };
    const out = persistQuotaMove(moveArgs(deps, { result, evidence: { "opencode-go": { acquiredInThisOperation: true, source: "s" } } }));
    assert.equal(out.action, "none");
    assert.match(out.reason, /not quota-exhausted on fresh evidence/);
    assert.equal(readFileSync(modelsPath, "utf8"), before);
    assert.equal(existsSync(recordsPath), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("persistQuotaMove: exhausted but not fresh never moves and writes no record", () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-qmove-"));
  try {
    const { recordsPath, modelsPath, deps } = setup(dir, { models: savedModels() });
    const before = readFileSync(modelsPath, "utf8");
    const stale = { "opencode-go": { remaining: 0, exhausted: true, stale: true, source: "s" } };
    const out = persistQuotaMove(moveArgs(deps, { evidence: stale, freshThisOperation: false }));
    assert.equal(out.action, "none");
    assert.match(out.reason, /not fresh this operation; no move/);
    assert.equal(readFileSync(modelsPath, "utf8"), before);
    assert.equal(existsSync(recordsPath), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("persistQuotaMove: exhausted primary without a selected replacement never moves", () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-qmove-"));
  try {
    const { recordsPath, modelsPath, deps } = setup(dir, { models: savedModels() });
    const before = readFileSync(modelsPath, "utf8");
    const result = { status: "unavailable", selected: null, candidates: [primary(), fallback()] };
    const out = persistQuotaMove(moveArgs(deps, { result }));
    assert.equal(out.action, "none");
    assert.match(out.reason, /no eligible replacement was selected \(status=unavailable\)/);
    assert.equal(readFileSync(modelsPath, "utf8"), before);
    assert.equal(existsSync(recordsPath), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("persistQuotaMove: restored primary without decision-record history never returns", () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-qmove-"));
  try {
    const { recordsPath, modelsPath, deps } = setup(dir, { models: savedModels() });
    const before = readFileSync(modelsPath, "utf8");
    const restored = {
      status: "selected", selected: { route: "cliproxyapi/go/deepseek-v4.1-flash", effort: "high" },
      candidates: [candidate("cliproxyapi/go/deepseek-v4.1-flash", "opencode-go", "pass", "remaining 55"), fallback()],
    };
    const out = persistQuotaMove(moveArgs(deps, {
      result: restored,
      evidence: { "opencode-go": { remaining: 55, exhausted: false, acquiredInThisOperation: true, source: "s" } },
    }));
    assert.equal(out.action, "none");
    assert.match(out.reason, /no prior move record for this family/);
    assert.equal(readFileSync(modelsPath, "utf8"), before);
    assert.equal(existsSync(recordsPath), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("persistQuotaMove: fresh exhausted move persists models.json, dated backup, and decision record", () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-qmove-"));
  try {
    const { recordsPath, modelsPath, deps } = setup(dir, { models: savedModels() });
    const out = persistQuotaMove(moveArgs(deps));
    assert.equal(out.action, "move");
    assert.equal(out.from, "cliproxyapi/go/deepseek-v4.1-flash");
    assert.equal(out.to, "openai-codex/gpt-x");
    assert.equal(out.record, recordsPath);
    const saved = JSON.parse(readFileSync(modelsPath, "utf8"));
    assert.equal(saved["gentle-ai-worker"].model, "openai-codex/gpt-x");
    assert.equal(saved["gentle-ai-worker"].thinking, "high");
    assert.ok(existsSync(out.backup));
    assert.match(out.backup, /\.bak-agent-routing-[\dTZ-]+$/, "backup name carries the dated agent-routing suffix");
    assert.equal(readFileSync(out.backup, "utf8"), savedModels());
    const records = readRecords(recordsPath);
    assert.equal(records.length, 1);
    assert.equal(records[0].action, "move");
    assert.equal(records[0].date, "2026-12-10");
    assert.equal(records[0].family, "opencode-go");
    assert.equal(records[0].domain, "opencode-go");
    assert.equal(records[0].applyGate, "--apply");
    assert.deepEqual(records[0].why.quotaEvidence, {
      remaining: 0, exhausted: true, source: "opencode-go-usage", provider: null, authIndex: null, acquiredAt: null,
    });
    assert.equal(records[0].cooldown.movesThisOperation, 1);
    assert.equal(records[0].cooldown.maxMovesPerFamilyPerOperation, 1);
    assert.equal(records[0].cooldown.alternations, 0);
    assert.ok(records[0].gateResults.some((g) => g.gate === "quota-policy" && g.status === "pass"));
    assert.ok(records[0].gateResults.every((g) => g.status === "pass"), "move record gates all pass");
    assert.equal(records[0].backup, out.backup);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("persistQuotaMove: malformed decision-record lines are ignored, valid history still drives a return", () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-qmove-"));
  try {
    const prior = `${JSON.stringify({ recordedAt: "2026-12-09T00:00:00.000Z", date: "2026-12-09", action: "move", role: "developer", family: "opencode-go", from: "cliproxyapi/go/deepseek-v4.1-flash", to: "openai-codex/gpt-x" })}\n`;
    const { recordsPath, modelsPath, deps } = setup(dir, {
      records: `{not json\n${prior}\n\n`,
      models: `${JSON.stringify({ "gentle-ai-worker": { model: "openai-codex/gpt-x" } }, null, 2)}\n`,
    });
    const out = persistQuotaMove(moveArgs(deps, {
      result: {
        status: "selected", selected: { route: "openai-codex/gpt-x", effort: "high" },
        candidates: [fallback(), candidate("cliproxyapi/go/deepseek-v4.1-flash", "opencode-go", "pass", "remaining 55")],
      },
      evidence: { "opencode-go": { remaining: 55, exhausted: false, acquiredInThisOperation: true, source: "s" }, "openai-codex": { remaining: 75, acquiredInThisOperation: true, source: "s" } },
    }));
    assert.equal(out.action, "return");
    assert.match(readRecords(recordsPath).at(-1).why?.reason ?? "", /primary restored/, "restored-branch reason pins the recovery path");
    assert.equal(out.to, "cliproxyapi/go/deepseek-v4.1-flash");
    assert.equal(JSON.parse(readFileSync(modelsPath, "utf8"))["gentle-ai-worker"].model, "cliproxyapi/go/deepseek-v4.1-flash");
    const records = readRecords(recordsPath);
    assert.equal(records.at(-1).action, "return");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("persistQuotaMove: malformed models.json blocks the move, records blocked, and is never overwritten", () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-qmove-"));
  try {
    const { recordsPath, modelsPath, deps } = setup(dir, { models: "{not json\n" });
    const out = persistQuotaMove(moveArgs(deps));
    assert.equal(out.action, "blocked");
    assert.match(out.reason, /is not valid JSON/);
    assert.equal(readFileSync(modelsPath, "utf8"), "{not json\n");
    const records = readRecords(recordsPath);
    assert.equal(records.length, 1);
    assert.equal(records[0].action, "blocked");
    assert.equal(records[0].writer, null);
    assert.equal(records[0].backup, null);
    assert.equal(records[0].cooldown.movesThisOperation, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("persistQuotaMove: decision-record append failure rolls the routing change back (delegate failure transaction)", () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-qmove-"));
  try {
    // Records parent path is a regular file, so the append after the
    // atomic publish must fail and the move must roll back from backup.
    const { recordsPath, modelsPath, deps } = setup(dir, { models: savedModels() });
    writeFileSync(join(dir, "reports"), "not a directory\n");
    const before = readFileSync(modelsPath, "utf8");
    const out = persistQuotaMove(moveArgs(deps));
    assert.equal(out.action, "blocked");
    assert.equal(out.record, null);
    assert.match(out.reason, /decision record append failed.*rolled back/);
    assert.equal(readFileSync(modelsPath, "utf8"), before);
    assert.equal(existsSync(recordsPath), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
