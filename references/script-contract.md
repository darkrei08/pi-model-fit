# Script contract

Exact behavior of the `scripts/` entry points `SKILL.md` names. Run them from the installed skill root (the directory containing `SKILL.md` and `scripts/`). None prints tokens, credentials, or personal data; none mutates live routing, aliases, or provider configuration.

## `preflight.mjs`

`node scripts/preflight.mjs --json --refresh` runs before any workflow or gentle-ai flow consumes model routing. It invokes the unfiltered `pi --list-models` command with a bounded timeout, writes a redacted atomic cache, and emits the current role failover matrix. Treat `reachable`, `unavailable`, and `unknown` as separate states: never select an `unknown` route, and never infer entitlement, inference success, or quota from catalog visibility.

## `inventory.mjs`

`node scripts/inventory.mjs` reports configured auth-provider entries (not proof that each token is still valid), models Pi currently lists with their context window, max output tokens, and thinking capabilities, plus alias/role resolution across both `pi-ext-roles` and legacy workflows. `available: false` means the target is not listed as usable here.

## `plan.mjs`

`node scripts/plan.mjs` detects OpenAI and Anthropic plan status only. Ask the user when either is `unknown`. For Google plan access, ask only when Google models are in scope; this script does not detect Gemini plan tier.

## `catalog.mjs` and `drift.mjs`

`node scripts/catalog.mjs` covers openai-codex, anthropic, google, and opencode-go; `--json` adds Pi's accepted thinking levels. `node scripts/drift.mjs <models.json>` compares declared entries with successfully fetched pi.dev providers for base costs, context and present thinking maps. An unavailable provider is skipped and absent local thinking maps are not checked, so inspect the output and never call a skipped or incomplete comparison drift-free. The report also cross-checks the bounded public catalogs at [models.dev](https://models.dev/api.json), [LiteLLM's model price map](https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json), and [Pi.dev](https://pi.dev/api/models/providers/); these catalogs are evidence sources, not proof of account access. `NEW` rows are models not seen before; run with `--update` only after the user accepts the review. For Claude Code read `references/claude-code.md`.

## `report.mjs`

`node scripts/report.mjs` writes a date-stamped markdown report to `reports/YYYY-MM-DD.md` (for example `reports/2026-10-08.md`). The report captures the environment snapshot, provider availability, source access status and URLs, full CLIProxyAPI and native catalog analysis, context budget calculations, alias/role cross-checks, role-by-role recommendations, and GGA reviewer fit for future reference.

## `benchmark.mjs`

`node scripts/benchmark.mjs --json` produces credentials-free static route/context evidence and compares it with up to two prior dated reports. It must mark inference and latency `NOT RUN` without an authorized probe and quota `UNKNOWN` when billing evidence is absent.

## `skillopt.mjs`

`node scripts/skillopt.mjs` runs only SkillOpt's staged mock dry-run. It never adopts staged proposals or edits live skills, aliases, credentials, or provider configuration.
