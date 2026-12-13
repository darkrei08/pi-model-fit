#!/usr/bin/env node
// MF-02 measured-baseline harness: runs each pi-model-fit entrypoint as a fresh
// child process N times (cold series, then warm series back-to-back), records
// wall time, exit code and stdout size per run, and prints one JSON document.
// Cold here means "first series starting from idle, first run included, no
// warmup discarded"; it is NOT a dropped-page-cache measurement. Warm means
// the series immediately after the cold series. Preflight is the exception
// with a real cache distinction: cold = --refresh (a pi --list-models probe
// every run), warm = fresh cache hit (no probe).
// CPU time / peak RSS are only filled when GNU time (/usr/bin/time) exists;
// otherwise they stay null and the caller must mark them NOT RUN.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isEntrypoint } from "./lib/entrypoint.mjs";

export function median(values) {
  if (!values.length) throw new RangeError("median of empty series");
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function percentile95(values) {
  if (!values.length) throw new RangeError("p95 of empty series");
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil(0.95 * sorted.length);
  return sorted[Math.max(0, rank - 1)];
}

export function summarize(values) {
  if (!values.length) return { count: 0, minMs: null, medianMs: null, p95Ms: null, maxMs: null, meanMs: null };
  const total = values.reduce((sum, value) => sum + value, 0);
  return {
    count: values.length,
    minMs: Math.min(...values),
    medianMs: median(values),
    p95Ms: percentile95(values),
    maxMs: Math.max(...values),
    meanMs: Math.round((total / values.length) * 10) / 10,
  };
}

export function parseTimeOutput(stderr) {
  const match = String(stderr ?? "").match(/MF02TIME user=([\d.]+) sys=([\d.]+) maxrss=(\d+)/);
  if (!match) return { cpuUserS: null, cpuSysS: null, peakRssKiB: null };
  return { cpuUserS: Number(match[1]), cpuSysS: Number(match[2]), peakRssKiB: Number(match[3]) };
}

// Case table. `kind` says what cold/warm mean for the case; see file header.
export function buildCases({ root, cacheDir, includeReport = true, includeDoctorNetwork = true, reportTmpDir }) {
  const node = process.execPath;
  const script = (name) => [node, join(root, "scripts", `${name}.mjs`)];
  const cases = [
    { id: "pi-list-models", kind: "process", argv: ["pi", "--list-models"] },
    { id: "inventory", kind: "process", argv: [...script("inventory")] },
    { id: "preflight-cold", kind: "cache-refresh", argv: [...script("preflight"), "--json", "--refresh", "--cache", join(cacheDir, "preflight-cold.json")] },
    { id: "preflight-warm-cache", kind: "cache-hit", argv: [...script("preflight"), "--json", "--cache", join(cacheDir, "preflight-warm.json")] },
    { id: "plan", kind: "process", argv: [...script("plan")] },
    { id: "matrix", kind: "process", argv: [...script("matrix"), "--json"] },
    { id: "quota", kind: "process", argv: [...script("quota"), "--json"] },
    { id: "usage", kind: "process", argv: [...script("usage"), "--json"] },
    { id: "context-policy", kind: "process", argv: [...script("context-policy"), "--json"] },
    { id: "doctor-no-network", kind: "process", argv: [...script("doctor"), "--no-network", "--json"] },
    // #258 OI-12: installed-entrypoint startup cases. status is the default
    // view (preflight file cache, refresh:false); fit-select is read-only
    // (no --apply) over matrix + quota delegates. Warm-only series are run
    // by the measurement driver; the cold/warm split here stays symmetric.
    { id: "model-fit-version", kind: "process", argv: [...script("model-fit"), "--version"] },
    { id: "model-fit-help", kind: "process", argv: [...script("model-fit"), "--help"] },
    { id: "model-fit-status", kind: "process", argv: [...script("model-fit"), "status"] },
    { id: "model-fit-fit-select", kind: "process", argv: [...script("model-fit"), "fit", "select", "--billing", "subscription", "--json"] },
  ];
  if (includeDoctorNetwork) cases.push({ id: "doctor-default", kind: "process-network", argv: [...script("doctor"), "--json"] });
  if (includeReport) {
    // The bench writes its report to a bench-owned tmp file and deletes it. The
    // tmp dir is a fresh mkdtemp work dir (never a fixed reports/ name), so a
    // run can neither overwrite an existing report nor delete one on cleanup;
    // main() points PI_MODEL_FIT_REPORTS_DIR there, which is an allowed root.
    const reportTmp = join(reportTmpDir ?? join(cacheDir, "report-tmp"), "mf02-bench-tmp.md");
    cases.push({
      id: "report",
      kind: "process-write-tmp",
      argv: [...script("report"), "--out", reportTmp],
      cleanupPaths: [reportTmp, reportTmp.replace(/\.md$/, ".json")],
    });
  }
  return cases;
}

function realBinaries(env) {
  const find = (name, fallback) => {
    // Resolve with the caller's PATH before any shim directory is prepended.
    // Bounded (doctor.mjs command-lookup pattern, 2_000 ms): a hung `sh` must not stall the bench.
    const hit = spawnSync("sh", ["-c", `command -v -- "$1"`, "bench", name], { encoding: "utf8", env, timeout: 2_000 });
    const path = hit.stdout?.trim();
    return path || fallback;
  };
  return {
    node: process.execPath,
    pi: find("pi", "pi"),
    sh: find("sh", "/bin/sh"),
    docker: find("docker", "docker"),
    git: find("git", "git"),
  };
}

export function makeShims(dir, binaries, traceLog) {
  const shims = {};
  for (const [name, real] of Object.entries(binaries)) {
    const body = `#!/bin/sh\nprintf '%s\\n' "${name} $*" >> "${traceLog}"\nexec "${real}" "$@"\n`;
    const path = join(dir, name);
    writeFileSync(path, body, { mode: 0o755 });
    shims[name] = path;
  }
  return shims;
}

export function countTrace(traceText) {
  const counts = {};
  for (const line of String(traceText ?? "").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const name = line.split(" ")[0];
    counts[name] = (counts[name] ?? 0) + 1;
  }
  return counts;
}

function runOnce(argv, { cwd, env, timeBin, timeoutMs }) {
  const started = performance.now();
  let cmd = argv;
  let usedTime = false;
  if (timeBin && existsSync(timeBin)) {
    cmd = [timeBin, "-f", "MF02TIME user=%U sys=%S maxrss=%M", ...argv];
    usedTime = true;
  }
  const result = spawnSync(cmd[0], cmd.slice(1), {
    cwd,
    env,
    encoding: "utf8",
    timeout: timeoutMs,
    maxBuffer: 64 * 1024 * 1024,
  });
  const wallMs = Math.round(performance.now() - started);
  const parsed = usedTime ? parseTimeOutput(result.stderr ?? "") : { cpuUserS: null, cpuSysS: null, peakRssKiB: null };
  return {
    wallMs,
    exitCode: result.status,
    signal: result.signal ?? null,
    error: result.error ? String(result.error.message ?? result.error) : null,
    stdoutBytes: Buffer.byteLength(result.stdout ?? ""),
    stdoutHead: String(result.stdout ?? "").slice(0, 200),
    ...parsed,
  };
}

function parseArgs(argv) {
  const value = (flag, fallback) => {
    const at = argv.indexOf(flag);
    return at >= 0 ? argv[at + 1] : fallback;
  };
  return {
    runs: Number(value("--runs", "5")),
    timeoutMs: Number(value("--timeout-ms", "300000")),
    only: value("--only", null),
    trace: argv.includes("--trace"),
    timeBin: value("--time-bin", "/usr/bin/time"),
    skipReport: argv.includes("--skip-report"),
    skipDoctorNetwork: argv.includes("--skip-doctor-network"),
    out: value("--out", null),
  };
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (!Number.isInteger(options.runs) || options.runs < 1) throw new Error("--runs must be a positive integer");
  const root = resolve(join(fileURLToPath(import.meta.url), "..", ".."));
  const work = mkdtempSync(join(tmpdir(), "mf02-bench-"));
  const cacheDir = join(work, "cache");
  const traceLog = join(work, "trace.log");
  writeFileSync(traceLog, "");

  let env = { ...process.env };
  let traceCounts = null;
  const traceRuns = {};
  if (options.trace) {
    const binaries = realBinaries(process.env);
    makeShims(work, binaries, traceLog);
    env = { ...process.env, PATH: `${work}:${process.env.PATH ?? ""}` };
  }

  const reportTmpDir = join(work, "reports");
  const cases = buildCases({
    root,
    cacheDir,
    includeReport: !options.skipReport,
    includeDoctorNetwork: !options.skipDoctorNetwork,
    reportTmpDir,
  }).filter((testCase) => !options.only || testCase.id === options.only);
  // report.mjs accepts --out inside the user reports dir; point it at the bench tmp dir.
  env = { ...env, PI_MODEL_FIT_REPORTS_DIR: reportTmpDir };

  const results = [];
  try {
    // Prime the warm-cache file once; this run is setup, not a warm sample.
    const warmCase = cases.find((c) => c.id === "preflight-warm-cache");
    if (warmCase) {
      spawnSync(process.execPath, [join(root, "scripts", "preflight.mjs"), "--json", "--refresh", "--cache", join(cacheDir, "preflight-warm.json")], { cwd: root, encoding: "utf8", timeout: options.timeoutMs });
    }
    for (const testCase of cases) {
      // Cache-hit case: cold and warm series are identical cache hits; the
      // cold/warm split is only reported for symmetry and labelled as such.
      const series = {};
      for (const seriesName of ["cold", "warm"]) {
        const before = options.trace ? readFileSync(traceLog, "utf8") : "";
        const samples = [];
        for (let i = 0; i < options.runs; i += 1) {
          samples.push(runOnce(testCase.argv, { cwd: root, env, timeBin: options.timeBin, timeoutMs: options.timeoutMs }));
          for (const path of testCase.cleanupPaths ?? []) if (existsSync(path)) rmSync(path, { force: true });
        }
        const after = options.trace ? readFileSync(traceLog, "utf8") : "";
        const delta = options.trace ? after.slice(before.length) : "";
        traceRuns[`${testCase.id}:${seriesName}`] = options.trace ? countTrace(delta) : null;
        series[seriesName] = {
          ...summarize(samples.map((s) => s.wallMs)),
          exitCodes: samples.map((s) => s.exitCode),
          stdoutBytes: samples.map((s) => s.stdoutBytes),
          stdoutHead: samples[0]?.stdoutHead ?? "",
          cpuUserS: samples.map((s) => s.cpuUserS),
          cpuSysS: samples.map((s) => s.cpuSysS),
          peakRssKiB: samples.map((s) => s.peakRssKiB),
          samplesMs: samples.map((s) => s.wallMs),
        };
      }
      results.push({ id: testCase.id, kind: testCase.kind, argv: testCase.argv, cold: series.cold, warm: series.warm });
    }
    if (options.trace) traceCounts = countTrace(readFileSync(traceLog, "utf8"));
  } finally {
    for (const testCase of cases) for (const path of testCase.cleanupPaths ?? []) if (existsSync(path)) rmSync(path, { force: true });
    rmSync(work, { recursive: true, force: true });
  }

  const document = {
    generatedAt: new Date().toISOString(),
    runsPerSeries: options.runs,
    protocol: "cold = first series from idle (no warmup discarded, page cache not dropped); warm = immediately following series. preflight-cold = --refresh probe per run; preflight-warm-cache = cache hit per run.",
    environment: {
      platform: process.platform,
      arch: process.arch,
      node: process.version,
      cpus: availableParallelism(),
      totalMemGiB: Math.round((process.constrainedMemory?.() ?? 0) / 1024 ** 3 * 10) / 10 || null,
      timeBin: options.timeBin,
      timeBinPresent: existsSync(options.timeBin),
      trace: options.trace,
    },
    traceTotals: traceCounts,
    traceByCaseSeries: traceRuns,
    results,
  };
  const text = `${JSON.stringify(document, null, 1)}\n`;
  if (options.out) writeFileSync(options.out, text);
  process.stdout.write(text);
}

if (isEntrypoint(import.meta.url)) main();
