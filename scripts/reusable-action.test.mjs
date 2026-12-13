#!/usr/bin/env node
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const action = readFileSync(`${root}/action.yml`, "utf8");
const workflow = readFileSync(`${root}/.github/workflows/publish.yml`, "utf8");
const readme = readFileSync(`${root}/README.md`, "utf8");

test("defines a reusable composite package-verification action", () => {
  assert.match(action, /^name: Verify pi-model-fit package/m);
  assert.match(action, /using: composite/);
  assert.match(action, /uses: actions\/setup-node@v4/);
  assert.match(action, /node-version: "24\.x"/);
  assert.match(action, /registry-url: https:\/\/registry\.npmjs\.org/);
  assert.match(action, /npm install --global npm@11\.5\.1/);
  assert.match(action, /npm run package:check/);
  assert.match(action, /npm test/);
  assert.doesNotMatch(action, /^inputs:|^outputs:/m);
  assert.doesNotMatch(action, /NPM_TOKEN|NODE_AUTH_TOKEN/);
});

test("documents checking out the repository before using the action", () => {
  assert.match(readme, /uses: actions\/checkout@v4\s+with:\s+repository: darkrei08\/pi-model-fit/);
  assert.match(readme, /uses: darkrei08\/pi-model-fit@main/);
});

// #269: publish.yml no longer delegates to the reusable composite action;
// it inlines setup-node, the npm>=11.15 pin, and package:check + npm test
// at the peeled tag commit. The composite action itself stays for external
// consumers (tests 1-2 above). See publish-workflow.test.mjs.
test("publish workflow inlines its checks under the staged-aware contract (#269)", () => {
  assert.doesNotMatch(workflow, /uses: \.\//);
  assert.match(workflow, /uses: actions\/setup-node@v4/);
  assert.match(workflow, /npm install --global "npm@\^11\.15\.0"/);
  assert.match(workflow, /Run package checks and tests at peeled commit[\s\S]*?npm run package:check[\s\S]*?npm test/);
});
