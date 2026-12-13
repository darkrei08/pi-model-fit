import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { classifyRelease, fingerprintFile, RELEASE_STATES } from "./lib/release-classify.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const CLASSIFY_CLI = join(HERE, "lib", "release-classify.mjs");
const SHA_A = "a".repeat(40);
const SHA_B = "b".repeat(40);

const cases = [
  {
    name: "direct published with shasum match",
    input: { mode: "direct", viewExit: 0, viewShasum: SHA_A, localSha1: SHA_A },
    state: "NPM_PUBLISHED",
  },
  {
    name: "published with shasum mismatch is blocked, never silent skip",
    input: { mode: "direct", viewExit: 0, viewShasum: SHA_B, localSha1: SHA_A },
    state: "BLOCKED_UNVERIFIED",
  },
  {
    name: "published with missing local shasum is blocked",
    input: { mode: "direct", viewExit: 0, viewShasum: SHA_A },
    state: "BLOCKED_UNVERIFIED",
  },
  {
    name: "caller-confirmed match is ARTIFACT_VERIFIED",
    input: { mode: "direct", viewExit: 0, viewShasum: SHA_A, localSha1: SHA_A, artifactVerified: true },
    state: "ARTIFACT_VERIFIED",
  },
  {
    name: "staged submit ok with registry E404 awaits operator 2FA",
    input: { mode: "staged", viewExit: 1, viewErrorCode: "E404", localSha1: SHA_A, submitExit: 0, submitKind: "stage", submitOutcome: "ok" },
    state: "AWAITING_OPERATOR_2FA",
  },
  {
    name: "staged rerun E409 conflict with registry E404 awaits operator, idempotent",
    input: { mode: "staged", viewExit: 404, localSha1: SHA_A, submitExit: 1, submitErrorCode: "E409", submitKind: "stage", submitOutcome: "conflict" },
    state: "AWAITING_OPERATOR_2FA",
  },
  {
    name: "staged ok with 5xx view is blocked, not awaiting",
    input: { mode: "staged", viewExit: 503, localSha1: SHA_A, submitExit: 0, submitKind: "stage", submitOutcome: "ok" },
    state: "BLOCKED_UNVERIFIED",
  },
  {
    name: "staged conflict with network view is blocked",
    input: { mode: "staged", viewExit: 1, viewErrorCode: "ECONNRESET", localSha1: SHA_A, submitExit: 1, submitErrorCode: "E409", submitKind: "stage", submitOutcome: "conflict" },
    state: "BLOCKED_UNVERIFIED",
  },
  {
    name: "E409 alone in direct mode is never success proof",
    input: { mode: "direct", viewExit: 404, localSha1: SHA_A, submitExit: 1, submitErrorCode: "E409", submitKind: "publish", submitOutcome: "conflict" },
    state: "BLOCKED_UNVERIFIED",
  },
  {
    name: "direct submit ok but registry still E404 after poll is blocked",
    input: { mode: "direct", viewExit: 404, localSha1: SHA_A, submitExit: 0, submitKind: "publish", submitOutcome: "ok" },
    state: "BLOCKED_UNVERIFIED",
  },
  {
    name: "missing package with no submit evidence is PUBLICATION_REQUESTED",
    input: { mode: "direct", viewExit: 1, viewErrorCode: "E404", localSha1: SHA_A, submitKind: "none" },
    state: "PUBLICATION_REQUESTED",
  },
  {
    name: "auth submit failure is PUBLICATION_FAILED",
    input: { mode: "direct", viewExit: 1, viewErrorCode: "E404", localSha1: SHA_A, submitExit: 1, submitErrorCode: "E401", submitKind: "publish", submitOutcome: "auth-failed" },
    state: "PUBLICATION_FAILED",
  },
  {
    name: "OIDC submit failure is PUBLICATION_FAILED",
    input: { mode: "staged", viewExit: 1, viewErrorCode: "E404", localSha1: SHA_A, submitExit: 1, submitErrorCode: "OIDC", submitKind: "stage" },
    state: "PUBLICATION_FAILED",
  },
  {
    name: "generic direct submit failure with registry still E404 is blocked unverified",
    input: { mode: "direct", viewExit: 1, viewErrorCode: "E404", localSha1: SHA_A, submitExit: 1, submitKind: "publish", submitOutcome: "failed" },
    state: "BLOCKED_UNVERIFIED",
  },
  {
    name: "registry 5xx view with no submit evidence is blocked",
    input: { mode: "direct", viewExit: 503, viewErrorCode: "E503", localSha1: SHA_A, submitKind: "none" },
    state: "BLOCKED_UNVERIFIED",
  },
  {
    name: "registry auth view error is blocked (untrusted evidence)",
    input: { mode: "direct", viewExit: 1, viewErrorCode: "E401", localSha1: SHA_A, submitKind: "none" },
    state: "BLOCKED_UNVERIFIED",
  },
  {
    name: "fingerprint only, no registry evidence, is ARTIFACT_BUILT",
    input: { mode: "direct", localSha1: SHA_A },
    state: "ARTIFACT_BUILT",
  },
  {
    name: "unknown mode is blocked",
    input: { mode: "sideways", localSha1: SHA_A },
    state: "BLOCKED_UNVERIFIED",
  },
  {
    name: "unknown submit outcome is blocked",
    input: { mode: "direct", viewExit: 1, viewErrorCode: "E404", localSha1: SHA_A, submitOutcome: "mystery" },
    state: "BLOCKED_UNVERIFIED",
  },
];

for (const { name, input, state } of cases) {
  test(name, () => {
    const result = classifyRelease(input);
    assert.equal(result.state, state, result.reason);
    assert.ok(RELEASE_STATES.includes(result.state));
    assert.equal(typeof result.reason, "string");
    assert.ok(result.reason.length > 0);
  });
}

test("fingerprintFile hashes a scratch file", async () => {
  const dir = mkdtempSync(join(tmpdir(), "release-classify-"));
  try {
    const path = join(dir, "blob.bin");
    writeFileSync(path, "pi-model-fit release fixture\n");
    const fp = await fingerprintFile(path);
    assert.match(fp.sha1, /^[0-9a-f]{40}$/);
    assert.match(fp.sha512, /^[0-9a-f]{128}$/);
    assert.ok(fp.integrity.startsWith("sha512-"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI classify reads input JSON and prints the state", () => {
  const dir = mkdtempSync(join(tmpdir(), "release-classify-cli-"));
  try {
    const inputPath = join(dir, "input.json");
    writeFileSync(
      inputPath,
      JSON.stringify({ mode: "staged", viewExit: 404, localSha1: SHA_A, submitExit: 0, submitKind: "stage", submitOutcome: "ok" }),
    );
    const out = execFileSync(process.execPath, [CLASSIFY_CLI, "classify", inputPath], { encoding: "utf8" });
    assert.equal(JSON.parse(out).state, "AWAITING_OPERATOR_2FA");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
