---
name: pi-model-fit
description: "Trigger: new or updated AI models, price or plan changes, model/alias/effort review, GGA reviewer-model selection, CLIProxyAPI model availability or usage, or which model fits a Pi workflow role. Inventories installed and logged-in providers, researches official sources, evaluates context budgets, and recommends model:effort per alias and role with dated local reports."
license: MIT
metadata:
  author: darkrei08
  version: "1.0"
---

## Activation Contract

Use when a provider ships or changes a model or price, when a plan changes, when evaluating context token budgets or compaction thresholds, or when asked which model or effort fits a pi-extensible-workflows alias, role, or GGA review; also use for CLIProxyAPI model discovery and evaluation. Read-only by default: propose edits, never apply them unasked. An explicit user request to update this skill or a named configuration work unit authorizes only that stated surface; never infer permission to change aliases, defaults, credentials, or provider configuration.

Runtime mutation belongs to the deployed `extensions/runtime-model-refresh.mjs` extension, which applies a validated route to the live session and `ha.json`. It exists in the deployed copy only, not in this branch: never treat it as an install step, and never write HA state, aliases, credentials, or provider configuration from here.

## Route Evidence Model

Evaluate a fully qualified route as `provider/model:effort`, not as a model name alone. Keep these states separate:

- **catalog-listed**: present in a public or gateway catalog;
- **Pi-listed**: accepted by the local Pi provider and visible to `pi --list-models`;
- **entitled**: the authenticated account, API key, or subscription explicitly has access to the route;
- **inference-verified**: a bounded, authorized request completed successfully;
- **quota-verified**: the applicable quota scope, reset window, billing boundary, and remaining allowance are known;
- **unverified/unavailable**: any required evidence is missing or the route is not exposed.

A recommendation for a default or automatic role must pass Pi-listed and capability gates. It should also pass entitlement and inference gates when those checks are available. Catalog-listed alone never proves account access, subscription compatibility, successful inference, or quota sustainability. Report each missing gate explicitly instead of collapsing it into `available`.

Current dotenv routing policy: when the exact gateway route is listed, use `cliproxyapi/gpt-5.6-luna:high` as the Luna default and normal deep-work candidate. Keep `gpt-6-luna` as an explicitly named fallback or comparison candidate, not as the default, unless the user separately authorizes that change.

For CLIProxyAPI, treat the gateway's listing and registered limits as authoritative for runtime shape, then inspect authenticated access and billing/quota separately. A direct `opencode-go/*` or native-provider entry never authorizes a `cliproxyapi/go/*` or other gateway alias, and route selection may optimize cost and capability only after the route is proven to consume the intended subscription or API account. Full gateway taxonomy: `references/subscription-gateway-evidence.md`.

## Steps

1. Before any workflow or gentle-ai flow consumes model routing, run `node scripts/preflight.mjs --json --refresh`; treat `reachable`, `unavailable`, and `unknown` as separate states, never select an `unknown` route, and never infer entitlement, inference success, or quota from catalog visibility.
2. From the installed skill root (the directory containing `SKILL.md` and `scripts/`), run `node scripts/inventory.mjs`, then `node scripts/plan.mjs`, `node scripts/catalog.mjs`, and `node scripts/drift.mjs <models.json>`. Read what each reports, which states it cannot prove, and its flags in `references/script-contract.md`. Never print tokens or personal data.
3. Research only providers that are logged in or explicitly requested, using the bounded candidate loop in `references/research-toolchain.md`: at most two targeted passes per unresolved claim, source URL and access date for every material claim, unresolved claims marked `UNVERIFIED`.
4. Evaluate context budget and compaction headroom per route with `references/context-budget.md` and reject budgets below the role floor.
5. Discover and classify CLIProxyAPI routes with `references/subscription-gateway-evidence.md`, keeping catalog state, entitlement, inference health, and quota evidence separate.
6. Inspect the effective GGA route with `references/routing-ownership.md`: record bridge, provider, model, and effort separately, never infer the model from an alias, never inspect credentials.
7. Score with `references/rubric.md`: required capability per role, then the cheapest and fastest usable model meeting the context and output budget, effort as low as evidence allows, scored on the dimensions in `references/subscription-gateway-evidence.md`.
8. Generate the dated report with `node scripts/report.mjs` into `reports/YYYY-MM-DD.md` and static evidence with `node scripts/benchmark.mjs --json`; artifact contents and state semantics are in `references/script-contract.md`. Run `node scripts/skillopt.mjs` only for SkillOpt's staged mock dry-run, which never adopts proposals or edits live skills, aliases, credentials, or provider configuration.

## Research and scraping tool hierarchy

Source ladder, tool roles and boundaries, Judgment-Day research loop, model-family comparison rule, and setup placement: `references/research-toolchain.md`.

