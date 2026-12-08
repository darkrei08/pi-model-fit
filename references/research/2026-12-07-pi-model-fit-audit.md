# pi-model-fit capability audit for an effort-aware recommendation engine

## Research question

What does `pi-model-fit` actually do today - its architecture, commands, scripts, reference registries, tests, scoring and effort handling - and which capabilities must be preserved, extended, consolidated or deprecated before an effort-aware recommendation engine is designed? (Wayfinder research ticket #67, map #66, `darkrei08/pi-model-fit`.)

The ticket body was not fetched (no network in this assignment); the question above was supplied verbatim by the delegating task. Everything else in this document is read from the checkout at the commit below.

## Sources consulted

- Repository root `SKILL.md`, `README.md`, `AGENTS.md`, `GLOSSARY.md`, `CONTRIBUTING.md`, `REPORT.md`, `package.json`, `action.yml`.
- Every top-level `scripts/*.mjs` (29 production scripts) and the sibling `scripts/*.test.mjs` (30 files), plus `scripts/lib/table.mjs`; `scripts/skillopt-evidence.json`.
- `extensions/pi-model-fit.ts`; `prompts/model-fit-plan.md`, `prompts/model-fit-refresh.md`, `prompts/model-fit-roles.md`.
- All of `references/*.json` and `references/*.md`, `references/benchmarks/2026-11-21/*`, `references/contradiction-resolutions/2026-11-21.json`, `references/gateway-sync/<date>/catalog.json`.
- `.ai/CONTEXT.md`, `.ai/conventions.md`, `.ai/directives.md`, `.ai/todo.md`, `.ai/problems.md`, `.ai/changelog.md`, `.ai/manifest.yml`, `.ai/decisions/0001-*.md`, `.ai/decisions/0004-*.md`.
- `docs/adr/0001-provider-inventory-source-of-truth.md`, `docs/adr/periodic-model-fit-playbook.md`, `docs/agents/workflow-precedence.md`.
- Relevant `odd/tasks/*.md`: `sol-model-effort-benchmark-20261121`, `periodic-model-fit-recommendation-20261121`, `threshold-policy-centralization-20261129`, `model-fit-benchmarks-skillopt`, `wayfinder-implementation-20261124`, `wayfinder-map-tickets-20261129`.
- Commands run: `git rev-parse --short HEAD`, `git status --short --branch`, `git ls-files`, `npm test` (188/188 pass), `node scripts/package-check.mjs` (pass), and read-only `node -e` inspections of JSON registries.

No file was modified except this findings file. No install, no network request, no git branch or commit.

## Repositories, versions and commits

| Repository | Worktree | Branch | HEAD | Package version | Read on |
|---|---|---|---|---|---|
| `darkrei08/pi-model-fit` | `/root/.herdr/worktrees/pi-model-fit/evolution` | `evolution` | `510aa5f` | `0.4.11` (`package.json:3`) | 2026-12-08 session clock; ticket dated 2026-12-07 |

- `git status --short --branch` at read time: clean tracked tree, with untracked `references/gateway-sync/2026-12-06/`, `references/research/` (a sibling ticket's findings) and `reports/2026-12-06.md`.
- 244 tracked files. Node engine `>=22` (`package.json:12-14`); no runtime npm dependencies (`package.json` has no `dependencies`).
- The only repository in scope. External systems named by the code (Pi, CLIProxyAPI, `pi-ext-roles`, gentle-pi, GGA) were not inspected in this task; their live state is outside this checkout.

## Files and symbols

### Entry points and commands

| Command | Implementation | Current responsibility | Models effort today? |
|---|---|---|---|
| `/pi-model-fit` | `extensions/pi-model-fit.ts:145` `registerCommand` | Interactive submenu: toolchain check, role matrix, subscriptions/quotas with effort policy, observed usage, price sync, dated research, latest report. Paged 12-line panel. | Displays effort (`matrix`, `quota`) and prints the effort policy (`effortSummary`, `extensions/pi-model-fit.ts:92-104`); makes no effort decision. |
| `/model-fit-roles` | `prompts/model-fit-roles.md` | Runs `inventory.mjs --table` then `quota.mjs --table`; adds at most three flag lines. | Displays resolved effort per role; no recommendation. |
| `/model-fit-plan [domain]` | `prompts/model-fit-plan.md` | Prints the quota domain table, each domain's default effort/raise condition from `references/plan-quota-matrix.md`, and every `UNKNOWN` plan. | Displays the prose effort policy; no per-route effort choice. |
| `/model-fit-refresh [scope]` | `prompts/model-fit-refresh.md` | Full refresh: plan inventory gate, evidence scripts, bounded research loop, registry updates, dated report. | Collects the effort ladder and applies the rollback rule ("lower effort first"); does not compute an effort recommendation. |

### Production scripts (`scripts/`, 29 files + `lib/table.mjs`)

Effort column legend: **none** = no effort concept; **parse/display** = reads or prints effort but does not decide; **catalog** = reads accepted effort levels; **measured** = uses per-effort measurements; **verify** = checks an effort echo; **policy** = encodes an effort rule.

| Script | Current responsibility (symbol) | Effort today |
|---|---|---|
| `agent-routing.mjs` | Projects the `pi-ext-roles` alias behind each gentle-pi agent into `<configHome>/models.json`; reports drift against profiles/pins; `--apply` writes with backup (`parseRoute`, `buildRoutingReport`, `effectiveGentleRoute`). | parse/display; carries `thinking` through the projection and clears stale effort (`projectEntry`). |
| `benchmark.mjs` | Credentials-free static benchmark snapshot: route shape, Pi-listed, context/output budget, history comparison (`buildBenchmarkSnapshot`, `renderBenchmarkMarkdown`). | parse/display; builds `model:effort` route strings and a per-route `effort` field, but no effort scoring. |
| `cache-audit.mjs` | Reads a Pi session JSONL, fingerprints the stable prompt prefix, reports requests, cache tokens and invalidation reasons (`analyzeSessionEntries`, `stablePrefixFingerprint`). | observes; records `thinkingLevel`, maps `thinking_level_change` to `reasoning_effort_changed` (`cache-audit.mjs:44,84-85,97,105`). |
| `catalog.mjs` | Lists pi.dev models/prices for four providers and flags new ones (`--update` baseline in `~/.cache/pi-model-fit/seen.json`). | catalog; prints `thinkingLevelMap` levels (`catalog.mjs:19-22`). |
| `cliproxyapi-catalog.mjs` | Normalizes an authenticated CLIProxyAPI `/v1/models` catalog across upstream families (`normalizeCatalog`, `classifyProvider`, `safeUrl`). | catalog; normalizes `reasoning_levels` into `effort` (`cliproxyapi-catalog.mjs:75`). |
| `cliproxyapi-sync.mjs` | Live gateway detection plus dated model/price snapshot (`sync`, `buildPriceIndex`, `selectPriceRows`). | catalog; records `supported_reasoning_levels` (`cliproxyapi-sync.mjs:25-26`). |
| `doctor.mjs` | Probes the research stack per layer, separates liveness from capability, returns a verdict (`layers`, `capabilityProbes`, `computeVerdict`). | none. |
| `drift.mjs` | Compares a local Pi `models.json` against pi.dev for price, context and thinking-level drift; exit 1 on drift. | catalog; compares `thinkingLevelMap` (`drift.mjs:23`). |
| `health-probe.mjs` | One bounded no-tool probe per canonical primary; requires exact nonce, model echo, effort echo and finish reason; exits 2 on `UNKNOWN` (`parseProbeRoute`, `classifyProbe`, `buildHealthSnapshot`). | verify; passes `--thinking <effort>` and rejects an effort-echo mismatch (`health-probe.mjs:135,225`). |
| `history.mjs` | Parses dated reports and compares current roles with up to two prior versions (`parseHistorySnapshot`, `compareHistory`). | none (role rows carry model only). |
| `inventory.mjs` | Reports providers, Pi-listed models with context/output/thinking metadata, and resolved aliases/roles (`resolve`, `--table`). | parse/display; resolves `provider/model:effort` through alias chains, outermost effort wins (`inventory.mjs:64-79`). |
| `matrix.mjs` | Joins roles/aliases, billing domain, allowance, prices and observed speed into one table (`buildMatrixRows`, `renderMatrix`). | display + measured; shows exact or single-labelled per-effort speed/TTFT from `model-observations.json` (`matrix.mjs:24-40,78-79`). |
| `memory-arbitration.mjs` | Checks `.ai/` directives/conventions for contradictions with decisions; exit 1 on contradiction. | none. |
| `opencode-go-fit.mjs` | Reads the authenticated gateway catalog, filters free OpenCode Go entries, scores them against role requirements (`filterFreeOpenCodeGo`, `recommendRoles`). | policy; role suitability rejects a model when a reasoning role's required effort is not in its reasoning levels (`opencode-go-fit.mjs:163-178`). |
| `package-check.mjs` | Validates package manifest resources, files and exclusions (`readPackage`, `validatePackage`). | none. |
| `plan-status.mjs` | Reads local OAuth metadata and derives the OpenAI plan (`detectOpenAIPlan`, `openaiPlanFromJwt`). | none. |
| `plan.mjs` | CLI wrapper printing OpenAI and Anthropic plan names only. | none. |
| `preflight.mjs` | Bounded `pi --list-models` probe, redacted atomic cache, provider states and HA failover matrix (`parseModelList`, `parseRoute`, `buildSnapshot`). | parse/display; HA entries keep an effort suffix (`preflight.mjs:63`). |
| `prices.mjs` | Compares local routed-model prices against models.dev, LiteLLM and pi.dev; distinguishes a peak-price catalog quote (`comparePrices`, `buildPriceRows`). | none; prices are per model, not per effort. |
| `quota.mjs` | Attributes each role route to one billing domain and plan and prints the published allowance ceiling (`attributeDomain`, `allowanceFor`, `buildQuotaSnapshot`). | parse/display; prints effort but allowance is keyed by model, not effort (`quota.mjs:143,192`). |
| `recommend-periodic.mjs` | Generates a weekly/monthly proposal from the 2026-11-21 measured benchmark: type -> `route:effort`, writer/reviewer independence, proposed canon and alias diffs; never writes canonical files (`selectControl`, `buildProposedAliases`, `main`). | measured decision; the only script that selects an effort from measured model x effort results. Hardcodes `MEASUREMENT_DATE = "2026-11-21"` and that benchmark directory (`recommend-periodic.mjs:25,232-236`). |
| `report-helpers.mjs` | `chooseAvailable` (no unavailable fallback) and `formatRoute` (`model:effort` or `UNVERIFIED`). | parse/display. |
| `report.mjs` | Builds the dated Markdown/JSON report: source status, provider inventory, context budgets, aliases/roles, HA matrix, GGA, comparison, open items, static benchmark. | parse/display; role rows keep the current route and effort, or `UNKNOWN`; no candidate search (`report.mjs:179,199-200`). |
| `role-routes.mjs` | Normalizes role routes and loads the role -> HA group map (`normalizeRoleRoute`, `loadRoleGroupMap`). | parse; splits a trailing `:effort` suffix (`role-routes.mjs:5,7-15`). |
| `skill-parity.mjs` | Compares the repo tree with the deployed Pi skill; `--refresh` copies one way with backups (`compareSkillTrees`, `refreshSkillCopy`). | none. |
| `skillopt.mjs` | Runs only read-only SkillOpt mock dry-runs and emits a safe evidence record/memory directive (`parseSkillOptEvidence`, `buildMemoryDirective`). | none. |
| `sources.mjs` | Loads the public catalogs (models.dev, LiteLLM, pi.dev) and matches a model key (`loadCatalogs`, `matchCatalogs`). | catalog metadata only; propagates a `reasoning` boolean (`sources.mjs:84,94,103`), not the effort ladder. |
| `threshold-policy.mjs` | Loads and validates `references/threshold-policy.json`; resolves role requirements and renders advisories (`validateThresholdPolicy`, `roleRequirement`, `thresholdAdvisories`). | policy; each role may declare `effort` and `needsReasoning` (`threshold-policy.mjs:85-86`). |
| `usage.mjs` | Reads local Pi session logs; reports requests, output, cache ratio, API-equivalent cost and tokens per 5h/day/week/month, then compares each billing domain to its published window (`collectUsage`, `planFit`, `renderUsage`). | none by declaration: "effort is not recorded in those logs" (`usage.mjs:3,227`). |
| `lib/table.mjs` | Width-aware table fitting, truncation and wrapping used by every renderer. | none. |

### Reference registries and evidence files

| File | Shape / role | Effort content |
|---|---|---|
| `references/source-index.json` | 65 indexed sources, `schemaVersion: 1`, `refreshPolicy.fallbackOrder` (http -> firecrawl-local -> crawl4ai -> scrape01 -> agent-reach -> lightpanda -> browseros-authorized), `canonicalInputs`. | Source entries for Artificial Analysis, Terminal-Bench, LLMBenchmark, Arena and vendor reasoning docs; no per-route effort values. |
| `references/source-index.md` | Human-readable row-per-source twin of the JSON. | Same. |
| `references/parameter-index.json` / `.md` | 24 canonical comparison parameters with unit, source of truth, gate, unknown form and caveat. | Parameter 2 `effort-level`, 3 `accepted-effort-levels`. |
| `references/provider-index.json` / `.md` | Providers, tiers, model families, billing boundary, quota window, evidence sources. | No effort ladder per route. |
| `references/threshold-policy.json` | Single canonical numeric policy: floors, reserve, trigger targets, 15 role entries, 6 floor roles, local orchestration ceiling, advisory format. | Role `effort` and `needsReasoning`; no model-specific effort cost. |
| `references/plan-allowances.json` | 4 billing domains; OpenCode Go dollar-metered with 13 model entries; captured 2026-11-22. | No effort dimension; allowance is per model. |
| `references/model-observations.json` | 26 models, captured 2026-11-19; third-party speed/capability with source/confidence. | 8 models have per-effort `decodeTps`, 4 have per-effort `ttftAnswerSeconds`; observed effort keys are only `high`, `off`, `max`. |
| `references/comparison-canon.md` | 444-line canonical parameter snapshot and per-role decision record, with dated sections 3a-3d and refresh ledgers. | Route:effort decision rows, accepted effort levels, per-effort speed, applied control-route substitution. |
| `references/comparison-table.md` | Subscription-tier and model-family view used to choose which routes deserve a deeper comparison. | Effort levels and a verdict per family; has rows that disagree with the canon (see Contradictory evidence). |
| `references/plan-quota-matrix.md` | Which plan pays, published ceiling, and the effort policy per billing domain (section 3). | Default / raise / never effort per domain. |
| `references/rubric.md` | Role capability needs, context/output budget pointer, speed tier and effort bias. | "medium or low", "high", "high or xhigh only when sources conflict", etc. |
| `references/context-budget.md` | Compaction formula, reserve tuning, gateway authority, output-budget matching. | Effort is not a context parameter; runtime owns compaction. |
| `references/research-toolchain.md` | Source-routing hierarchy (HTTP, crawlers, headless, logged-in browser) and Judgment-Day research loop. | Requires recording model/effort with every extracted claim. |
| `references/claude-code.md` | Summary of how Claude Code selects model/effort. | External effort precedent. |
| `references/subscription-gateway-evidence.md` | Checklist for entitlement vs catalog visibility. | No effort model. |
| `references/pi-permissions-proposal.md` | Proposal only; Pi trust/permission boundary. | None. |
| `references/skillopt-model-fit-directive.md` | Evidence directive and reusable prompts for model/effort comparison. | Rule: use the smallest sufficient model and effort; escalate only after a concrete failure. |
| `references/agent-routing.json` | gentle-pi agent -> pi-ext-roles role mapping (12 agents). | No effort values; effort comes from the role alias. |
| `references/contradiction-resolutions/2026-11-21.json` | D1-D6 outcomes from the 2026-11-21 research pass (5 resolved, D4 partially). | D1 route-vs-vendor context, D2 pricing tiers, D3 index versions, D4 benchmark columns, D5 Arena filters, D6 OpenCode URLs. |
| `references/benchmarks/2026-11-21/` | Fixed matching types, raw 636 runs, parsed results, summary, mapping, report, timeout recheck. | 159 model x effort cases; per-effort task passes, median time, tokens and cost. |
| `references/gateway-sync/<date>/catalog.json` | Dated authenticated gateway catalog (2026-11-21/22/24/25/06). The 2026-12-06 snapshot is untracked and has 100 routes, every one with an `effort` array. | Accepted effort levels per route, plus context/maxOutput. |

### Tests

- 30 `scripts/*.test.mjs` files, run by `npm test` (`node --test scripts/*.test.mjs`, `package.json:34`). `npm test` reports **188 tests, 188 pass, 0 fail** in this checkout.
- Contract-style tests pin documents and wiring: `indexes.test.mjs`, `skill-contract.test.mjs`, `stack-docs.test.mjs`, `sources.test.mjs`, `width.test.mjs`, `extension.test.mjs`.
- `scripts/opencode-go-fit.test.mjs` is not a `node:test` file: it is an assert-based executable that prints `opencode-go-fit checks passed`, yet it matches the glob and is counted by the runner.
- Effort-specific coverage is thin: `matrix.test.mjs` (6 tests), `recommend-periodic.test.mjs` (8), `health-probe.test.mjs` (8), `role-routes.test.mjs` (4), `agent-routing.test.mjs` (14), `threshold-policy.test.mjs` (6).

## Confirmed facts

1. **Architecture: a skill with a deterministic script per question, not an application.** `SKILL.md` is the operating contract; `scripts/` answers questions; `references/` holds facts; `prompts/` holds `/model-fit-*` entry points; `extensions/pi-model-fit.ts` is the interactive menu; `reports/` is dated evidence (`.ai/CONTEXT.md`, "Architecture & structure").
2. **Read-only by default.** `SKILL.md:9` (activation contract) and `.ai/CONTEXT.md` boundaries forbid mutating aliases, role models, credentials, `auth.json`, `ha.json` or provider configuration without explicit authorization.
3. **Five separate evidence gates are the core design.** `SKILL.md:23-35` (`Route Evidence Model`) and `GLOSSARY.md` keep catalog-listed, Pi-listed, entitled, inference-verified and quota-verified separate; `UNKNOWN` never collapses into `available`.
4. **The route is the unit, not the model.** `SKILL.md:25` defines a route as `provider/model:effort`; `references/parameter-index.md` parameter 1-3; `scripts/role-routes.mjs:5`.
5. **Four reference registries are declared canonical:** source, parameter and provider indexes (`SKILL.md:55`, step 4), plus `threshold-policy.json` as the single threshold home (`references/threshold-policy.json`; `README.md`).
6. **The canonical alias map is the single role/effort assignment store.** `SKILL.md:116-127` says bulk refresh builds aliases once from final per-role decisions via `buildProposedAliases`; consumers resolve aliases from that map.
- `scripts/recommend-periodic.mjs:217-225` implements `buildProposedAliases` so a withdrawn proposal cannot stay in the generated diff.
7. **Two competing recommendation paths exist.** `scripts/report.mjs` produces the main dated report and keeps the current route (`report.mjs:194-203`), while `scripts/recommend-periodic.mjs` selects `route:effort` from the measured benchmark and proposes diffs (`recommend-periodic.mjs:250-300`). `references/rubric.md` and `docs/adr/periodic-model-fit-playbook.md` describe the manual process around the latter.
8. **`report.mjs` does not recommend a different effort.** Its `roleRecommendations` sets `recommended: selectAvailable([current.model])` and `effort: ... current.effort ?? "UNKNOWN"` (`report.mjs:199-200`), despite the file header saying it recommends "optimal models and reasoning efforts" (`report.mjs:1-4`) and `README.md` repeating it.
9. **`recommend-periodic.mjs` is the only measured effort selector.** It reads `summary.json`, `mapping.json`, the 2026-11-21 gateway catalog and role settings; type mapping takes `mapping[type][0]`; control roles require a different vendor/family from writers (`recommend-periodic.mjs:91,105,232-236,254-259,143-153`).
10. **It fails closed on stale evidence.** `staleMeasurement = opts.date !== MEASUREMENT_DATE` keeps current routes and labels them `STALE` (`recommend-periodic.mjs:246,259,265-267`).
11. **The measured benchmark is model x effort.** `references/benchmarks/2026-11-21/matching-types.md` fixes four uniform tasks, the 45 s timeout and derivation rules before measurement; `summary.json` has 159 cases with effort, task pass/fail, median time, tokens and cost.
12. **Effort labels in the data universe are inconsistent across layers.** The benchmark contains `high, low, medium, off, max, xhigh, minimal, ultra` (`summary.json`), while the shared suffix parser knows only `off, minimal, low, medium, high, xhigh, max` (`role-routes.mjs:5`, `health-probe.mjs:12`, `agent-routing.mjs:19`, `inventory.mjs:65`, `report.mjs:179`). `ultra` was probed but rejected by the CLI (`odd/tasks/sol-model-effort-benchmark-20261121.md`, L3).
13. **Effort is verified only at the health boundary.** `health-probe.mjs` passes `--thinking` and requires a matching effort echo plus exact nonce/model/finish reason (`health-probe.mjs:135-141,225`).
- This is a liveness/identity proof, not a quality measurement.
14. **Effort-keyed speed evidence exists but is sparse.** `references/model-observations.json` has 26 models; only 8 carry per-effort decode speed, 4 carry per-effort TTFT, and the only effort keys observed are `high`, `off`, `max`.
15. **`matrix.mjs` labels evidence from a different effort instead of hiding it.** `effortValue` returns the single measured value with its level in parentheses (`matrix.mjs:24-32`), and `observationFor` accepts evidence for a different effort (`matrix.mjs:34-40`).
16. **`usage.mjs` deliberately does not infer effort.** It reads `message.provider` and `message.model` from assistant usage records and states effort is absent (`usage.mjs:3,90-148,227`).
17. **`cache-audit.mjs` shows the session log can carry effort.** It reads `thinking_level_change` events and `message.thinkingLevel` (`cache-audit.mjs:84-85,97,105`), and includes `thinkingLevel` in its prefix fingerprint.
18. **`quota.mjs` attributes billing but not effort.** `attributeDomain` maps provider/gateway prefix to one of four domains (`quota.mjs:48-56`); `allowanceFor` looks up a per-model monthly USD allowance (`quota.mjs:68-100`); effort is printed only (`quota.mjs:143,192`).
19. **`prices.mjs` has no effort dimension.** It compares per-model local price with three public catalogs (`prices.mjs:28-114`).
20. **The effort policy is prose, per billing domain, not executable.** `references/plan-quota-matrix.md:38-46`: OpenCode Go defaults `high` for code/test, Codex `medium`, Antigravity `medium`, Anthropic `off`; "raising effort multiplies reasoning tokens, which bill as output" (`SKILL.md:97`).
21. **Threshold policy centralizes floors and role effort preferences.** 15 role entries, 6 floor roles, defaults 200K context, 32K output, 64K preferred, 16,384 reserve, 0.85 trigger target / 0.80 floor (`references/threshold-policy.json`; `scripts/threshold-policy.mjs`).
22. **Below-threshold results are advisory, not failures.** `threshold-policy.json` `reporting.thresholdFailure: "ADVISORY"`; `benchmark.mjs` and `report.mjs` consume it.
23. **Tests are the repository's strongest executable contract.** 188/188 pass at `510aa5f` (`npm test`), and `node scripts/package-check.mjs` passes.
24. **The skill is packaged as a Pi extension + skill with no runtime dependencies.** `package.json:19-22` declares `./extensions/pi-model-fit.ts` and `./SKILL.md`; scripts are plain ESM on Node 22+.

## Contradictory evidence

- **C1 - Effort in session logs.** `scripts/usage.mjs:3,227` states effort is not recorded in Pi session logs, but `scripts/cache-audit.mjs:44,84-85,97,105` reads `thinking_level_change` and `message.thinkingLevel` from the same JSONL format. Reconciliation: the field may be absent for some providers/versions, but the blanket claim is too strong; usage should record effort when present and mark it absent otherwise.
- **C2 - "Recommends optimal effort" vs keeps current.** `scripts/report.mjs:1-4` and `README.md` describe optimal model/effort recommendations, while `report.mjs:199-200` always recommends the current route and effort. `recommend-periodic.mjs` is the only code that changes an effort proposal.
- **C3 - Direct vs gateway OpenCode route.** `SKILL.md:19` prefers direct `opencode-go/deepseek-v4.1-flash`; `SKILL.md:100` says the active policy is CLIProxyAPI-only role assignment; `references/comparison-table.md:44-45` says KEEP `opencode-go/deepseek-*`; `references/comparison-canon.md:93-95,109` records both direct (developer/tests-expert/scout) and gateway (`cliproxyapi/go/...`) assignments. The route prefix is a billing/identity fact, so these are not interchangeable.
- **C4 - Effort universe.** The gateway catalog and benchmark include `ultra` (`summary.json`; `references/gateway-sync/2026-12-06/catalog.json`), but every effort parser except the benchmark data excludes it. `health-probe.parseProbeRoute` would treat `:ultra` as part of the model id, not as an effort.
- **C5 - Effort policy sources.** `references/rubric.md` gives per-role effort bias, `references/threshold-policy.json` gives per-role effort, `references/plan-quota-matrix.md` gives per-domain effort policy, and `references/skillopt-model-fit-directive.md` gives an escalation rule. They broadly agree ("lowest sufficient effort") but are four separate policy surfaces with no single executable resolution.
- **C6 - Benchmark evidence vs role decisions.** The 2026-11-21 benchmark found `gpt-6-luna:low` fastest at 4/4 for scout/researcher/summarizer and `:xhigh` fastest for code/review/architect types, while higher effort was often not better (for example `codex-auto-review` medium 4/4 but xhigh 3/4). This is a small four-task measurement, so it should not be read as a general effort-quality curve.
- **C7 - Parameter numbering.** `references/parameter-index.md` lists 24 parameters (`effort-level` = 2), while `references/comparison-canon.md:9-37` uses a 16-row snapshot where effort is 2 but accepted effort levels is 14. Same concepts, two numbering schemes.

## Unknowns

- U1: Whether the ticket #67 body says more than the question supplied; it was not fetched.
- U2: The live alias map, role files and HA groups (`/root/.pi/agent/pi-ext-roles/settings.json`, `ha.json`) were not read in this workspace, so current assignments are unverified here.
- U3: How much effort actually changes task quality, cost or latency on real work. The only measured matrix is four toy tasks on the 2026-11-21 gateway snapshot.
- U4: Whether providers publish effort-specific rate limits or price multipliers. No such evidence is in the references; reasoning tokens are said to bill as output (`SKILL.md:97`) but no measured multiplier exists.
- U5: How often `thinkingLevel` is present in session logs across Pi versions/providers, and whether it can be joined to usage records reliably.
- U6: Whether `ultra` is a real accepted effort on any route or only a catalog artifact; the CLI rejected it in 2026-11-21.
- U7: Whether direct `opencode-go/*` and gateway `cliproxyapi/go/*` draw the same OpenCode Go key. `SKILL.md:92` asserts they both spend the Go key; the allowance registry cannot distinguish them by model id.
- U8: Effort coverage in `model-observations.json` beyond high/off/max, and for the other 18 models.
- U9: Whether the stale 2026-11-21 benchmark ranking still holds after the 2026-12-06 gateway catalog (100 routes).
- U10: Live GGA reviewer configuration and bridge availability; `report.mjs` marks them `UNKNOWN`/`UNVERIFIED` when not provable.

## Quantitative findings

| Metric | Value | Source |
|---|---:|---|
| Tracked files | 244 | `git ls-files` at `510aa5f` |
| Production scripts (top level) | 29 + `lib/table.mjs` | `scripts/` |
| Test files / declared tests / executed tests | 30 / 181 `test(` declarations / 188 pass | `scripts/*.test.mjs`; `npm test` |
| Script LOC / test LOC | 7,768 / 2,923 | `scripts/*.mjs` |
| Reference registries (JSON+MD at top level) | 21 | `references/*.json`, `references/*.md` |
| Dated reports | 44 | `reports/` |
| Source index entries | 65 | `references/source-index.json` |
| Canonical parameters | 24 | `references/parameter-index.json` |
| Billing domains | 4 (`opencode-go`, `openai-codex`, `anthropic`, `google-antigravity`) | `references/plan-allowances.json` |
| OpenCode Go dollar-metered model entries | 13 | `references/plan-allowances.json` |
| Observed models / with per-effort decode / with per-effort TTFT | 26 / 8 / 4 | `references/model-observations.json` |
| Effort keys present in observations | `high`, `off`, `max` | `references/model-observations.json` |
| Benchmark model x effort cases / runs | 159 / 636 | `references/benchmarks/2026-11-21/summary.json`; `odd/tasks/sol-model-effort-benchmark-20261121.md` L4 |
| Benchmark PASS / FAIL runs | 274 / 362 (31 timeout observations blocked) | `odd/tasks/sol-model-effort-benchmark-20261121.md` L4 |
| Distinct effort labels in benchmark | 8 (`off, minimal, low, medium, high, xhigh, max, ultra`) | `references/benchmarks/2026-11-21/summary.json` |
| 2026-12-06 gateway routes / with effort array | 100 / 100 | `references/gateway-sync/2026-12-06/catalog.json` |
| Threshold roles / floor roles | 15 / 6 | `references/threshold-policy.json` |
| Context floor / output floor / preferred output / reserve | 200K / 32K / 64K / 16,384 | `references/threshold-policy.json` |
| Trigger target / floor | 0.85 / 0.80 | `references/threshold-policy.json` |

## Decision alternatives

- **A - Extend `recommend-periodic.mjs` into the single effort-aware engine.** Keep its proposal-only pipeline, canonical-hash guard and independence check; replace the hardcoded measurement date with a dated-evidence resolver, score the full model x effort matrix, and consume shared parsers/registries. Lowest new surface, but inherits its current benchmark-shaped assumptions.
- **B - Build a new engine and retire both `recommend-periodic.mjs` and the recommendation claims in `report.mjs`.** Cleanest conceptual model, but duplicates well-tested evidence, independence and diff logic, and needs a migration plan for the periodic playbook and its tests.
- **C - Turn `report.mjs` into the engine.** It already produces the dated artifact and reads every registry, but today it deliberately keeps the current route and has no candidate ranking; adding one would grow an already 641-line script and mix snapshot with decision.
- **D - Keep the manual playbook and only add bookkeeping.** Lowest risk, but the effort decision stays human and the four policy surfaces remain unresolvable by code; it does not meet "effort-aware recommendation engine".

## Recommended decision

Choose **A with consolidation**, not a fresh engine:

1. **One recommendation engine:** `recommend-periodic.mjs` becomes the single place that turns evidence into `route:effort`. `report.mjs` remains the dated snapshot/report, and its "recommends optimal effort" language is corrected (deprecate the claim, not the script).
2. **One route parser:** extract the suffix/model-id logic now duplicated at `role-routes.mjs:5`, `health-probe.mjs:12`, `agent-routing.mjs:19`, `inventory.mjs:65` and `report.mjs:179`, with an explicit effort vocabulary shared with the gateway catalog (including a decision on `ultra`).
3. **One effort evidence model:** a route-effort record carrying accepted levels, measured quality (benchmark), measured speed/TTFT (observations), cost/quota domain, output floor, independence family, and an evidence gate per field. The existing evidence-gate vocabulary is the right schema.
4. **Dated evidence, never a hardcoded date:** the engine resolves the newest valid benchmark/catalog/observation set and marks stale inputs `STALE` while keeping the current route (the existing fail-closed rule at `recommend-periodic.mjs:246`).
5. **Same canonical-hash guard and proposal-only output:** no direct writes to settings, aliases, credentials or HA groups.

Capability classification:

| Capability | Class | Rationale |
|---|---|---|
| Five evidence gates (catalog / Pi-listed / entitled / inference / quota) | **Preserve** | Core contract (`SKILL.md:23-35`; `GLOSSARY.md`); every new score must carry a gate. |
| Read-only default and per-change authorization | **Preserve** | `.ai/directives.md`; prevents an engine from silently rerouting. |
| Single canonical alias map + `buildProposedAliases` | **Preserve** | `SKILL.md:116-127`; prevents duplicate role/effort assignments. |
| Canonical-hash guard and proposal-only diffs | **Preserve** | `recommend-periodic.mjs:239-244,350-351`. |
| Threshold policy as the single numeric home | **Preserve** | `references/threshold-policy.json`; already consumed by report, benchmark, quota, role-fit and periodic. |
| Health probe nonce/model/effort/finish validation | **Preserve** | `health-probe.mjs:99-151`; the only effort identity proof. |
| Source/parameter/provider registries | **Preserve** | `references/*-index.json`; the research contract depends on them. |
| Reviewer/writer independence check | **Preserve and extend** | `recommend-periodic.mjs:143-153,283-300`; add effort to the independence evidence, not only vendor/billing. |
| Model x effort benchmark data and mapping | **Extend** | Only 2026-11-21, four toy tasks; needs dated refresh, more task-matched types and uncertainty. |
| Per-effort speed/TTFT observations | **Extend** | Only 8/26 models and 3 effort keys (`references/model-observations.json`). |
| `matrix.mjs` effort columns | **Extend** | Show per-effort evidence for every accepted level; today it falls back to a single labelled value (`matrix.mjs:24-40`). |
| `usage.mjs` plan windows | **Extend** | Join `thinkingLevel` from session logs when present; keep `UNKNOWN` when absent (C1). |
| `quota.mjs` allowance attribution | **Extend** | Add an effort dimension to cost/allowance accounting or explicitly state it is out of scope. |
| Effort policy surfaces (`rubric.md`, `plan-quota-matrix.md`, `threshold-policy.json`, SkillOpt directive) | **Consolidate** | Four sources of truth with no executable resolution (C5); keep one policy registry and make the others views. |
| `comparison-table.md` decision rows vs `comparison-canon.md` | **Consolidate** | Overlapping rows disagree on direct vs gateway routes (C3); canon should own decisions, table only the family view. |
| Duplicate effort suffix regexes | **Consolidate** | Five copies with different vocabularies (C4); one exported parser. |
| `report.mjs` recommendation claims/columns | **Deprecate** | It only keeps the current route (`report.mjs:199-200`); either remove the claim or label it "current-state snapshot". |
| Hardcoded `MEASUREMENT_DATE` and benchmark path in `recommend-periodic.mjs` | **Deprecate** | Blocks any new measurement (`recommend-periodic.mjs:25,232-236`). |
| `ultra` as a selectable effort | **Deprecate until proven** | CLI-rejected in 2026-11-21; catalog-only today. |
| `opencode-go-fit.mjs` free-route scoring | **Keep, consolidate normalization** | Useful narrow tool; duplicates catalog normalization with `cliproxyapi-catalog.mjs`. |
| Legacy `pi-extensible-workflows` path support in `inventory.mjs` | **Keep until a migration decision** | Still documented as a legacy path; removing it without a decision breaks installed users. |

## Confidence

- **High:** architecture, command list, script responsibilities, registry shapes, test count, effort-handling locations, and the contradictions C1-C4 and C7 are directly readable in the cited files and were verified at `510aa5f`.
- **Medium:** the recommendation to extend `recommend-periodic.mjs` rather than start fresh, and the classification table. It follows from the code's existing evidence/independence/diff contracts, but the effort-quality evidence is still thin.
- **Low:** any quantitative effort-quality or effort-cost conclusion. The benchmark is small and dated, observations cover three effort keys, and no effort-specific quota multiplier exists.

## Trade-offs

- **Searching all model x effort combinations** increases cost, latency and overfitting risk against a four-task benchmark; ranking must therefore stay evidence-gated and keep the current route when evidence is stale.
- **Consolidating the five effort parsers** removes drift but touches well-tested scripts and the health probe's exact-echo logic; a shared parser must preserve `ultra` handling explicitly rather than silently dropping it.
- **Reading effort from session logs** improves usage attribution but may produce partial data; treating absence as `UNKNOWN` preserves the current honesty.
- **Keeping `report.mjs` as a snapshot** avoids a risky rewrite but leaves two overlapping artifacts; deprecating only its recommendation language is the smaller, safer change.
- **Extending the allowance registry with effort** could imply a precision the vendors do not publish; it must stay `UNKNOWN` rather than invent a multiplier.

## Downstream implications

- The engine's output contract should be a per-role/per-alias `provider/model:effort` plus evidence state, billing domain, plan, context/output floor, speed/cost evidence and independence - matching the existing matrix and canon columns.
- `pi-ext-roles`, `pi-extensible-workflows` and gentle-pi remain consumers of the single alias map; `agent-routing.mjs` remains the only projection into gentle-pi's `models.json`.
- Applying a proposal stays manual and authorized; no script may write settings, aliases, HA groups or credentials.
- Tests will need contract coverage for the shared parser, effort vocabulary, stale-evidence behavior, and an effort-aware independence check.
- Reports and the `/pi-model-fit` menu should show effort-specific evidence, not just the current suffix.

## Remaining blockers

- Ticket #67's full text is not available locally (U1); the supplied question is the scope of this audit.
- Live role settings, HA groups, GGA config and gateway access were not read (U2), so the current matrix is unverified here.
- No authorized inference workload exists to measure effort quality, latency or cost per effort (U3-U5); the only measured matrix is the dated 2026-11-21 benchmark.
- `ultra` and other catalog-only effort labels need an explicit vocabulary decision before the engine can accept them (U6).
- Effort-specific quota/pricing evidence is absent; the engine must keep it `UNKNOWN` until a vendor publishes a formula.
