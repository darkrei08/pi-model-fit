#!/usr/bin/env node
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createHash } from "node:crypto";
import {
  ISSUE_LABEL,
  ISSUE_TITLE,
  QUOTA_MOVE_ENV,
  SOURCE_MAX_AGE_ENV,
  adaptSnapshot,
  appendOutcomeSection,
  assessSourceFreshness,
  buildShadowRecommendation,
  buildWeeklyDelta,
  classifyOutcome,
  deriveResearchNeeded,
  errorHeadOf,
  evaluateQuotaMove,
  fetchSourceContent,
  formatOutcomeSection,
  parseOutcomeEnv,
  probeSourceUrls,
  quotaMoveStepOutcome,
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
  for (const name of ["sync", "overlay", "usage", "quota-move", "ingest", "freshness", "retrieval", "delta", "report", "site"]) {
    stepFns[name] = (outcome) => {
      ran.push(name);
      if (name === "report") reportOutcomes.push(outcome);
      if (failures[name]) throw failures[name];
    };
  }
  return { stepFns, ran, reportOutcomes };
}

test("partial failure skips the site step and embeds the outcome in the report", async () => {
  const { stepFns, ran, reportOutcomes } = fakeSteps({ usage: new Error("observed-usage exploded\nstack follows") });
  const result = await runRefreshSteps(stepFns);
  assert.equal(result.outcome.status, "partial");
  assert.equal(result.outcome.failedStep, "usage");
  assert.equal(result.outcome.errorHead, "observed-usage exploded");
  assert.deepEqual(result.outcome.completedSteps, ["sync", "overlay"]);
  assert.deepEqual(ran, ["sync", "overlay", "usage", "report"], "site never runs; report is attempted with the outcome");
  assert.equal(reportOutcomes.at(-1).status, "partial");
  assert.equal(result.needsOutcomeAppend, false);
});

test("failure at the first step is failed, not partial", async () => {
  const { stepFns, ran } = fakeSteps({ sync: new Error("gateway down") });
  const result = await runRefreshSteps(stepFns);
  assert.equal(result.outcome.status, "failed");
  assert.equal(result.outcome.failedStep, "sync");
  assert.ok(!ran.includes("site"));
  assert.equal(classifyOutcome([], "sync", new Error("gateway down")).status, "failed");
});

test("a green run reaches the site step with an ok report outcome", async () => {
  const { stepFns, ran, reportOutcomes } = fakeSteps();
  const result = await runRefreshSteps(stepFns);
  assert.equal(result.outcome.status, "ok");
  // Adjustment for #297: research stages run between ingest and report.
  assert.deepEqual(ran, ["sync", "overlay", "usage", "quota-move", "ingest", "freshness", "retrieval", "delta", "report", "site"]);
  assert.equal(result.outcome.researchStages.delta.status, "ok");
  assert.equal(reportOutcomes[0].researchStages.freshness.status, "ok");
  assert.equal(result.quotaMoveOutcome.outcome, "unknown");
  assert.equal(reportOutcomes[0].status, "ok");
  assert.equal(result.needsOutcomeAppend, false);
});

test("quota-move without env is a recorded unknown/no-op and never runs or fails (#19 C10)", async () => {
  let calls = 0;
  const evaluated = evaluateQuotaMove({ env: {}, run: () => { calls += 1; return "{}"; } });
  assert.equal(calls, 0);
  assert.equal(evaluated.outcome, "unknown");
  assert.equal(evaluated.ran, false);
  assert.match(evaluated.detail, new RegExp(QUOTA_MOVE_ENV));
  // Explicit-disable spellings must never enable automatic writes.
  for (const off of ["0", "false", "no", "off", ""]) {
    const disabled = evaluateQuotaMove({ env: { [QUOTA_MOVE_ENV]: off }, run: () => { calls += 1; return "{}"; } });
    assert.equal(disabled.ran, false, `env value ${JSON.stringify(off)} must not run`);
  }
  assert.equal(calls, 0);
  const enabled = evaluateQuotaMove({ env: { [QUOTA_MOVE_ENV]: "true" }, run: () => { calls += 1; return JSON.stringify({ status: "unknown" }); } });
  assert.equal(calls, 1);
  assert.equal(enabled.ran, true);
  // A throwing step function still cannot fail the refresh.
  const { stepFns, ran } = fakeSteps({ "quota-move": new Error("fit select exploded") });
  const result = await runRefreshSteps(stepFns);
  assert.equal(result.outcome.status, "ok");
  assert.equal(result.quotaMoveOutcome.outcome, "unknown");
  assert.match(result.quotaMoveOutcome.detail, /fit select exploded/);
  // Adjustment for #297: research stages run between ingest and report.
  assert.deepEqual(ran, ["sync", "overlay", "usage", "quota-move", "ingest", "freshness", "retrieval", "delta", "report", "site"]);
});

