import assert from "node:assert/strict";
import test from "node:test";
import { heldPctFromLeases, reservationPolicy } from "./lib/reservations.mjs";
import { selectRoute } from "./lib/selector.mjs";

test("ceiling: remaining 80 leaves 60 points, split across agents and capped per task", () => {
  const p = reservationPolicy({ entry: { remaining: 80, unit: "percent" }, activeAgents: 3 });
  assert.equal(p.state, "granted");
  assert.equal(p.headroomPct, 60);
  assert.equal(p.leaseCapPct, 20);
  assert.equal(reservationPolicy({ entry: { remaining: 80, unit: "percent" }, activeAgents: 3, perTaskCapPct: 5 }).leaseCapPct, 5);
});

test("tightest window wins (cross-window): short window binds even when monthly is roomy", () => {
  const entry = { remaining: 90, windows: [
    { key: "monthly", remainingPercent: 90 },
    { key: "rolling", remainingPercent: 25 },
  ] };
  const p = reservationPolicy({ entry, activeAgents: 1 });
  assert.equal(p.tightestWindow, "rolling");
  assert.equal(p.headroomPct, 5);
  assert.equal(p.leaseCapPct, 5);
});

test("held leases consume headroom; fully held account refuses instead of double-spending", () => {
  const entry = { remaining: 50, unit: "percent" }; // headroom 30
  assert.equal(reservationPolicy({ entry, heldPct: 29, activeAgents: 1 }).leaseCapPct, 1);
  const refused = reservationPolicy({ entry, heldPct: 30, activeAgents: 1 });
  assert.equal(refused.state, "refused");
  assert.equal(refused.leaseCapPct, 0);
});

test("unknown quota is unverified single-task, never assumed free or granted a quantified lease", () => {
  for (const entry of [null, {}, { windows: [] }, { remaining: "many" }]) {
    const p = reservationPolicy({ entry });
    assert.equal(p.state, "unverified", JSON.stringify(entry));
    assert.equal(p.singleTaskOnly, true);
    assert.equal(p.leaseCapPct, 0);
  }
});

test("exhausted refuses; remaining at/below the 20-point reserve refuses", () => {
  assert.equal(reservationPolicy({ entry: { remaining: 80, unit: "percent", exhausted: true } }).state, "refused");
  assert.equal(reservationPolicy({ entry: { remaining: 20, unit: "percent" } }).state, "refused");
  assert.equal(reservationPolicy({ entry: { remaining: 21, unit: "percent" } }).leaseCapPct, 1);
});

test("heldPctFromLeases: released leases reclaim, past-deadline held leases stay charged (R2: expiry != release)", () => {
  const now = Date.parse("2026-12-12T00:00:00Z");
  const r = heldPctFromLeases([
    { amountPct: 10, state: "held", expiresAt: "2026-12-12T01:00:00Z" },
    { amountPct: 5, state: "active", expiresAt: "2026-12-11T23:00:00Z" },
    { amountPct: 7, state: "released", expiresAt: "2026-12-12T01:00:00Z" },
    { amountPct: 3, state: "held", expiresAt: "2026-12-12T02:00:00Z" },
  ], now);
  // 10 + 3 unexpired held, +5 past-deadline still charged; released 7 excluded.
  assert.equal(r.heldPct, 18);
  assert.equal(r.activeCount, 2);
  assert.equal(r.expiredCount, 1);
  assert.equal(r.valid, true);
});

function srow(over = {}) {
  return {
    role: "developer", route: "cliproxyapi/gpt-x", model: "gpt-x", domain: "openai-codex",
    plan: "plus", billingPool: "pb", health: "ok", ...over,
  };
}

