import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  advisory,
  roleRequirement,
  thresholdAdvisories,
  thresholdPolicyPath,
  validateThresholdPolicy,
} from "./threshold-policy.mjs";

const minimalPolicy = {
  schemaVersion: 1,
  capturedAt: "2026-11-29",
  source: "references/threshold-policy.json",
  defaults: {
    contextFloor: 200_000,
    compactContextFloor: 128_000,
    researchContextFloor: 272_000,
    outputFloor: 32_768,
    preferredOutput: 64_000,
    lightOutputFloor: 16_384,
    reserveFloor: 16_384,
    triggerTarget: 0.85,
    triggerFloor: 0.80,
  },
  roles: {
    developer: { context: 200_000, output: 32_768, effort: "medium", needsReasoning: false },
    researcher: { context: 272_000, output: 32_768, effort: "high", needsReasoning: true },
    summarizer: { context: 128_000, output: 8_000, effort: "low", needsReasoning: false },
  },
  floorRoles: ["developer", "tests-expert", "reviewer", "oracle", "security", "verifier"],
  localOrchestration: {
    status: "LOCAL OPERATIONAL POLICY",
    maxContextTokens: 300_000,
    targetTriggerTokens: 276_000,
    minimumTriggerTokens: 256_000,
    precedence: ["reserveTokens", "compactPercent", "compactAtTokens"],
    source: "pi-herdr-orchestration/config/context-window.json",
  },
  reporting: {
    advisoryFormat: "ADVISORY <parameter> <observed> <recommended> <source>",
    thresholdFailure: "ADVISORY",
  },
  sources: [{ id: "pi-compaction", url: "https://docs.pi.dev/latest/compaction", accessed: "2026-11-29" }],
};

test("canonical policy validates and exposes role requirements", () => {
  assert.deepEqual(validateThresholdPolicy(minimalPolicy), []);
  assert.deepEqual(roleRequirement(minimalPolicy, "researcher"), {
    role: "researcher", context: 272_000, output: 32_768, effort: "high", needsReasoning: true,
  });
});

test("unknown role uses the configured default requirement", () => {
  assert.deepEqual(roleRequirement(minimalPolicy, "new-role"), {
    role: "new-role", context: 200_000, output: 32_768, effort: null, needsReasoning: false,
  });
});

test("advisory uses the canonical format and never says FAIL", () => {
  const line = advisory(minimalPolicy, "developer", "max-output", "16384", "32768");
  assert.equal(line, "ADVISORY max-output 16384 32768 references/threshold-policy.json");
  assert.doesNotMatch(line, /FAIL/);
});

test("threshold advisories report context and output shortfalls", () => {
  const lines = thresholdAdvisories(minimalPolicy, [
    { role: "developer", context: "150K", maxOut: "16K" },
    { role: "summarizer", context: "128K", maxOut: "8K" },
  ]);
  assert.deepEqual(lines, [
    "ADVISORY context 153600 200000 references/threshold-policy.json",
    "ADVISORY max-output 16384 32768 references/threshold-policy.json",
  ]);
});

test("missing override path falls back to the canonical file", () => {
  const root = mkdtempSync(join(tmpdir(), "threshold-policy-"));
  assert.equal(thresholdPolicyPath([], {}, root), join(root, "references", "threshold-policy.json"));
  assert.equal(thresholdPolicyPath(["--threshold-policy", "/tmp/custom.json"], {}, root), "/tmp/custom.json");
  assert.equal(thresholdPolicyPath([], { PI_MODEL_FIT_THRESHOLD_POLICY: "/tmp/env.json" }, root), "/tmp/env.json");
});

test("invalid policy is rejected", () => {
  const invalid = structuredClone(minimalPolicy);
  invalid.schemaVersion = 2;
  assert.match(validateThresholdPolicy(invalid).join("\n"), /schemaVersion/);
  const missing = structuredClone(minimalPolicy);
  delete missing.defaults.reserveFloor;
  assert.match(validateThresholdPolicy(missing).join("\n"), /reserveFloor/);
});
