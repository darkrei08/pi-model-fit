#!/usr/bin/env node
import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCases,
  countTrace,
  median,
  parseTimeOutput,
  percentile95,
  summarize,
} from "./bench-baseline.mjs";

test("median handles odd and even series", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.throws(() => median([]), RangeError);
});

test("p95 uses the nearest-rank method", () => {
  const twenty = Array.from({ length: 20 }, (_, i) => i + 1);
  assert.equal(percentile95(twenty), 19);
  assert.equal(percentile95([10]), 10);
  assert.equal(percentile95([5, 1, 3, 2, 4]), 5);
  assert.throws(() => percentile95([]), RangeError);
});

test("summarize reports count, median, p95 and empty-series nulls", () => {
  const summary = summarize([100, 200, 300, 400, 500]);
  assert.deepEqual(
    { count: summary.count, minMs: summary.minMs, medianMs: summary.medianMs, p95Ms: summary.p95Ms, maxMs: summary.maxMs },
    { count: 5, minMs: 100, medianMs: 300, p95Ms: 500, maxMs: 500 },
  );
  assert.equal(summarize([]).medianMs, null);
});

test("parseTimeOutput reads GNU time fields and stays null without them", () => {
  assert.deepEqual(parseTimeOutput("MF02TIME user=1.23 sys=0.45 maxrss=12345"), { cpuUserS: 1.23, cpuSysS: 0.45, peakRssKiB: 12345 });
  assert.deepEqual(parseTimeOutput("no timing here"), { cpuUserS: null, cpuSysS: null, peakRssKiB: null });
});

test("the case table keeps the preflight cold/warm cache distinction", () => {
  const cases = buildCases({ root: "/repo", cacheDir: "/tmp/cache", includeReport: true, includeDoctorNetwork: true });
  const byId = Object.fromEntries(cases.map((c) => [c.id, c]));
  assert.ok(byId["pi-list-models"].argv.includes("--list-models"));
  assert.ok(byId["preflight-cold"].argv.includes("--refresh"));
  assert.ok(!byId["preflight-warm-cache"].argv.includes("--refresh"));
  assert.ok(byId["preflight-warm-cache"].argv.includes("--cache"));
  assert.ok(byId["doctor-no-network"].argv.includes("--no-network"));
  assert.ok(byId["quota"].argv.some((a) => a.endsWith("quota.mjs")));
  // report.mjs accepts --out inside the user reports dir; the bench tmp path lives in its own tmp dir, never in package reports/.
  assert.ok(byId.report.argv.some((a) => a.endsWith("\.md")));
  assert.ok(!byId.report.argv.some((a) => a.includes("/reports/mf02-bench-tmp.md") && !a.includes("/tmp")));
  assert.ok(byId.report.cleanupPaths.every((p) => !p.includes("/repo/reports/")));
  assert.ok(byId.report.cleanupPaths.length >= 1);
});

test("the case table carries the installed model-fit entrypoint cases (#258)", () => {
  const cases = buildCases({ root: "/repo", cacheDir: "/tmp/cache", includeReport: false, includeDoctorNetwork: false });
  const byId = Object.fromEntries(cases.map((c) => [c.id, c]));
  for (const id of ["model-fit-version", "model-fit-help", "model-fit-status", "model-fit-fit-select"]) assert.ok(byId[id], `missing case ${id}`);
  assert.deepEqual(byId["model-fit-version"].argv.slice(2), ["--version"]);
  assert.deepEqual(byId["model-fit-help"].argv.slice(2), ["--help"]);
  assert.ok(byId["model-fit-version"].argv[1].endsWith("model-fit.mjs"));
  assert.ok(byId["model-fit-help"].argv[1].endsWith("model-fit.mjs"));
  assert.deepEqual(byId["model-fit-status"].argv.slice(2), ["status"]);
  assert.deepEqual(byId["model-fit-fit-select"].argv.slice(2), ["fit", "select", "--billing", "subscription", "--json"]);
  // Measurement runs must never mutate routing: no --apply on any CLI case.
  for (const id of ["model-fit-version", "model-fit-help", "model-fit-status", "model-fit-fit-select"]) assert.ok(!byId[id].argv.includes("--apply"), `${id} must not pass --apply`);
});

test("countTrace tallies shim log lines by command name", () => {
  assert.deepEqual(countTrace("pi --list-models\nnode scripts/inventory.mjs\npi --list-models\n\n"), { pi: 2, node: 1 });
  assert.deepEqual(countTrace(""), {});
});
