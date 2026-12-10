#!/usr/bin/env node
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  ISSUE_LABEL,
  ISSUE_TITLE,
  appendOutcomeSection,
  classifyOutcome,
  errorHeadOf,
  formatOutcomeSection,
  parseOutcomeEnv,
  runRefreshSteps,
  surfaceOutcome,
} from "./lib/weekly-refresh-outcome.mjs";

const partialOutcome = {
  status: "partial",
  failedStep: "usage",
  errorHead: "observed-usage exploded",
  completedSteps: ["sync", "overlay"],
};

// Hermetic gh stand-in: records every call, never touches the network or a real binary.
function fakeGh({ issues = [], failLabel = false, failEdit = false } = {}) {
  const calls = [];
  const runner = (bin, ghArgs) => {
    calls.push({ bin, args: ghArgs });
    const [head, sub] = ghArgs;
    if (head === "issue" && sub === "list") return JSON.stringify(issues);
    if (head === "label" && sub === "create") {
      if (failLabel) throw new Error("label create denied");
      return "";
    }
    if (head === "issue" && sub === "edit" && failEdit) throw new Error("add-label denied");
    if (head === "issue" && sub === "create") return "https://example.test/issues/99";
    return "";
  };
  return { calls, runner };
}
const callNames = (calls) => calls.map(({ args }) => args.slice(0, 2).join(" "));

test("failure opens one stable issue when none exists", () => {
  const { calls, runner } = fakeGh();
  const logs = [];
  const result = surfaceOutcome(partialOutcome, { runner, ghBin: "gh-fake", log: (line) => logs.push(line), dateStr: "2026-12-07" });
  assert.equal(result.action, "created");
  assert.deepEqual(callNames(calls), ["issue list", "label create", "label create", "issue create"]);
  const list = calls[0].args;
  assert.ok(list.includes("--repo") && list.includes("darkrei08/pi-model-fit"), "targets this repository explicitly");
  assert.ok(list.includes("--search") && list.some((arg) => arg.includes(`in:title "${ISSUE_TITLE}"`)), "searches by exact title marker");
  assert.ok(calls[1].args.includes("--force") && calls[2].args.includes("--force"), "label create is idempotent-safe");
  const create = calls[3].args;
  assert.ok(create.includes("--title") && create.includes(ISSUE_TITLE));
  assert.ok(create.includes("--label") && create.includes(`${ISSUE_LABEL},needs-triage`), "workflow label plus canonical triage label");
  const body = create[create.indexOf("--body") + 1];
  assert.match(body, /partial/);
  assert.match(body, /usage/);
  assert.match(body, /observed-usage exploded/);
});

test("failure updates the existing stable issue instead of opening a second one", () => {
  const { calls, runner } = fakeGh({ issues: [{ number: 65, title: ISSUE_TITLE }, { number: 66, title: "unrelated" }] });
  const result = surfaceOutcome(partialOutcome, { runner, ghBin: "gh-fake", log: () => {}, dateStr: "2026-12-07" });
  assert.equal(result.action, "updated");
  assert.equal(result.number, 65);
  assert.deepEqual(callNames(calls), ["issue list", "label create", "label create", "issue comment", "issue edit"]);
  assert.ok(calls[3].args.includes("65"));
  assert.ok(calls[4].args.includes("--add-label") && calls[4].args.includes("needs-triage"), "canonical label added on update too");
});

test("label failure degrades instead of creating an issue outside triage", () => {
  const { calls, runner } = fakeGh({ failLabel: true });
  const logs = [];
  const result = surfaceOutcome(partialOutcome, { runner, ghBin: "gh-fake", log: (line) => logs.push(line), dateStr: "2026-12-07" });
  assert.equal(result.action, "degraded");
  assert.deepEqual(callNames(calls), ["issue list", "label create"]);
  assert.match(logs.join("\n"), /GitHub surfacing degraded: label .* unavailable/);
  assert.match(logs.join("\n"), /original outcome \(partial\) preserved/);
});

