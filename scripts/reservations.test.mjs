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

test("heldPctFromLeases: expired/released leases are reclaimed on read, held ones sum", () => {
  const now = Date.parse("2026-12-12T00:00:00Z");
  const r = heldPctFromLeases([
    { amountPct: 10, state: "held", expiresAt: "2026-12-12T01:00:00Z" },
    { amountPct: 5, state: "active", expiresAt: "2026-12-11T23:00:00Z" },
    { amountPct: 7, state: "released", expiresAt: "2026-12-12T01:00:00Z" },
    { amountPct: 3, state: "held", expiresAt: "2026-12-12T02:00:00Z" },
  ], now);
  assert.equal(r.heldPct, 13);
  assert.equal(r.activeCount, 2);
  assert.equal(r.expiredCount, 1);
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

test("GGA: byPool reservations with a pool-less route are unknown, never held=0 pass", () => {
  const sel = selectRoute({
    rows: [srow({ billingPool: undefined })], requirements: { billing: "subscription" },
    quotaEvidenceByDomain: { "openai-codex": { remaining: 80, unit: "percent", acquiredInThisOperation: true } },
    quotaFreshThisOperation: true, now: 1000,
    quotaReservations: { byPool: { "openai-codex\u0000pb": { heldPct: 0 } } },
  });
  assert.equal(sel.candidates[0].gates.find((g) => g.gate === "quota-policy").status, "unknown");
});
