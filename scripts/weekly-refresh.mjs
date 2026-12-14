#!/usr/bin/env node
// Monday refresh: re-read the live gateway and the public price payload, rebuild the overlay,
// write a dated report and rebuild the site. Then commit and push the evidence.
//
// It runs here, not on GitHub: the gateway listens on this host and the Pages runner cannot
// reach it. The workflow only rebuilds the site from whatever evidence is committed.
//
// A failed/partial run is visible without journalctl: the dated report gains a
// `Weekly refresh outcome` section (passed to report.mjs via the
// WEEKLY_REFRESH_OUTCOME env), one stable GitHub issue is opened/updated, and
// the site build plus commit/push are skipped so the last good build stays live.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isEntrypoint } from "./lib/entrypoint.mjs";
import { appendOutcomeSection, assessSourceFreshness, buildWeeklyDelta, fetchSourceContent, quotaMoveStepOutcome, runRefreshSteps, surfaceOutcome } from "./lib/weekly-refresh-outcome.mjs";
import { getQuotaEvidenceSnapshot } from "./lib/quota-remaining.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const noPush = args.includes("--no-push");
const today = new Date().toISOString().slice(0, 10);

function run(command, commandArgs, options = {}) {
  process.stdout.write(`\n$ ${command} ${commandArgs.join(" ")}\n`);
  const output = execFileSync(command, commandArgs, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...options });
  if (output.trim()) process.stdout.write(`${output.trim()}\n`);
  return output;
}

function git(gitArgs, options = {}) {
  return execFileSync("git", gitArgs, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...options }).trim();
}

