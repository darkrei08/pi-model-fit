import assert from "node:assert/strict";
import test from "node:test";
import { indexDataset, matchRoutes, normalize, selectScores } from "./ingest-benchmarks.mjs";

const dataset = {
  models: [
    { id: "openai/gpt-6-astra", slug: "gpt-6-astra", name: "GPT-6 Astra", pricing: { inputPerM: 2 } },
    { id: "deepseek/v4", slug: "deepseek-v4-pro", name: "DeepSeek V4 Pro" },
  ],
  scores: [
    { modelId: "openai/gpt-6-astra", source: "arena", metric: "arena_hard_prompts_elo", value: 1415, observedAt: "2026-12-07", sourceUrl: "https://x" },
    { modelId: "openai/gpt-6-astra", source: "arena", metric: "arena_text_elo_votes", value: 13471 },
    { modelId: "openai/gpt-6-astra", source: "epoch", metric: "epoch_training_compute_flop", value: 4.3e24 },
    { modelId: "openai/gpt-6-astra", source: "unknown-source", metric: "whatever", value: 1 },
  ],
};

test("ids normalise across dots, dashes and case", () => {
  assert.equal(normalize("GPT-6.2 Sol"), "gpt62sol");
  assert.equal(normalize("gpt-6-2-sol"), "gpt62sol");
});

test("a catalog route matches the dataset model, and go/ routes match the same model", () => {
  const matched = matchRoutes(
    [{ id: "gpt-6.2-sol", route: "cliproxyapi/gpt-6.2-sol" }, { id: "go/gpt-6.2-sol", route: "cliproxyapi/go/gpt-6.2-sol" }],
    indexDataset({ models: [{ id: "openai/gpt-6.2-sol", slug: "gpt-6-2-sol", name: "GPT-6.2 Sol" }] }),
  );
  assert.equal(matched.length, 1);
  assert.deepEqual(matched[0].routes, ["cliproxyapi/gpt-6.2-sol", "cliproxyapi/go/gpt-6.2-sol"]);
});

test("only quality metrics from known upstreams survive, keyed by dataset id", () => {
  const scores = selectScores(dataset, ["openai/gpt-6-astra"]);
  const rows = scores.get("openai/gpt-6-astra");
  assert.deepEqual(rows.map((row) => row.metric), ["arena_hard_prompts_elo"]);
});
