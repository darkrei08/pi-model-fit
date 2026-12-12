#!/usr/bin/env node
// #210 differential: the canonical quota verdict (scripts/lib/quota-verdict.mjs,
// selector gate 7) and fit-intents' quota-evidence adapter must never disagree
// on financial authorization for the same entry: fit pass ⇒ canonical pass,
// canonical fail ⇒ fit fail. Equal statuses are asserted for subscription
// billing; the api-billing no-entry pass is selector-only by design (fit rows
// carry no billing verdict input) and is pinned separately below.
import assert from "node:assert/strict";
import test from "node:test";
import { explainFit } from "./lib/fit-intents.mjs";
import { quotaVerdict } from "./lib/quota-verdict.mjs";

const FRESH = { reusableForRouting: true, state: "fresh", reason: "acquired-in-this-operation" };
const row = (over = {}) => ({
  role: "developer",
  route: "cliproxyapi/go/deepseek-v4.1-flash",
  effort: "high",
  domain: "opencode-go",
  plan: "Go",
  price: "—",
  tps: 182.1,
  ttft: "—",
  coding: 56.6,
  floor: "n/a",
  ...over,
});

function bothStatus({ entry, rowOver = {}, quotaByBillingPool, quotaReservations, billing = "subscription" }) {
  const domain = "opencode-go";
  const r = row(rowOver);
  const canonical = quotaVerdict({
    row: r,
    domain,
    billing,
    quotaEvidenceByDomain: entry === undefined ? {} : { [domain]: entry },
    quotaFreshThisOperation: false,
    quotaByBillingPool,
    quotaReservations,
  });
  const explained = explainFit({
    rows: [r],
    intent: "fast-routine",
    pins: {},
    provenance: FRESH,
    plans: {},
    quotaEvidenceByDomain: entry === undefined ? {} : { [domain]: entry },
    quotaByBillingPool,
    quotaReservations,
  });
  const fit = explained.candidates[0].gates.find((g) => g.gate === "quota-evidence");
  return { canonical: canonical.status, fit: fit.status, canonicalEvidence: canonical.evidence, fitEvidence: fit.evidence };
}

const FRESH_ENTRY = { remaining: 40, unit: "percent", windows: [{ key: "5h", remainingPercent: 60 }], acquiredInThisOperation: true };

test("#210 differential: fresh positive quota passes both, with and without granted reservations", () => {
  const plain = bothStatus({ entry: FRESH_ENTRY });
  assert.equal(plain.canonical, "pass");
  assert.equal(plain.fit, "pass");
  const reserved = bothStatus({ entry: FRESH_ENTRY, quotaReservations: { heldPct: 5, activeAgents: 1 } });
  assert.equal(reserved.canonical, "pass");
  assert.equal(reserved.fit, "pass");
  assert.match(reserved.fitEvidence, /reservation/);
});

test("#210 differential: reservation ceiling refused fails BOTH (fit must not authorize)", () => {
  const tight = { ...FRESH_ENTRY, windows: [{ key: "5h", remainingPercent: 25 }] };
  const r = bothStatus({ entry: tight, quotaReservations: { heldPct: 10, activeAgents: 1 } });
  assert.equal(r.canonical, "fail");
  assert.equal(r.fit, "fail");
  assert.match(r.fitEvidence, /quota-reservation-ceiling/);
});

test("#210 differential: unverified reservation policy is unknown in both", () => {
  const noPercent = { remaining: 40, acquiredInThisOperation: true };
  const r = bothStatus({ entry: noPercent, quotaReservations: { heldPct: 0, activeAgents: 1 } });
  assert.equal(r.canonical, "unknown");
  assert.equal(r.fit, "unknown");
});

test("#210 differential: exhausted, stale, opaque, missing all agree", () => {
  assert.equal(bothStatus({ entry: { remaining: 0, exhausted: true, acquiredInThisOperation: true } }).fit, "fail");
  assert.equal(bothStatus({ entry: { remaining: 0, exhausted: true, acquiredInThisOperation: true } }).canonical, "fail");
  assert.equal(bothStatus({ entry: { remaining: 40, reusableForRouting: false } }).fit, "unknown");
  assert.equal(bothStatus({ entry: { remaining: 40, reusableForRouting: false } }).canonical, "unknown");
  assert.equal(bothStatus({ entry: { kind: "opaque" } }).fit, "unknown");
  assert.equal(bothStatus({ entry: { kind: "opaque", entitlementVerified: true, acquiredInThisOperation: true } }).fit, "pass");
  assert.equal(bothStatus({ entry: { kind: "opaque", entitlementVerified: true, acquiredInThisOperation: true } }).canonical, "pass");
  assert.equal(bothStatus({ entry: undefined }).fit, "unknown");
  assert.equal(bothStatus({ entry: undefined }).canonical, "unknown");
});

test("#210 differential: billing-pool identity gates agree", () => {
  const poolEntry = { ...FRESH_ENTRY, domain: "opencode-go" };
  const ok = bothStatus({ entry: undefined, rowOver: { billingPool: "pool-a" }, quotaByBillingPool: { "pool-a": poolEntry } });
  assert.equal(ok.canonical, "pass");
  assert.equal(ok.fit, "pass");
  const missing = bothStatus({ entry: FRESH_ENTRY, rowOver: { billingPool: "pool-a" }, quotaByBillingPool: { "pool-b": poolEntry } });
  assert.equal(missing.canonical, "unknown");
  assert.equal(missing.fit, "unknown");
  const mismatch = bothStatus({ entry: undefined, rowOver: { billingPool: "pool-a" }, quotaByBillingPool: { "pool-a": { ...poolEntry, domain: "other-domain" } } });
  assert.equal(mismatch.canonical, "unknown");
  assert.equal(mismatch.fit, "unknown");
});

test("#210 differential: multi-pool domain evidence agrees", () => {
  const exhausted = bothStatus({ entry: { multiPool: true, exhausted: true, billingPools: ["a", "b"] } });
  assert.equal(exhausted.canonical, "fail");
  assert.equal(exhausted.fit, "fail");
  const roomy = bothStatus({ entry: { multiPool: true, remaining: 50, billingPools: ["a", "b"], acquiredInThisOperation: true } });
  assert.equal(roomy.canonical, "unknown");
  assert.equal(roomy.fit, "unknown");
});

test("#210 differential: per-pool reservations unknown for this pool is unknown in both", () => {
  const r = bothStatus({
    entry: FRESH_ENTRY,
    rowOver: { billingPool: "pool-a" },
    quotaByBillingPool: { "pool-a": { ...FRESH_ENTRY, domain: "opencode-go" } },
    quotaReservations: { byPool: { "pool-b": { heldPct: 0, activeAgents: 1 } } },
  });
  assert.equal(r.canonical, "unknown");
  assert.equal(r.fit, "unknown");
});

test("#210: api-billing no-entry pass stays selector-only (deliberate presentation difference, never a fit pass)", () => {
  const api = quotaVerdict({ row: row(), domain: "opencode-go", billing: "api", quotaEvidenceByDomain: {}, quotaFreshThisOperation: false });
  assert.equal(api.status, "pass");
  const fit = bothStatus({ entry: undefined, billing: "api" });
  assert.equal(fit.fit, "unknown"); // unknown is fail-closed: no contradictory authorization
});
