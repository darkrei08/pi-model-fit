# Delivery confidence: sent-declared is not verified

Date: 2026-12-09. Ticket: #103 (map #91).

## Question

`delivery` blocked 12 of 15 roles because the backend's applied effort is unobservable. May
the ranking use the effort the gateway sent, and under which rules?

## Evidence

- The gateway debug log records the post-clamp effort it put on the wire: 40 sent rows,
  0 verified (`node scripts/rank-check.mjs`).
- CLIProxyAPI translates the requested effort into the upstream request
  (`internal/translator/openai/openai/responses/openai_openai-responses_request.go`) and its
  usage accounting records reasoning token counts
  (`sdk/cliproxy/usage/accounting.go`), but nothing records or echoes the applied level.
- The route catalog declares the reasoning levels each model supports
  (`references/gateway-sync/2026-12-09/catalog.json`, `effort`).
- Before: `roles=15 assigned=3 insufficient=12`. After: `roles=15 assigned=15
  insufficient=0`, of which 12 are assigned at `delivery=declared` and 0 at `verified`.

## Decision

Four confidence levels in `scripts/lib/delivery.mjs` (`CONFIDENCE`):

1. `verified` - a backend-applied observation exists. Satisfies the floor.
2. `declared` - a sent row exists **and** the route's own catalog declares the assigned
   level. Satisfies the floor, labeled: the backend's honoring is still unobserved.
3. `sent` - a sent row exists but the route does not declare that level. Does not satisfy.
4. `none` - no delivery evidence. Does not satisfy.

Eligibility rules:

- A role with `needsReasoning` still requires `thinking: true`, the context floor, the output
  floor and the declared effort ladder. Nothing mandatory was weakened.
- `declared` is never reported as `verified`. `rank-check` prints `delivery=<level>` on every
  ordered candidate and appends "Delivery is sent-declared ... the backend application is
  unverified" to the explanation.
- A later verified carrier upgrades the same row; `sent` without a declared level stays a
  failure with the `delivery_sent_unverified` code.

## What this does not claim

It does not claim the backend applied the level, and it does not replace #92's finding that
no such carrier exists in this stack. It separates "we saw the level leave the gateway and the
route says it supports it" from "the backend honored it", and makes the difference visible
instead of collapsing both into an unassignable role.
