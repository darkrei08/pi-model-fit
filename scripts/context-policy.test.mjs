#!/usr/bin/env node
import assert from "node:assert/strict";
import test from "node:test";
import { compareWithSettings, deriveContextPolicy, deriveForModel, newestCatalog, parseCount, renderCompaction } from "./context-policy.mjs";

const policy = {
  hardCeilingTokens: 300000,
  targetTriggerTokens: 276000,
  preferredOperationalTokens: 256000,
  delegationThresholdTokens: 150000,
  reserveFloorTokens: 16384,
};

test("tolerates a root without the gateway catalog", () => {
  assert.deepEqual(newestCatalog("missing-gateway-root"), []);
});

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
    native: 1000000, maxOut: 128000, maxOutSource: null, ceiling: 276000, trigger: 276000, reserve: 724000, preferred: true, delegable: true, valid: true,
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

test("rejects a generation budget that is not below the native window", () => {
  for (const maxOut of [4194304, 4200000]) {
    const row = deriveForModel({ native: 4194304, maxOut, policy });
    assert.equal(row.valid, false);
    assert.equal(row.issues[0].code, "maxOut-not-below-native");
    assert.equal(row.issues[0].resolution, "unresolved");
    assert.equal(row.reserve, undefined);
    assert.equal(row.trigger, undefined);
  }
});

test("uses the runtime registry budget when the catalog claim is the whole window", () => {
  const row = deriveForModel({
    native: 4194304, maxOut: 4194304, maxOutSource: "gateway-catalog",
    fallbackMaxOut: 16400, fallbackMaxOutSource: "pi --list-models", policy,
  });
  assert.equal(row.valid, true);
  assert.equal(row.maxOut, 16400);
  assert.equal(row.maxOutSource, "pi --list-models");
  assert.equal(row.reserve, 3918304);
  assert.equal(row.trigger, 276000);
  assert.equal(row.issues[0].resolution, "fallback");
});

test("rejects a fallback that is also not below the native window", () => {
  const row = deriveForModel({ native: 4194304, maxOut: 4194304, fallbackMaxOut: 4194304, policy });
  assert.equal(row.valid, false);
  assert.equal(row.issues[0].resolution, "unresolved");
});

test("treats a missing, negative or non-numeric maxOut as unknown instead of zero or NaN", () => {
  const missing = deriveForModel({ native: 1000000, policy });
  assert.equal(missing.valid, true);
  assert.equal(missing.reserve, 724000);
  const negative = deriveForModel({ native: 1000000, maxOut: -1, policy });
  assert.equal(negative.valid, true);
  assert.equal(negative.maxOut, null);
  assert.equal(negative.issues[0].code, "maxOut-invalid");
  const nan = deriveForModel({ native: 1000000, maxOut: Number.NaN, policy });
  assert.equal(Number.isNaN(nan.reserve), false);
  assert.equal(nan.reserve, 724000);
});

test("never returns a zero or negative trigger", () => {
  const row = deriveForModel({ native: 1000, maxOut: 100, policy });
  assert.equal(row.valid, false);
  assert.equal(row.issues[0].code, "trigger-not-positive");
});

test("unresolved rows never match the settings and are never written", () => {
  const rows = deriveContextPolicy({ policy, models: [{ route: "x/bad", context: 4194304, maxOut: 4194304 }] });
  const settings = { compaction: { modelOverrides: { "x/bad": { reserveTokens: 1000 } } } };
  const checked = compareWithSettings(rows, settings);
  assert.equal(checked[0].state, "unresolved");
  assert.equal(checked[0].expected, null);
  assert.deepEqual(renderCompaction(rows, settings).modelOverrides["x/bad"], { reserveTokens: 1000 });
});

test("flags an active override at or above the native window as invalid and removes it", () => {
  const rows = deriveContextPolicy({ policy, models: [{ route: "x/bad", context: 4194304, maxOut: 4194304 }] });
  const settings = { compaction: { reserveTokens: 16384, keepRecentTokens: 20000, modelOverrides: { "x/keep": { reserveTokens: 1 }, "x/bad": { reserveTokens: 4194304, note: "gone" } } } };
  const checked = compareWithSettings(rows, settings);
  assert.equal(checked[0].state, "invalid");
  const rendered = renderCompaction(rows, settings);
  assert.equal(rendered.modelOverrides["x/bad"], undefined);
  assert.equal(rendered.reserveTokens, 16384);
  assert.equal(rendered.keepRecentTokens, 20000);
  assert.deepEqual(rendered.modelOverrides["x/keep"], { reserveTokens: 1 });
});