async function main() {
  // A dirty tree would be swept into the evidence commit by accident, so refuse and say what.
  const dirty = git(["status", "--porcelain"]).split("\n").filter(Boolean);
  if (dirty.length > 0 && !dryRun) {
    console.error(`weekly-refresh: the worktree has ${dirty.length} uncommitted path(s); commit or stash them first.`);
    for (const line of dirty.slice(0, 10)) console.error(`  ${line}`);
    process.exit(1);
  }

  const scratch = mkdtempSync(join(tmpdir(), "pi-model-fit-refresh-"));
  const reportPath = `reports/${today}.md`;
  let researchSources = [];
  let researchFreshness = null;
  let researchProbes = null;
  let researchExecutions = [];
  const stepFns = {
    sync: () => run("node", ["scripts/cliproxyapi-sync.mjs"]),
    overlay: () => run("node", ["scripts/opencode-overlay.mjs", "--check"]),
    usage: () => run("node", ["scripts/observed-usage.mjs", "--days", "7"]),
    // #19 C10: after usage, evaluate quota moves through the existing
    // guarded owner (fit select --apply: fresh-evidence gate, dated
    // backup, decision records). Env-gated inside evaluateQuotaMove;
    // absent env/source records unknown/no-op and never fails the refresh.
    "quota-move": () => {
      const evaluated = quotaMoveStepOutcome({ dryRun, env: process.env, run: () => run("node", ["scripts/model-fit.mjs", "fit", "select", "--apply", "--json"]) });
      console.log(`quota-move: outcome=${evaluated.outcome} ran=${evaluated.ran} ${evaluated.detail}`);
      return evaluated;
    },
    ingest: () => run("node", ["scripts/ingest-benchmarks.mjs"]),
    // Continuous research (#297): non-gating stages between ingest and
    // report. State is shared through these closures; the runner isolates
    // failures into researchStages without touching outcome.status.
    freshness: () => {
      const sourceIndex = JSON.parse(readFileSync(join(ROOT, "references/source-index.json"), "utf8"));
      researchSources = Array.isArray(sourceIndex.sources) ? sourceIndex.sources : [];
      researchFreshness = assessSourceFreshness(researchSources, new Date());
      const counts = { fresh: 0, stale: 0, unavailable: 0 };
      for (const entry of Object.values(researchFreshness)) counts[entry.status] = (counts[entry.status] ?? 0) + 1;
      const detail = `fresh=${counts.fresh} stale=${counts.stale} unavailable=${counts.unavailable}`;
      console.log(`freshness: ${detail}`);
      return { status: "ok", detail };
    },
    retrieval: async () => {
      const staleSources = researchSources.filter((src) => researchFreshness?.[src.id]?.status === "stale" && typeof src.url === "string" && src.url);
      // RC-04: bounded content fetch (sha256 + title only); probes are
      // derived from the same fetch. HTTP 200 never refreshes semantic
      // checkedAt in source-index (no registry write anywhere here).
      researchExecutions = staleSources.length > 0 ? await fetchSourceContent(staleSources) : [];
      researchProbes = Object.fromEntries(researchExecutions.map((rec) => [rec.id, { status: rec.retrieval === "retrieved" ? "ok" : "source-unavailable", httpStatus: rec.reachability, url: staleSources.find((s) => s.id === rec.id)?.url ?? null }]));
      const counts = { retrieved: 0, unavailable: 0, "too-large": 0 };
      for (const rec of researchExecutions) counts[rec.retrieval] = (counts[rec.retrieval] ?? 0) + 1;
      const detail = `probed=${staleSources.length} retrieved=${counts.retrieved} unavailable=${counts.unavailable} too-large=${counts["too-large"]}`;
      console.log(`retrieval: ${detail}`);
      return { status: "ok", detail };
    },
    delta: async () => {
      const gitShow = (path) => execFileSync("git", ["show", `HEAD:${path}`], { cwd: ROOT, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
      const currentAllowances = JSON.parse(readFileSync(join(ROOT, "references/plan-allowances.json"), "utf8"));
      const currentSources = JSON.parse(readFileSync(join(ROOT, "references/source-index.json"), "utf8"));
      const runMatrix = () => run("node", ["scripts/matrix.mjs", "--json"], { maxBuffer: 1024 * 1024 });
      // RC-03 live shadow deps: shared quota snapshot read-only
      // (refresh:false, the resolveSharedQuota path in command-registry),
      // injectable by replacing this binding in tests/wiring. A failure
      // degrades to no quota evidence (axes unknown), never a gate failure.
      let resolveSharedQuotaResult = null;
      try { resolveSharedQuotaResult = await getQuotaEvidenceSnapshot({ refresh: false }); } catch { resolveSharedQuotaResult = null; }
      const artifact = buildWeeklyDelta({ gitShow, currentAllowances, currentSources, freshness: researchFreshness ?? {}, probes: researchProbes ?? {}, now: new Date(), runMatrix, researchExecutions, resolveSharedQuotaResult });
      const artifactPath = `references/weekly-delta/${today}.json`;
      mkdirSync(join(ROOT, "references/weekly-delta"), { recursive: true });
      writeFileSync(join(ROOT, artifactPath), `${JSON.stringify(artifact, null, 2)}\n`);
      for (const line of artifact.degraded) console.log(`delta: degraded: ${line}`);
      const shadowEligible = (artifact.shadow.recommendations ?? []).filter((r) => r.eligible).length;
      const detail = `researchNeeded=${artifact.researchNeeded.length} degraded=${artifact.degraded.length} shadowRecommendations=${artifact.shadow.recommendations?.length ?? 0} shadowEligible=${shadowEligible} researchRetrieved=${artifact.researchExecution.counts.retrieved}`;
      console.log(`delta: ${detail}; artifact=${artifactPath}`);
      return { status: artifact.degraded.length > 0 ? "degraded" : "ok", artifactPath, detail };
    },
    report: (outcome) => run("node", ["scripts/report.mjs", "--out", reportPath], {
      env: { ...process.env, WEEKLY_REFRESH_OUTCOME: JSON.stringify(outcome) },
    }),
    site: () => run("node", [".github/pages/build.mjs"], { env: { ...process.env, PAGES_SOURCE_DIR: "reports", PAGES_OUTPUT_DIR: join(scratch, "site") } }),
  };

  let result;
  try {
    result = await runRefreshSteps(stepFns);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  const { outcome } = result;

  if (result.needsOutcomeAppend) {
    try {
      appendOutcomeSection(join(ROOT, reportPath), outcome);
    } catch (error) {
      console.error(`weekly-refresh: could not append the outcome section to ${reportPath}: ${error.message}`);
    }
  }

  if (dryRun) {
    console.log(`\nweekly-refresh: dry run outcome ${outcome.status}${outcome.failedStep ? ` (failed step: ${outcome.failedStep})` : ""}, stopping before surfacing and commit.`);
  } else {
    surfaceOutcome(outcome, { dateStr: today });
  }

  if (outcome.status !== "ok") {
    console.error(`\nweekly-refresh: step failed (${outcome.failedStep}: ${outcome.errorHead}), nothing was committed and the site keeps the last good build.`);
    process.exit(1);
  }

  const changed = git(["status", "--porcelain"]).split("\n").filter(Boolean);
  if (changed.length === 0) {
    console.log("\nweekly-refresh: evidence unchanged, no commit.");
    process.exit(0);
  }

  console.log(`\nweekly-refresh: ${changed.length} path(s) changed`);
  for (const line of changed.slice(0, 20)) console.log(`  ${line}`);

  if (dryRun) {
    console.log("\nweekly-refresh: dry run, stopping before commit.");
    process.exit(0);
  }

  git(["add", "references/gateway-sync", "references/opencode-api", "references/benchmarks", "references/observed-usage", "references/independent-benchmarks", "reports", "references/source-index.json", "references/weekly-delta"]);
  // `git add` on a path that did not change is harmless; commit fails only if nothing staged.
  const staged = git(["diff", "--cached", "--name-only"]);
  if (!staged) {
    console.log("\nweekly-refresh: nothing staged, no commit.");
    process.exit(0);
  }
  git(["commit", "-m", `chore(evidence): weekly refresh ${today}`, "-m", "Gateway catalog, public prices, overlay check, dated report and site rebuild.\nGenerated by scripts/weekly-refresh.mjs; no manual edits."]);
  console.log(`\nweekly-refresh: committed ${staged.split("\n").length} path(s)`);

  if (noPush) {
    console.log("weekly-refresh: --no-push, stopping before push.");
    process.exit(0);
  }
  git(["push", "origin", "HEAD"]);
  console.log("weekly-refresh: pushed. The Pages workflow rebuilds the site from the new evidence.");
}

if (isEntrypoint(import.meta.url)) {
  main().catch((error) => {
    console.error(`weekly-refresh: ${error.message}`);
    process.exit(1);
  });
}