test("success closes the stable issue, and is a noop without one", () => {
  const ok = { status: "ok", failedStep: null, errorHead: null, completedSteps: ["sync"] };
  const found = fakeGh({ issues: [{ number: 65, title: ISSUE_TITLE }] });
  const closed = surfaceOutcome(ok, { runner: found.runner, ghBin: "gh-fake", log: () => {}, dateStr: "2026-12-14" });
  assert.equal(closed.action, "closed");
  assert.deepEqual(callNames(found.calls), ["issue list", "issue close"]);
  assert.ok(found.calls[1].args.some((arg) => arg.includes("recovered")));

  const missing = fakeGh();
  const noop = surfaceOutcome(ok, { runner: missing.runner, ghBin: "gh-fake", log: () => {}, dateStr: "2026-12-14" });
  assert.equal(noop.action, "noop");
  assert.deepEqual(callNames(missing.calls), ["issue list"]);
});

test("update degrades when the canonical triage label cannot be applied", () => {
  const { calls, runner } = fakeGh({ issues: [{ number: 65, title: ISSUE_TITLE }], failEdit: true });
  const logs = [];
  const result = surfaceOutcome(partialOutcome, { runner, ghBin: "gh-fake", log: (line) => logs.push(line), dateStr: "2026-12-07" });
  assert.equal(result.action, "degraded");
  assert.deepEqual(callNames(calls), ["issue list", "label create", "label create", "issue comment", "issue edit"]);
  assert.match(logs.join("\n"), /GitHub surfacing degraded: add-label denied/);
});

test("gh binary comes from GH_BIN when no runner bin is given", () => {
  const previous = process.env.GH_BIN;
  process.env.GH_BIN = "gh-from-env";
  try {
    const { calls, runner } = fakeGh();
    surfaceOutcome(partialOutcome, { runner, log: () => {}, dateStr: "2026-12-07" });
    assert.ok(calls.length > 0 && calls.every(({ bin }) => bin === "gh-from-env"));
  } finally {
    if (previous === undefined) delete process.env.GH_BIN;
    else process.env.GH_BIN = previous;
  }
});

test("missing gh degrades to a log line and never masks the original failure", () => {
  const logs = [];
  const runner = () => {
    throw Object.assign(new Error("spawn gh ENOENT"), { code: "ENOENT" });
  };
  const failed = surfaceOutcome(partialOutcome, { runner, ghBin: "gh", log: (line) => logs.push(line), dateStr: "2026-12-07" });
  assert.equal(failed.action, "degraded");
  assert.equal(failed.degraded, true);
  assert.match(failed.reason, /gh not found/);
  assert.match(logs.join("\n"), /degraded/);
  assert.match(logs.join("\n"), /original outcome \(partial\) preserved/);

  const ok = surfaceOutcome({ status: "ok", failedStep: null, errorHead: null, completedSteps: [] }, { runner, ghBin: "gh", log: () => {}, dateStr: "2026-12-07" });
  assert.equal(ok.action, "degraded");
});

function fakeSteps(failures = {}) {
  const ran = [];
  const reportOutcomes = [];
  const stepFns = {};
  for (const name of ["sync", "overlay", "usage", "ingest", "report", "site"]) {
    stepFns[name] = (outcome) => {
      ran.push(name);
      if (name === "report") reportOutcomes.push(outcome);
      if (failures[name]) throw failures[name];
    };
  }
  return { stepFns, ran, reportOutcomes };
}

test("partial failure skips the site step and embeds the outcome in the report", () => {
  const { stepFns, ran, reportOutcomes } = fakeSteps({ usage: new Error("observed-usage exploded\nstack follows") });
  const result = runRefreshSteps(stepFns);
  assert.equal(result.outcome.status, "partial");
  assert.equal(result.outcome.failedStep, "usage");
  assert.equal(result.outcome.errorHead, "observed-usage exploded");
  assert.deepEqual(result.outcome.completedSteps, ["sync", "overlay"]);
  assert.deepEqual(ran, ["sync", "overlay", "usage", "report"], "site never runs; report is attempted with the outcome");
  assert.equal(reportOutcomes.at(-1).status, "partial");
  assert.equal(result.needsOutcomeAppend, false);
});

