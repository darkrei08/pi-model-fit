// Shared-budget reservation policy (W5-05, design:
// references/research/2026-12-09-shared-budget-reservation.md Decision 1/2).
// pi-model-fit computes the ceiling and caps only: it READS held leases
// (written by the Keeper ledger, admitted by Herdr) and never writes one.
// Pure and bounded: same input -> same verdict, no I/O, no clock reads
// except the caller-supplied nowMs default.

export const RESERVATION_CEILING_USED_PCT = 80;

// SYS-01 strict boundary: only finite numbers are numbers. No Number()
// coercion anywhere below: null/""/true/"80" are invalid evidence, and
// invalid evidence is UNVERIFIED, never silently zero headroom/held.
const isFiniteNumber = (v) => typeof v === "number" && Number.isFinite(v);

// Sum amounts of still-held leases. Expired leases are reclaimed here on
// READ (idempotent): a lease past expires_at with no recorded usage is not
// held; unknown usage keeps it charged is a ledger-writer rule, so callers
// pass only leases the ledger still reports as held. shortcut: this reader
// trusts the ledger's `state`; upgrade when leases carry usage_recorded.
export function heldPctFromLeases(leases, nowMs = Date.now()) {
  let heldPct = 0;
  let activeCount = 0;
  let expiredCount = 0;
  let invalidCount = 0;
  for (const lease of Array.isArray(leases) ? leases : []) {
    if (!lease || typeof lease !== "object") { invalidCount += 1; continue; }
    const state = String(lease.state ?? "held").toLowerCase();
    if (state !== "held" && state !== "active") continue;
    const expiresAt = Date.parse(lease.expiresAt ?? lease.expires_at ?? "");
    if (Number.isFinite(expiresAt) && expiresAt <= nowMs) { expiredCount += 1; continue; }
    const amount = lease.amountPct ?? lease.amount;
    if (!isFiniteNumber(amount) || amount < 0) { invalidCount += 1; continue; }
    if (amount === 0) continue;
    heldPct += amount;
    activeCount += 1;
  }
  // SYS-01 fail-closed: a malformed held lease must never vanish into
  // extra headroom. heldPct is poisoned to Infinity so any downstream
  // reservationPolicy(heldPct) is unverified even if invalidCount is ignored.
  return { heldPct: invalidCount > 0 ? Infinity : heldPct, activeCount, expiredCount, invalidCount };
}

