import test from "node:test";
import assert from "node:assert/strict";
import { buildBenchmarkSnapshot } from "./benchmark.mjs";

test("benchmark preserves configured role effort in route comparisons", () => {
  const snapshot = buildBenchmarkSnapshot({
    inventory: {
      aliases: {},
      roles: [{ role: "developer", model: "cliproxyapi/example", effort: "medium" }],
      modelsMetadata: {
        "cliproxyapi/example": { provider: "cliproxyapi", context: "200K", maxOut: "64K" },
      },
    },
    preflight: { models: [{ id: "cliproxyapi/example" }] },
    history: { files: [], missingVersions: 2 },
    now: "2026-10-25T00:00:00.000Z",
  });

  assert.deepEqual(snapshot.routes, [{
    route: "cliproxyapi/example:medium",
    source: "role:developer",
    model: "cliproxyapi/example",
    effort: "medium",
    provider: "cliproxyapi",
    context: {
      status: "PASS",
      context: 200_000,
      maxOut: 64_000,
      reserve: 64_000,
      trigger: 136_000,
    },
    evidence: {
      catalogListed: "UNKNOWN",
      piListed: "PASS",
      entitled: "UNKNOWN",
      inference: "NOT RUN",
      quota: "UNKNOWN",
    },
  }]);
});