test("quota-move with env evaluates through the runner and records move/blocked without failing", () => {
  const env = { [QUOTA_MOVE_ENV]: "1" };
  const moved = evaluateQuotaMove({ env, run: () => JSON.stringify({ status: "selected", quotaMove: { action: "move", role: "developer", family: "opencode-go" } }) });
  assert.equal(moved.outcome, "move");
  assert.equal(moved.ran, true);
  const absent = evaluateQuotaMove({ env, run: () => JSON.stringify({ status: "unknown", quotaRemainingSources: { keeper: { availability: "absent" }, "opencode-go-usage": { availability: "absent" } } }) });
  assert.equal(absent.outcome, "unknown");
  assert.match(absent.detail, /absent/);
  const blockedError = Object.assign(new Error("exit 1"), { stdout: JSON.stringify({ quotaMove: { action: "blocked", role: "developer", family: "opencode-go" } }) });
  const blocked = evaluateQuotaMove({ env, run: () => { throw blockedError; } });
  assert.equal(blocked.outcome, "blocked");
  // No-role apply with a move AND a blocked sibling: blocked wins the record.
  const mixedError = Object.assign(new Error("exit 1"), { stdout: JSON.stringify({ quotaMove: { action: "move", role: "developer", family: "opencode-go" }, quotaMoves: [{ action: "move", role: "developer", family: "opencode-go" }, { action: "blocked", role: "scout", family: "anthropic" }] }) });
  const mixed = evaluateQuotaMove({ env, run: () => { throw mixedError; } });
  assert.equal(mixed.outcome, "blocked");
  assert.match(mixed.detail, /scout/);
});

test("quota-move dry run never evaluates or moves routing, even with the opt-in env (#19 C10)", () => {
  let calls = 0;
  const dry = quotaMoveStepOutcome({ dryRun: true, env: { [QUOTA_MOVE_ENV]: "1" }, run: () => { calls += 1; return "{}"; } });
  assert.equal(calls, 0);
  assert.equal(dry.ran, false);
  assert.match(dry.detail, /dry-run/);
  const live = quotaMoveStepOutcome({ dryRun: false, env: { [QUOTA_MOVE_ENV]: "1" }, run: () => { calls += 1; return JSON.stringify({ status: "unknown" }); } });
  assert.equal(calls, 1);
  assert.equal(live.outcome, "unknown");
});

test("site failure re-runs the report with the failure outcome", async () => {
  const { stepFns, ran, reportOutcomes } = fakeSteps({ site: new Error("pages build broke") });
  const result = await runRefreshSteps(stepFns);
  assert.equal(result.outcome.status, "partial");
  assert.equal(result.outcome.failedStep, "site");
  assert.deepEqual(reportOutcomes.map((outcome) => outcome.status), ["ok", "partial"]);
  assert.equal(ran.filter((name) => name === "report").length, 2);
  assert.equal(result.needsOutcomeAppend, false);
});

