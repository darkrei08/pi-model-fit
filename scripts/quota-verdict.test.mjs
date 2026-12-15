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
  const domain = rowOver.domain ?? "opencode-go";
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

const FRESH_ENTRY = { remaining: 40, unit: "percent", windows: [{ key: "5h", remainingPercent: 60 }], acquiredInThisOperation: true, billingPool: "pool-a", billingPoolId: "pool-a", identityVerified: true };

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

// #226 fail-closed: explicit admission evidence must not bypass supplied
// local reservation constraints. Opaque (no usable remaining) + fresh +
// admission/entitlement marker: no reservations supplied -> pass preserved;
// reservations supplied -> same reservationPolicy gate as remaining>0.
const OPAQUE_WINDOWS = { kind: "opaque", entitlementVerified: true, acquiredInThisOperation: true, windows: [{ key: "5h", remainingPercent: 60 }] };
const OPAQUE_NO_PERCENT = { kind: "opaque", admissionVerified: true, acquiredInThisOperation: true };

test("#226: opaque admission WITHOUT reservations keeps the existing pass (pinned)", () => {
  for (const entry of [OPAQUE_WINDOWS, OPAQUE_NO_PERCENT]) {
    const r = bothStatus({ entry });
    assert.equal(r.canonical, "pass");
    assert.equal(r.fit, "pass");
  }
  const noMarker = bothStatus({ entry: { kind: "opaque", acquiredInThisOperation: true, windows: [{ key: "5h", remainingPercent: 60 }] }, quotaReservations: { heldPct: 0, activeAgents: 1 } });
  assert.equal(noMarker.canonical, "unknown");
  assert.equal(noMarker.fit, "unknown");
});

test("#226 differential: opaque + granting reservations passes both with reservation evidence", () => {
  const r = bothStatus({ entry: OPAQUE_WINDOWS, quotaReservations: { heldPct: 5, activeAgents: 1 } });
  assert.equal(r.canonical, "pass");
  assert.equal(r.fit, "pass");
  assert.match(r.canonicalEvidence, /reservation/);
  assert.match(r.fitEvidence, /reservation/);
});

test("#226 differential: opaque + refused reservations fails both (ceiling kept)", () => {
  const tight = { ...OPAQUE_WINDOWS, windows: [{ key: "5h", remainingPercent: 25 }] };
  const r = bothStatus({ entry: tight, quotaReservations: { heldPct: 10, activeAgents: 1 } });
  assert.equal(r.canonical, "fail");
  assert.equal(r.fit, "fail");
  assert.match(r.fitEvidence, /quota-reservation-ceiling/);
});

test("#226 differential: opaque + unverifiable reservations (no percent anywhere) is unknown in both", () => {
  const r = bothStatus({ entry: OPAQUE_NO_PERCENT, quotaReservations: { heldPct: 0, activeAgents: 1 } });
  assert.equal(r.canonical, "unknown");
  assert.equal(r.fit, "unknown");
});

test("#226 differential: opaque + malformed reservation container is unknown, never treated as absent", () => {
  for (const quotaReservations of ["held:5", [{ heldPct: 5, activeAgents: 1 }], 42]) {
    const r = bothStatus({ entry: OPAQUE_WINDOWS, quotaReservations });
    assert.equal(r.canonical, "unknown");
    assert.equal(r.fit, "unknown");
  }
  // Malformed containers are likewise never absent on the remaining>0 path.
  const positive = bothStatus({ entry: FRESH_ENTRY, quotaReservations: "held:5" });
  assert.equal(positive.canonical, "unknown");
  assert.equal(positive.fit, "unknown");
});

test("#226 differential: opaque + empty reservations object {} is required-but-unevaluable (unknown in both)", () => {
  const r = bothStatus({ entry: OPAQUE_WINDOWS, quotaReservations: {} });
  assert.equal(r.canonical, "unknown");
  assert.equal(r.fit, "unknown");
  const nowOnly = bothStatus({ entry: OPAQUE_WINDOWS, quotaReservations: { nowMs: 1 } });
  assert.equal(nowOnly.canonical, "unknown");
  assert.equal(nowOnly.fit, "unknown");
});

