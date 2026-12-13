#!/usr/bin/env node
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { buildBenchmarkSnapshot, renderBenchmarkMarkdown } from "./benchmark.mjs";
import { compareHistory, loadHistory } from "./history.mjs";
import { buildMemoryDirective, buildSkillOptCommand } from "./skillopt.mjs";
import { chooseAvailable, formatRoute } from "./report-helpers.mjs";

const inventory = {
  availableModels: ["cliproxyapi/gpt-5.6-luna"],
  modelsMetadata: {
    "cliproxyapi/gpt-5.6-luna": {
      provider: "cliproxyapi",
      model: "gpt-5.6-luna",
      context: "272K",
      maxOut: "128K",
      thinking: true,
      images: true,
    },
  },
  aliases: { "native-luna": { model: "cliproxyapi/gpt-5.6-luna", effort: "high" } },
  roles: [{ role: "developer", model: "cliproxyapi/gpt-5.6-luna" }],
  loggedInProviders: ["openai-codex"],
};
const preflight = {
  probe: { status: "ok", modelCount: 1 },
  models: [{ id: "cliproxyapi/gpt-5.6-luna", provider: "cliproxyapi", context: "272K", maxOut: "128K" }],
  providers: [{ provider: "cliproxyapi", configured: false, modelCount: 1, state: "reachable" }],
};

test("builds a fail-closed static benchmark without pretending inference ran", () => {
  const snapshot = buildBenchmarkSnapshot({ inventory, preflight, now: "2026-10-21T12:00:00.000Z" });
  assert.equal(snapshot.schemaVersion, 1);
  assert.equal(snapshot.routes[0].route, "cliproxyapi/gpt-5.6-luna:high");
  assert.equal(snapshot.routes[0].evidence.catalogListed, "UNKNOWN");
  assert.equal(snapshot.routes[0].evidence.piListed, "PASS");
  assert.equal(snapshot.routes[0].evidence.entitled, "UNKNOWN");
  assert.equal(snapshot.benchmarks.correctness.status, "PASS");
  assert.equal(snapshot.benchmarks.contextSafety.status, "PASS");
  assert.equal(snapshot.benchmarks.latency.status, "NOT RUN");
  assert.equal(snapshot.benchmarks.consumption.status, "UNKNOWN");
  assert.equal(snapshot.benchmarks.inference.status, "NOT RUN");
});

test("empty route evidence is unknown rather than a correctness pass", () => {
  const snapshot = buildBenchmarkSnapshot({
    inventory: { roles: [], aliases: {}, modelsMetadata: {} },
    preflight: { models: [] },
    history: { files: [], previous: [], missingVersions: 0 },
    now: "2026-10-21T12:00:00.000Z",
  });
  assert.deepEqual(snapshot.routes, []);
  assert.equal(snapshot.benchmarks.correctness.status, "UNKNOWN");
});

test("role-specific output floors allow the summarizer policy", () => {
  const snapshot = buildBenchmarkSnapshot({
    inventory: {
      roles: [{ role: "summarizer", model: "provider/summarizer" }],
      aliases: {},
      modelsMetadata: { "provider/summarizer": { provider: "provider", context: "128K", maxOut: "8K" } },
    },
    preflight: { models: [{ id: "provider/summarizer" }] },
    history: { files: [], previous: [], missingVersions: 0 },
    now: "2026-10-21T12:00:00.000Z",
  });
  assert.equal(snapshot.routes[0].context.status, "PASS");
  assert.equal(snapshot.benchmarks.correctness.status, "PASS");
});

test("below-threshold route is advisory rather than a correctness failure", () => {
  const snapshot = buildBenchmarkSnapshot({
    inventory: {
      roles: [{ role: "technical-writer", model: "provider/light" }],
      aliases: {},
      modelsMetadata: { "provider/light": { provider: "provider", context: "1M", maxOut: "16.4K" } },
    },
    preflight: { models: [{ id: "provider/light" }] },
    history: { files: [], previous: [], missingVersions: 0 },
    now: "2026-10-21T12:00:00.000Z",
  });
  assert.equal(snapshot.routes[0].context.status, "ADVISORY");
  assert.equal(snapshot.benchmarks.correctness.status, "PASS");
  assert.equal(snapshot.benchmarks.contextSafety.status, "UNKNOWN");
});