test("report failure leaves needsOutcomeAppend for the dated-report fallback", async () => {
  const { stepFns } = fakeSteps({ report: new Error("report broke") });
  const result = await runRefreshSteps(stepFns);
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

test("a failing research stage degrades visibly and never changes an ok outcome (#297)", async () => {
  const { stepFns, ran } = fakeSteps({ freshness: new Error("source-index unreadable") });
  const result = await runRefreshSteps(stepFns);
  assert.equal(result.outcome.status, "ok");
  assert.equal(result.outcome.researchStages.freshness.status, "degraded");
  assert.match(result.outcome.researchStages.freshness.errorHead, /source-index unreadable/);
  assert.equal(result.outcome.researchStages.retrieval.status, "ok");
  assert.ok(ran.includes("site"), "gate steps still complete the refresh");
  assert.ok(result.outcome.completedSteps.includes("freshness"));
});

test("assessSourceFreshness classifies fresh, stale and unavailable sources", () => {
  const now = new Date("2026-12-14T00:00:00.000Z");
  const sources = [
    { id: "fresh", url: "https://example.test/fresh", verification: { checkedAt: "2026-12-01", status: "verified" } },
    { id: "edge", url: "https://example.test/edge", checkedAt: "2026-11-14T00:00:00.000Z" },
    { id: "stale", url: "https://example.test/stale", verification: { checkedAt: "2026-11-13T00:00:00.000Z" } },
    { id: "no-url", verification: { checkedAt: "2026-12-13" } },
    { id: "no-date", url: "https://example.test/no-date" },
    { id: "bad-date", url: "https://example.test/bad", checkedAt: "not-a-date" },
  ];
  const out = assessSourceFreshness(sources, now, 30);
  assert.equal(out.fresh.status, "fresh");
  assert.equal(out.edge.status, "fresh", "age exactly maxAgeDays is fresh");
  assert.equal(out.stale.status, "stale");
  assert.equal(out["no-url"].status, "unavailable");
  assert.equal(out["no-date"].status, "unavailable");
  assert.equal(out["bad-date"].status, "unavailable");
  assert.equal(out.fresh.checkedAt, "2026-12-01");
});

test("assessSourceFreshness defaults maxAgeDays from the env, else 30", () => {
  const now = new Date("2026-12-14T00:00:00.000Z");
  const sources = [{ id: "s", url: "https://example.test/s", checkedAt: "2026-11-24T00:00:00.000Z" }];
  const previous = process.env[SOURCE_MAX_AGE_ENV];
  try {
    delete process.env[SOURCE_MAX_AGE_ENV];
    assert.equal(assessSourceFreshness(sources, now).s.status, "fresh", "20 days is within the default 30");
    process.env[SOURCE_MAX_AGE_ENV] = "10";
    assert.equal(assessSourceFreshness(sources, now).s.status, "stale", "20 days exceeds env max age 10");
    process.env[SOURCE_MAX_AGE_ENV] = "bogus";
    assert.equal(assessSourceFreshness(sources, now).s.status, "fresh", "invalid env falls back to 30");
  } finally {
    if (previous === undefined) delete process.env[SOURCE_MAX_AGE_ENV];
    else process.env[SOURCE_MAX_AGE_ENV] = previous;
  }
});

test("probeSourceUrls records httpStatus per source and degrades failures to source-unavailable", async () => {
  const calls = [];
  const timeout = new Error("The operation was aborted due to timeout");
  timeout.name = "TimeoutError";
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith("/ok")) return { status: 200 };
    if (url.endsWith("/missing")) return { status: 404 };
    if (url.endsWith("/slow")) throw timeout;
    throw new Error("socket hang up");
  };
  const out = await probeSourceUrls([
    { id: "ok", url: "https://example.test/ok" },
    { id: "missing", url: "https://example.test/missing" },
    { id: "slow", url: "https://example.test/slow" },
    { id: "down", url: "https://example.test/down" },
    { id: "no-url" },
  ], fetchImpl);
  assert.deepEqual(out.ok, { status: "ok", httpStatus: 200, url: "https://example.test/ok" });
  assert.equal(out.missing.status, "source-unavailable");
  assert.equal(out.missing.httpStatus, 404);
  assert.equal(out.slow.status, "source-unavailable");
  assert.match(out.slow.reason, /timeout/i);
  assert.equal(out.down.status, "source-unavailable");
  assert.match(out.down.reason, /socket hang up/);
  assert.equal(out["no-url"].status, "source-unavailable");
  assert.ok(calls.every(({ options }) => options.method === "GET" && options.signal), "bounded direct GET with abort signal");
});