test("failure at the first step is failed, not partial", () => {
  const { stepFns, ran } = fakeSteps({ sync: new Error("gateway down") });
  const result = runRefreshSteps(stepFns);
  assert.equal(result.outcome.status, "failed");
  assert.equal(result.outcome.failedStep, "sync");
  assert.ok(!ran.includes("site"));
  assert.equal(classifyOutcome([], "sync", new Error("gateway down")).status, "failed");
});

test("a green run reaches the site step with an ok report outcome", () => {
  const { stepFns, ran, reportOutcomes } = fakeSteps();
  const result = runRefreshSteps(stepFns);
  assert.equal(result.outcome.status, "ok");
  assert.deepEqual(ran, ["sync", "overlay", "usage", "ingest", "report", "site"]);
  assert.equal(reportOutcomes[0].status, "ok");
  assert.equal(result.needsOutcomeAppend, false);
});

test("site failure re-runs the report with the failure outcome", () => {
  const { stepFns, ran, reportOutcomes } = fakeSteps({ site: new Error("pages build broke") });
  const result = runRefreshSteps(stepFns);
  assert.equal(result.outcome.status, "partial");
  assert.equal(result.outcome.failedStep, "site");
  assert.deepEqual(reportOutcomes.map((outcome) => outcome.status), ["ok", "partial"]);
  assert.equal(ran.filter((name) => name === "report").length, 2);
  assert.equal(result.needsOutcomeAppend, false);
});

test("report failure leaves needsOutcomeAppend for the dated-report fallback", () => {
  const { stepFns } = fakeSteps({ report: new Error("report broke") });
  const result = runRefreshSteps(stepFns);
  assert.equal(result.outcome.failedStep, "report");
  assert.equal(result.needsOutcomeAppend, true);
});

test("outcome section, env parsing and error head are sanitized and round-tripped", () => {
  const section = formatOutcomeSection(partialOutcome);
  assert.match(section, /^## Weekly refresh outcome$/m);
  assert.match(section, /Status: `partial`/);
  assert.match(section, /Failed step: `usage`/);
  assert.match(section, /Error: `observed-usage exploded`/);

  assert.deepEqual(parseOutcomeEnv(JSON.stringify(partialOutcome)), partialOutcome);
  assert.equal(parseOutcomeEnv(""), null);
  assert.equal(parseOutcomeEnv("{nope"), null);
  assert.equal(parseOutcomeEnv(JSON.stringify({ status: "weird" })), null);

  assert.equal(errorHeadOf({ stderr: "\nfirst real line\nsecond line", message: "Command failed" }), "first real line");
  assert.equal(errorHeadOf(new Error("x".repeat(300))).length, 200);
});

test("appendOutcomeSection creates the dated report fallback with the section", () => {
  const dir = mkdtempSync(join(tmpdir(), "weekly-refresh-outcome-"));
  try {
    const path = join(dir, "reports", "2026-12-07.md");
    appendOutcomeSection(path, partialOutcome);
    assert.match(readFileSync(path, "utf8"), /## Weekly refresh outcome/);
    assert.match(readFileSync(path, "utf8"), /Failed step: `usage`/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("report.mjs accepts the outcome via env instead of a forked generator", () => {
  const reportSource = readFileSync(join(import.meta.dirname, "report.mjs"), "utf8");
  assert.match(reportSource, /WEEKLY_REFRESH_OUTCOME/);
  assert.match(reportSource, /formatOutcomeSection\(weeklyRefreshOutcome\)/);
  const refreshSource = readFileSync(join(import.meta.dirname, "weekly-refresh.mjs"), "utf8");
  assert.match(refreshSource, /isEntrypoint\(import\.meta\.url\)/);
});
