#!/usr/bin/env node
import assert from "node:assert/strict";
import test from "node:test";
import { compareWithSettings, deriveContextPolicy, deriveForModel, parseCount, renderCompaction } from "./context-policy.mjs";

const policy = {
  hardCeilingTokens: 300000,
  targetTriggerTokens: 276000,
  preferredOperationalTokens: 256000,
  delegationThresholdTokens: 150000,
  reserveFloorTokens: 16384,
};

test("parses the inventory's decimal suffixes", () => {
  assert.equal(parseCount("1M"), 1000000);
  assert.equal(parseCount("1.0M"), 1000000);
  assert.equal(parseCount("262.1K"), 262100);
  assert.equal(parseCount("16.4K"), 16400);
  assert.equal(parseCount("8192"), 8192);
  assert.equal(parseCount(""), null);
});

test("keeps a fixed 276K trigger by growing the reserve with the native window", () => {
  assert.deepEqual(deriveForModel({ native: 1000000, maxOut: 128000, policy }), {
    native: 1000000, ceiling: 276000, trigger: 276000, reserve: 724000, preferred: true, delegable: true,
  });
  assert.equal(deriveForModel({ native: 1048576, maxOut: 128000, policy }).reserve, 772576);
  assert.equal(deriveForModel({ native: 500000, maxOut: 128000, policy }).reserve, 224000);
});

test("never inflates a smaller window and never drops below the output reserve", () => {
  const small = deriveForModel({ native: 272000, maxOut: 16384, policy });
  assert.equal(small.ceiling, 255616);
  assert.equal(small.reserve, 16384);
  assert.equal(small.trigger, 255616);
  const tiny = deriveForModel({ native: 128000, maxOut: 8000, policy });
  assert.equal(tiny.reserve, 16384);
  assert.equal(tiny.trigger, 111616);
  assert.equal(tiny.preferred, false);
  assert.equal(deriveForModel({ native: 0, policy }), null);
});

test("prompt plus reserved generation never exceeds the native window", () => {
  const cases = [
    [32000, 8000, 16384],
    [64000, 8000, 16384],
    [128000, 32000, 32000],
    [200000, 32000, 32000],
    [256000, 16384, 16384],
    [300000, 128000, 128000],
    [400000, 128000, 128000],
    [1000000, 128000, 724000],
    [4200000, 128000, 3924000],
  ];
  for (const [native, maxOut, reserve] of cases) {
    const row = deriveForModel({ native, maxOut, policy });
    assert.equal(row.reserve, reserve, `reserve for ${native}`);
    assert.ok(row.trigger + row.reserve <= native, `invariant for ${native}`);
    assert.ok(row.ceiling <= row.trigger, `ceiling never above the trigger for ${native}`);
    assert.ok(row.ceiling <= native, `never inflated for ${native}`);
  }
  assert.equal(deriveForModel({ native: 300000, maxOut: 128000, policy }).trigger, 172000);
  assert.equal(deriveForModel({ native: 128000, maxOut: 32000, policy }).trigger, 96000);
});

test("compares the derived reserve with the installed settings without writing", () => {
  const rows = deriveContextPolicy({
    policy,
    models: [{ route: "cliproxyapi/big", context: 1000000, maxOut: 128000 }, { route: "cliproxyapi/small", context: 272000, maxOut: 16384 }],
  });
  const checked = compareWithSettings(rows, {
    compaction: { reserveTokens: 16384, modelOverrides: { "cliproxyapi/big": { reserveTokens: 724000 }, "cliproxyapi/small": { reserveTokens: 999 } } },
  });
  assert.deepEqual(checked.map((row) => row.state), ["match", "drift"]);
  const fallback = compareWithSettings(rows, { compaction: { reserveTokens: 16384 } });
  assert.equal(fallback[0].current, 16384);
  assert.equal(fallback[0].state, "drift");
});

test("renders compaction overrides while preserving unrelated settings", () => {
  const rows = deriveContextPolicy({ policy, models: [{ route: "cliproxyapi/big", context: 1000000, maxOut: 128000 }] });
  const rendered = renderCompaction(rows, {
    theme: "dark",
    compaction: { enabled: true, keepRecentTokens: 20000, modelOverrides: { "cliproxyapi/gone": { reserveTokens: 1 }, "cliproxyapi/big": { reserveTokens: 999, note: "keep" } } },
  });
  assert.equal(rendered.enabled, true);
  assert.equal(rendered.keepRecentTokens, 20000);
  assert.deepEqual(rendered.modelOverrides["cliproxyapi/gone"], { reserveTokens: 1 });
  assert.deepEqual(rendered.modelOverrides["cliproxyapi/big"], { reserveTokens: 724000, note: "keep" });
});
