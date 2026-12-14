#!/usr/bin/env node
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildRoleSnapshot, main, publishRoleSnapshot } from "./publish-role-snapshot.mjs";

const GENERATED_AT = "2026-12-10T00:00:00.000Z";
const NOW = Date.parse(GENERATED_AT);
const FRESH_LISTING = { reusableForRouting: true, state: "fresh" };
const inMs = (ms) => new Date(NOW + ms).toISOString();

const row = (over = {}) => ({
  role: "developer",
  route: "anthropic/claude-x",
  effort: "high",
  supportedEfforts: ["low", "high"],
  domain: "anthropic",
  plan: "UNKNOWN",
  price: "$0.15/$0.60",
  floor: "n/a",
  flags: "",
  health: "ok",
  ...over,
});

const base = (over = {}) => ({
  pins: {},
  rows: [row()],
  roles: ["developer"],
  provenance: FRESH_LISTING,
  quotaEvidenceByDomain: {
    anthropic: { remaining: 50, acquiredInThisOperation: true, billingPool: "pool-a", expiresAt: inMs(30 * 60_000) },
  },
  generatedAt: GENERATED_AT,
  now: NOW,
  ...over,
});
const onlyRole = (snap) => snap.roles.developer;

test("PASS verdict emits eligible:true with provenance and supported effort", () => {
  const snap = buildRoleSnapshot(base());
  assert.equal(snap.schemaVersion, 1);
  assert.equal(snap.generatedAt, GENERATED_AT);
  // Consumer contract (#322 fix): roles is an OBJECT MAP keyed by role
  // name, never an array; entry fields only, in contract order.
  assert.equal(Array.isArray(snap.roles), false);
  assert.equal(typeof snap.roles, "object");
  assert.deepEqual(Object.keys(snap.roles), ["developer"]);
  const entry = onlyRole(snap);
  assert.deepEqual(Object.keys(entry), ["provider", "model", "eligible", "effort", "entitlement"]);
  assert.equal(entry.provider, "anthropic");
  assert.equal(entry.model, "claude-x");
  assert.equal(entry.eligible, true);
  assert.equal(entry.entitlement, "PASS");
  assert.equal(entry.effort, "high");
});

test("FAIL quota verdict emits a typed blocked entry, never the candidate", () => {
  const snap = buildRoleSnapshot(base({
    quotaEvidenceByDomain: { anthropic: { remaining: 0, exhausted: true, acquiredInThisOperation: true, expiresAt: inMs(600_000) } },
  }));
  const entry = onlyRole(snap);
  assert.equal(entry.provider, null);
  assert.equal(entry.model, null);
  assert.equal(entry.eligible, false);
  assert.equal(entry.entitlement, "FAIL");
  assert.match(entry.reason, /^quota-policy: fail/);
});

test("UNKNOWN (stale) quota verdict never passes", () => {
  const snap = buildRoleSnapshot(base({
    quotaEvidenceByDomain: { anthropic: { remaining: 50, stale: true, expiresAt: inMs(600_000) } },
    quotaFreshThisOperation: false,
  }));
  const entry = onlyRole(snap);
  assert.equal(entry.eligible, false);
  assert.equal(entry.provider, null);
  assert.equal(entry.entitlement, "UNKNOWN");
  assert.match(entry.reason, /^quota-policy: unknown/);
});

test("a pin with a failed gate never authorizes, even when another candidate passes", () => {
  const pinned = row({ route: "openai-codex/gpt-pinned", domain: "openai-codex", provider: "openai-codex" });
  const snap = buildRoleSnapshot(base({
    rows: [pinned, row()],
    pins: { developer: "openai-codex/gpt-pinned" },
    quotaEvidenceByDomain: {
      "openai-codex": { remaining: 0, exhausted: true, acquiredInThisOperation: true, expiresAt: inMs(600_000) },
      anthropic: { remaining: 50, acquiredInThisOperation: true, expiresAt: inMs(600_000) },
    },
  }));
  const entry = onlyRole(snap);
  assert.equal(entry.eligible, false);
  assert.equal(entry.provider, null);
  assert.equal(entry.model, null);
  assert.equal(entry.entitlement, "FAIL");
  assert.match(entry.reason, /^quota-policy: fail/);
});

test("no candidate rows emit a typed negative entry", () => {
  const snap = buildRoleSnapshot(base({ rows: [], roles: ["ghost"] }));
  const entry = snap.roles.ghost;
  assert.deepEqual(
    { provider: entry.provider, model: entry.model, eligible: entry.eligible, entitlement: entry.entitlement },
    { provider: null, model: null, eligible: false, entitlement: "UNKNOWN" },
  );
  assert.match(entry.reason, /no-candidate/);
});

