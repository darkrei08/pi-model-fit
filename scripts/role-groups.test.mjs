#!/usr/bin/env node
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { loadRoleGroups } from "./role-groups.mjs";

const tempDir = () => mkdtempSync(join(tmpdir(), "pi-model-fit-role-groups-"));

test("loads the live role-to-group map", () => {
  const dir = tempDir();
  writeFileSync(join(dir, "pi-ha-role-groups.json"), JSON.stringify({ roleGroups: { developer: "development" } }));
  assert.deepEqual(loadRoleGroups(dir), { developer: "development" });
});

test("fails loudly when the role-group file is missing", () => {
  assert.throws(() => loadRoleGroups(tempDir()), /pi-ha-role-groups\.json/);
});

test("fails loudly on malformed JSON", () => {
  const dir = tempDir();
  writeFileSync(join(dir, "pi-ha-role-groups.json"), "{not json");
  assert.throws(() => loadRoleGroups(dir), /malformed JSON/);
});

test("fails loudly when roleGroups is absent", () => {
  const dir = tempDir();
  writeFileSync(join(dir, "pi-ha-role-groups.json"), JSON.stringify({ roles: {} }));
  assert.throws(() => loadRoleGroups(dir), /missing roleGroups/);
});

test("fails loudly when a role maps to a non-string group", () => {
  const dir = tempDir();
  writeFileSync(join(dir, "pi-ha-role-groups.json"), JSON.stringify({ roleGroups: { developer: null } }));
  assert.throws(() => loadRoleGroups(dir), /must map to a group name/);
});