test("selector: held reservations at the ceiling fail the quota gate (no double-spend authorization)", () => {
  const fresh = { remaining: 50, unit: "percent", acquiredInThisOperation: true, domain: "openai-codex" };
  const open = selectRoute({
    rows: [srow()], requirements: { billing: "subscription" },
    quotaEvidenceByDomain: {}, quotaByBillingPool: { "openai-codex\u0000pb": fresh },
    quotaFreshThisOperation: true, now: 1000,
  });
  assert.equal(open.candidates[0].gates.find((g) => g.gate === "quota-policy").status, "pass");

  const held = selectRoute({
    rows: [srow()], requirements: { billing: "subscription" },
    quotaEvidenceByDomain: {}, quotaByBillingPool: { "openai-codex\u0000pb": fresh },
    quotaFreshThisOperation: true, now: 1000,
    quotaReservations: { heldPct: 30, activeAgents: 1 },
  });
  const gate = held.candidates[0].gates.find((g) => g.gate === "quota-policy");
  assert.equal(gate.status, "fail");
  assert.match(gate.evidence, /quota-reservation-ceiling/);
  assert.notEqual(held.status, "selected");
});

test("selector: pin rejected when fresh reservations hit the ceiling", () => {
  const sel = selectRoute({
    rows: [srow()], role: "developer",
    requirements: { billing: "any" },
    plans: { "openai-codex": "plus" },
    provenance: { reusableForRouting: true },
    quotaEvidenceByDomain: {},
    quotaByBillingPool: { pb: { remaining: 50, unit: "percent", acquiredInThisOperation: true, domain: "openai-codex" } },
    quotaFreshThisOperation: true,
    quotaReservations: { heldPct: 30, activeAgents: 1 },
    pins: { developer: "cliproxyapi/gpt-x" },
    now: 1000,
  });
  assert.equal(sel.selectedByPin, false);
  assert.equal(sel.pinRejected?.gate, "quota-policy");
});

test("GGA: out-of-range remaining and incomplete window sets are unverified, never granted", () => {
  assert.equal(reservationPolicy({ entry: { remaining: 500, unit: "percent" } }).state, "unverified");
  assert.equal(reservationPolicy({ entry: { remaining: 80 } }).state, "unverified"); // no unit=percent declaration
  assert.equal(reservationPolicy({ entry: { remaining: 80, unit: "tokens" } }).state, "unverified");
  assert.equal(reservationPolicy({ entry: { remaining: -5 } }).state, "unverified");
  const incomplete = { remaining: 90, windows: [{ key: "monthly", remainingPercent: 90 }, { key: "rolling" }] };
  assert.equal(reservationPolicy({ entry: incomplete }).state, "unverified");
  const outOfRange = { windows: [{ key: "rolling", remainingPercent: 150 }] };
  assert.equal(reservationPolicy({ entry: outOfRange }).state, "unverified");
});

test("GGA: per-pool reservations do not leak across billing pools", () => {
  const fresh = { remaining: 50, unit: "percent", acquiredInThisOperation: true, domain: "openai-codex" };
  const mk = (pool) => selectRoute({
    rows: [srow({ billingPool: pool })], requirements: { billing: "subscription" },
    quotaEvidenceByDomain: {},
    quotaByBillingPool: { [`openai-codex\u0000${pool}`]: fresh, pb: fresh },
    quotaFreshThisOperation: true, now: 1000,
    quotaReservations: { byPool: { "openai-codex\u0000pb2": { heldPct: 30 }, "openai-codex\u0000pb": { heldPct: 0 } } },
  });
  const free = mk("pb").candidates[0].gates.find((g) => g.gate === "quota-policy");
  assert.equal(free.status, "pass");
  const heldPool = mk("pb2").candidates[0].gates.find((g) => g.gate === "quota-policy");
  assert.equal(heldPool.status, "fail");
  const unknownPool = selectRoute({
    rows: [srow({ billingPool: "pb3" })], requirements: { billing: "subscription" },
    quotaEvidenceByDomain: {}, quotaByBillingPool: { "openai-codex\u0000pb3": fresh },
    quotaFreshThisOperation: true, now: 1000,
    quotaReservations: { byPool: { "openai-codex\u0000pb": { heldPct: 0 } } },
  }).candidates[0].gates.find((g) => g.gate === "quota-policy");
  assert.equal(unknownPool.status, "unknown");
});