test("loads current and two prior dated reports and reports missing history explicitly", () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-model-fit-history-"));
  writeFileSync(join(dir, "2026-10-19.md"), "# Model Evaluation & Role Fit Report (2026-10-19)\n| **developer** | `old/model` | medium |\n");
  writeFileSync(join(dir, "2026-10-19-pfit-overlap.md"), "# Model Evaluation & Role Fit Report (2026-10-19)\n| **developer** | `duplicate/model` | medium |\n");
  writeFileSync(join(dir, "2026-10-20.md"), "# Model Evaluation & Role Fit Report (2026-10-20)\n| **developer** | `mid/model` | medium |\n");
  const history = loadHistory({ reportsDir: dir, currentDate: "2026-10-21" });
  assert.deepEqual(history.files.map((row) => row.date), ["2026-10-20", "2026-10-19"]);
  const comparison = compareHistory({ current: { date: "2026-10-21", roles: { developer: "new/model" } }, history });
  assert.deepEqual(comparison.previous.map((row) => row.date), ["2026-10-20", "2026-10-19"]);
  assert.equal(comparison.changes.length, 2);
  assert.deepEqual(comparison.changes.map((row) => row.date), ["2026-10-20", "2026-10-19"]);
  assert.equal(comparison.missingVersions, 0);
});

test("selects only Pi-listed recommendation routes and fails closed", () => {
  const available = new Set(["cliproxyapi/gpt-6-luna"]);
  assert.equal(chooseAvailable(["cliproxyapi/claude-opus-5-5", "cliproxyapi/gpt-6-luna"], available), "cliproxyapi/gpt-6-luna");
  assert.equal(chooseAvailable(["cliproxyapi/claude-opus-5-5"], available), null);
  assert.equal(chooseAvailable([], available), null);
  assert.equal(formatRoute("cliproxyapi/gpt-6-luna", "high"), "cliproxyapi/gpt-6-luna:high");
  assert.equal(formatRoute(null, "high"), "UNVERIFIED");
});

test("renders a credentials-free SkillOpt command and memory directive", () => {
  const command = buildSkillOptCommand({ runner: "/opt/SkillOpt/plugins/run-sleep.sh", project: "/repo", targetSkillPath: "/repo/SKILL.md" });
  assert.deepEqual(command, ["/opt/SkillOpt/plugins/run-sleep.sh", "dry-run", "--project", "/repo", "--source", "pi", "--target-skill-path", "/repo/SKILL.md", "--backend", "mock", "--json"]);
  const directive = buildMemoryDirective({ route: "cliproxyapi/gpt-5.6-luna:high", gates: ["Pi-listed", "entitlement UNKNOWN", "inference NOT RUN", "quota UNKNOWN"] });
  assert.match(directive, /model-fit evidence directive/i);
  assert.match(directive, /entitlement UNKNOWN/);
  assert.doesNotMatch(directive, /token|Bearer|secret/i);
});

test("benchmark taxonomy doc pins grades, nine families, gaps, and NOT RUN scope", () => {
  const doc = readFileSync(new URL("../references/research/2026-12-13-benchmark-taxonomy.md", import.meta.url), "utf8");
  assert.match(doc, /Benchmark claims vary by model version, effort, prompt, route, tools, context, contamination and sample size; naive ranking misleads routing\./);
  for (const grade of ["Grade A", "Grade B", "Grade U"]) assert.ok(doc.includes(grade), `missing ${grade}`);
  for (const family of ["navigation", "small fixes", "debugging", "architecture", "review", "tests", "docs", "retrieval", "long-context"]) assert.ok(doc.includes(family), `missing family ${family}`);
  assert.ok((doc.match(/\| GAP \|/g) ?? []).length >= 3, "expected explicit GAP rows in the taxonomy");
  assert.match(doc, /NOT RUN/);
  assert.match(doc, /Routing-relevant conclusions/);
  assert.match(doc, /no raw-score ranking/i);
});

console.log("model benchmark, history, and SkillOpt seams passed");