## Hard Rules

- For subscription plans, use API prices as a quota-burn proxy only when vendor documentation supports that relationship; otherwise report quota burn as unknown. Verify documented plan limits and weighting. Never invent limits.
- For Pi aliases and roles, recommend only models that `inventory.mjs` lists as available. For GGA, verify availability through its effective bridge/provider; do not infer it from Pi inventory.
- Never label a route `compatible` solely because it appears in a public catalog, a CLIProxyAPI template, or a direct-provider listing. Use `Pi-listed`, `entitled`, `inference-verified`, and `quota-verified` as separate evidence fields.
- If plan or quota status is UNKNOWN, retain the current route and mark the recommendation provisional; do not convert a cheaper-looking model into a default.
- GGA recommendations must be a native or CLIProxyAPI model at the effort recommended for the matching workflow role (for example the `reviewer` role); in a repository that routes GGA through CLIProxyAPI, propose the `cliproxyapi/` mirror of that role, never an unrelated model.
- Context budget compliance: never recommend a model with $\text{maxTokens} < 32\text{K}$ for `developer`, `tests-expert`, or `reviewer`.
- Never substitute a model or model version, provider, bridge, or route because the configured choice is unavailable, rate-limited, or inconvenient without the user's explicit authorization for that specific change. Without authorization, report the limitation and retain the configured choice.
- Keep alias families that mirror each other (for example gateway mirrors of native aliases) consistent. The `native-luna` and `cliproxy-luna` family must point to the same model generation and effort; current policy is 5.6 Luna at high effort.
- Change only alias targets and role `model:` values; never restructure roles or workflows. A report/schema enhancement may add evidence fields and checks, but it must not rewrite provider credentials, live auth, HA state, or workflow ownership.
- Missing or stale evidence means keep the current choice. A failed public catalog fetch is reported as `UNVERIFIED`; it never authorizes a model substitution.

## Decision Gates

| Gate | Condition | Action |
| --- | --- | --- |
| Evidence completeness | Required state missing: preflight route `unknown`, or entitlement, inference, or quota evidence absent | Do not select the route; keep the current choice, mark the recommendation provisional |
| Output floor | `maxTokens` < 32K for `developer`, `tests-expert`, `reviewer`; context < 200K for `researcher` | Reject the route for that role; pick another usable model |
| Drift detected | `drift.mjs` mismatch, a skipped provider, or an absent thinking map | Report the comparison as incomplete, never drift-free; run `--update` only after the user accepts the review |
| Quota exhaustion or 429 | Usage-limit, quota-exhausted, or rate-limit error on the configured route | Report the limitation and retain the configured route; substitute only with explicit authorization for that change. Re-read `reachable`/`unavailable` with `node scripts/preflight.mjs --json --refresh` |
| Entitlement or quota evidence missing | Account, quota scope, reset window, or billing boundary UNKNOWN | Record UNKNOWN, keep the current route, never promote a cheaper-looking model to default |

## Output Contract

Return, in this order:

1. One table row per alias and per role, plus a GGA row when relevant: current and proposed bridge, provider/model, effort, and budget class (context and max-output tier) as separate columns, with route-evidence state, entitlement/quota impact, speed tier, evidence, risk.
2. Per-claim evidence status (`catalog-listed`, `Pi-listed`, `entitled`, `inference-verified`, `quota-verified`, `UNVERIFIED`, `UNKNOWN`) separating vendor claims, independent findings, anecdotal discussion, and gateway observations, each with source URL and read date.
3. The dated report path (`reports/YYYY-MM-DD.md`) and any benchmark or SkillOpt artifact produced.
4. Checks not run and why (no authorized inference probe, unavailable provider or billing endpoint, incomplete drift comparison), with unavailable aliases and unresolved claims listed separately.
5. When the request involves `pi-extensible-workflows`/P-workflow, the responsibility matrix from `references/routing-ownership.md`, with shared concerns marked as coordination points.

## References

- `references/context-budget.md` — context window, output budget, reserve tuning, compaction arithmetic.
- `references/rubric.md` — role floors, speed tiers, effort bias, evidence checklist.
- `references/subscription-gateway-evidence.md` — evidence states, CLIProxyAPI taxonomy, scoring dimensions.
- `references/research-toolchain.md` — source ladder, tool boundaries, bounded research loop.
- `references/script-contract.md` — script behavior, flags, state semantics.
- `references/routing-ownership.md` — GGA bridge inspection, ownership matrix.
- `references/claude-code.md` — Claude Code model and effort settings.
- `references/opencode-go-cliproxyapi-check-2026-10-17.md` — dated gateway control check.
- `references/skillopt-model-fit-directive.md` — research directives, SkillOpt staging boundary.
- `references/pi-permissions-proposal.md` — proposal-only permissions notes.