test("SYS-01: explicitly invalid heldPct is unverified, never silently zero (no grant from unknown held)", () => {
  const entry = { remaining: 80, unit: "percent" }; // headroom 60
  for (const heldPct of ["60", "0", null, NaN, Infinity, -10, true, [], {}]) {
    const p = reservationPolicy({ entry, heldPct, activeAgents: 1 });
    assert.equal(p.state, "unverified", `heldPct=${String(heldPct)}`);
    assert.equal(p.leaseCapPct, 0);
  }
  // omitted (undefined) stays the intentional default 0; valid held still applies
  assert.equal(reservationPolicy({ entry, activeAgents: 1 }).leaseCapPct, 60);
  assert.equal(reservationPolicy({ entry, heldPct: 0, activeAgents: 1 }).leaseCapPct, 60);
  assert.equal(reservationPolicy({ entry, heldPct: 60, activeAgents: 1 }).state, "refused");
});

test("SYS-01: invalid activeAgents is unverified, never silently 1 (cap cannot be inflated)", () => {
  const entry = { remaining: 80, unit: "percent" };
  for (const activeAgents of [0, -3, "3", NaN, Infinity, null, true]) {
    const p = reservationPolicy({ entry, heldPct: 0, activeAgents });
    assert.equal(p.state, "unverified", `activeAgents=${String(activeAgents)}`);
    assert.equal(p.leaseCapPct, 0);
  }
  assert.equal(reservationPolicy({ entry, heldPct: 0 }).leaseCapPct, 60); // omitted default 1
  assert.equal(reservationPolicy({ entry, heldPct: 0, activeAgents: 3 }).leaseCapPct, 20);
});

test("SYS-01: invalid or zero perTaskCapPct is unverified, never ignored (no larger lease)", () => {
  const entry = { remaining: 80, unit: "percent" };
  for (const perTaskCapPct of [0, -1, "5", NaN, Infinity, null, true]) {
    const p = reservationPolicy({ entry, heldPct: 0, activeAgents: 1, perTaskCapPct });
    assert.equal(p.state, "unverified", `perTaskCapPct=${String(perTaskCapPct)}`);
    assert.equal(p.leaseCapPct, 0);
  }
  assert.equal(reservationPolicy({ entry, heldPct: 0, activeAgents: 1 }).leaseCapPct, 60); // omitted = no cap
  assert.equal(reservationPolicy({ entry, heldPct: 0, activeAgents: 1, perTaskCapPct: 5 }).leaseCapPct, 5);
});

test("SYS-01: non-number remainingPercent/remaining is unverified, never coerced to headroom or exhaustion", () => {
  for (const v of ["80", [80], null, "", true, {}]) {
    const byWindow = reservationPolicy({ entry: { windows: [{ key: "w", remainingPercent: v }] }, activeAgents: 1 });
    assert.equal(byWindow.state, "unverified", `remainingPercent=${JSON.stringify(v)}`);
    const byRemaining = reservationPolicy({ entry: { remaining: v, unit: "percent" }, activeAgents: 1 });
    assert.equal(byRemaining.state, "unverified", `remaining=${JSON.stringify(v)}`);
  }
  assert.equal(reservationPolicy({ entry: { windows: [{ key: "w", remainingPercent: 80 }] } }).leaseCapPct, 60);
});