test("#226 differential: opaque + byPool reservations use only this pool's entry; missing pool entry stays unknown", () => {
  const poolEntry = { ...OPAQUE_WINDOWS, domain: "opencode-go" };
  const granted = bothStatus({ entry: undefined, rowOver: { billingPool: "pool-a" }, quotaByBillingPool: { "pool-a": poolEntry }, quotaReservations: { byPool: { "pool-a": { heldPct: 5, activeAgents: 1 } } } });
  assert.equal(granted.canonical, "pass");
  assert.equal(granted.fit, "pass");
  const missing = bothStatus({ entry: undefined, rowOver: { billingPool: "pool-a" }, quotaByBillingPool: { "pool-a": poolEntry }, quotaReservations: { byPool: { "pool-b": { heldPct: 0, activeAgents: 1 } } } });
  assert.equal(missing.canonical, "unknown");
  assert.equal(missing.fit, "unknown");
});

test("#226 differential: explicit null reservation container is unknown in both, remaining>0 and opaque (parity pin)", () => {
  // Parity pin (B1): only undefined means "no reservations supplied" at the
  // canonical boundary, and fit-intents must preserve an explicit null
  // through its param, ctx, and provenance paths instead of erasing it to
  // undefined via ??.
  for (const entry of [FRESH_ENTRY, OPAQUE_WINDOWS]) {
    const r = bothStatus({ entry, quotaReservations: null });
    assert.equal(r.canonical, "unknown");
    assert.equal(r.fit, "unknown");
  }
  const viaProvenance = explainFit({ rows: [row()], intent: "fast-routine", pins: {}, provenance: { ...FRESH, quotaReservations: null }, plans: {}, quotaEvidenceByDomain: { "opencode-go": FRESH_ENTRY } });
  assert.equal(viaProvenance.candidates[0].gates.find((g) => g.gate === "quota-evidence").status, "unknown");
});

test("#226 differential: JSON round-tripped Infinity heldPct becomes null and is unverified unknown in both", () => {
  const roundTripped = JSON.parse(JSON.stringify({ heldPct: Infinity, activeAgents: 1 }));
  assert.equal(roundTripped.heldPct, null);
  for (const entry of [FRESH_ENTRY, OPAQUE_WINDOWS]) {
    const r = bothStatus({ entry, quotaReservations: roundTripped });
    assert.equal(r.canonical, "unknown");
    assert.equal(r.fit, "unknown");
  }
});

test("#226 differential: malformed byPool (string, array, null) is unknown in both", () => {
  for (const byPool of ["pool-a", [{ heldPct: 0, activeAgents: 1 }], null]) {
    for (const entry of [FRESH_ENTRY, OPAQUE_WINDOWS]) {
      const r = bothStatus({ entry, quotaReservations: { byPool } });
      assert.equal(r.canonical, "unknown");
      assert.equal(r.fit, "unknown");
    }
  }
});

test("#226 differential: malformed per-pool entry (string, array, null) is unknown in both", () => {
  for (const bad of ["held", [{ heldPct: 0, activeAgents: 1 }], null]) {
    for (const base of [FRESH_ENTRY, OPAQUE_WINDOWS]) {
      const r = bothStatus({ entry: undefined, rowOver: { billingPool: "pool-a" }, quotaByBillingPool: { "pool-a": { ...base, domain: "opencode-go" } }, quotaReservations: { byPool: { "pool-a": bad } } });
      assert.equal(r.canonical, "unknown");
      assert.equal(r.fit, "unknown");
    }
  }
});

test("#226 differential: {} reservations on a remaining>0 percent-window entry is unknown in both", () => {
  const r = bothStatus({ entry: FRESH_ENTRY, quotaReservations: {} });
  assert.equal(r.canonical, "unknown");
  assert.equal(r.fit, "unknown");
});

test("#226 differential: explicit exhaustion keeps precedence over opaque+reservations (fail in both)", () => {
  const exhaustedOpaque = { ...OPAQUE_WINDOWS, exhausted: true };
  const r = bothStatus({ entry: exhaustedOpaque, quotaReservations: { heldPct: 0, activeAgents: 1 } });
  assert.equal(r.canonical, "fail");
  assert.equal(r.fit, "fail");
});

test("#226: opaque admission evidence stale stays unknown even with granting reservations", () => {
  const stale = { kind: "opaque", entitlementVerified: true, reusableForRouting: false, windows: [{ key: "5h", remainingPercent: 60 }] };
  const r = bothStatus({ entry: stale, quotaReservations: { heldPct: 0, activeAgents: 1 } });
  assert.equal(r.canonical, "unknown");
  assert.equal(r.fit, "unknown");
});

