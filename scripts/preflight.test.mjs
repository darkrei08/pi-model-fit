#!/usr/bin/env node
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  buildFailoverMatrix,
  buildProviderStates,
  collectPiCatalog,
  parseModelList,
  runPreflight,
} from "./preflight.mjs";

const catalog = [
  "provider      model                       context  max-out  thinking  images",
  "anthropic     claude-sonnet-5-5           1M       128K     yes       yes",
  "cliproxyapi   gpt-5.6-luna                272K     128K     yes       yes",
  "Warning: No models match pattern \"cliproxyapi/claude-opus-5-5\"",
].join("\n");

test("parses the full catalog and ignores pipe-separated warning probes", () => {
  const parsed = parseModelList(catalog);
  assert.deepEqual(parsed.rows.map((row) => row.id), [
    "anthropic/claude-sonnet-5-5",
    "cliproxyapi/gpt-5.6-luna",
  ]);
  assert.deepEqual(parsed.warnings, ["Warning: No models match pattern \"cliproxyapi/claude-opus-5-5\""]);
  assert.deepEqual(parseModelList("No models matching cliproxyapi|gemini|claude").rows, []);
});

test("uses the unfiltered Pi command with a bounded timeout", async () => {
  let called;
  const result = await collectPiCatalog({
    execImpl: async (...args) => {
      called = args;
      return { stdout: catalog, stderr: "" };
    },
  });
  assert.equal(result.status, "ok");
  assert.deepEqual(called[0], "pi");
  assert.deepEqual(called[1], ["--list-models"]);
  assert.equal(called[2].timeout, 30_000);
});

test("separates reachable, unavailable, and unknown provider states", () => {
  const rows = [{ provider: "anthropic", id: "anthropic/model" }];
  const states = buildProviderStates({ rows, configured: new Set(["anthropic", "cliproxyapi"]), probeStatus: "ok" });
  assert.deepEqual(states, [
    { provider: "anthropic", configured: true, modelCount: 1, state: "reachable" },
    { provider: "cliproxyapi", configured: true, modelCount: 0, state: "unavailable" },
  ]);
  assert.equal(buildProviderStates({ rows: [], configured: new Set(["anthropic"]), probeStatus: "unknown" })[0].state, "unknown");
});

test("filters failover entries and fails closed when reachability is unknown", () => {
  const config = { groups: { development: { entries: [
    { id: "missing/model" },
    { id: "anthropic/model:high" },
  ] } } };
  const ready = buildFailoverMatrix(config, [{ id: "anthropic/model" }], "ok").development;
  assert.equal(ready.state, "ready");
  assert.equal(ready.selected.route, "anthropic/model:high");
  assert.equal(ready.entries[0].state, "unavailable");

  const unknown = buildFailoverMatrix(config, [], "unknown").development;
  assert.equal(unknown.state, "unknown");
  assert.equal(unknown.selected, null);
  assert(unknown.entries.every((entry) => entry.state === "unknown"));
});

test("writes an atomic redacted cache and reuses it while fresh", async () => {
  const root = mkdtempSync(join(tmpdir(), "pi-model-fit-preflight-"));
  const piDir = join(root, "agent");
  const cachePath = join(root, "cache", "preflight.json");
  const haPath = join(root, "ha.json");
  writeFileSync(join(root, "models.json"), JSON.stringify({ providers: { anthropic: {} } }));
  writeFileSync(join(root, "auth.json"), JSON.stringify({ anthropic: { access: "secret" } }));
  writeFileSync(haPath, JSON.stringify({ groups: { development: { entries: [{ id: "anthropic/model" }] } } }));
  const execImpl = async () => ({ stdout: "anthropic model 200K 32K yes no\n", stderr: "" });
  const first = await runPreflight({ piDir: root, cachePath, haConfigPath: haPath, refresh: true, now: 1_700_000_000_000, execImpl });
  assert.equal(first.cache.hit, false);
  assert.equal(JSON.parse(readFileSync(cachePath, "utf8")).probe.modelCount, 1);
  assert.equal(statSync(cachePath).mode & 0o777, 0o600);
  assert(!readFileSync(cachePath, "utf8").includes("secret"));

  const second = await runPreflight({ piDir: root, cachePath, haConfigPath: haPath, now: 1_700_000_001_000, execImpl: async () => { throw new Error("cache should be used"); } });
  assert.equal(second.cache.hit, true);
});

test("does not reuse stale or unknown cached evidence", async () => {
  const root = mkdtempSync(join(tmpdir(), "pi-model-fit-preflight-stale-"));
  const cachePath = join(root, "preflight.json");
  writeFileSync(cachePath, JSON.stringify({
    version: 1,
    generatedAt: "2026-11-30T14:00:00.000Z",
    expiresAt: "2026-11-30T14:15:00.000Z",
    probe: { status: "unknown", reason: "unavailable", warnings: [], modelCount: 0 },
    providers: [],
    models: [],
    matrix: {},
  }));
  const result = await runPreflight({
    piDir: root,
    cachePath,
    haConfigPath: join(root, "missing-ha.json"),
    now: Date.parse("2026-11-30T16:00:00.000Z"),
    execImpl: async () => ({ stdout: "anthropic model 200K 32K yes no\n", stderr: "" }),
  });
  assert.equal(result.cache.hit, false);
  assert.equal(result.probe.status, "ok");

  writeFileSync(cachePath, JSON.stringify({
    version: 1,
    generatedAt: "2026-11-30T15:50:00.000Z",
    expiresAt: "2026-11-30T16:15:00.000Z",
    probe: { status: "unknown", reason: "unavailable", warnings: [], modelCount: 0 },
    providers: [],
    models: [],
    matrix: {},
  }));
  const unknown = await runPreflight({
    piDir: root,
    cachePath,
    haConfigPath: join(root, "missing-ha.json"),
    now: Date.parse("2026-11-30T16:00:00.000Z"),
    execImpl: async () => ({ stdout: "anthropic model 200K 32K yes no\n", stderr: "" }),
  });
  assert.equal(unknown.cache.hit, false);
  assert.equal(unknown.probe.status, "ok");
});

test("records unknown reachability on timeout without leaking the error", async () => {
  const root = mkdtempSync(join(tmpdir(), "pi-model-fit-preflight-timeout-"));
  const cachePath = join(root, "preflight.json");
  const result = await runPreflight({
    piDir: root,
    cachePath,
    haConfigPath: join(root, "missing-ha.json"),
    refresh: true,
    execImpl: async () => { const error = new Error("Bearer secret must not be copied"); error.code = "ETIMEDOUT"; throw error; },
  });
  assert.equal(result.probe.status, "unknown");
  assert.equal(result.probe.reason, "timeout");
  assert(!JSON.stringify(result).includes("Bearer"));
  assert(!JSON.stringify(result).includes("secret"));
});

console.log("model preflight checks passed");