test("SYS-01: malformed held leases poison heldPct (invalidCount, never silently dropped)", () => {
  const now = Date.parse("2026-12-12T00:00:00Z");
  const future = "2026-12-12T06:00:00Z";
  for (const amt of ["10", true, "abc", -5, undefined, NaN, Infinity, null]) {
    const r = heldPctFromLeases([{ amountPct: amt, state: "held", expiresAt: future }], now);
    assert.equal(r.invalidCount, 1, `amountPct=${String(amt)}`);
    // #250: explicit invalid verdict, heldPct null (JSON-serializable),
    // never Infinity and never a numeric 0 readable as "nothing held".
    assert.equal(r.valid, false, `amountPct=${String(amt)}`);
    assert.equal(r.heldPct, null, `amountPct=${String(amt)} must null heldPct so reservationPolicy fails closed`);
  }
  const clean = heldPctFromLeases([{ amountPct: 10, state: "held", expiresAt: future }, { amountPct: 0, state: "held", expiresAt: future }], now);
  assert.equal(clean.valid, true);
  assert.equal(clean.heldPct, 10);
  assert.equal(clean.invalidCount, 0);
  const malformedEntry = heldPctFromLeases([null, "lease"], now);
  assert.equal(malformedEntry.invalidCount, 2);
  assert.equal(malformedEntry.valid, false);
  assert.equal(malformedEntry.heldPct, null);
  // poisoned heldPct fed to the policy is unverified, never a grant
  const p = reservationPolicy({ entry: { remaining: 80, unit: "percent" }, heldPct: malformedEntry.heldPct, activeAgents: 1 });
  assert.equal(p.state, "unverified");
  assert.equal(p.heldPct, null, "policy output must echo invalid heldPct as null, never 0");
});

test("#250: non-array leases payload is an explicit invalid verdict, never zero-held", () => {
  const now = Date.parse("2026-12-12T00:00:00Z");
  for (const payload of [null, undefined, "leases", 42, { heldPct: 10 }]) {
    const r = heldPctFromLeases(payload, now);
    assert.equal(r.valid, false, `payload=${JSON.stringify(payload)}`);
    assert.equal(r.heldPct, null);
    assert.equal(r.activeCount, 0);
  }
  const empty = heldPctFromLeases([], now);
  assert.equal(empty.valid, true);
  assert.equal(empty.heldPct, 0);
});

test("#250: unknown lease state is invalid evidence; known terminal states are simply not held", () => {
  const now = Date.parse("2026-12-12T00:00:00Z");
  const future = "2026-12-12T06:00:00Z";
  const weird = heldPctFromLeases([{ amountPct: 10, state: "pending", expiresAt: future }], now);
  assert.equal(weird.valid, false);
  assert.equal(weird.heldPct, null);
  assert.equal(weird.invalidCount, 1);
  for (const state of ["released", "expired", "closed", "cancelled", "revoked", "completed"]) {
    const r = heldPctFromLeases([{ amountPct: 10, state, expiresAt: future }], now);
    assert.equal(r.valid, true, state);
    assert.equal(r.heldPct, 0, state);
  }
});

test("#250: held lease with missing or invalid expiry is invalid evidence (unbounded lease never proves reclaim)", () => {
  const now = Date.parse("2026-12-12T00:00:00Z");
  for (const lease of [
    { amountPct: 10, state: "held" },
    { amountPct: 10, state: "held", expiresAt: "not-a-date" },
    { amountPct: 10, state: "active", expiresAt: null },
  ]) {
    const r = heldPctFromLeases([lease], now);
    assert.equal(r.valid, false, JSON.stringify(lease));
    assert.equal(r.heldPct, null);
  }
  const expired = heldPctFromLeases([{ amountPct: 10, state: "held", expiresAt: "2026-12-11T00:00:00Z" }], now);
  // R2: past deadline without a confirmed terminal state stays charged.
  assert.equal(expired.valid, true);
  assert.equal(expired.heldPct, 10);
  assert.equal(expired.expiredCount, 1);
  assert.equal(expired.activeCount, 0);
});

