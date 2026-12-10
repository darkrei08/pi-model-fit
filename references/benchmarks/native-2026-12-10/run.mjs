// MF-14 measurement runner: correctness gate (identical results across arms),
// then interleaved round-robin timing (arm order rotates per run index to cancel
// drift), first run of each series discarded as warm-up.
// Usage: node run.mjs [--out results.json]
import { spawnSync } from "node:child_process";
import { existsSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const fixtures = join(root, "fixtures");
if (!existsSync(join(fixtures, "session.jsonl"))) {
  const gen = spawnSync(process.execPath, [join(root, "generate-fixtures.mjs")], { encoding: "utf8" });
  if (gen.status !== 0) { process.stderr.write(gen.stderr ?? "generator failed\n"); process.exit(1); }
}

const arms = {
  node: [process.execPath, join(root, "node", "bench.mjs")],
  go: [join(root, "go", "bench-go")],
  rust: [join(root, "rust", "bench-rust")],
};
const workloads = [
  { id: "W1", runs: 100 },
  { id: "W2", runs: 30 },
  { id: "W3", runs: 30 },
  { id: "W4", runs: 30 },
  { id: "W5", runs: 30 },
  { id: "W6", runs: 30 },
];

function runOnce(arm, workload) {
  const [cmd, ...pre] = arms[arm];
  const started = performance.now();
  const r = spawnSync(cmd, [...pre, workload], { cwd: root, encoding: "utf8", timeout: 60000 });
  const wallMs = performance.now() - started;
  if (r.status !== 0) throw new Error(`${arm} ${workload} exit=${r.status} stderr=${r.stderr}`);
  const parsed = JSON.parse(r.stdout.trim());
  const { rssKiB, ...result } = parsed;
  return { wallMs, rssKiB, result, raw: r.stdout.trim() };
}

const median = (v) => { const s = [...v].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const p95 = (v) => { const s = [...v].sort((a, b) => a - b); return s[Math.max(0, Math.ceil(0.95 * s.length) - 1)]; };
const round1 = (v) => Math.round(v * 10) / 10;

// Correctness gate: one warm-up run per arm per workload, results must be identical.
const gateResults = {};
for (const arm of Object.keys(arms)) {
  gateResults[arm] = {};
  for (const w of workloads) gateResults[arm][w.id] = runOnce(arm, w.id).result;
}
let gateOk = true;
for (const w of workloads) {
  const canon = (arm) => JSON.stringify(gateResults[arm][w.id]);
  const a = canon("node"), b = canon("go"), c = canon("rust");
  const same = a === b && b === c;
  if (!same) { gateOk = false; console.error(`MISMATCH ${w.id}\n node: ${a}\n go:   ${b}\n rust: ${c}`); }
}
console.log(`correctness gate (identical parsed JSON across arms, rssKiB excluded): ${gateOk ? "PASS" : "FAIL"}`);
if (!gateOk) process.exit(1);

// Measurement: round-robin interleaved per workload; arm order rotates by run index.
const armNames = Object.keys(arms);
const results = {};
for (const w of workloads) {
  results[w.id] = {};
  const samples = Object.fromEntries(armNames.map((a) => [a, []]));
  const rss = Object.fromEntries(armNames.map((a) => [a, []]));
  const totalRuns = w.runs + 1; // +1 discarded warm-up
  for (let i = 0; i < totalRuns; i += 1) {
    const order = [...armNames.slice(i % armNames.length), ...armNames.slice(0, i % armNames.length)];
    for (const arm of order) {
      const s = runOnce(arm, w.id);
      if (i === 0) continue; // warm-up discarded
      samples[arm].push(s.wallMs);
      rss[arm].push(s.rssKiB);
    }
  }
  for (const arm of armNames) {
    results[w.id][arm] = {
      runs: samples[arm].length,
      medianMs: round1(median(samples[arm])),
      p95Ms: round1(p95(samples[arm])),
      minMs: round1(Math.min(...samples[arm])),
      maxMs: round1(Math.max(...samples[arm])),
      medianRssKiB: Math.round(median(rss[arm])),
      samplesMs: samples[arm].map(round1),
    };
  }
  console.log(`${w.id}: ` + armNames.map((a) => `${a} median=${results[w.id][a].medianMs}ms p95=${results[w.id][a].p95Ms}ms rss=${results[w.id][a].medianRssKiB}KiB`).join(" | "));
}

const sizes = {
  nodeBenchMjsBytes: statSync(join(root, "node", "bench.mjs")).size,
  goBinaryBytes: statSync(join(root, "go", "bench-go")).size,
  rustBinaryBytes: statSync(join(root, "rust", "bench-rust")).size,
};
const fixtureInfo = {};
for (const f of ["session.jsonl", "models.txt", "models-rows.jsonl"]) {
  fixtureInfo[f] = { bytes: statSync(join(fixtures, f)).size, lines: null };
}
const document = {
  generatedAt: new Date().toISOString(),
  correctnessGatePass: gateOk,
  workloads: results,
  exampleResults: gateResults.node,
  sizes, fixtures: fixtureInfo,
};
const outAt = process.argv.indexOf("--out");
if (outAt >= 0) writeFileSync(process.argv[outAt + 1], `${JSON.stringify(document, null, 1)}\n`);
console.log(JSON.stringify({ sizes }, null, 1));
