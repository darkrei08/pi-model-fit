#!/usr/bin/env node
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import test from "node:test";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { comparePrices, findRoleSource, renderPrices } from "./prices.mjs";

const price = { input: 1, output: 2 };

const row = { model: "opencode-go/deepseek-v4.1-flash", local: "$0.15/$0.60", modelsDev: "$0.15/$0.60", litellm: "$0.15/$0.60", piDev: "$0.15/$0.60", verdict: "DIFF" };

test("findRoleSource supports the legacy workflow installation", () => {
  const root = mkdtempSync(join(tmpdir(), "model-fit-prices-source-"));
  try {
    mkdirSync(join(root, "pi-extensible-workflows", "roles"), { recursive: true });
    assert.equal(findRoleSource(root), "pi-extensible-workflows");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("renderPrices fits the width and never hides a blocked verdict silently", () => {
  const wide = renderPrices([row], 200);
  assert.match(wide.split("\n")[0], /Verdict/);
  const narrow = renderPrices([row], 40);
  for (const line of narrow.split("\n")) assert.ok(line.length <= 40, line);
  assert.doesNotMatch(narrow, /\| Verdict/);
  assert.match(narrow.replace(/\s+/g, " "), /Verdict column dropped by width; run with --json/);
});

test("price comparison requires three present catalog prices for a match", () => {
  const matches = Object.fromEntries(["modelsDev", "litellm", "piDev"].map((key) => [key, { inputPerMillion: 1, outputPerMillion: 2 }]));
  assert.equal(comparePrices(price, matches, { modelsDev: "ok", litellm: "ok", piDev: "ok" }), "match");
});

test("a fetched price difference is DIFF", () => {
  const matches = { modelsDev: { inputPerMillion: 1, outputPerMillion: 2 }, litellm: { inputPerMillion: 1, outputPerMillion: 3 }, piDev: { inputPerMillion: 1, outputPerMillion: 2 } };
  assert.equal(comparePrices(price, matches, { modelsDev: "ok", litellm: "ok", piDev: "ok" }), "DIFF");
});

test("an unavailable catalog is UNKNOWN rather than a drift-free result", () => {
  const matches = { modelsDev: { inputPerMillion: 1, outputPerMillion: 2 }, litellm: null, piDev: { inputPerMillion: 1, outputPerMillion: 2 } };
  assert.equal(comparePrices(price, matches, { modelsDev: "ok", litellm: "unavailable", piDev: "ok" }), "UNKNOWN");
});

test("models absent from all successfully loaded catalogs are local-only", () => {
  assert.equal(comparePrices(price, { modelsDev: null, litellm: null, piDev: null }, { modelsDev: "ok", litellm: "ok", piDev: "ok" }), "local-only");
});

test("a catalog quoting the peak price is reported, not called drift", async () => {
  const { comparePrices } = await import("./prices.mjs");
  const local = { input: 0.15, output: 0.6 };
  const peak = { input: 0.3, output: 1.2 };
  const catalog = { inputPerMillion: 0.3, outputPerMillion: 1.2 };
  const statuses = { modelsDev: "ok", litellm: "ok", piDev: "ok" };
  assert.equal(comparePrices(local, { modelsDev: catalog }, statuses, peak), "match (catalog lists peak)");
  assert.equal(comparePrices(local, { modelsDev: catalog }, statuses), "DIFF");
  assert.equal(comparePrices(local, { modelsDev: { inputPerMillion: 0.15, outputPerMillion: 0.6 } }, statuses, peak), "local-only");
});