test("#250: pool isolation — opts.poolId skips other-pool leases and invalidates unattributed ones", () => {
  const now = Date.parse("2026-12-12T00:00:00Z");
  const future = "2026-12-12T06:00:00Z";
  const leases = [
    { amountPct: 10, state: "held", expiresAt: future, billingPool: "pb" },
    { amountPct: 40, state: "held", expiresAt: future, poolId: "other" },
  ];
  const scoped = heldPctFromLeases(leases, now, { poolId: "pb" });
  assert.equal(scoped.valid, true);
  assert.equal(scoped.heldPct, 10);
  const unattributed = heldPctFromLeases([{ amountPct: 10, state: "held", expiresAt: future }], now, { poolId: "pb" });
  assert.equal(unattributed.valid, false);
  assert.equal(unattributed.heldPct, null);
  // without poolId the legacy unscoped sum is unchanged
  assert.equal(heldPctFromLeases(leases, now).heldPct, 50);
});

test("#250: verdict is JSON-serializable (round-trip stable, no Infinity/NaN)", () => {
  const now = Date.parse("2026-12-12T00:00:00Z");
  const future = "2026-12-12T06:00:00Z";
  for (const leases of [
    [{ amountPct: 10, state: "held", expiresAt: future }],
    [{ amountPct: "10", state: "held", expiresAt: future }],
    null,
    [],
  ]) {
    const r = heldPctFromLeases(leases, now);
    assert.deepEqual(JSON.parse(JSON.stringify(r)), r);
  }
});

test("R2: past-deadline held lease cannot free capacity for a new grant", () => {
  const now = Date.parse("2026-12-12T00:00:00Z");
  const r = heldPctFromLeases([{ amountPct: 60, state: "held", expiresAt: "2026-12-11T00:00:00Z" }], now);
  const p = reservationPolicy({ entry: { remaining: 80, unit: "percent" }, heldPct: r.heldPct, activeAgents: 1 });
  assert.equal(p.state, "refused", "expired-but-not-released lease still consumes the 60 points of headroom");
});

test("R3: malformed pool attribution is invalid evidence, never silently another pool", () => {
  const now = Date.parse("2026-12-12T00:00:00Z");
  const fut = "2026-12-12T06:00:00Z";
  const base = { amountPct: 10, state: "held", expiresAt: fut };
  for (const lease of [
    { ...base, billingPool: "" },
    { ...base, poolId: 123 },
    { ...base, pool: {} },
    { ...base, poolId: ["pb"] },
    { ...base, poolId: "pb", billingPool: "other" },
  ]) {
    const r = heldPctFromLeases([lease], now, { poolId: "pb" });
    assert.equal(r.valid, false, JSON.stringify(lease));
    assert.equal(r.heldPct, null);
  }
  const other = heldPctFromLeases([{ ...base, poolId: "other" }], now, { poolId: "pb" });
  assert.equal(other.valid, true);
  assert.equal(other.heldPct, 0);
});

test("R3: same pool id under another domain is another pool; unattributed domain invalidates", () => {
  const now = Date.parse("2026-12-12T00:00:00Z");
  const fut = "2026-12-12T06:00:00Z";
  const base = { amountPct: 10, state: "held", expiresAt: fut, poolId: "pb" };
  const otherDomain = heldPctFromLeases([{ ...base, domain: "anthropic" }], now, { poolId: "pb", domain: "openai-codex" });
  assert.equal(otherDomain.valid, true);
  assert.equal(otherDomain.heldPct, 0);
  const noDomain = heldPctFromLeases([{ ...base }], now, { poolId: "pb", domain: "openai-codex" });
  assert.equal(noDomain.valid, false);
  const badDomain = heldPctFromLeases([{ ...base, domain: 42 }], now, { poolId: "pb", domain: "openai-codex" });
  assert.equal(badDomain.valid, false);
  const mine = heldPctFromLeases([{ ...base, domain: "openai-codex" }], now, { poolId: "pb", domain: "openai-codex" });
  assert.equal(mine.heldPct, 10);
});