// B5 RED: a fresh positive verdict for an asserted domain requires
// attribution evidence on the row (row.basis); absent/blank basis demotes
// to unknown exactly like the UNVERIFIED-basis path, while exhaustion
// still fails closed.
test("B5: fresh positive quota without row.basis is unknown, with basis passes, exhausted without basis still fails", () => {
  // The domain is asserted only by the caller parameter: the row carries no
  // basis, no explicit domain, and a heuristic gateway route that does not
  // corroborate it.
  const noBasisRow = row({ domain: undefined, route: "cliproxyapi/gpt-5.6-luna", basis: undefined });
  const fresh = { remaining: 40, acquiredInThisOperation: true };
  const demoted = quotaVerdict({ row: noBasisRow, domain: "openai-codex", billing: "subscription", quotaEvidenceByDomain: { "openai-codex": fresh }, quotaFreshThisOperation: false });
  assert.equal(demoted.status, "unknown");
  assert.match(demoted.evidence, /basis|attribution/i);
  const blank = quotaVerdict({ row: { ...noBasisRow, basis: "   " }, domain: "openai-codex", billing: "subscription", quotaEvidenceByDomain: { "openai-codex": fresh }, quotaFreshThisOperation: false });
  assert.equal(blank.status, "unknown");
  const withBasis = quotaVerdict({ row: { ...noBasisRow, basis: "native provider openai-codex" }, domain: "openai-codex", billing: "subscription", quotaEvidenceByDomain: { "openai-codex": fresh }, quotaFreshThisOperation: false });
  assert.equal(withBasis.status, "pass");
  const exhausted = quotaVerdict({ row: noBasisRow, domain: "openai-codex", billing: "subscription", quotaEvidenceByDomain: { "openai-codex": { ...fresh, remaining: 0, exhausted: true } }, quotaFreshThisOperation: false });
  assert.equal(exhausted.status, "fail");
  // Explicit legitimate provenance on the row (its own domain field naming
  // the asserted domain) is preserved without a basis.
  const explicitDomain = quotaVerdict({ row: { ...noBasisRow, domain: "openai-codex" }, domain: "openai-codex", billing: "subscription", quotaEvidenceByDomain: { "openai-codex": fresh }, quotaFreshThisOperation: false });
  assert.equal(explicitDomain.status, "pass");
});

test("R1: heuristic gateway attribution requires verified serving identity, while exhaustion still fails", () => {
  const heuristicRow = row({
    domain: "anthropic",
    route: "cliproxyapi/claude-opus-4-6",
    basis: "claude model behind the gateway; serving account UNVERIFIED",
  });
  const unverified = { remaining: 40, acquiredInThisOperation: true, billingPool: "credential-id", identityVerified: false };
  const unknown = quotaVerdict({ row: heuristicRow, domain: "anthropic", billing: "subscription", quotaEvidenceByDomain: { anthropic: unverified }, quotaFreshThisOperation: false });
  assert.equal(unknown.status, "unknown");
  const verified = quotaVerdict({ row: heuristicRow, domain: "anthropic", billing: "subscription", quotaEvidenceByDomain: { anthropic: { ...unverified, identityVerified: true } }, quotaFreshThisOperation: false });
  assert.equal(verified.status, "pass");
  const exhausted = quotaVerdict({ row: heuristicRow, domain: "anthropic", billing: "subscription", quotaEvidenceByDomain: { anthropic: { ...unverified, remaining: 0, exhausted: true } }, quotaFreshThisOperation: false });
  assert.equal(exhausted.status, "fail");
});

test("D2: a pool-bound row without per-pool evidence is unknown, but domain exhaustion still fails", () => {
  const rowWithPool = row({ domain: "openai-codex", billingPool: "pool-a" });
  const fresh = { remaining: 40, acquiredInThisOperation: true };
  const unknown = quotaVerdict({ row: rowWithPool, domain: "openai-codex", billing: "subscription", quotaEvidenceByDomain: { "openai-codex": fresh }, quotaFreshThisOperation: false });
  assert.equal(unknown.status, "unknown");
  const exhausted = quotaVerdict({ row: rowWithPool, domain: "openai-codex", billing: "subscription", quotaEvidenceByDomain: { "openai-codex": { ...fresh, remaining: 0, exhausted: true } }, quotaFreshThisOperation: false });
  assert.equal(exhausted.status, "fail");
});

