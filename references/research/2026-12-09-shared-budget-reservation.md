# Shared-budget reservation and zero-extra-cost enforcement

Wayfinder ticket #101 of map #96, `darkrei08/pi-model-fit`.

Question: how is a shared subscription budget reserved across concurrent agents, and
where exactly does the zero-extra-cost policy stop being advisory and start being
enforced? Directive references WF-027 (shared-budget and overage policy) and WF-034
(zero-extra-cost enforcement boundaries).

Inputs read first: `references/research/2026-12-08-token-capacity.md` (capacity is a
function of model mix; with no measurement, a hard stop at 80 % of the window and the
last 20 % never treated as usable), `references/research/2026-12-08-quota-window-semantics.md`
(anchor plus duration for the short window, calendar or account anchor for the weekly),
`references/research/2026-12-09-country-subscription-catalog.md` (what each plan
publishes), `.ai/decisions/0005-effort-intelligence-boundaries.md` (who owns usage,
quota, scheduling and recommendation).

## Decision 1: the reservation model is a bounded lease in a single-writer ledger

An agent reserves before it starts work, never by assuming the remaining allowance.

```
headroom(account)  = min over windows ( w_remaining )
                     where w_remaining = 0.8 * w_capacity - w_used     # 80 % hard stop
lease              = min( per_task_cap(role), floor(headroom / active_agents_target) )
```

Rules:

1. **Ledger, one writer.** A single ledger per billing domain (one file or one Keeper
   table per account) serializes updates with an atomic write or a file lock. Two agents
   never read the same "remaining" and both assume it.
2. **Invariant.** `sum(held leases) + recorded usage <= 0.8 * capacity` for every window.
   A new lease is refused, not queued past the ceiling, when the invariant would break.
3. **Lease fields.** `lease_id`, `owner` (task, agent, session), `account`, `amount`
   (tokens or the account's own unit), `created_at`, `expires_at`, `state`
   (`held` / `released` / `expired`), `usage_recorded`.
4. **Release.** On completion the ledger records actual usage and returns the
   difference to the pool. A lease never silently grows: an agent that needs more asks
   for a second lease.
5. **Crash.** A lease has a TTL. On expiry the ledger releases only the unreserved part
   when usage is recorded as zero; when usage is unknown it keeps the full lease
   charged until the window resets, because an unaccounted request may have been sent.
   Reclaim is idempotent and logged.
6. **Window selection.** Reserve against the tightest window first (the 5-hour rolling
   window when it is active, then the weekly, then the monthly), because the short
   window is the first constraint a burst hits.
7. **No banking.** Unused allowance of an expired window returns to the provider, not
   to the ledger: reservations do not accumulate across windows.

## Decision 2: ownership

| Concern | Owner | What it decides |
| --- | --- | --- |
| Policy numbers: 80 % ceiling, per-role task cap, conservative defaults | `pi-model-fit` | recommends only, never applies |
| The reservation ledger and recorded usage | CPA Usage Keeper (usage data domain) | holds leases, actual usage, window state |
| Scheduling and admission: which task runs now, how many | Herdr | reads the ledger, refuses or queues |
| Metering: what a request actually consumed | the gateway / provider (CLIProxyAPI, provider usage endpoints) | the only measurement |
| Override and purchase | the operator | a card, a credit, a plan |

Boundary: `pi-model-fit` computes the ceiling and the caps and reads the ledger; it
never writes a lease, never stops a task and never buys a credit. Herdr is the only
admission point. The Keeper is the only writer of the ledger. This keeps ADR 0005
intact: recommendation here, usage there, scheduling in Herdr.

## Decision 3: enforcement table

| Layer | Point | Mode | Who acts |
| --- | --- | --- | --- |
| Advisory | recommendation output names the tightest window, the remaining percent and the route's overage risk | advisory only | `pi-model-fit` prints, nobody is blocked |
| Advisory | a role or alias whose route has no known quota is labelled `UNVERIFIED` | advisory | `pi-model-fit` |
| Hard | no lease available for the invariant | refusal before dispatch; the task waits or fails as `BLOCKED` | Herdr |
| Hard | an agent requests more than its cap in one task | refusal, second lease required | Herdr |
| Hard | a paid fallback when the primary allowance is exhausted and zero-extra-cost is on | refusal | Herdr |
| Hard | free route as the only route of a scheduled job | refusal (a free route may disappear) | Herdr / workflow preparation |
| Provider-side | Antigravity AI Credit Overages setting = `Never` | the provider does not spend credits | operator |
| Provider-side | OpenCode Go `Extra Usage` off | no console-credit spend | operator |
| Provider-side | no credits balance, no auto-reload on the card | no overage possible | operator |
| Provider-side | unknown billing mode | treated as paid (see below) | operator + policy |

The line between advisory and hard is exactly the line between *reading* and *acting*:
anything that would spend an allowance the ledger has not reserved is a hard refusal at
the admission point, and everything that only describes risk is advisory output.

## Decision 4: unknown-data policy

| State | Policy |
| --- | --- |
| **Unknown billing mode** | treat as paid and opaque: no reservation is granted above the conservative floor, and the operator must say `go` explicitly for anything else. Never assume "included". |
| **Unknown quota** | reserve against the most conservative known number (the tightest published window, else the last observed percent), and if nothing is known, limit to one task per account and mark it `UNVERIFIED`. The 80 % hard stop still applies to any observed figure. |
| **Free route** | exempt from reservation (it spends nothing), but `UNVERIFIED`: usable as a fallback, never as the sole route of a scheduled job or an assigned role, and it never counts as headroom for a paid reservation. |
| **Stale window data** | refresh from the provider meter when one exists (OpenCode Go is the only one), else use the last observation and lower the ceiling by one concurrency slot. |

Free is not unlimited, and unknown is not free: a route with an unknown allowance is
budgeted as if it were scarce.

## Failure modes of the algorithm

| Failure | Cause | Handling |
| --- | --- | --- |
| Lost lease | process crash after reserving | TTL reclaim; usage unknown keeps it charged until reset |
| Double spend | two writers or two accounts merged | single-writer ledger, one ledger per account |
| Lease hoarding | an agent reserves the maximum and idles | per-task cap, TTL, and a priority queue in Herdr |
| Starvation | long tasks hold the ceiling | expiry plus FIFO within a priority class |
| Clock skew | `expires_at` computed on different hosts | ledger timestamp is authoritative; leases are compared in monotonic order |
| Stale percent | window reset not observed | refresh from the meter; conservative fallback |
| Wrong capacity | model mix changes the real limit | capacity is a function of mix; the 80 % stop stays until an error is measured |
| Over-reservation | many agents each grab a slice | the invariant is checked on every write, not per agent |
| Provider counts differently | dollars vs tokens vs work units | reserve in the account's own unit, never convert one into another |

## Uncertainties

- Only OpenCode Go exposes a normalized meter; for Codex, Claude and Antigravity the percent is derived from gateway headers or the Keeper's derived windows, so the ledger's used value is an observation with error, not a measurement.
- The per-role task cap has no measured basis yet; it is policy until benchmarks exist.
- Whether the gateway reports a request before or after the provider counts it is not established, so the ledger is conservative by design.
- Windows for Codex are not officially anchored (see the quota-window note), so the expiry of a lease can be later than the provider's own reset.

## Downstream

- The ledger shape is a Keeper change (usage data domain), not a `pi-model-fit` change.
- `pi-model-fit` gains the ceiling and cap values as policy output; #98's roles supply the per-role cap key.
- A Herdr admission check is the only hard enforcement point in the agent path.