test("R3/R4: aggregate overflow is invalid evidence (valid never carries non-finite heldPct)", () => {
  const now = Date.parse("2026-12-12T00:00:00Z");
  const fut = "2026-12-12T06:00:00Z";
  const r = heldPctFromLeases([
    { amountPct: 1e308, state: "held", expiresAt: fut, poolId: "pb" },
    { amountPct: 1e308, state: "held", expiresAt: fut, poolId: "pb" },
  ], now, { poolId: "pb" });
  assert.equal(r.valid, false);
  assert.equal(r.heldPct, null);
  assert.deepEqual(JSON.parse(JSON.stringify(r)), r);
});

test("R4: malformed valid markers through selector are unknown, never pass; legacy no-valid callers unchanged", () => {
  const fresh = { remaining: 50, unit: "percent", acquiredInThisOperation: true, domain: "openai-codex" };
  const gateOf = (quotaReservations) => selectRoute({
    rows: [srow()], requirements: { billing: "subscription" },
    quotaEvidenceByDomain: {}, quotaByBillingPool: { "openai-codex\u0000pb": fresh },
    quotaFreshThisOperation: true, now: 1000, quotaReservations,
  }).candidates[0].gates.find((g) => g.gate === "quota-policy");
  for (const qr of [
    { valid: "no", heldPct: 5, activeAgents: 1 },
    { valid: 1, heldPct: 5, activeAgents: 1 },
    { valid: null, heldPct: 5, activeAgents: 1 },
    { valid: true, heldPct: null, activeAgents: 1 },
    { valid: true, activeAgents: 1 },
    { valid: true, heldPct: "5", activeAgents: 1 },
  ]) {
    assert.equal(gateOf(qr).status, "unknown", JSON.stringify(qr));
  }
  assert.equal(gateOf({ heldPct: 5, activeAgents: 1 }).status, "pass", "legacy caller without valid key keeps pre-#250 path");
  assert.equal(gateOf({ valid: true, heldPct: 5, activeAgents: 1 }).status, "pass");
});

test("residual: malformed opts.poolId/opts.domain invalidate instead of disabling filtering", () => {
  const now = Date.parse("2026-12-12T00:00:00Z");
  const fut = "2026-12-12T06:00:00Z";
  const otherPool = { amountPct: 10, state: "held", expiresAt: fut, poolId: "other" };
  for (const opts of [{ poolId: 123 }, { poolId: "" }, { poolId: null }, { poolId: {} }, { domain: 42 }, { domain: "" }, null, []] ) {
    const r = heldPctFromLeases([otherPool], now, opts);
    assert.equal(r.valid, false, JSON.stringify(opts));
    assert.equal(r.heldPct, null);
  }
  // Absent/undefined keys keep the legacy unscoped path.
  assert.equal(heldPctFromLeases([otherPool], now).heldPct, 10);
  assert.equal(heldPctFromLeases([otherPool], now, {}).heldPct, 10);
  assert.equal(heldPctFromLeases([otherPool], now, { poolId: undefined }).heldPct, 10);
  assert.equal(heldPctFromLeases([otherPool], now, { poolId: "pb" }).heldPct, 0);
});

test("residual: conflicting domain/billingDomain aliases are invalid evidence", () => {
  const now = Date.parse("2026-12-12T00:00:00Z");
  const fut = "2026-12-12T06:00:00Z";
  const base = { amountPct: 10, state: "held", expiresAt: fut, poolId: "pb" };
  const conflict = heldPctFromLeases([{ ...base, domain: "openai-codex", billingDomain: "anthropic" }], now, { poolId: "pb", domain: "openai-codex" });
  assert.equal(conflict.valid, false);
  const agree = heldPctFromLeases([{ ...base, domain: "openai-codex", billingDomain: "openai-codex" }], now, { poolId: "pb", domain: "openai-codex" });
  assert.equal(agree.heldPct, 10);
  const malformed = heldPctFromLeases([{ ...base, billingDomain: 42 }], now, { poolId: "pb", domain: "openai-codex" });
  assert.equal(malformed.valid, false);
});

