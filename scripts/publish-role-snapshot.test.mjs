#!/usr/bin/env node
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildRoleSnapshot, publishRoleSnapshot } from "./publish-role-snapshot.mjs";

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
const onlyRole = (snap) => snap.roles[0];

test("PASS verdict emits eligible:true with provenance and supported effort", () => {
  const snap = buildRoleSnapshot(base());
  assert.equal(snap.schemaVersion, 1);
  assert.equal(snap.generatedAt, GENERATED_AT);
  const entry = onlyRole(snap);
  assert.equal(entry.role, "developer");
  assert.equal(entry.provider, "anthropic");
  assert.equal(entry.model, "claude-x");
  assert.equal(entry.eligible, true);
  assert.equal(entry.entitlement, "PASS");
  assert.equal(entry.effort, "high");
  assert.match(entry.provenance.evidence, /quota remaining=50/);
  assert.equal(entry.provenance.generatedAt, GENERATED_AT);
  assert.equal(entry.provenance.expiresAt, inMs(30 * 60_000));
  assert.equal(entry.provenance.billingPool, "pool-a");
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
  assert.match(entry.provenance.evidence, /quota-exhausted/);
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
  const entry = onlyRole(snap);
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
    assert.equal(snapshot.roles[0].eligible, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("stale acquired snapshot in publish yields UNKNOWN, never PASS", async () => {
  const snap = buildRoleSnapshot(base({
    quotaEvidenceByDomain: { anthropic: { remaining: 50, stale: true, expiresAt: inMs(600_000) } },
    quotaFreshThisOperation: false,
  }));
  assert.equal(snap.roles[0].entitlement, "UNKNOWN");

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
    assert.equal(snapshot.roles[0].eligible, false);
    assert.equal(snapshot.roles[0].entitlement, "UNKNOWN");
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