test("ttlMs is the minimum effective evidence expiry minus generatedAt", () => {
  const snap = buildRoleSnapshot(base({
    quotaEvidenceByDomain: {
      anthropic: { remaining: 50, acquiredInThisOperation: true, expiresAt: inMs(4 * 60_000) },
      "openai-codex": { remaining: 10, acquiredInThisOperation: true, expiresAt: inMs(2 * 60_000) },
    },
  }));
  assert.equal(snap.ttlMs, 2 * 60_000);
});

test("future generatedAt is rejected", () => {
  assert.throws(
    () => buildRoleSnapshot(base({ generatedAt: inMs(1_000) })),
    /future generatedAt/,
  );
});

test("invalid evidence expiry fails the publish", () => {
  assert.throws(
    () => buildRoleSnapshot(base({
      quotaEvidenceByDomain: { anthropic: { remaining: 50, acquiredInThisOperation: true, expiresAt: "not-a-date" } },
    })),
    /invalid evidence expiry/,
  );
});

test("roles map preserves role discovery (insertion) order", () => {
  const snap = buildRoleSnapshot(base({
    rows: [row({ role: "reviewer", route: "anthropic/claude-r" }), row()],
    roles: ["reviewer", "developer"],
  }));
  assert.deepEqual(Object.keys(snap.roles), ["reviewer", "developer"]);
  assert.equal(snap.roles.reviewer.eligible, true);
  assert.equal(snap.roles.developer.eligible, true);
});

test("gate 8: no row health marker and no ctx health evidence stays blocked (fail-closed)", () => {
  const snap = buildRoleSnapshot(base({ rows: [row({ health: undefined })] }));
  const entry = onlyRole(snap);
  assert.equal(entry.eligible, false);
  assert.equal(entry.provider, null);
  assert.equal(entry.model, null);
  assert.match(entry.reason, /^runtime-health: unknown/);
});

test("gate 8: existing health authority (per-route alive ctx evidence) is wired through", () => {
  const snap = buildRoleSnapshot(base({
    rows: [row({ health: undefined })],
    runtimeHealthByRoute: { "anthropic/claude-x": "alive" },
  }));
  assert.equal(onlyRole(snap).eligible, true);
  const dead = buildRoleSnapshot(base({
    rows: [row({ health: undefined })],
    runtimeHealthByRoute: { "anthropic/claude-x": "dead" },
  }));
  assert.equal(onlyRole(dead).eligible, false);
  assert.match(onlyRole(dead).reason, /^runtime-health: fail/);
});

