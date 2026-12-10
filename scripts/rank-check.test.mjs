#!/usr/bin/env node
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { CONFIDENCE, countSentRows, deliveryConfidence, deliveryWhy, sentRowsFor } from "./lib/delivery.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const observations = { models: { "gpt-5.6-luna": { high: 1634, low: 2 } } };
const sent = sentRowsFor("cliproxyapi/gpt-5.6-luna", observations);
const verified = [{ id: "bench", state: "verified" }];

test("sentRowsFor attributes a gateway log row to a cliproxyapi route only", () => {
  assert.deepEqual(sentRowsFor("opencode-go/gpt-5.6-luna", observations), []);
  assert.deepEqual(sentRowsFor("cliproxyapi/unknown-model", observations), []);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].state, "sent");
  assert.deepEqual(sent[0].levels, ["high", "low"]);
  assert.equal(sent[0].counts.high, 1634);
});

test("a sent row satisfies the floor only when the route declares the level", () => {
  assert.deepEqual(deliveryConfidence({ needsReasoning: true, delivery: sent, levels: ["high"], effort: "high" }), { confidence: CONFIDENCE.DECLARED, satisfiesFloor: true });
  assert.deepEqual(deliveryConfidence({ needsReasoning: true, delivery: sent, levels: ["low"], effort: "high" }), { confidence: CONFIDENCE.SENT, satisfiesFloor: false });
  assert.equal(deliveryConfidence({ needsReasoning: true, delivery: verified }).confidence, CONFIDENCE.VERIFIED);
  assert.equal(deliveryConfidence({ needsReasoning: false, delivery: sent }).satisfiesFloor, true);
  assert.equal(deliveryConfidence({ needsReasoning: true, delivery: [] }).confidence, CONFIDENCE.NONE);
});

test("a sent row changes the why-not code, a verified row clears it", () => {
  assert.equal(deliveryWhy({ needsReasoning: true, delivery: sent }).code, "delivery_sent_unverified");
  assert.equal(deliveryWhy({ needsReasoning: true, delivery: [] }).code, "needs_reasoning_unverified");
  assert.equal(deliveryWhy({ needsReasoning: true, delivery: verified }), null);
  assert.equal(deliveryWhy({ needsReasoning: false, delivery: sent }), null);
});

test("the summary counts sent rows separately from verified ones", (t) => {
  // The sent rows only reach the summary when the live Pi inventory resolves the
  // routes, so this half is skipped where no Pi is installed (a CI checkout).
  try {
    execFileSync("pi", ["--version"], { stdio: "ignore" });
  } catch {
    t.skip("no live Pi inventory in this environment");
    return;
  }
  const output = execFileSync(process.execPath, [join(ROOT, "scripts/rank-check.mjs")], { encoding: "utf8" });
  const summary = output.split("\n").find((line) => line.startsWith("summary"));
  assert.match(summary, /sent=(\d+)/);
  const sentTotal = Number(/sent=(\d+)/.exec(summary)[1]);
  assert.ok(sentTotal > 0, "the gateway log rows are counted");
  assert.equal(countSentRows(sent), 1);
  assert.match(output, /delivery +\d+ sent, 0 verified/);
});