test("residual: invalid nowMs is invalid evidence, never silently treated as unexpired", () => {
  const lease = { amountPct: 10, state: "held", expiresAt: "2020-01-01T00:00:00Z" };
  for (const bad of [NaN, Infinity, "2026-12-13", null, {}, []]) {
    const r = heldPctFromLeases([lease], bad);
    assert.equal(r.valid, false, `nowMs=${String(bad)}`);
    assert.equal(r.heldPct, null);
  }
});

test("review: explicit null pool/domain aliases are malformed evidence, not absent", () => {
  const now = Date.parse("2026-12-12T00:00:00Z");
  const fut = "2026-12-12T06:00:00Z";
  const byPool = heldPctFromLeases([{ amountPct: 10, state: "held", expiresAt: fut, poolId: null, billingPool: "pb" }], now, { poolId: "pb" });
  assert.equal(byPool.valid, false);
  const byDomain = heldPctFromLeases([{ amountPct: 10, state: "held", expiresAt: fut, poolId: "pb", domain: null, billingDomain: "openai-codex" }], now, { poolId: "pb", domain: "openai-codex" });
  assert.equal(byDomain.valid, false);
});

test("review pin: ledger-emitted expired state is terminal; past-deadline held stays charged", () => {
  const now = Date.parse("2026-12-12T00:00:00Z");
  const past = "2026-12-11T00:00:00Z";
  const emitted = heldPctFromLeases([{ amountPct: 10, state: "expired", expiresAt: past }], now);
  assert.equal(emitted.valid, true);
  assert.equal(emitted.heldPct, 0);
  const heldPast = heldPctFromLeases([{ amountPct: 10, state: "held", expiresAt: past }], now);
  assert.equal(heldPast.heldPct, 10);
  assert.equal(heldPast.expiredCount, 1);
});

test("#250: explicit invalid verdict through selector is unknown quota gate, never pass", () => {
  const now = Date.parse("2026-12-12T00:00:00Z");
  const verdict = heldPctFromLeases([{ amountPct: "10", state: "held", expiresAt: "2026-12-12T06:00:00Z" }], now);
  const fresh = { remaining: 50, unit: "percent", acquiredInThisOperation: true, domain: "openai-codex" };
  const sel = selectRoute({
    rows: [srow()], requirements: { billing: "subscription" },
    quotaEvidenceByDomain: {}, quotaByBillingPool: { "openai-codex\u0000pb": fresh },
    quotaFreshThisOperation: true, now: 1000,
    quotaReservations: { ...verdict, activeAgents: 1 },
  });
  const gate = sel.candidates[0].gates.find((g) => g.gate === "quota-policy");
  assert.equal(gate.status, "unknown");
  assert.match(gate.evidence, /explicitly invalid/);
});

test("SYS-01: invalid heldPct through selector is unknown, never pass (parity with policy)", () => {
  const fresh = { remaining: 50, unit: "percent", acquiredInThisOperation: true, domain: "openai-codex" };
  const sel = selectRoute({
    rows: [srow()], requirements: { billing: "subscription" },
    quotaEvidenceByDomain: {}, quotaByBillingPool: { "openai-codex\u0000pb": fresh },
    quotaFreshThisOperation: true, now: 1000,
    quotaReservations: { heldPct: "30", activeAgents: 1 },
  });
  assert.equal(sel.candidates[0].gates.find((g) => g.gate === "quota-policy").status, "unknown");
});

test("GGA: byPool reservations with a pool-less route are unknown, never held=0 pass", () => {
  const sel = selectRoute({
    rows: [srow({ billingPool: undefined })], requirements: { billing: "subscription" },
    quotaEvidenceByDomain: { "openai-codex": { remaining: 80, unit: "percent", acquiredInThisOperation: true } },
    quotaFreshThisOperation: true, now: 1000,
    quotaReservations: { byPool: { "openai-codex\u0000pb": { heldPct: 0 } } },
  });
  assert.equal(sel.candidates[0].gates.find((g) => g.gate === "quota-policy").status, "unknown");
});