test("gate 8: publish derives ctx health from the injected health-probe snapshot seam", async () => {
  const dir = mkdtempSync(join(tmpdir(), "role-snapshot-"));
  try {
    const { snapshot } = await publishRoleSnapshot({
      agentDir: dir,
      pins: {},
      rows: [row({ health: undefined })],
      roles: ["developer"],
      provenance: FRESH_LISTING,
      quotaEvidenceByDomain: { anthropic: { remaining: 50, acquiredInThisOperation: true, expiresAt: inMs(600_000) } },
      healthProbeSnapshot: { routes: [{ route: "anthropic/claude-x", state: "healthy" }], families: {} },
      generatedAt: GENERATED_AT,
      now: NOW,
    });
    assert.equal(snapshot.roles.developer.eligible, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("unsupported effort is omitted, not invented", () => {
  const snap = buildRoleSnapshot(base({ rows: [row({ supportedEfforts: ["low"] })] }));
  const entry = onlyRole(snap);
  assert.equal(entry.eligible, true);
  assert.equal("effort" in entry, false);
});

test("publish writes <agentDir>/pi-model-fit/snapshot.json under lock via injected evidence", async () => {
  const dir = mkdtempSync(join(tmpdir(), "role-snapshot-"));
  try {
    const { snapshot, path } = await publishRoleSnapshot({
      agentDir: dir,
      pins: {},
      rows: [row()],
      roles: ["developer"],
      provenance: FRESH_LISTING,
      quotaEvidenceByDomain: { anthropic: { remaining: 50, acquiredInThisOperation: true, expiresAt: inMs(600_000) } },
      generatedAt: GENERATED_AT,
      now: NOW,
    });
    assert.equal(path, join(dir, "pi-model-fit", "snapshot.json"));
    assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), snapshot);
    assert.equal(snapshot.roles.developer.eligible, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("stale acquired snapshot in publish yields UNKNOWN, never PASS", async () => {
  const snap = buildRoleSnapshot(base({
    quotaEvidenceByDomain: { anthropic: { remaining: 50, stale: true, expiresAt: inMs(600_000) } },
    quotaFreshThisOperation: false,
  }));
  assert.equal(snap.roles.developer.entitlement, "UNKNOWN");

  const dir = mkdtempSync(join(tmpdir(), "role-snapshot-"));
  try {
    const { snapshot } = await publishRoleSnapshot({
      agentDir: dir,
      pins: {},
      rows: [row()],
      roles: ["developer"],
      provenance: FRESH_LISTING,
      generatedAt: GENERATED_AT,
      now: NOW,
      getQuotaEvidenceSnapshot: async () => ({
        evidence: { anthropic: { remaining: 50, acquiredInThisOperation: false, stale: true, expiresAt: inMs(600_000) } },
        byBillingPool: {},
        stale: true,
      }),
    });
    assert.equal(snapshot.roles.developer.eligible, false);
    assert.equal(snapshot.roles.developer.entitlement, "UNKNOWN");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("stale refresh-failure evidence (acquiredAt and window resets in the past) publishes UNKNOWN with the TTL cap", async () => {
  // Shape from quota-remaining refresh failure: markEntriesStale keeps the
  // old acquiredAt, stamps stale:true/staleAt, forces entry freshness flags
  // false, and returns fromCache + refreshError (lib/quota-remaining.mjs).
  const staleAcquiredAt = new Date(NOW - 10 * 60_000).toISOString();
  const staleSnapshot = {
    evidence: {
      anthropic: {
        remaining: 50,
        windows: [{ key: "5h", unit: "percent", limit: 100, remainingPercent: 50, resetAt: new Date(NOW - 60_000).toISOString(), exhausted: false }],
        stale: true, acquiredInThisOperation: false, reusableForRouting: false, fresh: false,
      },
    },
    byCredential: {}, byBillingPool: {}, sources: {},
    acquiredAt: staleAcquiredAt,
    stale: true, staleAt: GENERATED_AT, fromCache: true, refreshError: "quota snapshot deadline exceeded",
  };
  const dir = mkdtempSync(join(tmpdir(), "role-snapshot-"));
  try {
    const { snapshot, path } = await publishRoleSnapshot({
      agentDir: dir, pins: {}, rows: [row()], roles: ["developer"], provenance: FRESH_LISTING,
      generatedAt: GENERATED_AT, now: NOW,
      getQuotaEvidenceSnapshot: async () => staleSnapshot,
    });
    assert.equal(existsSync(path), true);
    assert.equal(snapshot.ttlMs, 5 * 60_000);
    const entry = snapshot.roles.developer;
    assert.equal(entry.eligible, false);
    assert.equal(entry.provider, null);
    assert.equal(entry.model, null);
    assert.equal(entry.entitlement, "UNKNOWN");
    assert.match(entry.reason, /^quota-policy: unknown/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("pin naming an absent route blocks instead of substituting another candidate", () => {
  const snap = buildRoleSnapshot(base({ pins: { developer: "anthropic/claude-absent" } }));
  const entry = onlyRole(snap);
  assert.equal(entry.eligible, false);
  assert.equal(entry.provider, null);
  assert.equal(entry.model, null);
  assert.equal(entry.entitlement, "UNKNOWN");
  assert.match(entry.reason, /pin.*(absent|not found)/i);
  assert.match(entry.reason, /claude-absent/);
});

test("empty --out= / --agent-dir= / --pi-dir= values are usage errors (exit 2) without publishing", async () => {
  // Isolate with a tmp agentDir (and valid deps, so a regressed guard
  // would publish under tmp, not ~/.pi/agent) and assert no publish.
  const dir = mkdtempSync(join(tmpdir(), "role-snapshot-"));
  try {
    const deps = { ...base(), agentDir: dir };
    for (const arg of ["--out=", "--agent-dir=", "--pi-dir="]) {
      assert.equal(await main([arg], deps), 2, arg);
      assert.equal(existsSync(join(dir, "pi-model-fit", "snapshot.json")), false, arg);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("future generatedAt fails publish without emitting a file", async () => {
  const dir = mkdtempSync(join(tmpdir(), "role-snapshot-"));
  try {
    await assert.rejects(
      publishRoleSnapshot({ ...base(), agentDir: dir, generatedAt: inMs(60_000) }),
      /future generatedAt/,
    );
    assert.equal(existsSync(join(dir, "pi-model-fit", "snapshot.json")), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
