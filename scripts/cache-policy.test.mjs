#!/usr/bin/env node
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { DEFAULT_TTL_MS } from "./preflight.mjs";
import {
  CACHE_CLASSES,
  INVALIDATION_REASONS,
  LIVE_AVAILABILITY_TTL_MS,
  assessFreshness,
  classifyCacheClass,
  ttlForClass,
} from "./lib/cache-policy.mjs";
import { getInventorySnapshot, resetInventorySnapshots } from "./lib/inventory-snapshot.mjs";

const T0 = Date.parse("2026-12-10T00:00:00.000Z");
const iso = (ms) => new Date(ms).toISOString();

test("classifyCacheClass maps every audited datum kind and rejects unknown kinds", () => {
  const table = {
    "live-availability": "live-availability",
    preflight: "live-availability",
    catalog: "live-availability",
    entitlement: "subscription-entitlement",
    plan: "subscription-entitlement",
    "subscription-entitlement": "subscription-entitlement",
    quota: "quota",
    allowance: "quota",
    research: "research-metadata",
    "research-metadata": "research-metadata",
    sources: "research-metadata",
    "session-prefix": "research-metadata",
    benchmark: "static-benchmark",
    "static-benchmark": "static-benchmark",
    "configuration-state": "configuration-state",
    config: "configuration-state",
    settings: "configuration-state",
    "something-else": "unknown",
    "": "unknown",
  };
  for (const [kind, expected] of Object.entries(table)) assert.equal(classifyCacheClass(kind), expected, kind);
  assert.deepEqual(CACHE_CLASSES, [
    "live-availability", "subscription-entitlement", "quota",
    "research-metadata", "static-benchmark", "configuration-state", "unknown",
  ]);
  assert.deepEqual(INVALIDATION_REASONS, ["expired", "invalidated-by-refresh", "missing", "corrupt/unreadable"]);
});

test("live availability reuses the preflight TTL constant and the snapshot expiry boundary", () => {
  assert.equal(LIVE_AVAILABILITY_TTL_MS, DEFAULT_TTL_MS);
  assert.equal(ttlForClass("live-availability"), DEFAULT_TTL_MS);
  assert.equal(ttlForClass("research-metadata"), null);

  const fresh = assessFreshness({ generatedAt: iso(T0), now: T0 + 60_000, class: "live-availability" });
  assert.deepEqual(
    { state: fresh.state, ageMs: fresh.ageMs, expiresAt: fresh.expiresAt, reusableForRouting: fresh.reusableForRouting, invalidationReason: fresh.invalidationReason },
    { state: "fresh", ageMs: 60_000, expiresAt: iso(T0 + DEFAULT_TTL_MS), reusableForRouting: true, invalidationReason: null },
  );

  const atBoundary = assessFreshness({ generatedAt: iso(T0), now: T0 + DEFAULT_TTL_MS, class: "live-availability" });
  assert.equal(atBoundary.state, "stale"); // expiresAt > now, as in preflight cacheIsFresh
  assert.equal(atBoundary.invalidationReason, "expired");
  assert.equal(atBoundary.reusableForRouting, false);

  // An explicit snapshot expiresAt wins over the class TTL (env overrides).
  const explicit = assessFreshness({ generatedAt: iso(T0), expiresAt: iso(T0 + 1_000), now: T0 + 2_000, class: "live-availability" });
  assert.equal(explicit.state, "stale");
  assert.equal(explicit.expiresAt, iso(T0 + 1_000));
});

test("quota and entitlement evidence is never reusable when stale or of unknown age", () => {
  for (const cls of ["quota", "subscription-entitlement"]) {
    const stale = assessFreshness({ generatedAt: iso(T0), now: T0 + 1, class: cls });
    assert.equal(stale.state, "stale", cls);
    assert.equal(stale.reusableForRouting, false, cls);

    const unknownAge = assessFreshness({ generatedAt: null, now: T0, class: cls });
    assert.equal(unknownAge.state, "unknown", cls);
    assert.equal(unknownAge.ageMs, null, cls);
    assert.equal(unknownAge.reusableForRouting, false, cls);

    const sameOperation = assessFreshness({ generatedAt: iso(T0), now: T0 + 5_000, class: cls, acquiredInThisOperation: true });
    assert.equal(sameOperation.state, "fresh", cls);
    assert.equal(sameOperation.reusableForRouting, true, cls);

    // A live probe that records no timestamp counts only via the flag above.
    const untimestampedSameOp = assessFreshness({ generatedAt: null, now: T0, class: cls, sameOperation: true });
    assert.equal(untimestampedSameOp.reusableForRouting, true, cls);

    const ageZero = assessFreshness({ generatedAt: iso(T0), now: T0, class: cls });
    assert.equal(ageZero.reusableForRouting, true, cls);
  }
});

