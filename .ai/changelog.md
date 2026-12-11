# Change & refactor log

> Notable changes and refactors, newest first. Memory, not a release changelog:
> capture why and what to know next time.

## 2026-12-11 - v0.6.1 (quota routing completed live, tickets #19/#20/#33 closed)

Post-0.6.0 hardening merged to dev: Keeper quota adapter (cookie-login leg with embed > password > Bearer precedence, embed-session transport, `X-CPA-Usage-Keeper-Request: fetch` intent header on every Keeper POST), selector quota gate with guarded `--apply` move and executed return, HA ordering by fresh quota evidence, health-probe artifact now carrying per-route verdicts for gate 8, weekly-refresh quota-move step (strict env opt-in). Live drill 2026-12-11: Keeper quota present (openai-codex windows), health families alive, `fit select` selected with real evidence, guarded apply no-op with no exhausted credential. Verifiability (#20): global GGA profile covers *.mjs/*.md/*.rs, hooks 78/78 census-A roots, frozen-input report replay. Suite: 464 tests.

## 2026-12-10 - Derived-only vendor snapshots (#62): raw payloads leave the public repo

Operator decision: publish derived aggregates only; raw vendor payloads stay local and gitignored. Removed from tracking: `references/opencode-api/2026-12-06-catalog.json`, 7x `gateway-sync/<date>/gateway-models.raw.json`, 7x `prices.raw.json` (15 files, ~9 MB). Their local copies remain on this host under the new `.gitignore` patterns.

Each removed payload leaves a derived summary with provenance: `opencode-api/2026-12-06-catalog.derived.json` keeps the per-provider `limit`/`cost`/`type` rows consumers read plus `derivedFrom{sourceUrl, capturedAt, rawSha256}`; each `gateway-sync/<date>/catalog.json` is now a wrapper `{schemaVersion, derivedFrom, syncedAt, modelCount, rows}` with the gateway payload hash and the models.dev capture hash in `derivedFrom` (nested `prices`; pre-#62 local prices captures held selected rows, new syncs retain and hash the full fetched payload), and `sync.json` lists only the derived files. Rows are byte-identical to the previous bare arrays (verified against git HEAD), so no number changed.

Consumers adapted to the wrapper: `scripts/rank-check.mjs`, `scripts/ingest-benchmarks.mjs`, `scripts/recommend-periodic.mjs`, `.github/pages/data.mjs`; builders `cliproxyapi-sync.mjs` (hashes the exact raw bytes it writes locally) and `opencode-overlay.mjs` (discover `-catalog.derived.json`). No consumer read `gateway-models.raw.json` or `prices.raw.json` directly; the only prose reference was the Pages sources table. Modality noted: no catalog consumer reads an input-modality field, so none was invented; the OpenCode model `type` is preserved. Local-only notes live in `references/gateway-sync/README.md` and `references/opencode-api/README.md`.

What to know next time: `git add references/gateway-sync` in weekly-refresh now stages only derived files because the raw names are gitignored and untracked; never `git add -f` them. The dated snapshots were transformed in place per the operator decision, overriding the prose "never rewrite a dated snapshot" rule for shape only, never for numbers: `derivedFrom.rawSha256` ties every derived file to its local raw bytes.

## 2026-12-10 - v0.6.0 (Console Milestone C: performance + intelligence)

Deterministic quota-aware selector (`model-fit fit select`, MF-13): eligibility gates in declared order before any ranking, unknown evidence never passes, quota exhaustion closes every gate including paid routes, only literally-emitted quota fields are mapped (live quota schema emits no remaining, so the quota gate stays unknown-blocks — honest by design), pins keep precedence except identity/listing safety, no composite scores, hysteresis deliberately not added (no switching-churn evidence; trigger documented). MF-14 benchmark (Node vs Go vs Rust, identical-output prototypes): decision STAY NODE — native arms win ratios but save only 106-143ms against the predeclared 500ms gate; optimized Node path totals 165ms and production latency is the ~5s pi probe. MF-15 closed not-necessary. Suite: 403 tests.


## 2026-12-10 - v0.5.0 (Milestones A+B of the Model Fit Console map #123)

CLI foundation + interactive console over the unchanged v0.4.17 decision engine: one inventory snapshot per operation (MF-03, scripts/lib/inventory-snapshot.mjs), unified `model-fit` bin + shared command registry with shell completions (MF-04), cache freshness policy with provenance/age/invalidation (MF-05), user-w writable report state (MF-06), sectioned Pi-native dashboard opening read-only on cached evidence (MF-08), read-only config preview/diff for context settings and agent routing (MF-09), named fit intents with explainable gate verdicts and pin precedence (MF-10), non-interactive guards — dashboard notify-fallback and /model-fit-apply refused outside TUI (MF-11, found a real silent-mutation path). Measured baseline in references/research/2026-12-10-performance-baseline.md (probe ~5-6s floor). Suite: 368 tests.


## 2026-12-10 - Console goal Phase 0: release parity verified, 59 drifts classified, GGA failover confirmed

Baseline re-verified before the Model Fit Console goal: repo/package/installed/npm all `0.4.17`, tag `v0.4.17` on `origin`, `origin/main=a59e0b0`, `origin/dev=e962ded` (pre-record). The staged v0.4.17 changelog entry committed as `f0e392b` on `docs/v0417-release-record` after GGA passed: primary `cliproxyapi/gemini-4-hydrogen-xhigh` reported the ChatGPT usage limit and the gga-pi wrapper failed over to `cliproxyapi/gpt-6-sol` (STATUS: PASSED). No `--no-verify` was used.

The 59 advisory drifts from `context-policy --check` (58 match, 0 invalid, 5 unresolved `workflow/*-model` native-invalid, 6 not-applicable) classify mechanically by (expected, current) reserve pair: 25x 774000 vs 772576 (delta 1424), 10x 774000 vs 724000 and 2x 874000 vs 824000 (delta 50000, opencode-go), 4x 16450 vs 16400 (delta 50), 4x 874000 vs 774000 (delta 100000), 2x 3974000 vs 3918304 (subq-savant-1.4-free), 4 routes still at the 16384 legacy override (opencode-go kimi-k3/kimi-k3.1-pro/grok-4.7/subq-savant-1.4-free), and 11 small-native routes where the installed reserve exceeds the derived 16450 floor (hy3, hy4-preview, iceman-contributor-free, gemini-3.1-flash-image). With zero invalid, ADR 0006 still applies: no force-apply; drifts stay advisory until an authorized `/model-fit-apply` or refresh.

## 2026-12-10 - v0.4.17 released: context-policy hardening

PR #119 (18 commits) merged to `dev`, bump PR #120, promotion PR #121 to `main` (`a59e0b0`), annotated tag `v0.4.17` published by the tag workflow (trusted publishing, run 48580193670). Independent review found no code regressions; its one blocker (stale PR body from a shared /tmp file) was fixed before merge.

What to know next time: `gh pr edit` failed on the Projects-classic GraphQL deprecation, and the body rewrite went through `gh api -X PATCH` instead. npm registry visibility lagged the successful publish by minutes (provenance processing); the workflow log line `+ pi-model-fit@0.4.17` is the publish proof, `npm view` catches up later. Host settings were backed up before the global update (`settings.json.bak-pre-v0.4.17-*`); the validated policy was not force-applied because no active reserve is invalid.


## 2026-12-10 - Context-policy hardening: installed reserve, atomic apply, one metadata source, local cap

Five reviewed work units on `dev` (`d22806e`, `7fd7271`, `9b91b7f`, `27e77c8`, `3717890`) plus ADR `0006`:

- The installed reserve is judged on its own, so a valid derived row with an override at the window is `invalid`, not drift, and `--check` exits 1. Negative, zero, non-finite and non-numeric reserves are invalid too.
- `--apply` is a locked atomic transaction reusing `withFileLock` and `atomicWriteJson`: read under the lock, validate, back up, replace, keep the file mode, never replace a malformed file. An invalid override loses only its `reserveTokens`, not the operator's other fields.
- The policy reads the runtime inventory alone. The dated gateway catalog is excluded from the npm package, so preferring it made a source checkout and an installed package derive different reserves (12 vs 42 advisories). Exactness is not restored by a second source: see `references/research/2026-12-10-installed-package-policy-parity.md`.
- Text and JSON share one verdict and one exit code (0 pass, 1 invalid active, 2 cannot evaluate); logs go to stderr in JSON mode; the apply output distinguishes pre- and post-apply state.
- A generation claim at or above its own window is capped locally at `window - targetTrigger` with `provenance: local-operational-cap`, so the 276K prompt ceiling is enforced and the claim is recorded rather than believed. `unresolved` now means only an unreadable native window.

What to know next time: the displayed window is rounded (`1M` for 1000000, `1.0M` for 1048576), so reading it as a point gave a 324576 runtime trigger for a 1M route, above the 300K operational ceiling. `formatTokenCount` is verified and the display is now read as an interval: the reserve uses the upper bound (774000 for `1.0M`, giving 274576 on the real 1048576 window; 3974000 for `4.2M`, giving 220304 on 4194304) and the lower bound judges an installed reserve. Identical output between checkout and package was not correctness; the guarantee is `trueWindow - reserve <= 276000` for every window the display could mean. The installed `@sting8k/pi-vcc` 0.13.1 still exposes no absolute prompt cap, and `threshold-policy.json` cites one from a different package scope.

## 2026-12-08 — Map 66 complete: effort intelligence contract

Wayfinder map #66 closed all 24 child tickets. The deliverable is a contract, not settings: eight research notes under `references/research/2026-12-08-*.md` plus `scripts/rank-check.mjs`, covering comparison rows and forbidden comparisons (#82), the four-level confidence scale (#83), nine task classes (#84), effective token capacity and the 80% hard stop (#85), adaptive effort escalation (#86), pre-execution token estimation (#87), the 13-field role capability schema (#88), pricing and plan source precedence with 18 unpublishable fields (#89), and the deterministic recommendation algorithm (#90).

Why: effort was decided in one place with a hardcoded measurement date, and no note said which evidence may move a recommendation. Now only a route-and-effort-pinned row can, which means only the 2026-11-21 probe rows (159 rows, 37 routes) qualify at level 4.

What to know next time: `node scripts/rank-check.mjs` is the truthful state of the map, and today it assigns 3 of 15 roles and returns `insufficient evidence` for 12. The binding gap is the `delivery` facet, nothing records the effort the backend actually applied. Two delegated runs produced notes that cited evidence ids which did not exist and read #83 loosely; both defects were caught only by grepping the note for its identifiers and re-reading the rule, so grep before committing a generated note.

## 2026-12-09 - Sent effort deployed end to end

Built and deployed `cli-proxy-api:v8.1.8-sent1` (patch on tag v8.1.8) and `cpa-usage-keeper:sent1` (migration `20261024_usage_event_reasoning_effort_sent`). Stack commit `c9d0db2`, Postgres dumped to `/tmp/keeper-backup-20261209T020719.sql` first. Both containers healthy, gateway 200 on :8317, Keeper readyz 200 on :8080. A real request now writes `reasoning_effort=high` and `reasoning_effort_sent=high` in two separate columns, and the sent column stays empty where no thinking config was applied.

What to know next time: the Keeper persists only known columns, so a gateway payload field is worthless without the matching migration; and the gateway's config store is a git repo it pulls AND pushes, so a local unsynchronized commit crash-loops the container.

## 2026-12-08 - Map 91: the applied effort has no carrier

Charted map #91 with four tickets and closed three in the same session.

- #92 answered the blocking question: no existing signal records the reasoning effort a backend actually applied. Requested is logged three times, the post-clamp sent value twice, applied never. Only reasoning token counts come back, and they are a consequence, not a verdict. Probe-row verdicts: verified 0, clamped 0, unknown 159.
- #94 adopted the 2026-12-06 gateway snapshot (100 validated rows) and made `scripts/rank-check.mjs` resolve the newest snapshot in one place. Universe gap 106 -> 39, verdicts unchanged at 3 assigned / 12 insufficient. 32 of the 39 are `opencode-go/*`, which no CLIProxyAPI snapshot can cover.
- #95 swept the whole local registry: one drift, `openai-codex/gpt-6.1-sol` contextWindow 272000 against 500000. 272000 is the long-context price threshold, not a capability. Patch verified on a copy, not applied because the runtime file is operator-owned.
- #93 is rescoped to record the sent value with request-log correlation, never labeled applied.

What to know next time: naming a sent value "effective" is the trap in this area. Also the map's frontier changed shape: what remains is a schema decision (may the ranking accept a weaker, labeled sent state) rather than more measurement.

## 2026-11-30 — Release 0.4.11: hermetic report test

The `v0.4.10` tag workflow failed at "Verify package": `scripts/report.test.mjs` expected `**GGA Configuration Source**: `.gga PROVIDER metadata``, but a clean GitHub checkout has no `.gga` (it is an untracked symlink to the local GGA profile), so the source resolved to `UNKNOWN` and npm publication plus GitHub Release never ran. Fixed by having the fixture write its own non-secret `PROVIDER` metadata beside the temporary Pi config, and by resolving that metadata from the Pi config directory first, the skill root second. Verified with a clean-checkout simulation (`git ls-files` copy, no `.gga`): report tests pass 4/4.

## 2026-11-30 — Deprecated hy4 route replacement and release 0.4.10

Replaced the deprecated `hy4-flash-free` route with `hy4-flash` across skill docs, prompts, task ledgers, reference JSON/Markdown and report generators after the provider returned HTTP 410 `ModelDeprecated`. Normalized the source-index status vocabulary to the four allowed values, reported source caveats/billing/plan/GGA availability/headroom warnings, and fixed the canonical comparison table so Codex Plus is not assigned OpenCode Go allowances. Aligned the runtime `settings.json` reserve-token entry to `opencode-go/hy4-flash`. CLI sweep: 20 commands PASS; six commands need external credentials or write side effects and were not exercised. `npm test` 188/188, `package:check` PASS.

## 2026-11-24 — Repository memory contract

Added `.ai/` under the `ai-memory-kit` contract: `CONTEXT.md`, `conventions.md`, `directives.md`, `todo.md`, `problems.md`, `changelog.md`, `decisions/0001-wayfinder-implementation.md`, `manifest.yml` with `engram_name: pi-model-fit`. Reason: the evidence rules, domain ownership, backup contract, route authorization and memory arbitration existed only in sessions and wayfinder maps.

The contract states that `.ai/` is authoritative and Engram is a cache, that evidence and decisions belong to this repository while runtime, secrets, and usage belong to the gateway stack, the store and the keeper, that backup is local restic plus a verified restore drill, and that the Gemini control-route substitution is the only route change currently authorized. `.engram/chunks/` is not populated yet; `aimem sync` is tracked in `.ai/todo.md`.

- 2026-11-24: applied the authorized control-route substitution to `cliproxyapi/gemini-4-hydrogen-xhigh`, merged report/memory/research work units, and recorded Wayfinder implementation evidence.

- 2026-11-24: merged the Wayfinder release branch into local `main` and added `RELEASE_NOTES.md` for an untagged `v0.4.1` draft with the Non verificato state.

- 2026-11-25: confirmed the release note Non verificato state and residual risk; no push, tag, release, live probe, backup write or OAuth login was performed.

- 2026-11-25: published the v0.4.1 release cycle with verified gateway/price refresh, real restic backup plus restore drill, clean-session 132/132 suite, today report, and explicit non-verified OAuth/Gemini probe state. npm publish failed because this repository has no package.json; v0.4.0 was not rewritten.

- 2026-11-25: cleared the draft-era memory debt. The v0.4.1 note is cited as published (tag on `origin`), the restore drill is cited with its date, command, dump and restic snapshot, the stale `.ai/` draft worktree is recorded as superseded by merge `7be1cfc`, and runtime compaction is declared out of scope here: `AGENTS.md` now requires reading `.ai/manifest.yml` before an Engram write.

- 2026-11-30: fixed the local Skills CLI install path after `EINVAL` on `.codegraph/daemon.sock`. The CLI copies untracked runtime state, so `README.md` now installs from a temporary `git ls-files` tracked-only copy. `prompts/model-fit-plan.md` now uses the real `quota.mjs --json` flag and `plan.mjs` for Anthropic plan detection; the previous `--plan` flag did not exist.

- 2026-11-30: `benchmark.mjs` now reports below-threshold routes with the canonical `thresholdPolicy.reporting.thresholdFailure` value (`ADVISORY`) instead of hard-coded `FAIL`, so a 16.4K output route no longer fails correctness while remaining non-PASS for context safety. Added a focused regression test.

- 2026-11-30: the tag-triggered `publish.yml` workflow now also creates or reuses a GitHub Release for `v*` tags after package checks and npm publication. It uses the built-in `GITHUB_TOKEN` with `contents: write` and generated release notes; npm publication still uses OIDC with no custom secret.

- 2026-11-30: prepared version `0.4.8` after `v0.4.7`; updated `package.json`, `package-check.test.mjs`, README install/tag examples and `RELEASE_NOTES.md` for the tag-triggered npm and GitHub Release publication.

- 2026-11-30: made `pi-extensible-workflows` the sole workflow scheduler and documented the fallback. Live `settings.json` now filters `gentle-ai.ts` and `workflow-autostart.mjs`; `docs/agents/workflow-precedence.md` records the precedence and the isolated-process fallback. `skill-parity.mjs` excludes the four local-only evidence/ODD files so the deployed skill remains identical at 236 files.

- 2026-11-30: `preflight.mjs` now fails closed on cached evidence whose probe status is not `ok`. A fresh `unknown` snapshot no longer bypasses the `pi --list-models` probe; README and SKILL state the cache rule, with regression coverage in `scripts/preflight.test.mjs`.

- 2026-12-07: retired the duplicated `odd/<slug>/tasks` mirror layout. 20 mirrors, 11 divergent, every divergent one an older snapshot of its flat spec; `scripts/skill-contract.test.mjs` now fails if the layout returns.

- 2026-12-07: committed the 2026-12-06 gateway snapshot and its report, the newest evidence in the repository, which had been left untracked for a day.

- 2026-12-07: the OpenCode Go limits landed in the gateway stack (`cffa73e`): 37 of 38 `go/*` routes declare the real `max-context-length`, `go/beam-free` is gone, and `/v1/models?client_version=pi` reports the real window. Pi needed `~/.pi/agent/cliproxyapi-models.json` removed before it saw the new values. The output ceiling stays at the 16384 default because the block has no output-token field.

- 2026-12-07: the Pages site became a real evidence view. `.github/pages/build.mjs` now renders four pages (overview, sortable route table, benchmark matrix, reports) from the gateway catalog, the OpenCode overlay, the local benchmark summary and a dated third-party benchmark recorded in `references/community-benchmarks/2026-12-07-opencode-free-codecontests.json`. Catalog facts, local measurements and third-party claims carry separate badges and are never merged into one number; `scripts/pages-build.test.mjs` covers row counts, escaping, credential patterns and internal links. The workflow had been failing since 2026-11-30 because GitHub Pages was never enabled.
