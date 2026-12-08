# Change & refactor log

> Notable changes and refactors, newest first. Memory, not a release changelog:
> capture why and what to know next time.

## 2026-12-08 — Map 66 complete: effort intelligence contract

Wayfinder map #66 closed all 24 child tickets. The deliverable is a contract, not settings: eight research notes under `references/research/2026-12-08-*.md` plus `scripts/rank-check.mjs`, covering comparison rows and forbidden comparisons (#82), the four-level confidence scale (#83), nine task classes (#84), effective token capacity and the 80% hard stop (#85), adaptive effort escalation (#86), pre-execution token estimation (#87), the 13-field role capability schema (#88), pricing and plan source precedence with 18 unpublishable fields (#89), and the deterministic recommendation algorithm (#90).

Why: effort was decided in one place with a hardcoded measurement date, and no note said which evidence may move a recommendation. Now only a route-and-effort-pinned row can, which means only the 2026-11-21 probe rows (159 rows, 37 routes) qualify at level 4.

What to know next time: `node scripts/rank-check.mjs` is the truthful state of the map, and today it assigns 3 of 15 roles and returns `insufficient evidence` for 12. The binding gap is the `delivery` facet, nothing records the effort the backend actually applied. Two delegated runs produced notes that cited evidence ids which did not exist and read #83 loosely; both defects were caught only by grepping the note for its identifiers and re-reading the rule, so grep before committing a generated note.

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
