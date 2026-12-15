#!/usr/bin/env node
import assert from "node:assert/strict";
import test from "node:test";
import { buildMatrixRows, loadObservedByModel, renderMatrix } from "./matrix.mjs";

const allowances = {
  capturedAt: "2026-10-31",
  domains: {
    "opencode-go": {
      kind: "dollar-metered",
      windows: { "5h": 0.2, week: 0.5, month: 1 },
      models: { "deepseek-v4.1-flash": { monthlyUsd: 100, price: { input: 0.15, output: 0.6 } } },
    },
    "openai-codex": {
      kind: "opaque",
      chokepoint: true,
      plans: { plus: { windows: ["5h", "week"], publishedTokens: null } },
    },
    anthropic: {
      kind: "opaque",
      plans: { "max-5x": { windows: ["5h", "week"] } },
      localState: "OAuth expired",
    },
  },
};
const observations = {
  capturedAt: "2026-10-31",
  models: {
    "deepseek-v4.1-flash": { decodeTps: { high: 182.1 }, ttftAnswerSeconds: { high: 11.5 }, codingIndex: 56.6, lifecycle: "deprecated/provider-scoped" },
    "fading-model": { lifecycle: "deprecated effective 2026-12-15" },
  },
};
const plans = { "opencode-go": "go", "openai-codex": "plus", anthropic: "max-5x" };

test("matrix header reports both evidence dates and fits the requested width", () => {
  const rendered = renderMatrix([], { allowances, observations, width: 200 });
  assert.match(rendered, /Allowance evidence: 2026-10-31; speed evidence: 2026-10-31/);
  assert.match(rendered, /^\| Role +\| Route +\| Effort +\|/m);
  for (const line of renderMatrix([], { allowances, observations, width: 60 }).split("\n")) {
    assert.ok(line.length <= 60, `line longer than 60: ${line}`);
  }
});

test("dollar-metered row shows USD allowance, published price, and matching effort speed", () => {
  const [row] = buildMatrixRows({
    inventory: { roles: [{ role: "developer", model: "opencode-go/deepseek-v4.1-flash", effort: "high", maxOut: "128K" }] },
    allowances, observations, plans,
  });
  assert.equal(row.domain, "opencode-go");
  assert.equal(row.plan, "go");
  assert.equal(row.window5h, "$20.00");
  assert.equal(row.week, "$50.00");
  assert.equal(row.month, "$100.00");
  assert.equal(row.price, "$0.15/$0.60");
  assert.equal(row.tps, 182.1);
  assert.equal(row.flags, "");
});

test("opaque row uses plan window names and never invents token or dollar allowances", () => {
  const [row] = buildMatrixRows({
    inventory: { roles: [{ role: "reviewer", model: "openai-codex/gpt-6-luna", effort: "high", maxOut: "128K" }] },
    allowances, observations, plans,
  });
  assert.deepEqual([row.window5h, row.week, row.month], ["5h+week", "not published", "not published"]);
  assert.equal(row.price, "—");
  assert.match(row.flags, /chokepoint/);
  assert.match(row.flags, /no speed evidence/);
});

test("missing observation and effort render as dashes without guessing", () => {
  const [row] = buildMatrixRows({
    inventory: { roles: [{ role: "scout", model: "anthropic/unknown-model", effort: null, maxOut: "16K" }] },
    allowances, observations, plans,
  });
  assert.equal(row.tps, "—");
  assert.equal(row.ttft, "—");
  assert.equal(row.coding, "—");
  assert.equal(row.effort, "—");
  assert.match(row.flags, /dead account/);
  assert.match(row.flags, /no speed evidence/);
});