test("adaptSnapshot maps allowances by domain and sources by id into compare sections", () => {
  const snapped = adaptSnapshot(
    { capturedAt: "2026-12-14", domains: { "opencode-go": { kind: "dollar-metered", evidenceRefreshedAt: "2026-12-10" } } },
    { sources: [{ id: "src-a", url: "https://example.test/a", verification: { status: "verified", checkedAt: "2026-12-01" } }] },
  );
  assert.deepEqual(Object.keys(snapped.allowances), ["opencode-go"]);
  assert.equal(snapped.allowances["opencode-go"].checkedAt, "2026-12-10");
  assert.equal(snapped.sources["src-a"].status, "verified");
  assert.equal(snapped.sources["src-a"].checkedAt, "2026-12-01");
  assert.equal(snapped.sources["src-a"].url, "https://example.test/a");
});

test("buildWeeklyDelta degrades when the previous git snapshot cannot be read", () => {
  const allowances = { capturedAt: "2026-12-14", domains: { go: { evidenceRefreshedAt: "2026-12-14" } } };
  const sourceIndex = { sources: [{ id: "src-a", url: "https://example.test/a", verification: { status: "verified", checkedAt: "2026-12-14" } }] };
  const artifact = buildWeeklyDelta({
    gitShow: () => { throw new Error("HEAD:path not in HEAD"); },
    currentAllowances: allowances,
    currentSources: sourceIndex,
    freshness: {},
    probes: {},
    now: new Date("2026-12-14T00:00:00.000Z"),
    runMatrix: () => JSON.stringify({ rows: [{ route: "a/b" }, { route: "c/d" }] }),
  });
  assert.equal(artifact.delta.previousUnavailable, true);
  assert.ok(artifact.degraded.length >= 2, "both previous reads degraded visibly");
  assert.ok(artifact.degraded.some((line) => /previous allowances/.test(line)));
  // Adjusted for RC-03: shadow is a genuine recommendations array, not a rows-count note.
  assert.equal(artifact.shadow.rows, 2);
  assert.equal(artifact.shadow.applied, false);
  assert.ok(Array.isArray(artifact.shadow.recommendations));
  assert.equal(artifact.shadow.recommendations.length, 1);
  assert.equal(artifact.shadow.recommendations[0].applied, false);
  assert.doesNotMatch(String(artifact.shadow.note ?? ""), /not wired/);
  assert.equal(artifact.generatedAt, "2026-12-14T00:00:00.000Z");
});

test("deriveResearchNeeded maps freshness, probes and delta classes to reasons", () => {
  const needed = deriveResearchNeeded({
    freshness: { stale1: { status: "stale" }, gone1: { status: "unavailable" }, fresh1: { status: "fresh" } },
    probes: { stale1: { status: "source-unavailable" } },
    delta: {
      changes: [
        { section: "sources", id: "chg1", class: "confirmed-change" },
        { section: "sources", id: "dep1", class: "announced-deprecation" },
        { section: "allowances", id: "ret1", class: "verified-retirement" },
        { section: "sources", id: "conf1", class: "new-conflict" },
        { section: "sources", id: "same1", class: "unchanged" },
        { section: "sources", id: "flag1", class: "unchanged", stale: true },
      ],
    },
  });
  const byId = Object.fromEntries(needed.map((entry) => [entry.id, entry.reason]));
  assert.equal(byId.stale1, "stale-source");
  assert.equal(byId.gone1, "source-unavailable");
  assert.equal(byId.chg1, "confirmed-change");
  assert.equal(byId.dep1, "announced-deprecation");
  assert.equal(byId.ret1, "verified-retirement");
  assert.equal(byId.conf1, "new-conflict");
  assert.equal(byId.flag1, "stale-source");
  assert.ok(!("same1" in byId) && !("fresh1" in byId));
});

