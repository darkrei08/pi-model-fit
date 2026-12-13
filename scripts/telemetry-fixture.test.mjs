import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import test from "node:test";
import { collectSessionObservations } from "./usage.mjs";
import { buildObservations } from "./observed-usage.mjs";

// Deterministic synthetic fixture (seeded LCG), redacted by construction:
// no real session content, tokens are bare numbers. 200 files x 50 entries.
function generateFixture(root, { files = 200, perFile = 50 } = {}) {
  let seed = 0x2545f491;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; };
  const base = Date.parse("2026-12-10T00:00:00.000Z");
  for (let f = 0; f < files; f += 1) {
    const dir = join(root, `project-${f % 7}`);
    mkdirSync(dir, { recursive: true });
    const lines = [];
    for (let i = 0; i < perFile; i += 1) {
      const at = new Date(base + (f * perFile + i) * 1000).toISOString();
      lines.push(JSON.stringify({
        timestamp: at,
        message: {
          role: "assistant", provider: "fixture-provider", model: `fixture-model-${f % 3}`,
          thinkingLevel: ["low", "medium", "high"][rnd() % 3], durationMs: 100 + (rnd() % 900),
          stopReason: "stop",
          usage: { input: rnd() % 1000, output: rnd() % 500, cacheRead: rnd() % 2000, cacheWrite: 0, totalTokens: 1000, cost: { total: 0.001, totalFromProvider: false } },
        },
      }));
    }
    writeFileSync(join(dir, `session-${f}.jsonl`), lines.join("\n"));
  }
  return { files, perFile, total: files * perFile };
}

export { generateFixture };

test("fixture: existing scanner + normalization over 200x50 synthetic Pi JSONL, bounded", () => {
  const root = mkdtempSync(join(tmpdir(), "model-fit-telemetry-fixture-"));
  const { total } = generateFixture(root);
  const now = Date.parse("2026-12-11T00:00:00.000Z");
  const started = performance.now();
  const pi = collectSessionObservations({ sessionsDir: root, days: 30, now, limit: 5000 });
  const built = buildObservations({ pi, since: now - 30 * 24 * 3600_000 });
  const elapsedMs = performance.now() - started;
  assert.equal(pi.missing, false);
  assert.equal(pi.entries, total);
  assert.equal(pi.observations.length, 5000);
  assert.equal(pi.truncated, true);
  assert.equal(built.count, 5000);
  assert.equal(built.total, total);
  assert.equal(built.truncated, true);
  assert.equal(built.records[0].source, "pi-session-jsonl");
  assert.equal(built.records[0].provider, "fixture-provider");
  assert.ok(["low", "medium", "high"].includes(built.records[0].effort));
  assert.ok(elapsedMs < 30_000, `fixture scan took ${Math.round(elapsedMs)}ms (bound 30000ms)`);
});

test("keeper truncated sample propagates to the built observations (#202)", () => {
  const obs = (n) => ({ source: "cpa-usage-keeper", model: "m", outputTokens: n });
  const built = buildObservations({ pi: null, keeper: { records: [obs(2), obs(1)], total: 1200, truncated: true }, since: null });
  assert.equal(built.count, 2);
  assert.equal(built.total, 1200);
  assert.equal(built.truncated, true);
  assert.equal(built.reason, null);
});

test("keeper incoherent total propagates truncated + reason to the built observations", () => {
  const obs = (n) => ({ source: "cpa-usage-keeper", model: "m", outputTokens: n });
  const reason = "upstream total_count 300 exceeds 2 fetched records (complete walk)";
  const built = buildObservations({ pi: null, keeper: { records: [obs(2), obs(1)], total: 300, truncated: true, reason }, since: null });
  assert.equal(built.truncated, true);
  assert.equal(built.reason, reason);
  assert.match(built.reason, /300/);
  assert.match(built.reason, /2 fetched/);
});

test("keeper complete coherent walk leaves built reason null", () => {
  const obs = (n) => ({ source: "cpa-usage-keeper", model: "m", outputTokens: n });
  const built = buildObservations({ pi: null, keeper: { records: [obs(2), obs(1)], total: 2, truncated: false, reason: null }, since: null });
  assert.equal(built.truncated, false);
  assert.equal(built.reason, null);
});

test("keeper records outside the since window are dropped by buildObservations (#202 GGA)", () => {
  const since = Date.parse("2026-12-11T00:00:00.000Z");
  const keeper = { records: [
    { source: "cpa-usage-keeper", timestamp: "2026-12-12T00:00:00.000Z" },
    { source: "cpa-usage-keeper", timestamp: "2026-12-09T00:00:00.000Z" },
    { source: "cpa-usage-keeper", timestamp: null },
  ], total: 3, truncated: false };
  const built = buildObservations({ pi: null, keeper, since });
  assert.equal(built.count, 1);
  assert.equal(built.total, 1);
});

test("keeper range sample reaching before since leaves the window complete (#202 GGA)", () => {
  const since = Date.parse("2026-12-11T00:00:00.000Z");
  const keeper = { records: [
    { source: "cpa-usage-keeper", timestamp: "2026-12-12T00:00:00.000Z" },
    { source: "cpa-usage-keeper", timestamp: "2026-12-09T00:00:00.000Z" },
  ], total: 1200, truncated: true };
  const built = buildObservations({ pi: null, keeper, since });
  assert.equal(built.count, 1);
  assert.equal(built.total, 1);
  assert.equal(built.truncated, false);
});

test("#244-6 keeper incoherent truncation propagates through the since branch despite a pre-since record", () => {
  const since = Date.parse("2026-12-11T00:00:00.000Z");
  const reason = "upstream total_count 300 exceeds 2 fetched records (complete walk)";
  const keeper = { records: [
    { source: "cpa-usage-keeper", timestamp: "2026-12-12T00:00:00.000Z" },
    { source: "cpa-usage-keeper", timestamp: "2026-12-09T00:00:00.000Z" },
  ], total: 300, truncated: true, reason, truncationKind: "incoherent" };
  const built = buildObservations({ pi: null, keeper, since });
  assert.equal(built.count, 1);
  assert.equal(built.truncated, true, "incoherent stop is never suppressed by reaching before since");
  assert.equal(built.reason, reason);
});

test("fixture: small dir is complete and not truncated", () => {
  const root = mkdtempSync(join(tmpdir(), "model-fit-telemetry-small-"));
  generateFixture(root, { files: 3, perFile: 4 });
  const now = Date.parse("2026-12-11T00:00:00.000Z");
  const pi = collectSessionObservations({ sessionsDir: root, days: 30, now, limit: 5000 });
  const built = buildObservations({ pi, since: now - 30 * 24 * 3600_000 });
  assert.equal(built.total, 12);
  assert.equal(built.count, 12);
  assert.equal(built.truncated, false);
});