// lease = min(per_task_cap, floor(net_headroom / active_agents_target))
// net_headroom = max(0, tightest_remaining - 20 reserve points) - heldPct
// The 20 points are the invariant sum(held)+used <= 80% of capacity:
// remaining is percent-of-capacity left, so headroom to the ceiling is
// remaining - (100 - 80). Tightest window first: min over all windows.
export function reservationPolicy({ entry, heldPct = 0, activeAgents = 1, perTaskCapPct = undefined, nowMs = undefined } = {}) {
  void nowMs;
  const heldValid = isFiniteNumber(heldPct) && heldPct >= 0;
  const agentsFloor = isFiniteNumber(activeAgents) ? Math.floor(activeAgents) : NaN;
  const agentsValid = isFiniteNumber(activeAgents) && agentsFloor >= 1;
  const capProvided = perTaskCapPct !== undefined;
  const capValid = !capProvided || (isFiniteNumber(perTaskCapPct) && perTaskCapPct > 0);
  const base = { heldPct: heldValid && heldPct > 0 ? heldPct : 0, activeAgents: agentsValid ? agentsFloor : 1 };
  const reservationInputInvalid = heldValid && agentsValid && capValid ? null
    : `reservation inputs invalid (heldPct=${String(heldPct)}, activeAgents=${String(activeAgents)}, perTaskCapPct=${String(perTaskCapPct)}); unknown held/agents/cap is never treated as zero (UNVERIFIED)`;
  if (!entry || typeof entry !== "object") {
    return { ...base, state: "unverified", tightestRemainingPct: null, tightestWindow: null, headroomPct: null, netHeadroomPct: null, leaseCapPct: 0, singleTaskOnly: true, reason: "no quota evidence; unknown quota limits to one task per account (UNVERIFIED), never assumed free" };
  }
  if (entry.exhausted === true) {
    return { ...base, state: "refused", tightestRemainingPct: 0, tightestWindow: null, headroomPct: 0, netHeadroomPct: 0, leaseCapPct: 0, singleTaskOnly: false, reason: "quota exhausted; no reservation against this account" };
  }
  // SYS-01: invalid reservation inputs fail closed AFTER the authoritative
  // exhausted branch above and BEFORE any grant arithmetic below.
  if (reservationInputInvalid) {
    return { ...base, state: "unverified", tightestRemainingPct: null, tightestWindow: null, headroomPct: null, netHeadroomPct: null, leaseCapPct: 0, singleTaskOnly: true, reason: reservationInputInvalid };
  }
  const rawWindows = Array.isArray(entry.windows) ? entry.windows : [];
  const windows = rawWindows.map((w) => ({ key: w?.key ?? null, remainingPct: isFiniteNumber(w?.remainingPercent) ? w.remainingPercent : NaN }));
  // Strict incomplete-set rule (wave-3 B): a window without a usable
  // remainingPercent is an unknown, potentially tighter, window. Discarding
  // it could grant against a roomy monthly while the short window binds.
  if (windows.some((w) => !Number.isFinite(w.remainingPct) || w.remainingPct < 0 || w.remainingPct > 100)) {
    return { ...base, state: "unverified", tightestRemainingPct: null, tightestWindow: null, headroomPct: null, netHeadroomPct: null, leaseCapPct: 0, singleTaskOnly: true, reason: "quota window set is incomplete or out of range (remainingPercent must be 0-100 for every window); unknown quota limits to one task per account (UNVERIFIED)" };
  }
  let tightestRemainingPct = null;
  let tightestWindow = null;
  if (windows.length) {
    const tightest = windows.reduce((a, b) => (b.remainingPct < a.remainingPct ? b : a));
    tightestRemainingPct = tightest.remainingPct;
    tightestWindow = tightest.key;
  } else if (entry.unit === "percent" && isFiniteNumber(entry.remaining) && entry.remaining >= 0 && entry.remaining <= 100) {
    // Percent-of-capacity scale only, and only when the entry declares
    // unit=percent: a token/currency balance in `remaining` is not a
    // percent and must never mint a lease. Normalized quota entries set
    // unit="percent" whenever remaining is a percent (wave-3 contract).
    tightestRemainingPct = entry.remaining;
  }
  if (tightestRemainingPct === null) {
    return { ...base, state: "unverified", tightestRemainingPct: null, tightestWindow, headroomPct: null, netHeadroomPct: null, leaseCapPct: 0, singleTaskOnly: true, reason: "quota evidence carries no remaining percent; unknown quota limits to one task per account (UNVERIFIED)" };
  }
  const reservePoints = 100 - RESERVATION_CEILING_USED_PCT;
  const headroomPct = Math.max(0, tightestRemainingPct - reservePoints);
  const netHeadroomPct = Math.max(0, headroomPct - base.heldPct);
  if (netHeadroomPct <= 0) {
    return { ...base, state: "refused", tightestRemainingPct, tightestWindow, headroomPct, netHeadroomPct, leaseCapPct: 0, singleTaskOnly: false, reason: `reservation ceiling reached: tightest remaining=${tightestRemainingPct}% leaves ${headroomPct} points above the ${RESERVATION_CEILING_USED_PCT}% used ceiling, held leases already consume ${base.heldPct}` };
  }
  let leaseCapPct = Math.floor(netHeadroomPct / base.activeAgents);
  if (capProvided) leaseCapPct = Math.min(leaseCapPct, Math.floor(perTaskCapPct));
  if (leaseCapPct <= 0) {
    return { ...base, state: "refused", tightestRemainingPct, tightestWindow, headroomPct, netHeadroomPct, leaseCapPct: 0, singleTaskOnly: false, reason: `net headroom ${netHeadroomPct} points cannot be split across ${base.activeAgents} active agents` };
  }
  return { ...base, state: "granted", tightestRemainingPct, tightestWindow, headroomPct, netHeadroomPct, leaseCapPct, singleTaskOnly: false, reason: `lease cap ${leaseCapPct}% of capacity (tightest remaining=${tightestRemainingPct}%${tightestWindow ? ` window=${tightestWindow}` : ""}, ceiling ${RESERVATION_CEILING_USED_PCT}% used, held=${base.heldPct}, agents=${base.activeAgents})` };
}