test("research, static and configuration classes may be older but never drive routing", () => {
  for (const cls of ["research-metadata", "static-benchmark", "configuration-state"]) {
    const old = assessFreshness({ generatedAt: iso(T0), now: T0 + 30 * DEFAULT_TTL_MS, class: cls });
    assert.equal(old.state, "fresh", cls);
    assert.equal(old.expiresAt, null, cls);
    assert.equal(old.reusableForRouting, false, cls);
  }
  const expiredResearch = assessFreshness({ generatedAt: iso(T0), now: T0 + 10, ttlMs: 5, class: "research-metadata" });
  assert.equal(expiredResearch.state, "stale");
  assert.equal(expiredResearch.invalidationReason, "expired");
});

test("missing, corrupt, invalidated, future and unknown-class data fail closed", () => {
  assert.deepEqual(
    assessFreshness({ missing: true, now: T0, class: "quota" }),
    { class: "quota", ageMs: null, expiresAt: null, reusableForRouting: false, state: "missing", reason: "missing", invalidationReason: "missing" },
  );
  const corrupt = assessFreshness({ generatedAt: iso(T0), now: T0, corrupt: true, class: "live-availability" });
  assert.equal(corrupt.state, "unknown");
  assert.equal(corrupt.invalidationReason, "corrupt/unreadable");
  assert.equal(corrupt.reusableForRouting, false);

  const invalidated = assessFreshness({ generatedAt: iso(T0), now: T0, invalidated: true, class: "live-availability" });
  assert.equal(invalidated.state, "stale");
  assert.equal(invalidated.invalidationReason, "invalidated-by-refresh");
  assert.equal(invalidated.reusableForRouting, false);

  const future = assessFreshness({ generatedAt: iso(T0 + 1_000), now: T0, class: "live-availability" });
  assert.equal(future.state, "unknown");
  assert.equal(future.ageMs, -1_000);
  assert.equal(future.reusableForRouting, false);

  const unknownClass = assessFreshness({ generatedAt: iso(T0), now: T0, class: "nope" });
  assert.equal(unknownClass.class, "unknown");
  assert.equal(unknownClass.state, "unknown");
  assert.equal(unknownClass.reusableForRouting, false);

  const unknownAge = assessFreshness({ generatedAt: "not-a-date", now: T0, class: "live-availability" });
  assert.equal(unknownAge.state, "unknown");
  assert.equal(unknownAge.reusableForRouting, false);
});

const CATALOG = "anthropic claude-sonnet-5-5 1M 128K yes yes";

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "pi-model-fit-cache-policy-"));
  const piDir = join(root, "agent");
  mkdirSync(join(piDir, "pi-ext-roles", "roles"), { recursive: true });
  writeFileSync(join(piDir, "auth.json"), JSON.stringify({ anthropic: { access: "secret" } }));
  writeFileSync(join(root, "ha.json"), JSON.stringify({ groups: {} }));
  return { piDir, cachePath: join(root, "preflight.json"), haConfigPath: join(root, "ha.json") };
}

test("inventory provenance gains cache age and freshness without touching either payload", async () => {
  const { piDir, cachePath, haConfigPath } = fixture();
  const first = await getInventorySnapshot({
    piDir, cachePath, haConfigPath, refresh: true, now: T0,
    hasCommand: () => false,
    execImpl: async () => ({ stdout: CATALOG, stderr: "" }),
  });
  assert.equal(first.provenance.cacheAgeMs, 0);
  assert.equal(first.provenance.freshnessState, "fresh");
  assert.equal(first.provenance.reusableForRouting, true);
  assert.equal(first.provenance.invalidationReason, null);
  assert.equal("cacheAgeMs" in first.preflight, false);
  assert.equal("cacheAgeMs" in first.inventory, false);

  const second = await getInventorySnapshot({
    piDir, cachePath, haConfigPath, refresh: false, now: T0 + 60_000,
    hasCommand: () => false,
    execImpl: async () => { throw new Error("cache should be used"); },
  });
  assert.equal(second.provenance.cacheHit, true);
  assert.equal(second.provenance.cacheAgeMs, 60_000);
  assert.equal(second.provenance.freshnessState, "fresh");
  resetInventorySnapshots();
});

test("single-flight: concurrent identical calls probe once; a rejection evicts and retry re-probes", async () => {
  const { piDir, cachePath, haConfigPath } = fixture();
  let probes = 0;
  let failBuild = true;
  const options = {
    piDir, cachePath, haConfigPath, refresh: true, now: T0,
    hasCommand: () => { if (failBuild) throw new Error("boom"); return false; },
    execImpl: async () => { probes += 1; return { stdout: CATALOG, stderr: "" }; },
  };
  const settled = await Promise.allSettled([getInventorySnapshot(options), getInventorySnapshot(options)]);
  assert.deepEqual(settled.map((s) => s.status), ["rejected", "rejected"]);
  assert.equal(probes, 1);

  failBuild = false;
  const retry = await getInventorySnapshot(options);
  assert.equal(probes, 2);
  assert.equal(retry.inventory.availableModels.length, 1);
  resetInventorySnapshots();
});
