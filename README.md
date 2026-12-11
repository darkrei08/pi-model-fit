# pi-model-fit

Agent skill that evaluates AI models across native providers and CLIProxyAPI, analyzes context budgets and compaction thresholds under vekexasia engineering practices, and recommends optimal models and reasoning efforts for Pi workflow roles, aliases, and Guardian Angel (GGA) code reviews.
<!-- badges: only verifiable ones; keep the tests count in sync with `npm test` output -->
[![npm version](https://img.shields.io/npm/v/pi-model-fit?style=flat-square)](https://www.npmjs.com/package/pi-model-fit)
[![GitHub release](https://img.shields.io/github/v/release/darkrei08/pi-model-fit?style=flat-square)](https://github.com/darkrei08/pi-model-fit/releases)
[![publish workflow](https://img.shields.io/github/actions/workflow/status/darkrei08/pi-model-fit/publish.yml?label=publish&style=flat-square)](https://github.com/darkrei08/pi-model-fit/actions/workflows/publish.yml)
[![tests](https://img.shields.io/badge/tests-403%20passing-brightgreen?style=flat-square)](https://github.com/darkrei08/pi-model-fit/tree/dev/scripts)
[![Node](https://img.shields.io/badge/node-%3E%3D22-blue?style=flat-square)](https://nodejs.org/)
[![License](https://img.shields.io/github/license/darkrei08/pi-model-fit?style=flat-square)](https://github.com/darkrei08/pi-model-fit/blob/main/LICENSE)
[![npm downloads/month](https://img.shields.io/npm/dm/pi-model-fit?style=flat-square)](https://www.npmjs.com/package/pi-model-fit)
[![evidence site](https://img.shields.io/badge/evidence_site-live-brightgreen?style=flat-square)](https://darkrei08.github.io/pi-model-fit/)


**[Live evidence site](https://darkrei08.github.io/pi-model-fit/)** — every number this repository collects, rendered as a page instead of a markdown blob.

<details>
<summary><strong>Contents</strong></summary>

- [What the site shows](#what-the-site-shows)
- [Architecture](#architecture)
- [Console releases 0.5.0-0.6.0](#console-releases-050-060)
- [Quick start](#quick-start)
- [How it refreshes itself](#how-it-refreshes-itself)
- [Commands](#commands)
- [Compatibility matrix](#compatibility-matrix)
- [CLI: `model-fit`](#cli-model-fit)
- [Install](#install)
- [Documentation in `references/`](#documentation-in-references)
- [Evidence files the site reads](#evidence-files-the-site-reads)
- [Where state lives](#where-state-lives)
- [Development](#development)

</details>

## What the site shows

| Page | Contents |
|---|---|
| [Overview](https://darkrei08.github.io/pi-model-fit/) | route counts, the top three measured routes, how to read a badge, observed spend for the last seven days |
| [Models](https://darkrei08.github.io/pi-model-fit/models.html) | all gateway routes, sortable and filterable by provider, evidence strength and price; a context-against-price chart |
| [Benchmarks](https://darkrei08.github.io/pi-model-fit/benchmarks.html) | the local four-task run, the independent benchmark matched to local routes, and the third-party Codeforces run |
| [Sources & method](https://darkrei08.github.io/pi-model-fit/sources.html) | every registered source with its verification date, what each test actually runs, and what it cannot prove |
| [Reports](https://darkrei08.github.io/pi-model-fit/reports.html) | every dated report, as HTML |

Three kinds of evidence are never merged: a **catalog** listing, a **local measurement** on this host, and an **independent benchmark** published by someone else. Each number carries the badge that says which one it is, and the site is generated from the committed files, so the page and the repository cannot disagree.

## Architecture

![pi-model-fit architecture diagram](docs/assets/pi-model-fit-architecture.svg)

One sentence version: the Pi extension console and the `model-fit` CLI are two read-only front doors over the same evidence owners; a single-flight inventory snapshot pays the ~5 s `pi --list-models` probe once per operation, and every write sits behind an explicit `--apply` or the TUI-guarded `/model-fit-apply`. The diagram is generated with [Archify](https://github.com/tt-a1i/archify) from the committed candidate in `docs/architecture/pi-model-fit.candidate.json` (sources pinned to the revision it was drawn from); regenerate the SVG from the interactive HTML it produces, do not edit the SVG by hand.

## Console releases 0.5.0-0.6.0

- **0.5.0 — CLI foundation + interactive console**: one `model-fit` registry over the existing scripts, single-flight inventory snapshot, cache freshness policy, user-writable state paths, the sectioned `/pi-model-fit` dashboard, safe read-only config previews, named fit intents with explanations, and telemetry integration over the existing Pi/Beacon logs (no second collector).
- **0.6.0 — performance + intelligence**: deterministic quota-aware `fit select` (gates before ranking; unknown evidence never passes; exhausted quota closes paid routes too), and the measured Node/Go/Rust benchmark decision: **stay on Node** — native prototypes saved only 106-143 ms against a predeclared 500 ms gate because the optimized Node path totals 165 ms and production latency is the ~5 s Pi probe. See `references/research/2026-12-10-node-go-rust-benchmark.md`.
- **Release gates**: 403 tests including tarball smoke (packed artifact installed and executed), symlink-entrypoint, atomic-config and hermetic release-version checks; `npm run package:check` must pass before any tag.

## Quick start

```bash
pi install npm:pi-model-fit@0.6.0   # Pi package (extension + skill + CLI)
model-fit status                    # inventory snapshot summary, read-only
model-fit context check             # derived compaction policy vs settings
model-fit fit select --billing free # deterministic quota-aware route pick
```

In Pi: `/pi-model-fit` opens the read-only dashboard; `/model-fit-apply` applies a validated selection (interactive TUI only — refused elsewhere, by design). Full install options below.

## How it refreshes itself

- **Every push that touches `reports/`, `references/` or `.github/pages/`** rebuilds the site through `.github/workflows/pages.yml`.
- **Every Monday at 06:15** a systemd timer runs `scripts/weekly-refresh.mjs` on the host that owns the gateway: gateway catalog, public prices, overlay check, observed spend, independent benchmark rows, a dated report, a scratch site build, then commit and push. The runner cannot reach `127.0.0.1:8317`, which is why this step is local. A failed or partial run records its outcome (`failed`/`partial`, failed step, error head) in the dated report, opens or updates the single `Weekly refresh failed` GitHub issue (closed by the next green run), skips the site build and commit so the last good build stays live, and exits non-zero; a missing `gh` degrades to a log line instead of masking that failure. See [docs/weekly-refresh.md](docs/weekly-refresh.md).

- `scripts/inventory.mjs` inspects installed/logged-in providers, available models with context/output/thinking metadata, and resolves role and alias mappings across `pi-ext-roles` and legacy paths. `--table` prints the same view as markdown.
- `scripts/agent-routing.mjs` projects the canonical `pi-ext-roles` alias behind each gentle-pi agent (mapping in `references/agent-routing.json`) and reports the drift against gentle-pi's routing authority `<configHome>/models.json`, plus `subagents.json`, agent frontmatter and `default_model`. `--table`, `--json`, `--apply`. gentle-pi never reads `pi-ext-roles` and cannot resolve its aliases, so this projection is the only bridge.
- `scripts/plan.mjs` detects your OpenAI and Anthropic subscription tiers from local OAuth metadata, reading `auth.json` and the high-availability `ha.json` (prints plan names only).
- `scripts/quota.mjs` attributes every configured role route to the billing domain and plan that pays for it, and prints the allowance that plan publishes. `--table` (default), `--json`, `--no-plan` to stay offline. A plan it cannot detect is `UNKNOWN`, never guessed.
- `scripts/usage.mjs` reads the local Pi session logs and reports what each route actually drew: requests, output, cache ratio, API-equivalent cost, and total tokens in the last 5h, day, week and month. `--table`, `--json`, `--days N`. It then compares each billing domain against the window its vendor publishes: dollars for `opencode-go`, opaque for a plan that publishes no token quota. Effort is not recorded in those logs and is never inferred.
- `scripts/matrix.mjs` joins roles, aliases, billing domains, quotas, prices and measured speed into one table. `--table`, `--aliases`, `--json`, `--role <name>`.
- `scripts/prices.mjs` compares the local price of every routed model against models.dev, LiteLLM and pi.dev, and reports a catalog quoting the peak price as `match (catalog lists peak)` instead of drift.
- `scripts/doctor.mjs` probes the research stack (Firecrawl MCP and API, Crawl4AI, Lightpanda CDP, BrowserOS, Playwright, containers, host binaries) and states whether a refresh is possible in full, in part, or blocked. Three states: `up`, `down`, `unknown`. Exit 0 for full or partial, 1 for blocked. `--json`, `--layer <id>`, `--no-network`.
- `scripts/catalog.mjs` lists models, prices and accepted thinking levels from pi.dev (openai-codex, anthropic, google, opencode-go) and flags new ones (`--update` records a baseline).
- `scripts/drift.mjs <models.json>` compares a local Pi `models.json` with pi.dev and exits 1 on price, context or level drift.
- `references/source-index.json` is the fixed, categorized source registry for recurring model, price, benchmark, CLIProxyAPI, and user-evidence refreshes. It records URL or deployment template, provider, purpose, scope, access route, verification state, refresh cadence, and caveats.
- `references/parameter-index.json` and `references/parameter-index.md` define the stable parameter registry for every model comparison cell, including unit, source of truth, evidence gate and unknown form.
- `references/provider-index.json` and `references/provider-index.md` register providers, normalized Go/Plus/Pro/Free/API tiers, model families, billing boundaries and published quota windows.
- `references/comparison-table.md` is the durable subscription-tier and model-family comparison table; per-route canonical values stay in `references/comparison-canon.md`.
- `scripts/sources.mjs` derives its public catalog URLs from `references/source-index.json` and fetches bounded, redacted metadata from [models.dev](https://models.dev/api.json), [LiteLLM's model price map](https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json), and [Pi.dev provider catalogs](https://pi.dev/api/models/providers/). It treats unavailable catalogs as `UNVERIFIED` rather than as drift-free evidence.
- `scripts/report.mjs` analyzes all available native and CLIProxyAPI models, cross-checks aliases and roles against the three public catalogs, calculates context headroom and reserve tuning, evaluates speed and cost tiers, and generates a date-stamped markdown report saved in the user reports dir (`<cache>/pi-model-fit/reports/YYYY-MM-DD.md`; see "Where state lives" below).
- `.github/pages/` renders that evidence as a static site on every push to `main` that touches `reports/`, `references/` or the builder itself: five pages (overview, models, benchmarks, sources and method, reports), inline SVG charts generated by pure functions, a top-three card restricted to measured routes, and every report as HTML. No dependency, no CDN, no script on the page beyond the table filters. Live at https://darkrei08.github.io/pi-model-fit/.
- `references/threshold-policy.json` is the single machine-readable home for context, output, reserve and trigger defaults. Edit this file or pass `--threshold-policy PATH` to `report.mjs`; do not duplicate defaults in code.
- `references/context-budget.md` specifies context window measurement, reserve calculation formulas, and proactive compaction handling; numeric defaults live in `references/threshold-policy.json`.
- `references/rubric.md` maps workflow roles to capability, context window, output budget, speed tier, and effort requirements.
- `references/claude-code.md` summarizes how Claude Code selects model and effort.
- `scripts/opencode-go-fit.mjs` reads a configured, authenticated CLIProxyAPI `/v1/models` endpoint, filters free OpenCode Go entries, and scores them against the Pi role rubric without changing consumer defaults.
- `scripts/cliproxyapi-catalog.mjs` reads the authenticated gateway catalog, normalizes every upstream provider family, and reports exact gateway routes, limits, prices, modalities, and evidence gates without changing consumer defaults.
- `scripts/memory-arbitration.mjs [root]` checks the repository memory for contradictions: it compares the arbitration precedence and the authoritative memory root claimed by `.ai/decisions/` against `.ai/directives.md`, `.ai/conventions.md` and `.ai/CONTEXT.md`, and flags a cited decision that does not exist. Exit 0 when the memory agrees, 1 with one `CONTRADICTION <kind>` line per disagreement, 2 when the root has no `.ai/`. It reads memory only and rewrites nothing.

## Commands

`/pi-model-fit` is a Pi extension command with a submenu; the three templates below work without it, including in a headless run. Neither ever edits `pi-ext-roles`, `ha.json` or provider configuration: they report, then ask.

| Command | What it does | Writes anything? |
|---|---|---|
| `/pi-model-fit` (alias `/model-fit`) | Opens the menu (see below) | no |
| `/model-fit-roles` | Role → route → effort → context/output → floor table, plus the subscription/allowance table | no |
| `/model-fit-plan [domain]` | Which subscription pays for each route, what it publishes, which effort is allowed there, and what stays `UNKNOWN` | no |
| `/model-fit-refresh [scope]` | Full refresh: toolchain doctor, preflight, catalogs, plan/quota, bounded market research through the documented source stack, then a dated report | the agent writes the dated report to the user reports dir by default (`PI_MODEL_FIT_REPORTS_DIR` or `<cache>/pi-model-fit/reports/<date>.md`; in a checkout an explicit `reports/<date>.md` is still accepted) and refreshes the reference JSON only where a real measurement was read |
| `/model-fit-apply` | Extension command: probe `pi --list-models` now, validate the snapshot, apply the selected model/effort to this session, persist the HA failover matrix to `ha.json` (see below) | session selection + `ha.json` under the Pi agent dir; no probe on failure recovery, atomic write |

`/model-fit-apply` is registered by `extensions/pi-model-fit.ts` (distinct from the `/model-fit-refresh` prompt template). Exactly as implemented: it runs a fresh preflight probe, validates the artifact (expiry, probe status, ready default group, reachable selection with a valid effort), sets the model and thinking level on the active session via Pi, then persists the validated failover matrix into the HA config `ha.json` in the Pi agent dir (`PI_MODEL_PREFLIGHT_HA_CONFIG` or `~/.pi/agent/ha.json`) under a file lock, written atomically (temp file + rename) with no timestamped backup of `ha.json`. On a persistence failure it rolls the session back to the pre-apply model/effort. It does not run `context-policy --apply`: that is a separate, explicit `model-fit context apply --apply`, which edits compaction overrides in `settings.json` in the Pi agent dir and first writes a timestamped backup beside it (`settings.json.bak-context-policy-<timestamp>`). `session_start` uses only a fresh cached snapshot and never probes.

The `/pi-model-fit` dashboard (source of truth: `SECTIONS` in `extensions/pi-model-fit.ts`) has ten sections, all read-only except the explicit Refresh action: **Overview** (cached inventory provenance and freshness), **Models** (searchable cached inventory), **Routing** (agent routing report), **Quota** (subscriptions and quotas), **Usage** (observed usage vs plan windows), **Context** (context policy check), **Health** (toolchain check, no network), **Research** (dated research notes), **Reports** (latest generated report, paged), and **Settings** (managed surfaces and cache, read-only). Navigation: `j`/`k`/arrows, `/` searches models, `q` quits; opening the dashboard spawns nothing and loads only the cached snapshot.

## Compatibility matrix

Proven by `scripts/extension-compat.test.mjs` unless a row cites another suite. The `/model-fit` alias is registered because no prompt template or other registration uses that name (templates are `/model-fit-plan`, `/model-fit-refresh`, `/model-fit-roles`); it dispatches to the same handler as `/pi-model-fit`.

| Context | Dashboard (`/pi-model-fit`, `/model-fit`) | Apply (`/model-fit-apply`) | CLI bin (`model-fit`) | Evidence |
|---|---|---|---|---|
| Interactive TUI | works: `ctx.ui.custom` console | works: probe, session selection, `ha.json` persist | works | `scripts/extension.test.mjs`, `scripts/extension-compat.test.mjs` |
| RPC | degrades: notify Overview summary, no `custom()` | refused: notify instructs `model-fit routes apply --apply`; nothing mutates | works (host terminal) | `scripts/extension-compat.test.mjs` (rpc, hasUI true and false) |
| Print / headless | degrades: notify Overview summary, no `custom()` | refused as above; zero probe/setModel/`ha.json` writes | works, non-TTY | `scripts/extension-compat.test.mjs` |
| Non-TTY CLI | unsupported (no Pi session; the CLI is the surface) | explicit `model-fit routes apply --apply` / `model-fit context apply --apply` only | works: `--help` exits 0, `status --json` is headless | `scripts/model-fit.test.mjs` |
| Symlink install | works: extension resolves its real root via `realpathSync` | works in TUI (same code path) | works through symlinked bin/scripts | `scripts/entrypoint.test.mjs`, `scripts/extension.test.mjs` |
| pnpm install | works (same extension files) | works in TUI (same code path) | works: packed tarball `pnpm add` + bin `--help` exits 0 | `scripts/extension-compat.test.mjs` (skips cleanly when pnpm is absent) |
| Path with spaces | works: spawns use argv arrays under a `realpathSync` root | works in TUI; refused headless as above | works: delegate argv keeps the spaced script path intact, no shell | `scripts/extension-compat.test.mjs` |
| Narrow terminal (40 col) | works: rows clipped to width, footer visible when it fits | n/a (no rendering) | works (registry output is width-flag driven by delegates) | `scripts/extension.test.mjs` narrow-width test, `scripts/extension-compat.test.mjs` |
| Resize | works: page size recomputed from `tui.terminal.rows` on every render; width taken per render | n/a | n/a | `scripts/extension-compat.test.mjs` resize test |

Outside interactive TUI the dashboard never calls `custom()` and `/model-fit-apply` never mutates silently: the guard is `mode === "tui" && hasUI !== false`, so legacy contexts with neither field degrade instead of crashing or applying. `session_start` is unchanged: it still applies only a fresh cached snapshot and never probes.

## CLI: `model-fit`

The npm package ships one canonical executable over the existing scripts (single registry: `scripts/lib/command-registry.mjs`; entrypoint: `scripts/model-fit.mjs`). It is backward compatible: every script below keeps its own flags, output and exit codes, and can still be run directly. There is no `mf` alias: the name is generic and conflict-prone, so `model-fit` is the only bin.

### Console & status

| Command | Delegates to / composes | Writes? |
|---|---|---|
| `model-fit status` | inventory snapshot + preflight summary, in-process | no (preflight cache only, as `inventory.mjs`) |
| `model-fit doctor` | `doctor.mjs` | no |
| `model-fit cache status` | preflight cache file, in-process | no |
| `model-fit cache audit` | `cache-audit.mjs` | no |

### Models, routes & roles

| Command | Delegates to / composes | Writes? |
|---|---|---|
| `model-fit models list` | `inventory.mjs` | no |
| `model-fit models inspect <model>` / `models compare <a> <b>` | one/two inventory snapshot rows, in-process | no |
| `model-fit routes list` / `routes check` | `agent-routing.mjs` (read-only projection/drift) | no |
| `model-fit routes plan` | `plan.mjs` | no |
| `model-fit routes apply` | `agent-routing.mjs` | only with `--apply` (see below) |
| `model-fit roles list` | `inventory.mjs --table` | no |

### Fit, quota & usage

| Command | Delegates to / composes | Writes? |
|---|---|---|
| `model-fit fit` / `roles recommend` | `matrix.mjs` | no |
| `model-fit fit explain --intent <name> [--role <role>]` | `matrix.mjs --json` spawned once + `scripts/lib/fit-intents.mjs` (named-intent filter/explainer) | no |
| `model-fit fit select [--role <r>] [--intent <i>] [--min-context N] [--min-output N] [--billing any\|free\|subscription\|api]` | `matrix.mjs --json` + `quota.mjs --json`, each spawned once, + `scripts/lib/selector.mjs` (MF-13 deterministic quota-aware selection) | no |
| `model-fit quota` | `quota.mjs` | no |
| `model-fit usage` | `usage.mjs` | no |
| `model-fit usage audit` | `observed-usage.mjs` aggregates, in-process; additive normalized `observations` + `telemetrySources` from existing owners (Pi JSONL, Beacon log; Keeper only behind `CPA_USAGE_KEEPER_URL`/`CPA_USAGE_KEEPER_TOKEN`) | no (the script itself writes a dated JSON; the audit does not) |

### Context policy

| Command | Delegates to / composes | Writes? |
|---|---|---|
| `model-fit context check` / `context plan` / `context explain` | `context-policy.mjs` (`--check` / default / `--json`) | no |
| `model-fit context apply` | `context-policy.mjs` | only with `--apply` (see below) |

### Token parameterization (pi-vcc)

Ownership split first: **this repo only computes the numbers**. Pi core (`shouldCompact`) and the pi-vcc package own the trigger, the message-history rewrite and the session reset; nothing here compacts or schedules a session (see [references/context-budget.md](references/context-budget.md), "Compaction Ownership").

Compaction fires when prompt occupancy passes the trigger:

```text
promptTokens > contextWindow - reserveTokens
```

When several compaction settings are present, pi-vcc precedence is `reserveTokens` > `compactPercent` > `compactAtTokens` (recorded in `localOrchestration.precedence` in [references/threshold-policy.json](references/threshold-policy.json)); this repo writes only `reserveTokens`, so its value always wins.

The policy numbers (all prompt-token occupancy, never prompt + completion):

| Parameter | Value | Meaning |
|---|---|---|
| `maxContextTokens` | 300000 | hard operational ceiling: no route's prompt ceiling exceeds this |
| `targetTriggerTokens` | 276000 | prompt ceiling target every derivation aims at |
| `preferredOperationalTokens` / `minimumTriggerTokens` | 256000 | trigger at/above this = preferred for long sessions |
| `delegationThresholdTokens` | 150000 | trigger at/above this = delegable to a subagent |
| `defaults.reserveFloor` | 16384 | minimum reserve regardless of vendor claims |

Derivation per route (`scripts/context-policy.mjs`, `deriveForModel`): let `protectable = nativeWindow - 276000`. A vendor `maxTokens` at/above the native window is unusable (it would collapse the trigger to zero), so it is capped at `protectable` and recorded as `local-operational-cap` — the claim is kept in the issue, never believed. Then `reserve = max(usableMaxOut, 16384, protectable)`, `trigger = nativeWindow - reserve`, `ceiling = min(trigger, 300000)`. Worked examples from a real host: a 1,000,000-token window derives reserve 724000 / trigger 276000; `opencode-go/grok-4.7` (500,000 window, vendor claims output = window, #111) derives cap/reserve 224000. The exception path matters: the local cap bounds the **reserve only** — at request time Pi sends the model's registered `maxTokens` clamped to the remaining room (`buildBaseOptions` in pi-ai), and no settings override exists for the direct `opencode-go/*` routes. The trigger is a threshold, not a guarantee: one large tool result can jump past it before compaction gets a chance to run.

Writes: `model-fit context preview` shows the exact diff; `model-fit context apply --apply` writes `settings.compaction.reserveTokens` plus per-model `compaction.modelOverrides[<route>].reserveTokens` in the Pi agent `settings.json`, after a timestamped backup (`settings.json.bak-context-policy-<timestamp>`). `model-fit context check` reports `match`/`drift`/`invalid` per route against those settings (advisory drift never blocks; an invalid active reserve is refused and removed).

### Reports, refresh & misc

| Command | Delegates to / composes | Writes? |
|---|---|---|
| `model-fit sources check` | `sources.mjs` `loadCatalogs()`, in-process | no |
| `model-fit bench` | `bench-baseline.mjs` | cases may write temp outputs |
| `model-fit report latest` | newest dated report: user reports dir first, legacy package `reports/` fallback (clean `no-report` state, exit 0, when neither has one), read-only | no |
| `model-fit refresh` | `preflight.mjs --refresh` | preflight cache file only |
| `model-fit completions bash\|zsh\|fish\|powershell` | generated from the registry | no |


Deferred (registered, never faked, exit 2 with a `not yet implemented` message): `explain` (no standalone engine; use `context explain`, `fit`, or `fit explain` for named-intent explanations), `research` (agent-driven via `/model-fit-refresh`; `doctor` states readiness), `restore` (no in-repo restore engine; backups are host-level).

### Fit intents: `model-fit fit explain`

`fit explain` filters and explains the recommendations `matrix.mjs --json` already emits (the only source of candidate rows; nothing is re-ranked or scored, and matrix row order is preserved). Intents are CLI-time filters only: **no new profile config file and no new settings key**. Pi/gentle-pi profile authorities stay where they already live — gentle-pi profiles and pins (`<configHome>/profiles.json`, profile pins, saved `models.json`, read via the exported helpers in `scripts/agent-routing.mjs`), pi-ext-roles assignments, and the gentle-pi routing that `agent-routing.mjs` projects. A competing profile system would duplicate those files, so none is added; pins are built by the handler from those existing authorities and passed to the pure explainer as a role -> route map.

| Intent | Gates (matrix row fields only, plus the ctx noted) |
|---|---|
| `fast-routine` | `speed`: measured `tps` at/above the named `FAST_ROUTINE_MIN_TPS` (50); below = fail, absent (`—`) = unknown |
| `balanced-development` | `coding-evidence`: `coding` index at/above 50; `speed-evidence`: measured `tps` present |
| `deep-reasoning` | `effort-depth`: `effort` high/xhigh/max; `capability-evidence`: `coding` at/above 50 or a measured `tb4` |
| `critical-review` | `effort-depth`: high/xhigh/max; `coding-evidence`: `coding` at/above 55 |
| `free-routes-only` | `billing-free`: `price` parses to `$0.00/$0.00`; any positive price = fail, `—` = unknown |
| `subscription-only` | `subscription-plan`: a detected plan on the row (`plan`) or in ctx `plans[domain]` covers the billing domain; an explicit none/api/metered plan = fail, otherwise unknown |
| `long-context-research` | `context-window`: `contextWindow` (row or ctx `contextWindows[route]`, from the inventory snapshot) at/above 256000 tokens — the `preferredOperationalTokens` of `references/threshold-policy.json`, read through `context-policy.mjs readPolicy()` (there is no exported constant, and the value is not duplicated in code; changing the policy file changes the gate); matrix rows carry no context field, so without ctx it is unknown, never fabricated |

Every intent also appends a `quota-evidence` gate from `assessFreshness` (cache-policy): quota evidence is reusable for routing only when freshly acquired in this operation, so stale/absent provenance (the committed allowances file) makes the gate `unknown` with reason `stale/absent quota evidence`. Unknown evidence never passes any gate. This gate only reports evidence state; quota-aware selection is out of scope here.

**Pin precedence.** If the pins map contains role -> route and that route is a matrix row, the row is marked `pinned=true` and is selected even when it fails the intent gates: it is reported `selected-by-pin` with the notice `explicit pin overrides intent`, never silently dropped or replaced. A pin naming a route absent from the matrix rows is reported in the Pin notice and is never emitted as a route. Without a pin, the selected row is the first row in matrix order passing every gate.

**Explanation fields.** Human output prints `Selected` (route, role, effort, pinned/selected-by-pin flags, `billingDomain`, `plan`, `price`, and eligibility `effort`/`context`/`output` from row fields, `unknown` when absent), `Why`, `Gates` (per-gate verdicts with evidence), `Rejected alternatives` (every other row with its first failing/unknown gate in declared gate order as the primary reason), `Fallback` (the next passing row, or the explicit string `none — no safe candidate for intent <name>`), and `Pin notice`. `--json` prints a single parseable document with the same fields (`selected`, `selectedByPin`, `pinNotice`, `fallback`, `quotaFreshness`, `candidates`, `rejected`). `explainFit` never emits a route not present in the rows.

**Exit codes.** Unknown or missing `--intent` exits 2 with a usage message on stderr and never spawns the delegate. A successful explanation exits 0 even when no row is eligible: the human text then states `unavailable` explicitly and the fallback is the `none — no safe candidate` string, because the explain command succeeded in explaining. Delegate spawn/parse failures exit 1 (no stdout document is fabricated). `fit explain` is read-only: it spawns `matrix.mjs --json` once and writes nothing.

### Deterministic selection (MF-13): `model-fit fit select`

`fit select` composes the existing owners without changing any of them: `matrix.mjs` still owns the row facts and their order (matrix order is the quality axis and is never re-scored or re-sorted here), `scripts/lib/fit-intents.mjs` still owns the intent gates (reused unchanged as additional gates), and `scripts/agent-routing.mjs` still owns desired assignments and the profile-pin authorities (its `--apply` computation and output are untouched; this command only reads pins through its exported helpers, exactly as `fit explain` does, and writes nothing). The audit verdict and the boundary are recorded in the `scripts/lib/selector.mjs` header: no proven overlap was merged, because none of those owners decides eligibility-before-ranking or quota-remaining semantics.

**Gates (declared order; all must pass; unknown is never a pass).** `identity` (route and model non-empty) -> `runtime-listing` (inventory-snapshot provenance reusable for routing under cache-policy live-availability; stale/absent is unknown for every row) -> `capabilities` (only capabilities named in requirements are demanded; absent evidence is unknown, explicit false fails) -> `context-output-floors` (demanded `minContextTokens` from the row or the inventory ctx map, `minOutputTokens` from row `maxOut` or the matrix floor string) -> `billing-domain` (`--billing` plus authorized domains; missing domain is unknown) -> `entitlement` (subscription billing reuses the fit-intents subscription-plan gate) -> `quota-policy` (below) -> `runtime-health` (explicit error markers fail; no health field on a matrix row is unknown, a documented choice, so live rows stay unknown here until a health signal exists) -> the named intent's gates, unchanged. The first non-pass gate in this order is each rejected candidate's primary reason.

**Ranking.** Eligible rows only, caller priority axes applied lexicographically with no composite score: `quality` (matrix order), `speed` (measured tps), `context` (context tokens), `cost` (parsed price), `quotaPreservation` (emitted quota remaining). Missing axis values sort last on that axis; the final tie-break is route ascending, then model ascending. The default priority is `quality` alone, so by default selection follows matrix order.

**Quota semantics.** Quota evidence is passed through exactly as its source emits it; no remaining number is invented and an api-equivalent `costEquivUsd`, when present, is an untouched label, never spend. An explicit `remaining: 0` (or `exhausted: true`) fails the quota gate for *every* billing type, paid routes included: exhaustion closes gates and opens none, and a paid route is never made eligible because included capacity looks exhausted. A positive emitted remaining passes only when fresh for this operation (same-operation acquisition); stale evidence is unknown and blocks auto-selection. An opaque entry with no emitted remaining is unknown unless this same operation re-probed it. Today's `quota.mjs --json` emits no `remaining`/`exhausted` field in any domain or allowance (the plan-allowances file is old, `capturedAt` passes through untouched), so the handler maps it to empty quota evidence and the quota gate is unknown on live data: `fit select` reports `status=unknown` rather than guessing. That is the intended quota-safe behaviour until a source literally emits remaining headroom.

**Pins.** A pin naming a row present in the matrix wins even when it fails gates 3+ (reported `pinned`/`selected-by-pin` with its gates shown; apply paths decide what that means). The one override: a pin failing `identity` or `runtime-listing` is not selected (`status=unknown`, `pinRejected` recorded) - safety beats pin for identity/listing only. A pin naming an absent route is reported in the pin notice, never emitted, and selection proceeds from rows only. A selected route is always a matrix row.

**Hysteresis/cooldown: not implemented.** No repeated-switching evidence exists in this repo (no selector-switching history, churn log, or flapping telemetry; the only cooldown mentions are the HA failover `cooldownMs` config and a health-probe dead-response pattern, neither of which records selector flapping). What would trigger it: timestamped selection history for one role, recorded by an existing owner, showing the top-ranked route alternating across consecutive evaluations with unchanged evidence (e.g. three or more alternations) - then a cooldown belongs in that owner and is composed here, not invented as a second memory in the selector.

**Exit codes.** Exit 0 whenever selection completed, including the `unavailable` (every candidate fails) and `unknown` (evidence blocks) verdicts: the command succeeded in deciding. Exit 2 is a usage error only (unknown `--intent`/`--billing`, a non-positive `--min-context`/`--min-output`), raised before any delegate spawns. Exit 1 is a delegate spawn/parse failure. `fit select` is read-only and writes no config or state.

Exit codes: `0` success; `1` delegate/not-found failure (delegate codes pass through unchanged, e.g. `doctor` blocked, `context-policy` drift); `2` usage error, unknown command, `--apply` on a non-apply command, or a deferred command. `--json` keeps stdout machine-readable: registry notes go to stderr and delegate stdout is untouched. `--help` and `--version` are registry-level; `model-fit <command> --help` never runs the delegate.

**No writes by default.** `routes apply` and `context apply` only pass their underlying `--apply` flag when you pass `--apply` to `model-fit`; without it they print the read-only report/check and state that no writes were made. `restore` performs no writes ever: it is deferred.

```bash
model-fit --help
model-fit doctor --no-network --json
model-fit models list --table
model-fit quota --json
model-fit context check
model-fit routes apply            # read-only report, no writes
model-fit routes apply --apply    # the only form that writes
model-fit completions zsh > "${fpath[1]}/_model-fit"
```

## Install

Install with the Vercel Skills CLI (Node 22+; the GitHub Actions release workflow uses Node.js 24):

```bash
# Pi (global), same mechanism as Engineering Excellence
npx skills@latest add darkrei08/pi-model-fit --skill pi-model-fit --global --agent pi --copy --yes

# Every supported agent
npx skills@latest add darkrei08/pi-model-fit --skill pi-model-fit \
  --agent codex claude-code antigravity antigravity-cli pi --global
```

From a local checkout, install from a temporary tracked-only copy. Skills CLI copies untracked runtime state too and fails on `.codegraph/daemon.sock`; `git ls-files` excludes it:

```bash
tmp=$(mktemp -d)
git ls-files -z | tar --null -T - -cf - | tar -xf - -C "$tmp"
(cd "$tmp" && npx skills@latest add . --skill pi-model-fit --global --agent pi --copy --yes)
rm -rf "$tmp"
```

The root `SKILL.md` remains the source for this GitHub/Vercel Skills CLI installation.

### npm/Pi package

The npm package is the Pi package source and can appear in the gallery at [pi.dev/packages](https://pi.dev/packages); there is no separate Pi artifact registry. The `pi-package` keyword and the `pi` manifest make the package discoverable and load its extension and skill:

```bash
# Install the published package into Pi
pi install npm:pi-model-fit@0.6.0

# Install it as an npm package
npm install pi-model-fit@0.6.0
```

### Reusable GitHub Action

The repository also exposes a composite GitHub Action from `action.yml`. It expects the caller to check out this repository and runs `npm run package:check` followed by `npm test` with Node.js 24 and npm 11.5.1. It has no inputs or outputs and does not read npm credentials:

```yaml
steps:
  - uses: actions/checkout@v4
    with:
      repository: darkrei08/pi-model-fit
      ref: main
  - uses: darkrei08/pi-model-fit@main
```

Use a branch or tag that contains `action.yml`; the npm package and the GitHub Action are separate delivery paths.

Run these commands locally before publishing. `npm login` prompts interactively; never put an npm token in this repository or in a command argument:

```bash
npm login --registry=https://registry.npmjs.org/
npm whoami --registry=https://registry.npmjs.org/
npm run package:check
npm test
npm pack --dry-run
```

GitHub Actions publishes on tags matching `v*` using Node.js 24 and npm Trusted Publishing (OIDC). The workflow grants `contents: write` for GitHub Releases and `id-token: write` for npm; it does not read an npm token. After the composite action passes `npm run package:check` and `npm test`, the workflow publishes npm only when that version is new, then creates or reuses a GitHub Release for the tag with generated notes using the built-in `GITHUB_TOKEN`. If the `npm-publish` GitHub Environment has required reviewers configured, GitHub pauses the job until they approve it. Otherwise, a matching tag publishes both npm and GitHub automatically.

Configure the release gate once:

1. In GitHub, open **Settings > Environments > New environment** and create `npm-publish`.
2. If GitHub exposes **Required reviewers** for this repository, enable it, add the maintainers who may approve releases, and save the protection rule. This is optional for npm Trusted Publishing.
3. In npm package settings, add a GitHub Actions Trusted Publisher for owner `darkrei08`, repository `pi-model-fit`, workflow filename `publish.yml`, and environment `npm-publish` if npm asks for one. No `NPM_TOKEN` GitHub secret is required by this workflow; an existing secret can remain unused until it is removed manually.
4. Create and push a tag only after the checks and release are ready:

```bash
# Example only: package.json must already contain version 0.6.0.
git tag v0.6.0
git push origin v0.6.0
```

The workflow runs `npm run package:check`, `npm test`, checks npm for the package version, runs `npm publish --access public` only when that version is not already published, and finally calls `gh release view/create` for the same tag. It omits `--provenance`; enabling it is a separate decision. Trusted Publishing still authenticates npm through GitHub Actions OIDC; GitHub Release creation uses only the built-in `GITHUB_TOKEN`. The GitHub Environment is an optional manual gate; pushing a tag alone starts the workflow.

The scripts need no external npm dependencies. Every script that prints a table takes `--width N` (default: the terminal width, floor 20):

```bash
node scripts/inventory.mjs   # installed and logged-in providers, usable models, alias/role resolution
node scripts/plan.mjs        # OpenAI and Anthropic plan
node scripts/catalog.mjs     # pi.dev catalog; add --update to record a baseline
node scripts/drift.mjs ~/.pi/agent/models.json   # local models.json vs pi.dev
node scripts/report.mjs      # cross-check catalogs and save <cache>/pi-model-fit/reports/YYYY-MM-DD.md (or $PI_MODEL_FIT_REPORTS_DIR); accepts --threshold-policy PATH
node scripts/threshold-policy.mjs  # validate the canonical threshold policy
node scripts/opencode-go-fit.mjs --url "$CLIPROXYAPI_MODELS_URL" --token-env CLIPROXYAPI_TOKEN --json
node scripts/cliproxyapi-catalog.mjs --url "$CLIPROXYAPI_MODELS_URL" --token-env CLIPROXYAPI_TOKEN --json
node scripts/preflight.mjs --json --refresh   # bounded, redacted Pi catalog + HA matrix
node scripts/quota.mjs --table               # billing domain, plan and published allowance per route
node scripts/usage.mjs --table --days 30     # observed tokens per 5h/day/week/month vs the published window
node scripts/matrix.mjs --table --aliases    # role and alias matrix: plan, quota, cost, speed, floor
node scripts/prices.mjs                      # local price vs indexed models.dev, LiteLLM and pi.dev
node --test scripts/sources.test.mjs          # source-index schema and URL wiring
node scripts/doctor.mjs                      # research stack availability and verdict
node scripts/inventory.mjs --table           # role view without a model in the loop
node scripts/benchmark.mjs --json            # static route/context evidence; no inference
node scripts/health-probe.mjs --json          # one bounded no-tool probe per canonical primary; exit 2 on UNKNOWN
node scripts/cache-audit.mjs --session <file> --json  # session cache telemetry and prefix invalidations
node scripts/skillopt.mjs                    # read-only SkillOpt mock dry-run
node scripts/memory-arbitration.mjs          # .ai/ decisions vs directives/conventions; exit 1 on contradiction
node scripts/skill-parity.mjs                # compare repo tree (tracked + untracked, non-ignored) vs deployed skill; --refresh copies repo -> deployed
```

## Documentation in `references/`

The README is the landing page; durable detail lives here. Start with the first three rows for how budgets and thresholds work.

| Document | What it holds |
|---|---|
| [`references/context-budget.md`](references/context-budget.md) | Context-window measurement, reserve formulas, proactive compaction |
| [`references/threshold-policy.json`](references/threshold-policy.json) | Machine-readable thresholds (150K delegation, 256K operational ceiling, role floors) — edit here, not in code |
| [`references/rubric.md`](references/rubric.md) | Role → capability, context, output, speed and effort requirements |
| [`references/source-index.json`](references/source-index.json) | Fixed source registry: URL/template, provider, purpose, cadence, caveats |
| [`references/parameter-index.md`](references/parameter-index.md) | Stable parameter registry for every comparison cell (unit, source of truth, evidence gate) |
| [`references/provider-index.md`](references/provider-index.md) | Providers and normalized Go/Plus/Pro/Free/API tiers |
| [`references/comparison-table.md`](references/comparison-table.md) | Durable subscription-tier and model-family comparison |
| [`references/comparison-canon.md`](references/comparison-canon.md) | Per-route canonical values |
| [`references/plan-quota-matrix.md`](references/plan-quota-matrix.md) | Plans, published allowances and effort policy per billing domain |
| [`references/research-toolchain.md`](references/research-toolchain.md) | Research stack: source access routes and verified failure modes |
| [`references/claude-code.md`](references/claude-code.md) | How Claude Code selects model and effort |
| [`references/pi-permissions-proposal.md`](references/pi-permissions-proposal.md) | Verified Pi trust boundary for scripts and extensions |
| [`references/research/2026-12-10-node-go-rust-benchmark.md`](references/research/2026-12-10-node-go-rust-benchmark.md) | Node vs Go vs Rust benchmark and the stay-on-Node decision (MF-14) |
| [`references/research/2026-12-10-performance-baseline.md`](references/research/2026-12-10-performance-baseline.md) | Measured performance baseline behind the snapshot work (MF-02) |

## Evidence files the site reads

| Path | Written by | Holds |
|---|---|---|
| `references/gateway-sync/<date>/` | `scripts/cliproxyapi-sync.mjs` | derived catalog wrapper (`rows` + `derivedFrom` sha256 of the local raw payloads), sync metadata; raw gateway/price payloads stay local and gitignored |
| `references/opencode-api/<date>-catalog.derived.json` | manual reduction of the official catalog snapshot | vendor limits and prices (derived summary; the raw snapshot stays local and gitignored) |
| `references/opencode-api/<date>-models-overlay.json` | `scripts/opencode-overlay.mjs` | the Pi `models.json` proposal; never applied automatically |
| `references/benchmarks/<date>/summary.json` | the local four-task harness | exact, code, review, summary results per route |
| `references/community-benchmarks/<date>.json` | recorded by hand from the published source | the third-party run, with its caveats |
| `references/independent-benchmarks/<date>.json` | `scripts/ingest-benchmarks.mjs` | matched rows from llmbenchmark.ai, each with its own source link |
| `references/observed-usage/<date>.json` | `scripts/observed-usage.mjs` | what this host actually spent per model, from the Beacon runtime log |
| `references/source-index.json` | maintained by hand | every registered source, with verification state and caveat |

## Where state lives

Generated state never goes into the installed package directory (in `node_modules` it may be read-only, and `reports/` is not shipped: `package.json` excludes `!reports/**`). Everything mutable resolves through `scripts/lib/state-paths.mjs`:

| State | Location | Override |
|---|---|---|
| Dated reports (`YYYY-MM-DD.md` / `.json`) | `$XDG_CACHE_HOME/pi-model-fit/reports/`, else `~/.cache/pi-model-fit/reports/` | `PI_MODEL_FIT_REPORTS_DIR` |
| Preflight cache (`preflight.json`) | `$XDG_CACHE_HOME/pi-model-fit/`, else `~/.cache/pi-model-fit/` (the same base reports sit under) | `PI_MODEL_PREFLIGHT_CACHE` |
| Catalog seen-baseline (`seen.json`, `catalog.mjs --update`) | same cache base | `XDG_CACHE_HOME` |
| HA failover matrix (`ha.json`), compaction settings (`settings.json`) | the Pi agent dir (`~/.pi/agent/` by default), written only by the explicit apply commands | `PI_CODING_AGENT_DIR`, `PI_MODEL_PREFLIGHT_HA_CONFIG` |

Readers search the user reports dir first, then fall back to the legacy package-root `reports/` read-only — existing checkout history keeps working, and an installed package with no `reports/` yields a clean `no report yet` state (exit 0), never an error or a write attempt into the package dir. Nothing writes to the legacy dir by default. An explicit `--out`/`--out-dir` inside a checkout or the user reports dir is still accepted (the weekly evidence refresh writes its committed report that way). Bundled references under `references/` stay immutable at runtime; the evidence scripts that update them (`weekly-refresh.mjs`, the sync/ingest scripts) are checkout maintainer flows, not installed-package runtime paths.

`report.mjs` resolves its default target from the user reports dir, not the
current directory. The default and any `--out` target must resolve inside the
user reports dir, the git worktree of a local checkout, or an installed skill
directory. Any other target is refused with exit status 1 and nothing is
written, so a refresh cannot scatter report state outside those roots.

`preflight.mjs` always invokes the full `pi --list-models` catalog without a
pipe-separated filter. It writes a mode `0600` cache atomically, records only
provider/model capability metadata, and marks provider/model routes as
`reachable`, `unavailable`, or `unknown`. `unknown` reachability never selects a
failover route, and a cached snapshot whose probe status is not `ok` is never reused.
Catalog visibility is not entitlement, inference, or quota verification; the command
never sends an inference request or prints auth data.
Use `--strict` for a scheduler/CI gate and `--cache`, `--ha-config`, or
`--timeout-ms` to bind the local paths and limits explicitly.

`benchmark.mjs` compares current role routes with up to two prior dated local
reports, checks context/output safety, and marks latency, inference, and quota
as NOT RUN or UNKNOWN unless separately authorized. `skillopt.mjs` invokes only
SkillOpt's staged `dry-run --backend mock` path and never adopts proposals. See
`references/pi-permissions-proposal.md` for the verified Pi trust boundary.

## Development

```bash
npm test               # 403 tests: units, extension compat, tarball smoke, atomic config
npm run package:check  # package metadata + entrypoint contract
```

Contributions: see [CONTRIBUTING.md](CONTRIBUTING.md). Wayfinder maps and ticket state live on GitHub Issues (`darkrei08/pi-model-fit`); closed Console map #123 shipped as 0.5.0 (Milestones A+B) and 0.6.0 (Milestone C).

## License

MIT — see [LICENSE](LICENSE).
