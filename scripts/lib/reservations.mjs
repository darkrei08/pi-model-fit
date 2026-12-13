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

// Sum amounts of still-held leases (#250 explicit evidence verdict).
// R2 (source review): expiry is NOT release. A held lease past its
// deadline stays charged here (counted in expiredCount AND heldPct)
// until the ledger reports a confirmed terminal state: passing the
// deadline alone does not prove the agent stopped consuming or that
// usage was reconciled. Only known terminal states reclaim capacity.
// This reader computes a recommendation input only; it never acquires,
// renews, or releases a lease (the ledger / HerdR admission path owns
// atomicity, not this pure function).
// shortcut: this reader trusts the ledger's `state`; upgrade when leases
// carry usage_recorded.
//
// Verdict contract (JSON-serializable, no Infinity sentinel):
//   { valid: true,  heldPct: <finite number>, ... }  leases fully evaluated
//   { valid: false, heldPct: null, ... }             unknown/malformed
//     evidence: non-array payload, unknown lease state, missing/invalid
//     expiry on a held lease, invalid amount, or (with opts.poolId) a
//     lease that cannot be attributed to the pool. Invalid evidence must
//     fail closed downstream (reservationPolicy treats null heldPct as
//     unverified); it must never be read as heldPct 0 "nothing held".
// R1: the terminal-state set below is a PROVISIONAL SYNTHETIC contract.
// No upstream Keeper lease contract exists yet (verified 2026-12-13:
// Keeper @65449637 has no lease code at all; #265). These names are not
// an established upstream contract; any state outside held+terminal
// fails closed as invalid evidence. Revisit when the shared contract
// (#265) lands. A missing state defaults to "held" (conservative).
// R3 pool/domain attribution (strict): with opts.poolId and/or
// opts.domain required, every present alias (poolId/billingPool/pool,
// domain/billingDomain) must be a non-empty string and all present
// pool aliases must agree; malformed or conflicting attribution is
// invalid evidence, never silently "another pool" (which would discard
// unattributed capacity). A well-formed identity that differs from the
// required pool/domain is genuinely another pool and is skipped. The
// same pool id under a different domain is a different pool.
const HELD_LEASE_STATES = new Set(["held", "active"]);
// Provisional trust: a ledger-EMITTED terminal state (incl. "expired")
// reclaims capacity; deadline passage alone never does (held leases past
// expiresAt stay charged below). Revisit when the authoritative ledger
// contract defines who may emit terminal states.
const TERMINAL_LEASE_STATES = new Set(["released", "expired", "closed", "cancelled", "revoked", "completed"]);
export function heldPctFromLeases(leases, nowMs = Date.now(), opts = {}) {
  let heldPct = 0;
  let activeCount = 0;
  let expiredCount = 0;
  let invalidCount = 0;
  // Residual boundary (source review): a PRESENT but malformed
  // opts.poolId/opts.domain must invalidate the verdict, never silently
  // disable filtering (which would count every pool's leases). Absent
  // or explicitly undefined keys keep the unscoped legacy path.
  const optsMalformed = opts === null || typeof opts !== "object" || Array.isArray(opts)
    || (("poolId" in opts && opts.poolId !== undefined) && !(typeof opts.poolId === "string" && opts.poolId))
    || (("domain" in opts && opts.domain !== undefined) && !(typeof opts.domain === "string" && opts.domain));
  if (optsMalformed || !isFiniteNumber(nowMs)) {
    return { valid: false, heldPct: null, activeCount, expiredCount, invalidCount: 0, reason: "reservation filter opts or nowMs malformed; held leases unknown, never read as unfiltered" };
  }
  const poolId = typeof opts?.poolId === "string" && opts.poolId ? opts.poolId : null;
  const domain = typeof opts?.domain === "string" && opts.domain ? opts.domain : null;
  if (!Array.isArray(leases)) {
    return { valid: false, heldPct: null, activeCount, expiredCount, invalidCount: 0, reason: "leases payload is not an array; held leases unknown, never read as zero held" };
  }
  for (const lease of leases) {
    if (!lease || typeof lease !== "object") { invalidCount += 1; continue; }
    if (poolId !== null) {
      const aliases = [lease.poolId, lease.billingPool, lease.pool].filter((v) => v !== undefined);
      if (aliases.length === 0 || aliases.some((v) => typeof v !== "string" || v === "") || new Set(aliases).size > 1) { invalidCount += 1; continue; }
      if (aliases[0] !== poolId) continue;
    }
    if (domain !== null) {
      const domainAliases = [lease.domain, lease.billingDomain].filter((v) => v !== undefined);
      if (domainAliases.length === 0 || domainAliases.some((v) => typeof v !== "string" || v === "") || new Set(domainAliases).size > 1) { invalidCount += 1; continue; }
      if (domainAliases[0] !== domain) continue;
    }
    const state = String(lease.state ?? "held").toLowerCase();
    if (TERMINAL_LEASE_STATES.has(state)) continue;
    if (!HELD_LEASE_STATES.has(state)) { invalidCount += 1; continue; }
    const expiresAt = Date.parse(lease.expiresAt ?? lease.expires_at ?? "");
    if (!Number.isFinite(expiresAt)) { invalidCount += 1; continue; }
    const amount = lease.amountPct ?? lease.amount;
    if (!isFiniteNumber(amount) || amount < 0) { invalidCount += 1; continue; }
    if (amount === 0) continue;
    // R2: past-deadline held leases stay charged (expiry != release);
    // only terminal states above reclaim capacity.
    if (expiresAt <= nowMs) { expiredCount += 1; heldPct += amount; continue; }
    heldPct += amount;
    activeCount += 1;
  }
  // SYS-01 fail-closed (#250): malformed/unknown evidence yields an
  // explicit invalid verdict with heldPct null (serializable), never
  // Infinity (which JSON.stringify turns into null silently) and never
  // a numeric 0 that a consumer could read as "nothing held".
  // Aggregate overflow (finite amounts summing past Number.MAX_VALUE)
  // is invalid evidence too: valid must never carry a non-finite heldPct
  // that JSON.stringify would silently turn into null.
  const valid = invalidCount === 0 && isFiniteNumber(heldPct);
  return {
    valid,
    heldPct: valid ? heldPct : null,
    activeCount,
    expiredCount,
    invalidCount,
    ...(valid ? {} : { reason: "held lease evidence invalid or unknown; reservation ceiling cannot be evaluated, headroom unknown" }),
  };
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
  // Invalid heldPct is echoed as null, never coerced to 0 in the output:
  // a consumer reading only base.heldPct must not read unknown as zero.
  const base = { heldPct: heldValid ? heldPct : null, activeAgents: agentsValid ? agentsFloor : 1 };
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
