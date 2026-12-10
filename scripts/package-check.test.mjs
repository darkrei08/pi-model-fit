#!/usr/bin/env node
import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { readPackage, validatePackage } from "./package-check.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));

test("declares the npm and Pi package resources", () => {
  const pkg = readPackage(root);
  assert.equal(pkg.name, "pi-model-fit");
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  assert.deepEqual(pkg.pi, {
    extensions: ["./extensions/pi-model-fit.ts"],
    skills: ["./SKILL.md"],
  });
  assert.ok(pkg.keywords.includes("pi-package"));
  assert.deepEqual(pkg.dependencies ?? {}, {});
  assert.ok(pkg.files.includes("!references/benchmarks/**"));
  assert.ok(pkg.files.includes("!references/gateway-sync/**"));
  assert.ok(pkg.files.includes("!reports/**"));
  assert.ok(!pkg.files.includes("references/benchmarks/2026-11-21/mapping.json"));
  assert.ok(!pkg.files.includes("references/benchmarks/2026-11-21/summary.json"));
  assert.ok(!pkg.files.includes("references/gateway-sync/2026-11-25/catalog.json"));
  assert.ok(!pkg.files.includes("references/gateway-sync/2026-11-25/sync.json"));
});

test("accepts the package only when every declared resource is present", () => {
  assert.deepEqual(validatePackage(root), []);
});
