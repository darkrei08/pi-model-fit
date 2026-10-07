---
name: pi-model-fit
description: "Trigger: new or updated AI models, price or plan changes, model/alias/effort review, which model fits a Pi workflow role. Inventories installed and logged-in providers, researches official sources, and recommends model:effort per alias and role."
license: MIT
---

## Activation Contract

Use when a provider ships or changes a model or price, when a plan changes, or when asked which model or effort fits a pi-extensible-workflows alias or role. Read-only: propose edits, never apply them unasked.

## Steps

1. Inventory: `node scripts/inventory.mjs`. It reports which harnesses are installed, which Pi providers are logged in, which models are usable, and what each alias and role resolves to (`available: false` means the target cannot run here).
2. Plan: `node scripts/plan.mjs`. For any `unknown`, ask the user (OpenAI Free/Plus/Pro, Anthropic Pro/Max, Gemini tier). Never print tokens or personal data.
3. Catalog: `node scripts/catalog.mjs` (openai-codex, anthropic, google, opencode-go; `--json` adds the thinking levels Pi accepts per model). Drift: `node scripts/drift.mjs <models.json>` compares a local Pi `models.json` with pi.dev and exits 1 on any price, context or level mismatch. For Claude Code read `references/claude-code.md`. `NEW` rows are models not seen before; run with `--update` once the user accepts the review.
4. Official research, only for providers that are logged in or requested. For each candidate (all `NEW` models plus every model currently used by an alias or role):
   - Price, context, limits, recommended reasoning effort: the vendor's model and pricing pages and API/model-list endpoints. Cross-check against the catalog and flag disagreements.
   - Plan access and quota: the vendor's plan or help page for the user's plan.
   - Quality: the vendor announcement plus independent benchmarks for agentic coding and long context.
   Cite URL and read date for every number. Unverified means UNVERIFIED and never drives a change.
5. Score with `references/rubric.md`: required capability per role, then the cheapest usable model that meets it, effort as low as evidence allows.
6. Report one table row per alias and per role: current model:effort, proposed model:effort, price delta, evidence, availability, risk. List aliases whose target is unavailable separately.

## Hard Rules

- Subscription plans bill by quota: use API price as a proxy for quota burn and verify plan limits on the vendor page. Never invent limits.
- Only recommend models that `inventory.mjs` shows as available, or say what login is missing.
- Keep alias families that mirror each other (for example gateway mirrors of native aliases) consistent.
- Change only alias targets and role `model:` values; never restructure roles or workflows.
- Missing or stale evidence means keep the current choice.
