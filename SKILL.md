---
name: pi-model-fit
description: "Trigger: new or updated AI models, price or plan changes, model/alias/effort review, GGA reviewer-model selection, CLIProxyAPI model availability or usage, or which model fits a Pi workflow role. Inventories installed and logged-in providers, researches official sources, evaluates context budgets, and recommends model:effort per alias and role with dated local reports."
license: MIT
---

## Activation Contract

Use when a provider ships or changes a model or price, when a plan changes, when evaluating context token budgets or compaction thresholds, or when asked which model or effort fits a pi-extensible-workflows alias, role, or GGA review; also use for CLIProxyAPI model discovery and evaluation. Read-only by default: propose edits, never apply them unasked. An explicit user request to update this skill or a named configuration work unit authorizes only that stated surface; never infer permission to change aliases, defaults, credentials, or provider configuration.

## Plan Inventory Gate

Every fit run starts here, before any model is chosen:

1. **Enumerate the plans first.** List every visible plan in CLIProxyAPI and OpenCode (`scripts/plan.mjs`, `scripts/quota.mjs --table`, `scripts/inventory.mjs`) before selecting a model. A route that cannot be attributed to an enumerated plan is `UNKNOWN`, not a default.
2. **Compare the boundaries.** Record, per plan and per model: billing boundary, published weekly/monthly window, per-model allowance, opaque vs dollar-metered status, context window, max output, effort ladder, and observed usage.
3. **Route to the intended plan.** Prefer CLIProxyAPI subscription models when catalog and route evidence support them; keep direct `opencode-go/*` routes for long-output work where the gateway exposes a smaller output ceiling, and for verified free models.
4. **Quota binds only when published.** A published weekly window is a hard selection constraint; an opaque plan stays `UNKNOWN` and never becomes an invented token number, converted dollar figure, or assumed headroom.
5. **OpenCode policy.** Prefer `opencode-go/deepseek-v4.1-flash` for high-frequency work, `opencode-go/deepseek-v4-pro` for contested or deep reasoning, and the verified free OpenCode Go routes (`opencode-go/beam-free`, `opencode-go/hy4-flash-free`, `opencode-go/iceman-contributor-free`, `opencode-go/longcat-2.5-free`) as explicit fallbacks where capability allows, each with its recorded gate state.
6. **Rollback rule.** When a newer model is reported worse than the one it replaced, lower effort first; roll back to the previous pinned model only when task-matched evidence or strong multi-source feedback supports it. Weak social signal alone is a hypothesis, not proof.
7. **Keep the gates separate.** Entitlement, inference and quota are three independent gates; never merge them into one `available` verdict, and never let a plan inventory step mark a route inference-verified or quota-verified.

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

For CLIProxyAPI, treat the gateway's exact model listing and registered context/output limits as authoritative for runtime shape, then separately inspect authenticated access and billing/quota evidence. A direct `opencode-go/*` or native-provider entry does not authorize a `cliproxyapi/go/*` or other gateway alias. Preserve the provider/plan boundary: route selection must optimize cost and capability only after the route is proven to consume the intended subscription or API account.

## Steps