test("aliases are included only when requested and retain not-listed targets", () => {
  const inventory = {
    roles: [{ role: "developer", model: "opencode-go/deepseek-v4.1-flash", effort: "high", maxOut: "128K" }],
    aliases: {
      "native-deepseek": { model: "opencode-go/deepseek-v4.1-flash", effort: "high", available: true, context: 1000000, maxOut: 384000, thinking: ["high"] },
      "missing-model": { model: "vendor/not-listed", effort: "medium", available: false, context: null, maxOut: null, thinking: null },
    },
  };
  const defaultRows = buildMatrixRows({ inventory, allowances, observations, plans });
  assert.deepEqual(defaultRows.map((row) => row.role), ["developer"]);

  const rows = buildMatrixRows({ inventory, allowances, observations, plans, includeAliases: true });
  assert.deepEqual(rows.map((row) => row.role), ["developer", "alias:native-deepseek", "alias:missing-model"]);
  assert.equal(rows[1].route, "opencode-go/deepseek-v4.1-flash");
  assert.equal(rows[1].effort, "high");
  assert.equal(rows[2].route, "vendor/not-listed");
  assert.match(rows[2].flags, /not listed/);
});

test("matrix rows carry lifecycle from the observation entry (additive, null when absent)", () => {
  const rows = buildMatrixRows({
    inventory: { roles: [
      { role: "developer", model: "opencode-go/deepseek-v4.1-flash", effort: "high", maxOut: "128K" },
      { role: "reviewer", model: "opencode-go/fading-model", effort: "high", maxOut: "128K" },
      { role: "scout", model: "opencode-go/no-entry-model", effort: "high", maxOut: "128K" },
    ] },
    allowances, observations, plans,
  });
  assert.equal(rows[0].lifecycle, "deprecated/provider-scoped");
  // Lifecycle survives even without measured speed evidence (observationFor
  // returns null for fading-model, the join for lifecycle reads the entry).
  assert.equal(rows[1].lifecycle, "deprecated effective 2026-12-15");
  assert.equal(rows[2].lifecycle, null);
});

test("qualified observations never cross-borrow an identical model across domains", () => {
  const rows = buildMatrixRows({
    inventory: { roles: [
      { role: "developer", model: "opencode-go/shared-model", effort: "high", maxOut: "128K" },
      { role: "reviewer", model: "openai-codex/shared-model", effort: "high", maxOut: "128K" },
    ] },
    allowances: { domains: {
      "opencode-go": { kind: "dollar-metered", models: { "shared-model": { monthlyUsd: 10, price: { input: 1, output: 2, cachedRead: 0.1 } } } },
      "openai-codex": { kind: "opaque", plans: { plus: { windows: ["5h"] } } },
    } },
    observations: { models: {
      "opencode-go/shared-model": { decodeTps: { high: 11 }, lifecycle: "announced-go" },
      "openai-codex/shared-model": { decodeTps: { high: 22 }, lifecycle: "announced-codex" },
    } },
    plans: { "opencode-go": "go", "openai-codex": "plus" },
  });
  assert.deepEqual(rows.map((row) => [row.tps, row.lifecycle]), [[11, "announced-go"], [22, "announced-codex"]]);
});

test("bare observations resolve only for an unambiguous current model domain", () => {
  const observations = { models: { "shared-model": { decodeTps: { high: 7 }, lifecycle: "bare" } } };
  const single = buildMatrixRows({
    inventory: { roles: [{ role: "developer", model: "opencode-go/shared-model", effort: "high", maxOut: "128K" }] },
    allowances, observations, plans,
  });
  assert.equal(single[0].tps, 7);
  assert.equal(single[0].lifecycle, "bare");

  const ambiguous = buildMatrixRows({
    inventory: { roles: [
      { role: "developer", model: "opencode-go/shared-model", effort: "high", maxOut: "128K" },
      { role: "reviewer", model: "openai-codex/shared-model", effort: "high", maxOut: "128K" },
    ] },
    allowances: { domains: {
      "opencode-go": allowances.domains["opencode-go"],
      "openai-codex": allowances.domains["openai-codex"],
    } },
    observations,
    plans: { "opencode-go": "go", "openai-codex": "plus" },
  });
  assert.deepEqual(ambiguous.map((row) => [row.tps, row.lifecycle]), [["—", null], ["—", null]]);
});

