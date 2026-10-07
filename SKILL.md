---
name: pi-model-fit
description: "Trigger: new or updated AI models released, model/alias review, which model or effort for a Pi workflow role, GPT/Claude/Gemini pricing or plan change. Picks the best model and effort per role and alias for the user's plan, from live catalog and web evidence."
license: MIT
---

## Activation Contract

Use when a provider releases or updates a model, when prices or plans change, or when asked which model/effort fits a role or alias. Read-only analysis: propose edits, never apply them unasked.

## Steps

1. Plan: run `node scripts/plan.mjs`. For any `unknown`, ask the user (OpenAI Free/Plus/Pro, Anthropic Pro/Max, Gemini tier). Never print tokens or personal data.
2. Catalog: run `node scripts/catalog.mjs`. `NEW` rows are models not seen before; after the user accepts the review run it with `--update`.
3. Local state: read `~/.pi/agent/pi-extensible-workflows/settings.json` (`modelAliases`), the role files in `pi-extensible-workflows/roles/`, `models.json`, `enabledModels` in `settings.json`.
4. Web: for each candidate (all `NEW` models plus current aliases) search vendor announcements and independent benchmarks (coding/agentic, long context, speed, plan limits). Cite URL and date for every number; mark anything unverified as UNVERIFIED. Prefer primary sources.
5. Score with `references/rubric.md`: required capability per role, then cheapest model that meets it, effort as low as quality allows.
6. Report a table: role/alias, current model:effort, proposed model:effort, price delta, evidence, risk. Do not touch `pi-extensible-workflows` roles' structure: only change alias targets and model/effort values.

## Hard Rules

- Subscription plans bill by quota, not dollars: use API price as a proxy for quota burn and check each plan's model access and limits on the vendor page. Never invent limits.
- Keep every `native-*` alias mirrored by its `cliproxy-*` alias.
- One recommendation per role; name the runner-up only when the evidence is close.
- Stale or missing evidence means "keep current", not a guess.
