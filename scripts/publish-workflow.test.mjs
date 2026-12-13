#!/usr/bin/env node
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const workflow = readFileSync(`${root}/.github/workflows/publish.yml`, "utf8");
const action = readFileSync(`${root}/action.yml`, "utf8");

test("publishes through npm Trusted Publishing on Node.js 24", () => {
  assert.match(workflow, /tags:\s*[\s\S]*- "v\*"/);
  assert.match(workflow, /id-token:\s+write/);
  assert.match(action, /node-version:\s+"24\.x"/);
  assert.doesNotMatch(action, /package-manager-cache/);
  assert.match(workflow, /environment:\s*\n\s+name:\s+npm-publish/);
  assert.doesNotMatch(workflow, /NPM_TOKEN|NODE_AUTH_TOKEN/);
  assert.match(workflow, /uses: \.\//);
  assert.match(workflow, /npm publish --access public/);
  // No --provenance: npm trusted publishing auto-generates provenance
  // attestations without the flag (docs.npmjs.org/generating-provenance-statements/),
  // and every checked publish since v0.4.17 carries dist.attestations on the registry.
  // See .ai/decisions/0014-publish-provenance-via-trusted-publishing.md (#203).
  assert.doesNotMatch(workflow, /--provenance/);
});

test("checks the registry before publishing and skips an existing version", () => {
  const check = workflow.indexOf("npm view");
  const publish = workflow.indexOf("npm publish --access public");
  assert.notEqual(check, -1);
  assert.ok(check < publish);
  assert.match(workflow, /publish=false/);
  assert.match(workflow, /steps\.package-status\.outputs\.publish == 'true'/);
});

test("creates an idempotent GitHub Release linked to the tag after verification", () => {
  assert.match(workflow, /contents:\s+write/);
  assert.match(workflow, /GH_TOKEN:\s+\$\{\{\s*secrets\.GITHUB_TOKEN\s*\}\}/);
  assert.match(workflow, /gh release view "\$GITHUB_REF_NAME"/);
  assert.match(workflow, /gh release create "\$GITHUB_REF_NAME" --generate-notes/);
  const verify = workflow.indexOf("uses: ./");
  const publish = workflow.indexOf("npm publish --access public");
  const release = workflow.indexOf("gh release view");
  assert.ok(verify < publish);
  assert.ok(publish < release);
});

test("fails when the tag does not match the package version, before publish", () => {
  assert.match(workflow, /Verify tag matches package version/);
  assert.match(workflow, /GITHUB_REF_NAME" != "v\$PACKAGE_VERSION"/);
  const verify = workflow.indexOf("Verify tag matches package version");
  const publish = workflow.indexOf("npm publish --access public");
  assert.ok(verify > -1 && verify < publish);
});
