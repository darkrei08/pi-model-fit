---
name: pi-model-fit
description: "Trigger: new or updated AI models, price or plan changes, model/alias/effort review, GGA reviewer-model selection, CLIProxyAPI model availability or usage, or which model fits a Pi workflow role. Inventories installed and logged-in providers, researches official sources, evaluates context budgets, and recommends model:effort per alias and role with dated local reports."
license: MIT
---

## Activation Contract

Use when a provider ships or changes a model or price, when a plan changes, when evaluating context token budgets or compaction thresholds, or when asked which model or effort fits a pi-extensible-workflows alias, role, or GGA review; also use for CLIProxyAPI model discovery and evaluation. Read-only by default: propose edits, never apply them unasked. An explicit user request to update this skill or a named configuration work unit authorizes only that stated surface; never infer permission to change aliases, defaults, credentials, or provider configuration.

## Route Evidence Model

Evaluate a fully qualified route as `provider/model:effort`, not as a model name alone. Keep these states separate:

- **catalog-listed**: present in a public or gateway catalog;
- **Pi-listed**: accepted by the local Pi provider and visible to `pi --list-models`;
- **entitled**: the authenticated account, API key, or subscription explicitly has access to the route;
- **inference-verified**: a bounded, authorized request completed successfully;
- **quota-verified**: the applicable quota scope, reset window, billing boundary, and remaining allowance are known;
- **unverified/unavailable**: any required evidence is missing or the route is not exposed.

A recommendation for a Pi-managed default or automatic role must pass Pi-listed and capability gates. GGA is separate: validate its effective bridge/provider with the GGA-specific procedure below instead of applying the Pi inventory gate. Both paths should pass entitlement and inference gates when those checks are available. Catalog-listed alone never proves account access, subscription compatibility, successful inference, or quota sustainability. Report each missing gate explicitly instead of collapsing it into `available`.

Current dotenv routing policy: when the exact gateway route is listed, use `cliproxyapi/gpt-5.6-luna:high` as the Luna default and normal deep-work candidate. Keep `gpt-6-luna` as an explicitly named fallback or comparison candidate, not as the default, unless the user separately authorizes that change.

For CLIProxyAPI, treat the gateway's exact model listing and registered context/output limits as authoritative for runtime shape, then separately inspect authenticated access and billing/quota evidence. A direct `opencode-go/*` or native-provider entry does not authorize a `cliproxyapi/go/*` or other gateway alias. Preserve the provider/plan boundary: route selection must optimize cost and capability only after the route is proven to consume the intended subscription or API account.

## Provider diversification and research-tool directive

- For quota-sensitive model-fit work, audit the exact provider/account/billing domains before changing routing. Count active gateway credentials and inspect routing strategy without printing secrets; round-robin across several credentials is useful but does not prove independent subscription quotas.
- Prefer `CLIProxyAPI primary -> native provider fallback` when the user authorizes diversification. A native route is a separate failure domain only when its provider, account, endpoint, and billing boundary are separately verified. Keep gateway and native route evidence distinct.
- Use the local research hierarchy in this order: HTTP/fetch for stable APIs and RSS; Firecrawl for search and bounded extraction; Crawl4AI for crawler-oriented Markdown/structured page extraction; Lightpanda for lightweight JavaScript/CDP pages when layout and screenshots are unnecessary; authorized BrowserOS or Chromium + Playwright only for stateful, authenticated, interactive or compatibility-required workflows.
- For a full model-fit report, exercise every relevant service in the Docker Compose research stack and record each service used plus each available service excluded and the reason. Do not force BrowserOS, Lightpanda, or Chromium/Playwright when the source and verification task do not require their capabilities.
- Treat Firecrawl, Crawl4AI, Lightpanda, BrowserOS, and Playwright/Chromium as data-access tools, not model providers and not quota failovers. Record source type, access date, task setup, limitations, and whether a result is official, independent, or anecdotal.
- A requested 300K context target is **supported-only**: use it only when the exact local route catalog proves `contextWindow >= 300000`. Never rewrite provider metadata or compaction arithmetic to claim 300K for a 272K route; keep effective runtime limits authoritative and report unsupported targets explicitly.
- If plan, entitlement, inference, or quota evidence is unknown, audit first and keep the current primary route. After an explicit policy decision, update only Pi-listed routes, then run fresh preflight, config checks, and effort/context validation before applying runtime HA state.

