import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { buildOverlay, checkOverlay } from "./opencode-overlay.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, root), "utf8"));
const snapshot = read("references/opencode-api/2026-12-06-catalog.derived.json");

test("the derived snapshot keeps its raw-payload provenance and no raw catalog is tracked", () => {
  assert.equal(snapshot.derivedFrom.sourceUrl, "https://opencode.ai/console/api/v1/models");
  assert.equal(snapshot.derivedFrom.capturedAt, "2026-12-06");
  assert.match(snapshot.derivedFrom.rawSha256, /^[0-9a-f]{64}$/);
  for (const provider of ["opencode", "opencode-go"]) {
    for (const model of Object.values(snapshot.providers[provider].models)) {
      assert.ok("context" in model.limit && "input" in model.cost && "output" in model.cost, `${provider} model lost a consumer-read field`);
    }
  }
});

test("every overlay value traces to a snapshot cost or limit row", () => {
  const problems = checkOverlay(buildOverlay(snapshot), snapshot);
  assert.deepEqual(problems, []);
});

test("the committed overlay equals a fresh build from the snapshot", () => {
  assert.deepEqual(read("references/opencode-api/2026-12-06-models-overlay.json"), buildOverlay(snapshot));
});

test("an overlay missing snapshot models fails the trace check", () => {
  const problems = checkOverlay({ providers: { "opencode-go": { models: [] }, cliproxyapi: { models: [] }, opencode: { models: [] } } }, snapshot);
  assert.ok(problems.length > 0, "empty overlay must not pass");
  assert.ok(problems.some((problem) => problem.includes("missing from overlay")));
});

test("an overlay with no provider blocks at all fails the trace check", () => {
  const problems = checkOverlay({ providers: {} }, snapshot);
  assert.ok(problems.length > 0, "provider-less overlay must not pass");
  assert.ok(problems.some((problem) => problem.includes("missing from overlay")));
});

test("a free model is decided by the cost row, never by its name", () => {
  const overlay = buildOverlay(snapshot);
  const free = overlay.providers["opencode-go"].models
    .filter((model) => model.cost.input === 0 && model.cost.output === 0)
    .map((model) => model.id)
    .sort();
  assert.deepEqual(free, ["beam-contributor", "iceman-contributor-free", "subq-savant-1.4-free"]);
  for (const id of ["hy4-flash", "muse-spark-1.2-contributor", "muse-spark-1.3-contributor"]) {
    const model = overlay.providers["opencode-go"].models.find((item) => item.id === id);
    assert.ok(model.cost.input > 0, `${id} is paid despite the name`);
  }
});

test("every gateway route carries the real limits instead of the block default", () => {
  const overlay = buildOverlay(snapshot);
  for (const model of overlay.providers.cliproxyapi.models) {
    assert.ok(model.id.startsWith("go/"), `${model.id} is not a gateway Go route`);
    assert.ok(model.contextWindow > 0, `${model.id} has no context window`);
    assert.ok(model.cost.input !== null, `${model.id} has no price`);
  }
  // Decision and embedding rows legitimately publish no output limit; chat rows must.
  const withOutput = overlay.providers.cliproxyapi.models.filter((model) => model.maxTokens > 0);
  assert.ok(withOutput.length >= 30, `only ${withOutput.length} routes publish an output limit`);
  const deepseek = overlay.providers.cliproxyapi.models.find((item) => item.id === "go/deepseek-v4.1-flash");
  assert.equal(deepseek.contextWindow, 1_000_000);
  assert.equal(deepseek.maxTokens, 384_000);
});

test("a tiered cache-write price keeps the cheapest TTL and preserves the map", () => {
  const overlay = buildOverlay(snapshot);
  const luna = overlay.providers["opencode-go"].models.find((item) => item.id === "gpt-6-luna");
  assert.equal(luna.cost.cacheWrite, 0.125);
  assert.deepEqual(luna.cost.cacheWriteTiers, { "12h": 0.25, "30m": 0.125 });
});
