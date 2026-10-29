#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  checkCatalog,
  checkRoleGroups,
  compareFailoverOrder,
  resolveAlias,
} from "./ha-drift.mjs";

const settings = {
  modelAliases: {
    "developer-model": "cliproxyapi/gpt-5.6-luna:high",
    "luna-alias": "developer-model",
  },
};
const ha = { groups: {
  development: { entries: [{ id: "cliproxyapi/gpt-5.6-luna:high" }, { id: "cliproxyapi/claude-sonnet-4-6:off" }] },
  reviewer: { entries: [{ id: "cliproxyapi/claude-opus-4-6-thinking:off" }] },
} };

test("resolves an alias chain to one route and effort", () => {
  assert.deepEqual(resolveAlias(settings.modelAliases, "luna-alias"), {
    alias: "luna-alias",
    route: "cliproxyapi/gpt-5.6-luna:high",
    id: "cliproxyapi/gpt-5.6-luna",
    provider: "cliproxyapi",
    model: "gpt-5.6-luna",
    effort: "high",
  });
});

test("reports a role target whose model id is absent from its bound group", () => {
  const roleTargets = [{ role: "developer", alias: "developer-model", target: resolveAlias(settings.modelAliases, "developer-model") }];
  assert.deepEqual(checkRoleGroups({ roleTargets, roleGroups: { developer: "development" }, ha }), []);

  const drift = checkRoleGroups({
    roleTargets,
    roleGroups: { developer: "reviewer" },
    ha,
  });
  assert.equal(drift.length, 1);
  assert.equal(drift[0].kind, "role-target-not-in-group");
  assert.equal(drift[0].group, "reviewer");
  assert.equal(drift[0].target, "cliproxyapi/gpt-5.6-luna:high");
});

test("reports a role without a bound group instead of passing silently", () => {
  const roleTargets = [{ role: "oracle", alias: "oracle-model", target: resolveAlias(settings.modelAliases, "developer-model") }];
  const drift = checkRoleGroups({ roleTargets, roleGroups: {}, ha });
  assert.equal(drift[0].kind, "role-group-missing");
});

test("reports example group order drift only for groups present in the live matrix", () => {
  const example = { groups: {
    development: { entries: [{ id: "cliproxyapi/claude-sonnet-4-6:off" }, { id: "cliproxyapi/gpt-5.6-luna:high" }] },
    reviewer: { entries: [{ id: "cliproxyapi/claude-opus-4-6-thinking:off" }] },
  } };
  const drift = compareFailoverOrder({ live: ha, example });
  assert.equal(drift.length, 1);
  assert.equal(drift[0].kind, "example-order-drift");
  assert.equal(drift[0].group, "development");
});

test("reports a missing example group and ignores extra example groups", () => {
  const example = { groups: {
    development: { entries: [{ id: "cliproxyapi/gpt-5.6-luna:high" }, { id: "cliproxyapi/claude-sonnet-4-6:off" }] },
    extra: { entries: [] },
  } };
  const drift = compareFailoverOrder({ live: ha, example });
  assert.deepEqual(drift.map((row) => row.kind), ["example-group-missing"]);
  assert.equal(drift[0].group, "reviewer");
});

test("catalog route check reports SKIPPED, never a pass, when no catalog is available", () => {
  assert.deepEqual(checkCatalog({ ha }), { status: "SKIPPED", reason: "no pi --list-models catalog provided", drift: [] });
  assert.equal(checkCatalog({ ha, catalogText: "" }).status, "SKIPPED");
  assert.equal(checkCatalog({ ha, catalogText: "No models matching cliproxyapi" }).status, "SKIPPED");
});

test("catalog route check reports entries the catalog does not list", () => {
  const catalogText = [
    "provider      model                       context  max-out  thinking  images",
    "cliproxyapi   gpt-5.6-luna                272K     128K     yes       yes",
  ].join("\n");
  const result = checkCatalog({ ha, catalogText });
  assert.equal(result.status, "CHECKED");
  assert.deepEqual(result.drift.map((row) => row.route), ["cliproxyapi/claude-sonnet-4-6:off", "cliproxyapi/claude-opus-4-6-thinking:off"]);
});

const fixture = ({ groupTarget = "cliproxyapi/gpt-5.6-luna:high", exampleOrder = ["cliproxyapi/gpt-5.6-luna:high", "cliproxyapi/claude-sonnet-4-6:off"] } = {}) => {
  const root = mkdtempSync(join(tmpdir(), "pi-model-fit-ha-drift-"));
  mkdirSync(join(root, "pi-ext-roles", "roles"), { recursive: true });
  writeFileSync(join(root, "pi-ext-roles", "settings.json"), JSON.stringify({ modelAliases: { "developer-model": groupTarget } }));
  writeFileSync(join(root, "pi-ext-roles", "roles", "developer.md"), "---\nmodel: developer-model\n---\n");
  writeFileSync(join(root, "pi-ha-role-groups.json"), JSON.stringify({ roleGroups: { developer: "development" } }));
  writeFileSync(join(root, "ha.json"), JSON.stringify(ha));
  writeFileSync(join(root, "ha-failover.example.json"), JSON.stringify({
    groups: {
      development: { entries: exampleOrder.map((id) => ({ id })) },
      reviewer: { entries: [{ id: "cliproxyapi/claude-opus-4-6-thinking:off" }] },
    },
  }));
  return root;
};

test("drift --ha exits non-zero on role drift and prints the skipped catalog check", () => {
  const root = fixture({ groupTarget: "cliproxyapi/not-in-group:high" });
  const result = spawnSync(process.execPath, [join(import.meta.dirname, "drift.mjs"), "--ha", "--pi-dir", root], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /DRIFT role developer/);
  assert.match(result.stdout, /SKIPPED catalog/);
  assert.doesNotMatch(result.stdout, /no HA drift$/m);
});

test("drift --ha exits zero only when role and example checks pass, with the catalog check still SKIPPED", () => {
  const root = fixture();
  const result = spawnSync(process.execPath, [join(import.meta.dirname, "drift.mjs"), "--ha", "--pi-dir", root], { encoding: "utf8" });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /SKIPPED catalog/);
});