test("report.mjs accepts the outcome via env instead of a forked generator", () => {
  const reportSource = readFileSync(join(import.meta.dirname, "report.mjs"), "utf8");
  assert.match(reportSource, /WEEKLY_REFRESH_OUTCOME/);
  assert.match(reportSource, /formatOutcomeSection\(weeklyRefreshOutcome\)/);
  const refreshSource = readFileSync(join(import.meta.dirname, "weekly-refresh.mjs"), "utf8");
  assert.match(refreshSource, /isEntrypoint\(import\.meta\.url\)/);
});

// --- RC-03 shadow adapter ---------------------------------------------------
const FRESH_PROVENANCE = { reusableForRouting: true, state: "fresh" };
const shadowRow = (over = {}) => ({
  role: "developer", route: "p/aaa", effort: "high", domain: "d-a", billingPool: "pool-a",
  plan: "UNKNOWN", price: "$0.15/$0.60", tps: 999, ttft: 10, coding: 50, tb4: "10%",
  floor: "n/a", flags: "", health: "ok", ...over,
});
const shadowQuota = () => ({
  "d-a": { remaining: 100, unit: "percent", billingPool: "pool-a", acquiredInThisOperation: true, windows: [{ key: "weekly", unit: "percent" }] },
  "d-b": { remaining: 900, unit: "percent", billingPool: "pool-b", acquiredInThisOperation: true, windows: [{ key: "weekly", unit: "percent" }] },
});

test("RC-03 adapter: ttft drives latency, tps stays separate throughput, proxy labels honest", () => {
  const out = buildShadowRecommendation({
    matrixRows: [
      shadowRow({ route: "p/aaa", domain: "d-a", billingPool: "pool-a", tps: 999, ttft: 10, coding: 50, tb4: "10%" }),
      shadowRow({ route: "p/bbb", domain: "d-b", billingPool: "pool-b", tps: 10, ttft: 0.5, coding: 50, tb4: "10%" }),
    ],
    quotaByDomain: shadowQuota(),
    taskFamilyByRole: { developer: "routine" },
  }, { provenance: FRESH_PROVENANCE });
  assert.equal(out.applied, false);
  assert.equal(out.recommendations.length, 1);
  const rec = out.recommendations[0];
  assert.equal(rec.role, "developer");
  assert.equal(rec.taskFamily, "routine");
  // routine ranks latency first: low ttft (p/bbb) wins despite far lower tps.
  assert.equal(rec.shadowRecommendation, "p/bbb");
  assert.equal(rec.eligible, true);
  assert.equal(rec.applied, false);
  const aaa = rec.candidates.find((c) => c.route === "p/aaa");
  const bbb = rec.candidates.find((c) => c.route === "p/bbb");
  assert.equal(aaa.axes.latency.source, "ttft");
  assert.equal(aaa.axes.latency.value, 10);
  assert.equal(aaa.axes.throughput.source, "tps");
  assert.equal(aaa.axes.throughput.value, 999);
  assert.equal(bbb.axes.latency.value, 0.5);
  assert.equal(aaa.axes.quality.label, "coding-score-proxy");
  assert.equal(aaa.axes.quality.source, "coding");
  assert.equal(aaa.axes.reliability.kind, "proxy-benchmark");
  assert.notEqual(aaa.axes.reliability.kind, "measured-operational");
  assert.equal(aaa.axes.quotaPreservation.status, "known");
  assert.equal(bbb.axes.quotaPreservation.value, 900);
});