test("flags an installed reserve at or above the native window even when the derived policy is valid", () => {
  const rows = deriveContextPolicy({ policy, models: [{ route: "x/big", context: 4194304, maxOut: 16400 }] });
  assert.equal(rows[0].valid, true);
  for (const reserve of [4194304, 5000000]) {
    const [checked] = compareWithSettings(rows, { compaction: { modelOverrides: { "x/big": { reserveTokens: reserve } } } });
    assert.equal(checked.state, "invalid", `reserve ${reserve}`);
    assert.equal(checked.reason, "reserve-not-below-native");
  }
});

test("flags an unsafe global fallback reserve for a route without an override", () => {
  const rows = deriveContextPolicy({ policy, models: [{ route: "x/small", context: 272000, maxOut: 16384 }] });
  const [checked] = compareWithSettings(rows, { compaction: { reserveTokens: 272000 } });
  assert.equal(checked.current, 272000);
  assert.equal(checked.state, "invalid");
});

test("flags negative, zero, non-finite and non-numeric installed reserves", () => {
  const rows = deriveContextPolicy({ policy, models: [{ route: "x/ok", context: 1000000, maxOut: 128000 }] });
  const cases = [[-1, "reserve-not-positive"], [0, "reserve-not-positive"], [Number.NaN, "reserve-not-finite"], [Infinity, "reserve-not-finite"], ["1000", "reserve-not-finite"]];
  for (const [reserve, reason] of cases) {
    const [checked] = compareWithSettings(rows, { compaction: { modelOverrides: { "x/ok": { reserveTokens: reserve } } } });
    assert.equal(checked.state, "invalid", `reserve ${String(reserve)}`);
    assert.equal(checked.reason, reason);
  }
});

test("an unsafe reserve on an unresolved route is invalid, not merely unresolved", () => {
  const rows = deriveContextPolicy({ policy, models: [{ route: "x/bad", context: 4194304, maxOut: 4194304 }] });
  const [checked] = compareWithSettings(rows, { compaction: { reserveTokens: 16384, modelOverrides: { "x/bad": { reserveTokens: 4194304 } } } });
  assert.equal(checked.state, "invalid");
  const [safe] = compareWithSettings(rows, { compaction: { reserveTokens: 16384 } });
  assert.equal(safe.state, "unresolved");
});

test("does not judge a reserve when the native window is missing or invalid", () => {
  const rows = [
    { route: "x/missing", native: null, applicable: true, valid: false, issues: [{ code: "invalid-metadata" }] },
    { route: "x/nan", native: Number.NaN, applicable: true, valid: false, issues: [{ code: "invalid-metadata" }] },
  ];
  const checked = compareWithSettings(rows, { compaction: { reserveTokens: 16384 } });
  assert.deepEqual(checked.map((row) => row.state), ["unresolved", "unresolved"]);
});

test("gives a non-generative route no compaction policy", () => {
  const rows = deriveContextPolicy({ policy, models: [{ route: "cliproxyapi/gemini-embedding-2", context: 8192, nonGenerative: true }] });
  assert.equal(rows[0].applicable, false);
  assert.equal(rows[0].valid, false);
  const settings = { compaction: { reserveTokens: 16384, modelOverrides: { "cliproxyapi/gemini-embedding-2": { reserveTokens: 16384 } } } };
  assert.equal(compareWithSettings(rows, settings)[0].state, "not-applicable");
  assert.deepEqual(renderCompaction(rows, settings).modelOverrides["cliproxyapi/gemini-embedding-2"], { reserveTokens: 16384 });
});

test("apply is idempotent and leaves no active invalid override", () => {
  const rows = deriveContextPolicy({
    policy,
    models: [{ route: "x/ok", context: 1000000, maxOut: 128000 }, { route: "x/bad", context: 4194304, maxOut: 4194304 }],
  });
  const current = { compaction: { reserveTokens: 16384, modelOverrides: { "x/ok": { reserveTokens: 1 }, "x/bad": { reserveTokens: 4194304 } } } };
  const once = renderCompaction(rows, current);
  const twice = renderCompaction(rows, { compaction: once });
  assert.deepEqual(twice, once);
  const checked = compareWithSettings(rows, { compaction: once });
  assert.deepEqual(checked.map((row) => row.state), ["match", "unresolved"]);
  assert.ok(checked.every((row) => row.state !== "invalid"));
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
