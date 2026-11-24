# Repo-specific directives

> Operator directives that apply only to this repository. Keep them imperative
> and testable.

## Always

- Run the focused test file, then `node --test scripts/*.test.mjs`, then `git diff --check` before calling a change done.
- Keep every table inside `scripts/lib/table.mjs` and honor `--width N`.
- Keep liveness, capability, entitlement, inference and quota as separate reported states.
- Record a durable decision in `.ai/decisions/` when it changes an evidence gate, a route or an ownership boundary.
- Update the registry that owns a fact in the same change that uses the fact.

## Authorization

- Route substitution is authorized only for the change named in `.ai/decisions/0001-wayfinder-implementation.md`: the control roles may move from `cliproxyapi/gemini-3.8-flash-high` to `cliproxyapi/gemini-4-hydrogen-xhigh`. That authorization is per-change and does not generalize.
- Every other alias, role `model:` value or reviewer slot change needs explicit operator authorization, recorded before the edit.
- DeepSeek routes stay unchanged.

## Never

- Never edit `auth.json`, `ha.json`, provider configuration, aliases or role `model:` values outside an authorization recorded in `.ai/decisions/`.
- Never print, log or commit a token, API key, password or session secret.
- Never treat an `up` probe as proof a layer can do its work.
- Never convert a published dollar allowance into a token quota, or a catalog listing into entitlement.
- Never rewrite a dated report or a past `references/gateway-sync/<date>/` snapshot.
- Never adopt a SkillOpt proposal without a separate explicit decision.

## Backup contract

- Backup is owned by the gateway stack domain, not this repository: a local restic repository under `data/backups`, a protected local password, 30-day retention, and a verified restore drill. "Local + drill" is the accepted option.
- This repository records the contract and cites drill evidence; it does not run backups, hold the restic password, or store backup data.
- A backup without a completed restore drill is unverified, and is reported as `unproven`, never as done.

## Language

- Reply to the operator in Italian. Code, comments, identifiers, commits, reports, ADRs and this memory are English.