test("RC-03 adapter: quota pool mismatch -> quotaPreservation unknown with reason", () => {
  const quota = shadowQuota();
  quota["d-b"] = { remaining: 900, unit: "percent", billingPool: "pool-OTHER", acquiredInThisOperation: true };
  const out = buildShadowRecommendation({
    matrixRows: [shadowRow({ route: "p/bbb", domain: "d-b", billingPool: "pool-b" })],
    quotaByDomain: quota,
    taskFamilyByRole: { developer: "coding" },
  }, { provenance: FRESH_PROVENANCE });
  const cand = out.recommendations[0].candidates.find((c) => c.route === "p/bbb");
  assert.equal(cand.axes.quotaPreservation.status, "unknown");
  assert.equal(cand.axes.quotaPreservation.value, null);
  assert.match(cand.axes.quotaPreservation.reason, /pool/);
});

test("RC-03 adapter: contradictory fail gate on shadow pick -> eligible=false", () => {
  const rowA = shadowRow({ route: "p/aaa", domain: "d-a", billingPool: "pool-a" });
  const selection = {
    status: "selected", selected: rowA, eligible: [],
    candidates: [{
      route: "p/aaa", domain: "d-a", billingDomain: "d-a", passes: true, row: rowA,
      gates: [{ gate: "quota-policy", status: "fail", evidence: "contradictory failure" }],
    }],
  };
  const out = buildShadowRecommendation({
    selectorResultsByRole: { developer: selection },
    quotaByDomain: shadowQuota(),
    taskFamilyByRole: { developer: "coding" },
  }, {});
  const rec = out.recommendations[0];
  assert.equal(rec.applied, false);
  assert.equal(rec.eligible, false);
  assert.match(rec.reason, /contradictory|fail gate/i);
});

test("RC-03 adapter: missing axes stay unknown, applied always false", () => {
  const out = buildShadowRecommendation({
    matrixRows: [shadowRow({ route: "p/aaa", tps: "—", ttft: "—", coding: "—", tb4: "—" })],
    quotaByDomain: {},
    taskFamilyByRole: { developer: "coding" },
  }, { provenance: FRESH_PROVENANCE });
  const rec = out.recommendations[0];
  assert.equal(rec.applied, false);
  const cand = rec.candidates[0];
  assert.equal(cand.axes.quality.status, "unknown");
  assert.equal(cand.axes.latency.status, "unknown");
  assert.equal(cand.axes.throughput.status, "unknown");
  assert.equal(cand.axes.reliability.status, "unknown");
  assert.equal(cand.axes.quotaPreservation.status, "unknown");
});

// --- RC-04 research execution ----------------------------------------------
const fakeResponse = ({ status = 200, body = "", contentLength = null } = {}) => ({
  status,
  ok: status >= 200 && status < 300,
  headers: { get: (name) => (String(name).toLowerCase() === "content-length" ? contentLength : null) },
  text: async () => body,
});

test("RC-04 fetchSourceContent: 200 -> deterministic sha256, title only, registry untouched", async () => {
  const registry = {
    sources: [
      { id: "ok", url: "https://example.test/ok", verification: { checkedAt: "2026-01-01", status: "verified" } },
      { id: "gone", url: "https://example.test/gone", verification: { checkedAt: "2026-01-01" } },
      { id: "down", url: "https://example.test/down", verification: { checkedAt: "2026-01-01" } },
      { id: "big", url: "https://example.test/big", verification: { checkedAt: "2026-01-01" } },
    ],
  };
  const before = JSON.stringify(registry);
  const body = "<html><head><title>  Hello &amp;   World </title></head><body>claims</body></html>";
  const fetchImpl = async (url) => {
    if (url.endsWith("/ok")) return fakeResponse({ body });
    if (url.endsWith("/gone")) return fakeResponse({ status: 404, body: "nope" });
    if (url.endsWith("/big")) return fakeResponse({ body: "x".repeat(50), contentLength: "999999" });
    throw new Error("socket hang up");
  };
  const out = await fetchSourceContent(registry, fetchImpl, { maxBytes: 1000, timeoutMs: 1000 });
  const byId = Object.fromEntries(out.map((r) => [r.id, r]));
  assert.equal(byId.ok.retrieval, "retrieved");
  assert.equal(byId.ok.reachability, 200);
  assert.equal(byId.ok.sha256, createHash("sha256").update(body).digest("hex"));
  assert.equal(byId.ok.bytes, Buffer.byteLength(body));
  assert.equal(byId.ok.extractedTitle, "Hello & World");
  assert.equal(byId.ok.nextAction, "agent-research-required");
  assert.equal(byId.gone.retrieval, "unavailable");
  assert.equal(byId.gone.reachability, 404);
  assert.equal(byId.gone.sha256, null);
  assert.equal(byId.gone.nextAction, "operator-source-check");
  assert.equal(byId.down.retrieval, "unavailable");
  assert.equal(byId.down.reachability, null);
  assert.equal(byId.big.retrieval, "too-large");
  assert.equal(JSON.stringify(registry), before, "HTTP 200 must NOT refresh semantic checkedAt / mutate registry");
});