test("H1/H2: opaque heuristic admission and malformed per-pool map fail closed", () => {
  const heuristicRow = row({
    domain: "anthropic",
    route: "cliproxyapi/claude-opus-4-6",
    basis: "claude model behind the gateway; serving account UNVERIFIED",
  });
  const opaque = quotaVerdict({ row: heuristicRow, domain: "anthropic", billing: "subscription", quotaEvidenceByDomain: { anthropic: { entitlementVerified: true, identityVerified: false, acquiredInThisOperation: true } }, quotaFreshThisOperation: false });
  assert.equal(opaque.status, "unknown");
  const rowWithPool = row({ domain: "openai-codex", billingPool: "pool-a" });
  const freshPooled = { remaining: 40, acquiredInThisOperation: true, billingPool: "pool-a" };
  const malformedMap = quotaVerdict({ row: rowWithPool, domain: "openai-codex", billing: "subscription", quotaEvidenceByDomain: { "openai-codex": { remaining: 40, acquiredInThisOperation: true } }, quotaByBillingPool: false, quotaFreshThisOperation: false });
  assert.equal(malformedMap.status, "unknown");
  const multiPool = quotaVerdict({ row: rowWithPool, domain: "openai-codex", billing: "subscription", quotaEvidenceByDomain: { "openai-codex": { ...freshPooled, multiPool: true } }, quotaFreshThisOperation: false });
  assert.equal(multiPool.status, "unknown");
});

test("#252 gate: opencode-go fresh positive quota with unverified/absent pool identity is unknown in both, exhausted still fails", () => {
  const unverified = { ...FRESH_ENTRY, billingPool: "opencode-go:unresolved:abcd1234", billingPoolId: null, identityVerified: false };
  const r1 = bothStatus({ entry: unverified });
  assert.equal(r1.canonical, "unknown");
  assert.equal(r1.fit, "unknown");
  assert.match(r1.canonicalEvidence, /billing-pool identity is unverified/);
  const { billingPoolId, identityVerified, billingPool, ...absent } = FRESH_ENTRY;
  const r2 = bothStatus({ entry: absent });
  assert.equal(r2.canonical, "unknown");
  assert.equal(r2.fit, "unknown");
  const exhausted = { ...unverified, remaining: 0, exhausted: true };
  const r3 = bothStatus({ entry: exhausted });
  assert.equal(r3.canonical, "fail");
  assert.equal(r3.fit, "fail");
  // Verified identity but named pool does not match the entry pool.
  const mismatch = bothStatus({ entry: FRESH_ENTRY, rowOver: { billingPool: "pool-b" }, quotaByBillingPool: { "pool-b": { ...FRESH_ENTRY } } });
  assert.equal(mismatch.canonical, "unknown");
  assert.equal(mismatch.fit, "unknown");
  // Other domains keep legacy fresh-positive pass without identity fields,
  // but (B5) only with attribution evidence on the row.
  const other = quotaVerdict({ row: row({ domain: "openai-codex", basis: "native provider openai-codex" }), domain: "openai-codex", billing: "subscription", quotaEvidenceByDomain: { "openai-codex": { remaining: 40, acquiredInThisOperation: true } }, quotaFreshThisOperation: false });
  assert.equal(other.status, "pass");
});

// #251 zero-extra-spend (OI-05): synthetic exhaustion only (mock evidence;
// paid inference NOT RUN, live exhaustion NOT RUN until #192). An exhausted
// verified pool fails closed for every billing type; a different verified
// pool with fresh remaining>0 passes only for its own row; opaque/unknown
// evidence is never included capacity. Selector and explain must agree.
const POOL_GO_EXHAUSTED = { domain: "opencode-go", remaining: 0, exhausted: true, acquiredInThisOperation: true, identityVerified: true, billingPool: "pool-go", billingPoolId: "pool-go" };
const POOL_OTHER_FRESH = { domain: "opencode-go", remaining: 80, acquiredInThisOperation: true, identityVerified: true, billingPool: "pool-other", billingPoolId: "pool-other" };

