---
description: Show which subscription pays for each route, its published allowance, and the effort policy
argument-hint: "[domain, e.g. opencode-go|openai-codex|google-antigravity|anthropic]"
---
Work in the pi-model-fit skill root: `/root/git/personale/pi.dev/pi-model-fit`.

Focus domain: ${1:-all}.

1. Read `references/plan-quota-matrix.md` and `references/plan-allowances.json`.
2. Run `node scripts/plan.mjs` and `node scripts/quota.mjs --table` (`--plan` instead of `--table` for the JSON snapshot).
3. Print, in this order:
   - the domain table from `quota.mjs` verbatim;
   - one line per domain: default effort and the condition that justifies raising it, taken from the reference;
   - every domain whose plan is `UNKNOWN`, with the exact command or login that would resolve it (`pi --auth anthropic`, the vendor usage screen, `--plan` for the Anthropic profile endpoint).

Rules:
- Dollar allowances, per-request estimates and API prices stay three separate numbers. Never convert one into the other unless the vendor publishes the formula.
- Never invent a token quota for an opaque plan (Codex Plus/Pro, Claude Max, Antigravity).
- If the focus domain is not configured locally, say that instead of substituting another domain.
