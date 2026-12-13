#!/usr/bin/env node
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const workflow = readFileSync(`${root}/.github/workflows/publish.yml`, "utf8");

// Pins for the staged-aware resumable contract (#269, supersedes the
// reusable-action pins of #203/#199 Wave F). Trusted publishing still
// auto-generates provenance attestations (.ai/decisions/0014), but #269
// requires the explicit --provenance flag on both publish paths for an
// auditable, mode-uniform command line; see
// .ai/decisions/0015-explicit-provenance-staged-contract.md.

test("publishes through npm Trusted Publishing in direct and staged modes", () => {
  assert.match(workflow, /tags:\s*[\s\S]*- "v\*"/);
  assert.match(workflow, /workflow_dispatch:[\s\S]*?mode:[\s\S]*?- direct[\s\S]*?- staged/);
  assert.match(workflow, /id-token:\s+write/);
  assert.match(workflow, /uses: actions\/setup-node@v4/);
  assert.match(workflow, /node-version: 22/);
  assert.match(workflow, /registry-url: "https:\/\/registry\.npmjs\.org"/);
  assert.match(workflow, /npm install --global "npm@\^11\.15\.0"/);
  assert.match(workflow, /environment:\s*\n\s+name:\s+npm-publish/);
  assert.match(workflow, /concurrency:\s*\n\s+group:\s+npm-publish/);
  assert.doesNotMatch(workflow, /NPM_TOKEN|NODE_AUTH_TOKEN/);
  assert.doesNotMatch(workflow, /uses: \.\//);
  assert.match(workflow, /npm publish "\$TARBALL" --access public --provenance/);
  assert.match(workflow, /npm stage publish "\$TARBALL" --access public --provenance/);
});

test("classifies the registry before submitting and blocks on shasum mismatch", () => {
  const check = workflow.indexOf("dist.shasum");
  const submit = workflow.indexOf("npm stage publish");
  assert.notEqual(check, -1);
  assert.ok(check < submit);
  assert.match(workflow, /release-classify\.mjs classify/);
  assert.match(workflow, /BLOCKED_UNVERIFIED/);
  assert.match(workflow, /refusing to submit/);
  assert.match(workflow, /steps\.pre\.outputs\.state == 'PUBLICATION_REQUESTED'/);
  // Live v0.8.0 run 49180067172: registry processing took minutes beyond
  // the original 6x10s poll; pin the widened 30-attempt window.
  assert.match(workflow, /Direct visibility attempt \$ATTEMPT\/30/);
  assert.match(workflow, /for ATTEMPT in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30;/);
});

test("creates the GitHub Release only after NPM_PUBLISHED and ARTIFACT_VERIFIED", () => {
  assert.match(workflow, /contents:\s+write/);
  assert.match(workflow, /GH_TOKEN:\s+\$\{\{\s*secrets\.GITHUB_TOKEN\s*\}\}/);
  assert.match(workflow, /gh release view "\$TAG"/);
  assert.match(workflow, /gh release create "\$TAG"[^\n]*--verify-tag/);
  const publish = workflow.indexOf("npm publish");
  const verify = workflow.indexOf("Verify artifact against registry shasum");
  const release = workflow.indexOf("gh release view");
  assert.ok(publish > -1 && publish < verify && verify < release);
  assert.match(workflow, /if: steps\.verify\.outputs\.state == 'ARTIFACT_VERIFIED'/);
  assert.match(workflow, /AWAITING_OPERATOR_2FA/);
  assert.match(workflow, /no GitHub Release will be created/);
});

test("fails when the tag does not match the package version, before publish", () => {
  assert.match(workflow, /Bind peeled tag commit and resolve mode/);
  assert.match(workflow, /\$TAG\^\{commit\}/);
  assert.match(workflow, /package\.json version .* != tag version/);
  const bind = workflow.indexOf("Bind peeled tag commit and resolve mode");
  const submit = workflow.indexOf("npm stage publish");
  assert.ok(bind > -1 && bind < submit);
});