test("RC-04 fetchSourceContent: oversize body without content-length -> too-large", async () => {
  const out = await fetchSourceContent(
    [{ id: "big", url: "https://example.test/big" }],
    async () => fakeResponse({ body: "x".repeat(50) }),
    { maxBytes: 10, timeoutMs: 1000 },
  );
  assert.equal(out[0].retrieval, "too-large");
  assert.equal(out[0].sha256, null);
});

test("RC-04 enrichment: researchNeeded gains reachability/retrieval/contentHash/nextAction", async () => {
  const body = "<title>T</title>body";
  const exec = await fetchSourceContent(
    [{ id: "s1", url: "https://example.test/s1" }, { id: "s2", url: "https://example.test/s2" }],
    async (url) => (url.endsWith("s1") ? fakeResponse({ body }) : fakeResponse({ status: 500, body: "err" })),
    { maxBytes: 1000, timeoutMs: 1000 },
  );
  const needed = deriveResearchNeeded({
    freshness: { s1: { status: "stale" }, s2: { status: "stale" } },
    probes: {},
    delta: null,
    researchExecutions: exec,
  });
  const byId = Object.fromEntries(needed.map((e) => [e.id, e]));
  assert.equal(byId.s1.reachability, 200);
  assert.equal(byId.s1.retrieval, "retrieved");
  assert.equal(byId.s1.contentHash, createHash("sha256").update(body).digest("hex"));
  assert.equal(byId.s1.nextAction, "agent-research-required");
  assert.equal(byId.s2.retrieval, "unavailable");
  assert.equal(byId.s2.contentHash, null);
  assert.equal(byId.s2.nextAction, "operator-source-check");
});

test("RC-04 buildWeeklyDelta: researchExecution semantics, checkedAt never refreshed", () => {
  const sourceIndex = { sources: [{ id: "src-a", url: "https://example.test/a", verification: { status: "verified", checkedAt: "2026-01-01" } }] };
  const before = JSON.stringify(sourceIndex);
  const hash = "ab".repeat(32);
  const artifact = buildWeeklyDelta({
    gitShow: () => { throw new Error("no HEAD"); },
    currentAllowances: { domains: {} },
    currentSources: sourceIndex,
    freshness: { "src-a": { status: "stale" } },
    probes: {},
    researchExecutions: [{ id: "src-a", reachability: 200, retrieval: "retrieved", sha256: hash, bytes: 42, extractedTitle: "T", nextAction: "agent-research-required" }],
    now: new Date("2026-12-14T00:00:00.000Z"),
    runMatrix: () => JSON.stringify({ rows: [] }),
  });
  assert.equal(artifact.researchExecution.executed, true);
  assert.equal(artifact.researchExecution.semanticVerification, "pending-agent-or-operator");
  assert.match(artifact.researchExecution.note, /HTTP 200 does not refresh semantic checkedAt/);
  const item = artifact.researchNeeded.find((e) => e.id === "src-a");
  assert.equal(item.contentHash, hash);
  assert.equal(item.nextAction, "agent-research-required");
  assert.equal(JSON.stringify(sourceIndex), before);
});
