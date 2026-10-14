---
name: pi-model-fit
description: "Trigger: new or updated AI models, price or plan changes, model/alias/effort review, GGA reviewer-model selection, CLIProxyAPI model availability or usage, or which model fits a Pi workflow role. Inventories installed and logged-in providers, researches official sources, evaluates context budgets, and recommends model:effort per alias and role with dated local reports."
license: MIT
---

## Activation Contract

Use when a provider ships or changes a model or price, when a plan changes, when evaluating context token budgets or compaction thresholds, or when asked which model or effort fits a pi-extensible-workflows alias, role, or GGA review; also use for CLIProxyAPI model discovery and evaluation. Read-only: propose edits, never apply them unasked.

## Steps

1. From the installed skill root (the directory containing `SKILL.md` and `scripts/`), run `node scripts/inventory.mjs`. It reports configured auth-provider entries (not proof that each token is still valid), models Pi currently lists with their context window, max output tokens, and thinking capabilities, plus alias/role resolution across both `pi-ext-roles` and legacy workflows (`available: false` means the target is not listed as usable here). Never print tokens or personal data.
2. Run `node scripts/plan.mjs`; it detects OpenAI and Anthropic plan status only. Ask the user when either is `unknown`. For Google plan access, ask only when Google models are in scope; this script does not detect Gemini plan tier.
3. Run `node scripts/catalog.mjs` (openai-codex, anthropic, google, opencode-go; `--json` adds Pi's accepted thinking levels). `node scripts/drift.mjs <models.json>` compares declared entries with successfully fetched pi.dev providers for base costs, context and present thinking maps. An unavailable provider is skipped, and absent local thinking maps are not checked; inspect output and never call a skipped/incomplete comparison drift-free. The report also cross-checks the bounded public catalogs at [models.dev](https://models.dev/api.json), [LiteLLM's model price map](https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json), and [Pi.dev](https://pi.dev/api/models/providers/); these catalogs are evidence sources, not proof of account access. For Claude Code read `references/claude-code.md`. `NEW` rows are models not seen before; run with `--update` only after the user accepts the review.
4. Research only providers that are logged in or explicitly requested. For each candidate (all `NEW` models plus every model currently used by an alias or role), use a bounded source loop:
   - First check the vendor's model/release page, system card, safety or evaluation report, pricing page, and documented model-list endpoint. Analyze how the release frames the model: headline capability claims, chosen baselines, showcased examples, benchmark selection, disclosed caveats, and safety evidence. Describe observable framing without guessing the vendor's intent. Record claims separately from measured results; capture benchmark task, setup, date, limitations, and whether the result is vendor-reported.
   - Then search for independent benchmark methodology and informed discussion (for example Reddit) about the same specific claims. Treat forum posts as leads or anecdotal evidence, not verified facts. Open the original sources before citing them; distinguish primary, independent, and anecdotal evidence.
   - Make at most two targeted search/read passes per unresolved claim. Stop when evidence is sufficient or mark it UNVERIFIED; do not run open-ended search or scrape loops. Cite source URL and access date for each material claim and number.
   - Cross-check price, context, limits, and reasoning-effort claims against the catalog and API docs. Check plan access/quota on the vendor's plan/help page. Never infer plan limits from API prices.
5. Context Budget and Compaction Evaluation (vekexasia Best Practices):
   - Consult `references/context-budget.md`. For every candidate model, inspect effective `contextWindow` ($C$) and `maxTokens` (max output tokens).
   - Verify compaction trigger headroom: $\text{trigger} = C - \text{reserveTokens}$. Default reserve is 16,384 tokens.
   - Ensure the floor constraint holds: $\text{reserveTokens} \ge \max(\text{maxTokens}, 16384)$.
   - For long tool-heavy sessions, calculate reserve targeting an 80–85% trigger: $\text{reserveTokens} = C - \lfloor p \times C \rfloor$.
   - Enforce output constraints: never recommend models with $\text{maxTokens} < 32\text{K}$ (e.g. 8.2K on Claude 3.5 Haiku / 3.7 Sonnet) for code generation, test authoring, or review roles (`developer`, `tests-expert`, `reviewer`).
6. CLIProxyAPI Discovery and Analysis:
   - Inspect models registered via CLIProxyAPI using `pi --list-models cliproxyapi` and `scripts/inventory.mjs`.
   - Treat gateway model catalog and registered context/output limits as authoritative over upstream marketing claims.
   - Classify models by speed tier (Flash / High Throughput vs Balanced vs Deep Reasoning / Frontier).
   - Evaluate quota burn vs native provider OAuth, especially when native accounts suffer from token refresh expiration.
7. For GGA commit/PR review, inspect `.gga`, any `GGA_PROVIDER` override, and the repository hook/bridge named by that configuration. Record bridge, provider, model and effort separately; do not infer the effective model from an alias or inspect credentials. For a Pi-backed bridge, verify the model with `pi --list-models <provider>`; otherwise use the provider's documented read-only model listing. If no such check exists, mark availability UNVERIFIED. Compare official model documentation with independent code-review/bug-detection evaluations, matching task and harness where possible; general coding scores are not code-review scores. Treat Reddit/Hacker News reports as anecdotal and harness-specific. Weigh review quality and false-positive risk against cost, latency and documented quota weighting; mark quota UNKNOWN when no source establishes it. Do not silently replace a rate-limited model or change persistent GGA configuration. A one-run override requires the user's explicit authorization for that specific substitution; otherwise retain the configured model.
8. Score with `references/rubric.md`: required capability per role, then the cheapest and fastest usable model meeting context and output budget requirements, effort as low as evidence allows.
9. Generate and save the local dated update report:
   - Run `node scripts/report.mjs` to produce a date-stamped markdown report in `reports/YYYY-MM-DD.md` (e.g. `reports/2026-10-08.md`).
   - The report captures the environment snapshot, provider availability, source access status and URLs, full CLIProxyAPI and native catalog analysis, context budget calculations, alias/role cross-checks, role-by-role recommendations, and GGA reviewer fit for future reference.
10. Report one table row per alias and per role, plus a GGA row when relevant: current and proposed bridge, provider, model, and effort as separate fields; include price/quota impact, context budget safety, speed tier, evidence, availability, and risk. Separate vendor claims, independent findings, anecdotal discussion, and gateway observations; list unavailable aliases and unresolved claims separately.

## Hard Rules

- For subscription plans, use API prices as a quota-burn proxy only when vendor documentation supports that relationship; otherwise report quota burn as unknown. Verify documented plan limits and weighting. Never invent limits.
- For Pi aliases and roles, recommend only models that `inventory.mjs` lists as available. For GGA, verify availability through its effective bridge/provider; do not infer it from Pi inventory.
- GGA recommendations must be a native or CLIProxyAPI model at the effort recommended for the matching workflow role (for example the `reviewer` role); in a repository that routes GGA through CLIProxyAPI, propose the `cliproxyapi/` mirror of that role, never an unrelated model.
- Context budget compliance: never recommend a model with $\text{maxTokens} < 32\text{K}$ for `developer`, `tests-expert`, or `reviewer`.
- Never substitute a model or model version, provider, bridge, or route because the configured choice is unavailable, rate-limited, or inconvenient without the user's explicit authorization for that specific change. Without authorization, report the limitation and retain the configured choice.
- Keep alias families that mirror each other (for example gateway mirrors of native aliases) consistent.
- Change only alias targets and role `model:` values; never restructure roles or workflows.
- Missing or stale evidence means keep the current choice. A failed public catalog fetch is reported as `UNVERIFIED`; it never authorizes a model substitution.