// B2 RED: duplicate bare rows must stay ambiguous forever (sticky), in any
// order; qualified repeats with a different payload must also stay absent,
// while identical qualified repeats are idempotent.
const permutations = (items) => items.length <= 1 ? [items] : items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]));
const bareAgg = (events) => ({ model: "dup-model", events, sessions: 1, inputTokens: events * 100, cacheReadTokens: 0, outputTokens: 10 });

test("B2: 2, 3 and 4 bare duplicate rows stay absent in every permutation", () => {
  for (const count of [2, 3, 4]) {
    const rows = Array.from({ length: count }, (_, i) => bareAgg(i + 1));
    for (const perm of permutations(rows)) {
      assert.equal(loadObservedByModel(perm).observedByModel["dup-model"], undefined, `bare x${count} permutation leaked`);
    }
  }
});

test("B2: repeated qualified key with a different payload stays absent in every permutation", () => {
  const qualified = (events) => ({ ...bareAgg(events), route: "domain-a/dup-model" });
  for (const count of [2, 3, 4]) {
    const rows = Array.from({ length: count }, (_, i) => qualified(i + 1));
    for (const perm of permutations(rows)) {
      assert.equal(loadObservedByModel(perm).observedByModel["domain-a/dup-model"], undefined, `qualified x${count} permutation leaked`);
    }
  }
});

test("B2: identical qualified repeats are idempotent (first kept)", () => {
  const row = { ...bareAgg(5), domain: "domain-a" };
  const { observedByModel } = loadObservedByModel([row, { ...row }, { ...row }]);
  assert.deepEqual(observedByModel["domain-a/dup-model"], { events: 5, sessions: 1, inputTokens: 500, cachedReadTokens: 0, outputTokens: 10, costUsd: undefined });
});

// B3 RED: the bare-fallback universe is configured domains union allowances
// domains containing the model, not configured rows alone.
test("B3: model configured under domain A only but listed under A and B in allowances does not borrow the bare observation", () => {
  const allowancesAB = { domains: {
    "opencode-go": { kind: "dollar-metered", models: { "shared-model": { monthlyUsd: 10, price: { input: 1, output: 2, cachedRead: 0.1 } } } },
    "openai-codex": { kind: "opaque", models: { "shared-model": { price: { input: 1, output: 2 } } }, plans: { plus: { windows: ["5h"] } } },
  } };
  const rows = buildMatrixRows({
    inventory: { roles: [{ role: "developer", model: "opencode-go/shared-model", effort: "high", maxOut: "128K" }] },
    allowances: allowancesAB,
    observations: { models: { "shared-model": { decodeTps: { high: 7 }, lifecycle: "bare" } } },
    plans: { "opencode-go": "go", "openai-codex": "plus" },
  });
  assert.equal(rows[0].tps, "\u2014");
  assert.equal(rows[0].lifecycle, null);
  const qualified = buildMatrixRows({
    inventory: { roles: [{ role: "developer", model: "opencode-go/shared-model", effort: "high", maxOut: "128K" }] },
    allowances: allowancesAB,
    observations: { models: { "opencode-go/shared-model": { decodeTps: { high: 7 }, lifecycle: "qualified" } } },
    plans: { "opencode-go": "go", "openai-codex": "plus" },
  });
  assert.equal(qualified[0].tps, 7);
  assert.equal(qualified[0].lifecycle, "qualified");
});

test("sub-32K output for a code role is flagged as a floor violation", () => {
  const [row] = buildMatrixRows({
    inventory: { roles: [{ role: "developer", model: "opencode-go/deepseek-v4.1-flash", effort: "high", maxOut: "16.4K" }] },
    allowances, observations, plans,
  });
  assert.equal(row.floor, "16.4K FAIL");
  assert.match(row.flags, /floor/);
});
