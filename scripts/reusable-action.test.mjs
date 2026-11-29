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

test("publish workflow uses the reusable action for its existing checks", () => {
  assert.match(workflow, /uses: \.\//);
  assert.doesNotMatch(workflow, /uses: actions\/setup-node@v4/);
  assert.doesNotMatch(workflow, /npm install --global npm@11\.5\.1/);
  assert.doesNotMatch(workflow, /run: npm run package:check/);
  assert.doesNotMatch(workflow, /run: npm test/);
});