## Steps

1. Before any workflow or gentle-ai flow consumes model routing, run `node scripts/preflight.mjs --json --refresh`. It invokes the unfiltered `pi --list-models` command with a bounded timeout, writes a redacted atomic cache, and emits the current role failover matrix. Treat `reachable`, `unavailable`, and `unknown` as separate states; never select an `unknown` route, and never infer entitlement, inference success, or quota from catalog visibility.
2. From the installed skill root (the directory containing `SKILL.md` and `scripts/`), run `node scripts/inventory.mjs`. It reports configured auth-provider entries (not proof that each token is still valid), models Pi currently lists with their context window, max output tokens, and thinking capabilities, plus alias/role resolution across both `pi-ext-roles` and legacy workflows (`available: false` means the target is not listed as usable here). Never print tokens or personal data.
3. Run `node scripts/plan.mjs`; it detects OpenAI and Anthropic plan status only. Ask the user when either is `unknown`. For Google plan access, ask only when Google models are in scope; this script does not detect Gemini plan tier.
4. Run `node scripts/catalog.mjs` (openai-codex, anthropic, google, opencode-go; `--json` adds Pi's accepted thinking levels). `node scripts/drift.mjs <models.json>` compares declared entries with successfully fetched pi.dev providers for base costs, context and present thinking maps. An unavailable provider is skipped, and absent local thinking maps are not checked; inspect output and never call a skipped/incomplete comparison drift-free. The report also cross-checks the bounded public catalogs at [models.dev](https://models.dev/api.json), [LiteLLM's model price map](https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json), and [Pi.dev](https://pi.dev/api/models/providers/); these catalogs are evidence sources, not proof of account access. For Claude Code read `references/claude-code.md`. `NEW` rows are models not seen before; run with `--update` only after the user accepts the review.
5. Research only providers that are logged in or explicitly requested. For each candidate (all `NEW` models plus every model currently used by an alias or role), use a bounded source loop:
   - First check the vendor's model/release page, system card, safety or evaluation report, pricing page, and documented model-list endpoint. Analyze how the release frames the model: headline capability claims, chosen baselines, showcased examples, benchmark selection, disclosed caveats, and safety evidence. Describe observable framing without guessing the vendor's intent. Record claims separately from measured results; capture benchmark task, setup, date, limitations, and whether the result is vendor-reported.
   - Then search for independent benchmark methodology and informed discussion (for example Reddit) about the same specific claims. Treat forum posts as leads or anecdotal evidence, not verified facts. Open the original sources before citing them; distinguish primary, independent, and anecdotal evidence.
   - Make at most two targeted search/read passes per unresolved claim. Stop when evidence is sufficient or mark it UNVERIFIED; do not run open-ended search or scrape loops. Cite source URL and access date for each material claim and number.
   - Cross-check price, context, limits, and reasoning-effort claims against the catalog and API docs. Check plan access/quota on the vendor's plan/help page. Never infer plan limits from API prices.
6. Context Budget and Compaction Evaluation (vekexasia Best Practices):
   - Consult `references/context-budget.md`. For every candidate model, inspect effective `contextWindow` ($C$) and `maxTokens` (max output tokens).
   - Verify compaction trigger headroom: $\text{trigger} = C - \text{reserveTokens}$. Default reserve is 16,384 tokens.
   - Ensure the floor constraint holds: $\text{reserveTokens} \ge \max(\text{maxTokens}, 16384)$.
   - For long tool-heavy sessions, calculate reserve targeting an 80–85% trigger: $\text{reserveTokens} = C - \lfloor p \times C \rfloor$.
   - Enforce output constraints: never recommend models with $\text{maxTokens} < 32\text{K}$ (e.g. 8.2K on Claude 3.5 Haiku / 3.7 Sonnet) for code generation, test authoring, or review roles (`developer`, `tests-expert`, `reviewer`).
7. CLIProxyAPI Discovery and Analysis:
   - Inspect models registered via CLIProxyAPI using `pi --list-models cliproxyapi` and `scripts/inventory.mjs`.
   - Treat gateway model catalog and registered context/output limits as authoritative over upstream marketing claims.
   - Classify models by speed tier (Flash / High Throughput vs Balanced vs Deep Reasoning / Frontier).
   - Evaluate quota burn vs native provider OAuth, especially when native accounts suffer from token refresh expiration.
   - If the gateway exposes an authenticated user/access or billing endpoint, record accessible-model status, key scope, billing period, spend/limit, reset windows, and provider/model group restrictions without printing keys. If those endpoints are unavailable, mark entitlement and quota UNKNOWN.
   - Distinguish route health from catalog presence: record bounded inference success, latency, timeout/retry behavior, tool/structured-output support, cache behavior, and provider error class when an authorized probe exists. Do not probe automatically when the user has not authorized inference.
   - Treat a gateway prefix, alias, or static config entry as a routing declaration, not proof that the upstream account can serve the model.
8. For GGA commit/PR review, inspect `.gga`, any `GGA_PROVIDER` override, and the repository hook/bridge named by that configuration. Record bridge, provider, model and effort separately; do not infer the effective model from an alias or inspect credentials. For a Pi-backed bridge, verify the model with `pi --list-models <provider>`; otherwise use the provider's documented read-only model listing. If no such check exists, mark availability UNVERIFIED. Compare official model documentation with independent code-review/bug-detection evaluations, matching task and harness where possible; general coding scores are not code-review scores. Treat Reddit/Hacker News reports as anecdotal and harness-specific. Weigh review quality and false-positive risk against cost, latency and documented quota weighting; mark quota UNKNOWN when no source establishes it. Do not silently replace a rate-limited model or change persistent GGA configuration. A one-run override requires the user's explicit authorization for that specific substitution; otherwise retain the configured model.
9. Score with `references/rubric.md`: required capability per role, then the cheapest and fastest usable model meeting context and output budget requirements, effort as low as evidence allows. Add these dimensions before choosing a winner:
   - **route correctness**: exact provider, gateway prefix, model ID, and effort level;
   - **entitlement/quota**: subscription or API account, scope, reset period, concurrency, and unknowns;
   - **reliability**: successful inference rate, timeout/error classes, retry/failover behavior, and latency;
   - **task fit**: tools, structured output, images, reasoning controls, coding/review evidence, and context shape;
   - **operational cost**: token price only when it maps to the user's billing boundary, otherwise quota burn UNKNOWN;
   - **context economics**: compaction reserve, expected tool-heavy turn length, cache reuse, and output headroom;
   - **independence**: for review or failover, avoid selecting the same failure domain as the writer unless explicitly intended.
10. Generate and save the local dated update report:
   - Run `node scripts/report.mjs` to produce a date-stamped markdown report in `reports/YYYY-MM-DD.md` (e.g. `reports/2026-10-08.md`).
   - The report captures the environment snapshot, provider availability, source access status and URLs, full CLIProxyAPI and native catalog analysis, context budget calculations, alias/role cross-checks, role-by-role recommendations, and GGA reviewer fit for future reference.
   - Run `node scripts/benchmark.mjs --json` for credentials-free static route/context evidence and comparison with up to two prior dated reports. It must mark inference and latency `NOT RUN` without an authorized probe and quota `UNKNOWN` when billing evidence is absent.
   - Run `node scripts/skillopt.mjs` only for SkillOpt's staged mock dry-run. It never adopts staged proposals or edits live skills, aliases, credentials, or provider configuration.
11. Report one table row per alias and per role, plus a GGA row when relevant: current and proposed bridge, provider, model, and effort as separate fields; include route-evidence state, entitlement/quota impact, context budget safety, speed tier, evidence, and risk. Separate vendor claims, independent findings, anecdotal discussion, and gateway observations; list unavailable aliases and unresolved claims separately.
12. When the request involves `pi-extensible-workflows`/P-workflow, include a responsibility matrix: P-workflow owns durable orchestration, sequencing, budgets, checkpoints, worktrees, retries, and model-alias resolution; `pi-ext-roles` owns role prompts and role model assignments; Gentle AI/gentle-pi owns ODD clarification, task tracking, delegation discipline, memory, and native review; GGA owns its provider bridge and staged Git pre-commit/CI gate. Mark shared concerns (model selection, approvals, retries, review) as coordination points, not duplicated ownership. Do not let model-fit silently mutate any of those systems.
13. **Runtime model refresh extension**: `extensions/runtime-model-refresh.mjs` registers a `/model-fit-refresh` command and a `session_start` hook on the Pi extension host. On invocation it forces `runPreflight({ refresh: true })`, validates the artifact fail-closed, resolves the selected route through Pi's model registry, applies the reachable `provider`/`model`/`effort` to the active Pi session, and persists normalized reachable HA entries into `ha.json` via a bounded exclusive lock and atomic read-modify-write that preserves unrelated keys. Call `registerRuntimeModelRefresh(pi, { haPath, loadArtifact?, withLock? })` from an extension loader; all dependencies are injectable for deterministic testing. The extension rejects without pre-application state mutation when the artifact is stale or malformed, probe status is not `ok`, the selected group is missing/blocked/unready, the route is not `reachable`, the model is absent from Pi's registry, or the HA lock/configuration is unavailable. If persistence fails after application, it preserves the previous HA file and attempts to restore the previous session model and effort, reporting rollback failure explicitly. It never modifies provider credentials, Pi alias configuration, or settings outside `ha.json`'s `groups` key. Pi Workflow retains ownership of durable orchestration, retries, and worktrees. See `references/runtime-model-refresh.md` for installation, coexistence, rollback, and live verification.

## Reusable efficiency and research prompt pack

The user-provided token-efficiency directive is reusable guidance, not routing evidence:

> I want to minimize token usage without affecting performance or accuracy. Be concise and omit unrelated information. For a batch of changes, test once at the end of the batch rather than after every individual change, unless an intermediate check is required to avoid compounding errors. Use the smallest sufficient model and effort; increase effort only after a concrete failure or unresolved uncertainty.

For future catalog and update work, use these prompts:

- `Before implementation, produce a concise phased plan, identify assumptions and ask only the questions needed to remove real ambiguity.`
- `Compare exact provider/model:effort routes for each role. Separate current configuration, catalog evidence, entitlement, inference, quota, benchmark evidence, and anecdotal claims. Do not change defaults.`
- `Refresh only changed or currently used routes. Use bounded official and independent-source passes, cite access dates, stop at sufficient evidence, and mark unresolved claims UNVERIFIED.`
- `Use higher effort only for a named high-risk role, a concrete failure, or unresolved evidence; do not infer that extra effort improves quality without task-matched evidence.`
- `If visual fidelity is the question, make one approved mockup/prototype first, then implement it; do not use image generation as a substitute for requirements or runtime verification.`

Community claims about model percentages, speed, quota savings, or escalation thresholds are anecdotal hypotheses. They can prioritize research but cannot establish route availability, quality, cost, quota, or defaults.

## Research and scraping tool hierarchy

Use `references/research-toolchain.md` for the reusable source-routing design:

`HTTP (fetch/curl) -> crawler (Crawl4AI or Firecrawl) -> browser (Lightpanda or BrowserOS) -> Chromium + Playwright/Puppeteer fallback`.

Use HTTP first for APIs, RSS, JSON, and static pages. Use Crawl4AI or Firecrawl for Markdown, structured extraction, crawl/map/search, and PDFs. Use Lightpanda for lightweight JavaScript/CDP work; use BrowserOS only for explicitly authorized logged-in interactive sessions. Fall back to full Chromium/Playwright when compatibility or visual verification requires it. Respect robots, rate limits, terms, authentication boundaries, and side-effect controls.

For Judgment-Day-style research, apply independent discover/extract/normalize/deduplicate/verify/skeptic/score/report stages. The existing `judgment-day` skill supplies adversarial two-view logic; it is not itself a web scraper. Record source URL, source type, date, exact claim, model/effort, task setup, limitations, plan/billing boundary, and confidence.

When comparing model generations in one family, never rank by version number alone. Use task-matched benchmarks, official limits, effort support, measured speed/usage, context/output headroom, reliability, and independent community evidence. Installation of these tools is a separate work unit; do not add browser binaries or credentials to `pi-packages.txt`.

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