test("#251: exhausted verified pool-go fails in both for subscription AND api billing (exhaustion opens no paid gate)", () => {
  for (const billing of ["subscription", "api"]) {
    const r = bothStatus({ entry: undefined, rowOver: { billingPool: "pool-go" }, quotaByBillingPool: { "pool-go": POOL_GO_EXHAUSTED }, billing });
    assert.equal(r.canonical, "fail", billing);
    assert.equal(r.fit, "fail", billing);
    assert.match(r.canonicalEvidence, /quota-exhausted/);
    assert.match(r.fitEvidence, /quota-exhausted/);
  }
});

test("#251: a different verified pool with fresh remaining>0 MAY pass for its own row, and pool-go exhaustion does not fail it", () => {
  const r = bothStatus({ entry: undefined, rowOver: { billingPool: "pool-other" }, quotaByBillingPool: { "pool-go": POOL_GO_EXHAUSTED, "pool-other": POOL_OTHER_FRESH } });
  assert.equal(r.canonical, "pass");
  assert.equal(r.fit, "pass");
});

test("#251: quota from another pool never authorizes this row (pool-go row with only pool-other fresh evidence is unknown in both)", () => {
  const r = bothStatus({ entry: undefined, rowOver: { billingPool: "pool-go" }, quotaByBillingPool: { "pool-other": POOL_OTHER_FRESH } });
  assert.equal(r.canonical, "unknown");
  assert.equal(r.fit, "unknown");
});

test("#251: opaque pool evidence and stale positive quota are never treated as included capacity (unknown in both)", () => {
  const opaquePool = { domain: "opencode-go", kind: "opaque", acquiredInThisOperation: true, identityVerified: true, billingPool: "pool-go", billingPoolId: "pool-go" };
  const opaque = bothStatus({ entry: undefined, rowOver: { billingPool: "pool-go" }, quotaByBillingPool: { "pool-go": opaquePool } });
  assert.equal(opaque.canonical, "unknown");
  assert.equal(opaque.fit, "unknown");
  assert.match(opaque.canonicalEvidence, /opaque/);
  const stalePositive = bothStatus({ entry: { ...POOL_OTHER_FRESH, acquiredInThisOperation: false, reusableForRouting: false } });
  assert.equal(stalePositive.canonical, "unknown");
  assert.equal(stalePositive.fit, "unknown");
});

test("review #266: api-billing no-entry path honors supplied reservations (explicit invalid is unknown, never pass)", () => {
  const invalid = quotaVerdict({ row: row(), domain: "opencode-go", billing: "api", quotaEvidenceByDomain: {}, quotaFreshThisOperation: false, quotaReservations: { valid: false, heldPct: null, activeAgents: 1 } });
  assert.equal(invalid.status, "unknown");
  const malformed = quotaVerdict({ row: row(), domain: "opencode-go", billing: "api", quotaEvidenceByDomain: {}, quotaFreshThisOperation: false, quotaReservations: 42 });
  assert.equal(malformed.status, "unknown");
  // Unsupplied reservations keep the pre-existing api pass (pinned below).
  const bare = quotaVerdict({ row: row(), domain: "opencode-go", billing: "api", quotaEvidenceByDomain: {}, quotaFreshThisOperation: false });
  assert.equal(bare.status, "pass");
});

test("review #266: container-level valid:false dominates a valid per-pool entry", () => {
  const entry = { remaining: 40, unit: "percent", windows: [{ key: "5h", remainingPercent: 60 }], acquiredInThisOperation: true };
  const r = quotaVerdict({
    row: row({ billingPool: "pb" }), domain: "opencode-go", billing: "subscription",
    quotaEvidenceByDomain: { "opencode-go": entry }, quotaFreshThisOperation: false,
    quotaReservations: { valid: false, heldPct: null, byPool: { "pb": { valid: true, heldPct: 0, activeAgents: 1 } } },
  });
  assert.equal(r.status, "unknown");
});

test("#210: api-billing no-entry pass stays selector-only (deliberate presentation difference, never a fit pass)", () => {
  const api = quotaVerdict({ row: row(), domain: "opencode-go", billing: "api", quotaEvidenceByDomain: {}, quotaFreshThisOperation: false });
  assert.equal(api.status, "pass");
  const fit = bothStatus({ entry: undefined, billing: "api" });
  assert.equal(fit.fit, "unknown"); // unknown is fail-closed: no contradictory authorization
});
