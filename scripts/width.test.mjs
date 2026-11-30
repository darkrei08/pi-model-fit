import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { renderBenchmarkMarkdown } from "./benchmark.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const widths = [120, 100, 80, 60, 45, 30];
const w = (line) => Array.from(String(line)).length;

// These run the real renderers with real data: a unit test on synthetic rows cannot catch a
// column measured against the wrong cell after a priority drop.
function rendered(args) {
  return execFileSync("node", args, { cwd: root, encoding: "utf8", timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
}

for (const [name, args] of [
  ["matrix", ["scripts/matrix.mjs", "--table"]],
  ["quota", ["scripts/quota.mjs", "--table"]],
  ["inventory", ["scripts/inventory.mjs", "--table"]],
  ["agent-routing", ["scripts/agent-routing.mjs", "--table"]],
  ["usage", ["scripts/usage.mjs", "--days", "2"]],
  ["doctor", ["scripts/doctor.mjs", "--no-network"]],
]) {  test(`${name} renders every line within the requested width`, () => {
    for (const width of widths) {
      for (const line of rendered([...args, "--width", String(width)]).split("\n")) {
        assert.ok(w(line) <= width, `${name} --width ${width}: ${w(line)} > ${width}: ${line}`);
      }
    }
  });
}

test("benchmark renders every line within the requested width", () => {
  const snapshot = {
    generatedAt: "2026-11-06T00:00:00.000Z",
    methodology: "Static route and context evidence only. No inference request was sent for this snapshot.",
    routes: [
      { route: "cliproxyapi/gpt-6-sol", evidence: { piListed: "yes", entitled: "UNKNOWN", inference: "NOT RUN", quota: "UNKNOWN" }, context: { status: "ok" } },
    ],
    benchmarks: { latency: { status: "NOT RUN", reason: "requires authorized inference" } },
    history: { previous: [{ date: "2026-10-21" }], missingVersions: "none" },
  };
  for (const width of widths) {
    for (const line of renderBenchmarkMarkdown(snapshot, width).split("\n")) {
      assert.ok(w(line) <= width, `benchmark --width ${width}: ${w(line)} > ${width}: ${line}`);
    }
  }
});
