import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoleGroupMap, normalizeRoleRoute, normalizeRoleRoutes } from "./role-routes.mjs";
import { buildBenchmarkSnapshot } from "./benchmark.mjs";

test("suffixed role routes normalize into model plus effort", () => {
  assert.deepEqual(normalizeRoleRoute({ role: "reviewer", model: "cliproxyapi/key:high", effort: null }), {
    role: "reviewer",
    model: "cliproxyapi/key",
    effort: "high",
  });
  assert.deepEqual(normalizeRoleRoute({ role: "scout", model: "cliproxyapi/key", effort: "low" }), {
    role: "scout",
    model: "cliproxyapi/key",
    effort: "low",
  });
  // Explicit configured effort wins over a suffix when both are present.
  assert.equal(normalizeRoleRoute({ model: "cliproxyapi/key:high", effort: "medium" }).effort, "medium");
  assert.deepEqual(normalizeRoleRoutes([{ model: "cliproxyapi/a:high" }]).map((role) => role.model), ["cliproxyapi/a"]);
});

test("benchmark keeps the suffixed role route, its base model and its Pi listing", () => {
  const inventory = {
    aliases: {},
    roles: [{ role: "verifier", model: "cliproxyapi/verify-route:xhigh", effort: null }],
    modelsMetadata: {
      "cliproxyapi/verify-route": { provider: "cliproxyapi", model: "verify-route", context: "1050000", maxOut: "128000", thinking: true, images: false },
    },
  };
  const preflight = { models: [{ id: "cliproxyapi/verify-route" }] };
  const snapshot = buildBenchmarkSnapshot({ inventory, preflight, history: { files: [], missingVersions: 2 }, now: "2026-11-21T00:00:00.000Z" });
  assert.equal(snapshot.routes.length, 1);
  const [row] = snapshot.routes;
  assert.equal(row.route, "cliproxyapi/verify-route:xhigh");
  assert.equal(row.model, "cliproxyapi/verify-route");
  assert.equal(row.effort, "xhigh");
  assert.equal(row.evidence.piListed, "PASS");
  assert.equal(row.context.status, "PASS");
  assert.equal(snapshot.benchmarks.correctness.status, "PASS");
  assert.equal(snapshot.history.current, "2026-11-21");
});

test("role group bindings come from the runtime binding file", () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-role-groups-"));
  try {
    assert.deepEqual(loadRoleGroupMap(dir), {});
    writeFileSync(join(dir, "pi-ha-role-groups.json"), JSON.stringify({ roleGroups: { architect: "custom" } }));
    assert.deepEqual(loadRoleGroupMap(dir), { architect: "custom" });
    writeFileSync(join(dir, "pi-ha-role-groups.json"), JSON.stringify({ roleGroups: null }));
    assert.deepEqual(loadRoleGroupMap(dir), {});
    writeFileSync(join(dir, "pi-ha-role-groups.json"), "{not json");
    assert.deepEqual(loadRoleGroupMap(dir), {});
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("standalone benchmark CLI reports the suffixed role route with the same evidence", () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-benchmark-cli-"));
  try {
    const inventoryPath = join(dir, "inventory.json");
    const preflightPath = join(dir, "preflight.json");
    writeFileSync(inventoryPath, JSON.stringify({
      aliases: {},
      roles: [{ role: "verifier", model: "cliproxyapi/verify-route:xhigh", effort: null }],
      modelsMetadata: {
        "cliproxyapi/verify-route": { provider: "cliproxyapi", model: "verify-route", context: "1050000", maxOut: "128000", thinking: true, images: false },
      },
    }));
    writeFileSync(preflightPath, JSON.stringify({ models: [{ id: "cliproxyapi/verify-route" }] }));
    const result = spawnSync(process.execPath, ["scripts/benchmark.mjs", "--json", "--inventory", inventoryPath, "--preflight", preflightPath], {
      encoding: "utf8",
      timeout: 60_000,
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const snapshot = JSON.parse(result.stdout);
    const [row] = snapshot.routes;
    assert.equal(row.route, "cliproxyapi/verify-route:xhigh");
    assert.equal(row.model, "cliproxyapi/verify-route");
    assert.equal(row.effort, "xhigh");
    assert.equal(row.evidence.piListed, "PASS");
    assert.equal(row.context.status, "PASS");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