1. Before any workflow or gentle-ai flow consumes model routing, run `node scripts/preflight.mjs --json --refresh`. It invokes the unfiltered `pi --list-models` command with a bounded timeout, writes a redacted atomic cache, and emits the current role failover matrix. Treat `reachable`, `unavailable`, and `unknown` as separate states; never select an `unknown` route, never reuse a cached snapshot whose probe status is not `ok`, and never infer entitlement, inference success, or quota from catalog visibility.
2. From the installed skill root (the directory containing `SKILL.md` and `scripts/`), run `node scripts/inventory.mjs`. It reports configured auth-provider entries (not proof that each token is still valid), models Pi currently lists with their context window, max output tokens, and thinking capabilities, plus alias/role resolution across both `pi-ext-roles` and legacy workflows (`available: false` means the target is not listed as usable here). Never print tokens or personal data. When gentle-pi is installed, also run `node scripts/agent-routing.mjs --table`: per gentle agent it shows the route projected from the `pi-ext-roles` role mapped in `references/agent-routing.json` and the route gentle-pi actually resolves - a winning repository profile pin first (`<git-common-dir>/gentle-ai/profile-pin.json`, then `<root>/.pi/gentle-ai/profile.json`, also outside Git), then the active profile in `<configHome>/profiles.json` when `models.json` is absent, then `models.json` itself, which gentle-pi re-applies into agent frontmatter and `subagents.json` on every session start and which never reads the alias map. `mismatch` means the two harnesses disagree; `--apply` writes the projection into `<configHome>/models.json` with a dated backup, only after the user authorizes it, and refuses while a pin or active profile is what a launch would read; a Pi restart then materializes it.
3. Run `node scripts/plan.mjs`; it detects OpenAI and Anthropic plan status from `auth.json` and the high-availability `ha.json`, and reports only plan names. Ask the user when either is `unknown`. For Google plan access, ask only when Google models are in scope; this script does not detect Gemini plan tier. Then run `node scripts/quota.mjs --table`: it attributes every configured role route to its billing domain, and to a named plan only when that plan is detectable. A plan it cannot detect is reported as `UNKNOWN`; the script prints the published allowance ceiling when available.
4. Read `references/source-index.json`, `references/parameter-index.json` and `references/provider-index.json` before any recurring refresh. They are the fixed registries for sources, comparison parameters and provider/subscription tiers. Use `references/comparison-table.md` for the subscription-tier and model-family view; per-route values remain in `references/comparison-canon.md`. Run `node scripts/catalog.mjs` (openai-codex, anthropic, google, opencode-go; `--json` adds Pi's accepted thinking levels). `node scripts/drift.mjs <models.json>` compares declared entries with successfully fetched pi.dev providers for base costs, context and present thinking maps. An unavailable provider is skipped, and absent local thinking maps are not checked; inspect output and never call a skipped/incomplete comparison drift-free. The report also cross-checks the indexed public catalogs at [models.dev](https://models.dev/api.json), [LiteLLM's model price map](https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json), and [Pi.dev](https://pi.dev/api/models/providers/); these catalogs are evidence sources, not proof of account access. For Claude Code read `references/claude-code.md`. `NEW` rows are models not seen before; run with `--update` only after the user accepts the review.
5. Research only providers that are logged in or explicitly requested. For each candidate (all `NEW` models plus every model currently used by an alias or role), use a bounded source loop:
   - Use the source order in `references/research-toolchain.md`: HTTP fetch for APIs, RSS, JSON, and static pages; then Firecrawl or Crawl4AI for Markdown/structured extraction and PDFs; then Lightpanda for lightweight JavaScript/CDP pages; then an explicitly authorized BrowserOS or Chromium/Playwright session when real interaction is required. Skip a tool only by naming why it is unnecessary or unsuitable for that source.
   - Read comparison pages in their real state, not from a default render: set the vendor's filters, select the same effort/reasoning level on every side, expand the same columns, and record the exact filter state and URL next to each number. Label a value read from a default view as `default view`; it is not comparable with a filtered read.
   - Put every material cell in the canonical parameter table in `references/comparison-canon.md`. Fill every parameter for every route in scope, or write `UNKNOWN` with the reason. Keep ambiguous vendor claims disputed in the table with both values (for example, a score that differs between the model page and release article); never average them or choose silently.
   - End every refresh by updating `references/model-observations.json` wherever a real measurement was read, then regenerate `node scripts/matrix.mjs --table --aliases`. When the day's read matters, write `reports/<YYYY-MM-DD>-comparison.md`.
   - Require a `Comparison` section containing a comparison table for the routes in scope and an `Open items` list containing every `UNKNOWN`.
   - First check the vendor's model/release page, system card, safety or evaluation report, pricing page, and documented model-list endpoint. Analyze how the release frames the model: headline capability claims, chosen baselines, showcased examples, benchmark selection, disclosed caveats, and safety evidence. Describe observable framing without guessing the vendor's intent. Record claims separately from measured results; capture benchmark task, setup, date, limitations, and whether the result is vendor-reported.
   - Then search for independent benchmark methodology and informed discussion (for example Reddit) about the same specific claims. Treat forum posts as leads or anecdotal evidence, not verified facts. Open the original sources before citing them; distinguish primary, independent, and anecdotal evidence.
   - Make at most two targeted search/read passes per unresolved claim. Stop when evidence is sufficient or mark it UNVERIFIED; do not run open-ended search or scrape loops. Cite source URL and access date for each material claim and number.
   - Cross-check price, context, limits, and reasoning-effort claims against the catalog and API docs. Check plan access/quota on the vendor's plan/help page. Never infer plan limits from API prices.
6. Context Budget and Compaction Evaluation (vekexasia Best Practices):
   - Consult `references/context-budget.md`. For every candidate model, inspect effective `contextWindow` ($C$) and `maxTokens` (max output tokens).
   - Read `references/threshold-policy.json` as the single canonical source for shipped thresholds. Verify compaction trigger headroom: $\text{trigger} = C - \text{reserveTokens}$; the default reserve comes from the policy.
   - Ensure the floor constraint holds: $\text{reserveTokens} \ge \max(\text{maxTokens}, \text{defaults.reserveFloor})$.
   - For long tool-heavy sessions, calculate reserve using the policy trigger targets: $\text{reserveTokens} = C - \lfloor p \times C \rfloor$.
   - Apply the policy's `floorRoles`, role entries and `defaults` as advisory thresholds; below-threshold routes produce `ADVISORY`, not a hard block.
7. CLIProxyAPI Discovery and Analysis:
   - Inspect models registered via CLIProxyAPI using `pi --list-models cliproxyapi` and `scripts/inventory.mjs`.
   - For an authenticated gateway catalog, run `node scripts/cliproxyapi-catalog.mjs --url "$CLIPROXYAPI_MODELS_URL" --token-env CLIPROXYAPI_TOKEN --json`. It normalizes every returned model and upstream provider family without printing credentials. Use `--input` for a redacted fixture or captured catalog.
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
   - Re-read `references/source-index.json`, record each source status (`verified`, `partially_verified`, `unavailable`, or `deployment_specific`), and preserve the access date and caveat in the report.
   - Run `node scripts/report.mjs` to produce a date-stamped markdown report in `reports/YYYY-MM-DD.md` (e.g. `reports/2026-10-08.md`).
   - The report captures the environment snapshot, provider availability, source access status and URLs, full CLIProxyAPI and native catalog analysis, context budget calculations, alias/role cross-checks, role-by-role recommendations, and GGA reviewer fit for future reference.
   - Run `node scripts/benchmark.mjs --json` for credentials-free static route/context evidence and comparison with up to two prior dated reports. It must mark inference and latency `NOT RUN` without an authorized probe and quota `UNKNOWN` when billing evidence is absent.
   - Run `node scripts/health-probe.mjs --json` for one bounded no-tool probe per canonical primary when live classification is authorized. It requires an exact nonce, model echo, effort echo and complete finish reason; it reports per billing family and exits 2 on any `UNKNOWN`. It never writes settings, matrix, HA groups or credentials.
   - Run `node scripts/skillopt.mjs` only for SkillOpt's staged mock dry-run. It emits the evidence record described by `scripts/skillopt-evidence.json` instead of echoing runner output, and it never adopts staged proposals or edits live skills, aliases, credentials, or provider configuration.
11. Report one table row per alias and per role, plus a GGA row when relevant: current and proposed bridge, provider, model, and effort as separate fields; include route-evidence state, entitlement/quota impact, context budget safety, speed tier, evidence, and risk. Separate vendor claims, independent findings, anecdotal discussion, and gateway observations; list unavailable aliases and unresolved claims separately.
12. When the request involves `pi-extensible-workflows`/P-workflow, include a responsibility matrix: P-workflow owns durable orchestration, sequencing, budgets, checkpoints, worktrees and retries, and since v6 `pi-ext-roles` owns role prompts, role resources and role-to-alias resolution through its preparation hook - workflows carry no role or alias code, so a workflow with `role` but without the roles extension silently ignores it; `pi-ext-roles` also owns the `modelAliases` map that every other Pi consumer resolves against; Gentle AI/gentle-pi owns ODD clarification, task tracking, delegation discipline, memory, and native review, plus its own agent definitions and routing authority (`<configHome>/models.json`, which it materializes into agent frontmatter and `subagents.json` on every session start, and which wins over `default_model`), none of which reads `pi-ext-roles` or resolves its aliases, so gentle-pi routes are projected from that same alias map by `scripts/agent-routing.mjs`; note that the two review roles `review-refuter` and `review-validator` are provider-mediated and intentionally have no agent file, so never report them as stale keys. GGA owns its provider bridge and staged Git pre-commit/CI gate. Mark shared concerns (model selection, approvals, retries, review) as coordination points, not duplicated ownership. Do not let model-fit silently mutate any of those systems.

## Allowance-aware routing

A route is `provider/model:effort`, served by exactly one billing domain. Read [`references/plan-quota-matrix.md`](references/plan-quota-matrix.md) and [`references/plan-allowances.json`](references/plan-allowances.json) before recommending a route, then apply these rules:

1. **Attribute the route.** Native `opencode-go/*` and gateway `cliproxyapi/go/*` both spend the OpenCode Go key; `cliproxyapi/gpt-*` spends the Codex account; `cliproxyapi/gemini-*` spends one of the Antigravity accounts; `cliproxyapi/claude-*` and `anthropic/*` spend Anthropic. Keep the prefix because it is evidence of the paying account, not cosmetic.
2. **Separate ceiling from quota.** A vendor-published monthly USD allowance is a ceiling, not a token quota. Convert it only with the vendor's own published per-request estimate, and label the result an estimate. A plan that publishes nothing is `UNKNOWN`; never derive a token number for it from API prices.
3. **Use the billing domain as evidence, not an automatic routing override.** The active policy is CLIProxyAPI-only role assignment; never silently switch a role to a native provider because its allowance is easier to state. Record the billing chokepoint and keep unknown quota unknown.
4. **Effort follows the authorized role matrix and its evidence.** Raising effort multiplies reasoning tokens, which bill as output on every provider. Keep the configured effort until a user-authorized matrix refresh proves a replacement; do not infer a cheaper route from a public price.
5. **Respect published price windows.** When a model has peak and off-peak prices, batch roles (SkillOpt, research stacks, backfills) belong in the off-peak window; note the window in the recommendation without changing active aliases automatically.
6. **Keep the output floor.** Active developer, tests-expert, and reviewer routes must meet the 32K output floor. Native OpenCode Go may be recorded as a candidate or manual override, but is not an active role assignment in the CLIProxyAPI-only matrix.

## Canonical matrix application

A refresh that is authorized to apply the matrix must update exactly these surfaces, discovered again from live state before editing:

1. `/root/.pi/agent/settings.json`;
2. the matching Pi settings file under `/root/git/personale/dotenv`;
3. the active workflow alias source reported by `inventory.mjs` (currently `pi-ext-roles/settings.json`), plus any registered workflow that actually hardcodes a `model:` option. If the workflow package has no hardcoded model options, report that fact and do not invent edits;
4. the gentle-pi routing authority `<configHome>/models.json` reported by `agent-routing.mjs`, only through its `--apply` path and only after the user authorizes the projection, so a gentle agent is never left on a stale route while its role moved. Writing `subagents.json` or agent frontmatter directly is pointless: gentle-pi overwrites both from `models.json` at the next session start. When a repository profile pin or an active profile supplies the routing, `models.json` is not read there: project that profile instead, which is why `--apply` refuses.

Before writing, create a dated sibling backup for every target. Keep the settings blocks identical between local and dotenv. Do not edit credentials, `auth.json`, `ha.json`, provider configuration, or workflow ownership.

Bulk refresh and periodic search must build the alias map once from the final per-role `provider/model:thinking` decisions. `scripts/recommend-periodic.mjs` uses `buildProposedAliases` for that reason: a proposal withdrawn during the independence check cannot remain in the generated `settings.json` diff, and one alias is written at most once. Consumers such as `pi-ext-roles`, `pi-extensible-workflows` and `pi-herdr-orchestration` resolve role aliases from that single map; do not add a second copy of a role or effort assignment in another rules file. The one exception is a derived projection into a consumer that cannot read the map at all: gentle-pi stores `provider/model` only and never resolves aliases, so `scripts/agent-routing.mjs --apply` regenerates its `models.json` routing authority from the same aliases, and gentle-pi materializes that file into agent frontmatter and `subagents.json`. Treat only `models.json` as generated output, never hand-edit the materialized copies, and re-run the report after any alias change.

For every applied alias or role route, enforce all of these gates:

- The route is exactly `provider/model:thinking`; for CLIProxyAPI the provider is `cliproxyapi`, never `kilo`.
- The model ID is present in the current Pi catalog and, for CLIProxyAPI, in `enabledModels`; the chosen thinking level is supported by the catalog map and `modelThinkingLevels`.
- The route is visible to `pi --list-models`, passes the role context/output floor, and has a named billing domain and plan. Catalog presence alone is not entitlement or inference proof.
- Compare candidates against current provider release status, context/output limits, prices, effort levels, deprecations, and subscription windows. Prefer the cheapest/fastest route that clears the role and use the lowest sufficient effort, but do not replace an active CLIProxyAPI assignment with a native provider on allowance grounds alone; note a native route as a manual candidate instead.
- Respect explicit exclusions from the directive or human, including models that would consume the shared quota disproportionately. Never enable or assign an excluded model; keep a compatibility alias only when it resolves to an approved, catalog-listed fallback.

After editing, run JSON parsing, `preflight`, `inventory`, `matrix --table --aliases`, and an alias-resolution check. Run one bounded smoke call per distinct selected model only when the directive authorizes inference, and report state, latency/cost evidence, and every remaining UNKNOWN. Never infer quota or entitlement from a successful smoke call.

## Directives

Durable task directives live in [`directives/`](directives). This repository had no dedicated directive folder, so that folder is the declared home for new directives. [`directives/cliproxyapi-live-sync.md`](directives/cliproxyapi-live-sync.md) defines live CLIProxyAPI detection and the price/model sync; run `node scripts/cliproxyapi-sync.mjs` before changing a route, and keep its dated output under `references/gateway-sync/`. Cost, benchmark and quota criteria stay in the Prompt System references (`prompts/model-fit-refresh.md`, `references/comparison-canon.md`, `references/plan-quota-matrix.md`).

Repository memory, when a root has `.ai/`, is checked by `node scripts/memory-arbitration.mjs [root]`. It reports a `CONTRADICTION` for a precedence or authoritative-root claim that disagrees with `.ai/decisions/`, and for a decision the directives or conventions cite but do not have. Exit 0 means the memory agrees, 1 means a contradiction, 2 means no `.ai/` at that root. The check is read-only: it does not rewrite memory, and it does not own runtime compaction.

## Commands

These prompt templates ship in [`prompts/`](prompts) and are linked into the active harness prompt directory. They are deterministic entry points over the scripts above; they never mutate aliases, roles or credentials.

| Command | Does | Determinism |
|---|---|---|
| `/model-fit-refresh [scope]` | full refresh: preflight, inventory, catalogs, drift, plan/quota, bounded market research, dated report | research runs a model; scripts are deterministic |
| `/model-fit-roles` | role → route → effort → context/output → floor table | pure script output |
| `/model-fit-plan` | plan/allowance matrix for the configured routes | pure script output + reference doc |

## Terminal rendering contract

Every table this skill prints must fit the terminal. Render through `scripts/lib/table.mjs`: a column that does not fit is dropped by priority or truncated with `…`, never wrapped; prose wraps on word boundaries and an over-long word is cut. Every script that prints a table (`matrix`, `quota`, `usage`, `prices`, `inventory`, `doctor`, `benchmark`) accepts `--width N` and otherwise uses `process.stdout.columns`, with a floor of 20 columns, so a narrow Herdr pane stays readable and the output can be pasted into a Markdown report unchanged. A value that a column drop removed stays available in `--json`. Width is measured in characters, not bytes: `…` and currency symbols are one column each. `scripts/width.test.mjs` runs the real renderers at 120/100/80/60/45/30 and fails on any line that exceeds the request. The `/pi-model-fit` detail view draws the same box as the menu (`frame` and `layoutText` in the same module), pages 12 lines at a time with a `page i/n` footer, and asks the scripts for a width four columns narrower than the terminal (never below their 20-column floor) so a table lands inside the box instead of being clipped by it. It loads the content at the width the panel actually renders, not at a guessed terminal width.

## Observed usage versus the published window

`node scripts/usage.mjs --table` reads the local Pi session logs (`~/.pi/agent/sessions/**/*.jsonl`) and reports, per route, the tokens and API-equivalent cost drawn in the last 5 hours, day, week and month, then compares each billing domain against the window its vendor publishes: dollars against `opencode-go`'s 20/50/100 windows, and `opaque` for a plan that publishes no token quota. Effort is not recorded in those logs, so it is reported as absent rather than inferred. Use it before assigning a role to a route on a shared plan: the domain column shows where two roles compete for the same window.

## Research and scraping tool hierarchy

Use `references/research-toolchain.md` for the reusable source-routing design. Follow this order: HTTP fetch for APIs, RSS, JSON, and static pages; Firecrawl or Crawl4AI for Markdown/structured extraction and PDFs; Lightpanda for lightweight JavaScript/CDP pages; then an explicitly authorized BrowserOS or Chromium/Playwright session when real page interaction is required. Name why whenever a tool is skipped.

`node scripts/doctor.mjs` keeps liveness and capability as separate states: `up` means the port answers, while capability is one real request of the work the layer exists to do (Crawl4AI `POST /md` with `CRAWL4AI_API_TOKEN`, Playwright `POST /scrape`, Scrape01 `GET /api/summary`). A layer can be live and still unusable, so never cite a layer from a liveness probe alone, and never print the token. The probe page is `https://example.com`: it proves transport, extraction and authorization, not source coverage. Respect robots, rate limits, terms, authentication boundaries, and side-effect controls.

Read vendor comparison pages in their real state: set filters, use the same effort/reasoning level on every side, expand the same columns, and record exact filter state and URL beside the numbers. Mark default-view values as `default view`; they are not comparable to filtered values. Put every material cell for every parameter listed in `references/comparison-canon.md` in that table, using `UNKNOWN` plus its reason when unavailable. Preserve conflicting vendor claims as disputed with both values; do not average or silently select one. At the end of a refresh, update `references/model-observations.json` wherever a real measurement was read, then run `node scripts/matrix.mjs --table --aliases`. When the day's read matters, write `reports/<YYYY-MM-DD>-comparison.md`. The report must include a `Comparison` section with a table for the routes in scope and an `Open items` list containing every `UNKNOWN`.

For Judgment-Day-style research, apply independent discover/extract/normalize/deduplicate/verify/skeptic/score/report stages. The existing `judgment-day` skill supplies adversarial two-view logic; it is not itself a web scraper. Record source URL, source type, date, exact claim, model/effort, task setup, limitations, plan/billing boundary, and confidence.

When comparing model generations in one family, never rank by version number alone. Use task-matched benchmarks, official limits, effort support, measured speed/usage, context/output headroom, reliability, and independent community evidence. Installation of these tools is a separate work unit; do not add browser binaries or credentials to `pi-packages.txt`.

## Hard Rules

- For subscription plans, use API prices as a quota-burn proxy only when vendor documentation supports that relationship; otherwise report quota burn as unknown. Verify documented plan limits and weighting. Never invent limits.
- For Pi aliases and roles, recommend only models that `inventory.mjs` lists as available. For GGA, verify availability through its effective bridge/provider; do not infer it from Pi inventory.
- Never label a route `compatible` solely because it appears in a public catalog, a CLIProxyAPI template, or a direct-provider listing. Use `Pi-listed`, `entitled`, `inference-verified`, and `quota-verified` as separate evidence fields.
- If plan or quota status is UNKNOWN, retain the current route and mark the recommendation provisional; do not convert a cheaper-looking model into a default.
- GGA recommendations must use the CLIProxyAPI model assigned to the matching workflow role (for example the `reviewer` role); do not introduce a native-provider GGA route or an unrelated model.
- Context budget compliance comes from `references/threshold-policy.json`: apply `floorRoles`, `roles` and `defaults` as advisory thresholds, never as hidden hard blocks.
- Never substitute a model or model version, provider, bridge, or route because the configured choice is unavailable, rate-limited, or inconvenient without the user's explicit authorization for that specific change. Without authorization, report the limitation and retain the configured choice.
- Keep active aliases role-named and direct: `<role>-model` (or the established role name such as `tests-expert`) resolves to one `cliproxyapi/...` route. Keep ordered account/model failover in HA groups, not in native-, provider-, or model-family alias duplicates.
- Change role alias targets, role `model:` values, and credentials-free HA example entries only when the user authorizes the matrix change. Never rewrite provider credentials, live auth, `ha.json`, or workflow ownership.
- Missing or stale evidence means keep the current choice. A failed public catalog fetch is reported as `UNVERIFIED`; it never authorizes a model substitution.
- Never state a token quota a vendor does not publish. Dollar allowances, request estimates and API prices are three different numbers; converting one into another without an explicit vendor formula is fabrication.
- Never recommend a route without naming the billing domain and its plan. Report the concentration risk when several role families share a single-account domain, but do not reroute them on that basis alone: the active matrix stands until the user authorizes a change.
- Keep `prompts/` and the harness prompt directory in sync with one physical copy per template; a template deleted from the repository must not keep answering the slash command.
