import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseSkillOptEvidence, runSkillOptDryRun } from "./skillopt.mjs";

const schema = JSON.parse(readFileSync(new URL("./skillopt-evidence.json", import.meta.url), "utf8"));

const payload = {
  night: 3,
  accepted: true,
  gate_action: "accepted",
  no_edits_reason: "",
  baseline: 0.42,
  candidate: 0.57,
  n_tasks: 6,
  n_sessions: 4,
  n_accepted_edits: 2,
  n_rejected_edits: 1,
  edits: [],
  rejected_edits: [],
  gate_no_regression: true,
  gate_trials: [],
  skill_groups: [],
  notes: ["staged only"],
  staging_dir: ".skillopt-sleep/staging/2026-11-24",
  staged_skills: ["pi-model-fit"],
  adopted: false,
};

test("evidence schema declares its version, states and required fields", () => {
  assert.equal(schema.schemaVersion, 1);
  assert.equal(schema.id, "pi-model-fit-skillopt-evidence");
  assert.deepEqual(schema.states.status, ["OK", "FAILED", "UNAVAILABLE"]);
  assert.ok(schema.required.includes("status"));
  assert.ok(schema.required.includes("reason"));
  assert.ok(schema.rules.some((rule) => /never store runner stdout/i.test(rule)));
});

test("a dry-run payload becomes a flat evidence record with every required field", () => {
  const evidence = parseSkillOptEvidence(JSON.stringify(payload));
  for (const field of schema.required) assert.ok(field in evidence, `missing ${field}`);
  assert.equal(evidence.status, "OK");
  assert.equal(evidence.ok, true);
  assert.equal(evidence.action, "dry-run");
  assert.equal(evidence.night, 3);
  assert.equal(evidence.accepted, true);
  assert.equal(evidence.gateAction, "accepted");
  assert.equal(evidence.baseline, 0.42);
  assert.equal(evidence.candidate, 0.57);
  assert.equal(evidence.tasks, 6);
  assert.equal(evidence.sessions, 4);
  assert.equal(evidence.acceptedEdits, 2);
  assert.equal(evidence.rejectedEdits, 1);
  assert.equal(evidence.gateNoRegression, true);
  assert.equal(evidence.stagingDir, ".skillopt-sleep/staging/2026-11-24");
  assert.deepEqual(evidence.stagedSkills, ["pi-model-fit"]);
  assert.equal(evidence.adopted, false);
  assert.equal(evidence.reason, null);
});

test("a runner failure payload is evidence, not an echo of stdout", () => {
  const evidence = parseSkillOptEvidence(JSON.stringify({ ok: false, error: "no_sessions", message: "harvest found nothing" }));
  assert.equal(evidence.status, "FAILED");
  assert.equal(evidence.ok, false);
  assert.equal(evidence.night, null);
  assert.deepEqual(evidence.stagedSkills, []);
  assert.match(evidence.reason, /no_sessions/);
  assert.match(evidence.reason, /harvest found nothing/);
});

test("unparseable runner output yields a reason and never carries the raw text", () => {
  const raw = "[sleep] night 3\n==== secret soup ====";
  const evidence = parseSkillOptEvidence(raw);
  assert.equal(evidence.status, "FAILED");
  assert.equal(evidence.ok, false);
  assert.match(evidence.reason, /not JSON/);
  assert.doesNotMatch(JSON.stringify(evidence), /secret soup/);
});

test("bearer tokens and api keys are redacted from the evidence record", () => {
  const evidence = parseSkillOptEvidence(JSON.stringify({ ...payload, notes: ["Authorization: Bearer sk-live-123456", "CRAWL4AI_API_TOKEN=abc"] }));
  const text = JSON.stringify(evidence);
  assert.doesNotMatch(text, /sk-live-123456/);
  assert.doesNotMatch(text, /abc/);
  assert.match(text, /redacted/);
});

test("runSkillOptDryRun returns evidence instead of the runner streams", async () => {
  const evidence = await runSkillOptDryRun({ runner: "/run-sleep.sh", project: "/repo", execImpl: async () => ({ stdout: JSON.stringify(payload), stderr: "progress\n" }) });
  assert.equal(evidence.status, "OK");
  assert.equal(evidence.night, 3);
  assert.equal(evidence.stdout, undefined);
  assert.equal(evidence.stderr, undefined);
  assert.doesNotMatch(JSON.stringify(evidence), /progress/);
});

test("a missing runner and a failing runner are reported without a command echo", async () => {
  const missing = await runSkillOptDryRun({ runner: null, execImpl: async () => assert.fail("must not run") });
  assert.equal(missing.status, "UNAVAILABLE");
  assert.equal(missing.ok, false);
  assert.match(missing.reason, /runner not found/);

  const timeout = Object.assign(new Error("killed"), { code: "ETIMEDOUT" });
  const failed = await runSkillOptDryRun({ runner: "/run-sleep.sh", execImpl: async () => { throw timeout; } });
  assert.equal(failed.status, "FAILED");
  assert.equal(failed.reason, "timeout");
});
