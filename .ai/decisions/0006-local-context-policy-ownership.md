# 0006 - Local context-policy ownership and precedence

- **Status:** Accepted
- **Date:** 2026-12-10
- **Supersedes:** -
- **Superseded-by:** -

## Context

`pi-model-fit` derives a context-budget policy (`scripts/context-policy.mjs`,
`references/threshold-policy.json`) while several other local components touch the same
compaction decision. The 2026-12-09 audit
(`references/research/2026-12-09-context-compaction-scope-audit.md`) mapped them once; this
ADR fixes the resulting contract so the same question is not re-investigated.

Revalidated on 2026-12-10 against the installed versions: Pi `1.8.0`, `@sting8k/pi-vcc`
`0.13.1`, Pi Herdr orchestration `config/context-window.json`.

## Decision

**One trigger owner: the Pi runtime.** `shouldCompact(contextTokens, contextWindow, settings)`
is `contextTokens > contextWindow - settings.reserveTokens`, with the per-model
`modelOverrides[route].reserveTokens` taking precedence over `compaction.reserveTokens`. Nothing
else schedules a compaction.

**One rewrite owner: pi-vcc.** With `overrideDefaultCompaction: true` (the installed
configuration) pi-vcc handles the `session_before_compact` event: it decides *how* the history
is summarized, never *when*. `skipForProviders` can defer the rewrite to a provider, and it
carries no threshold of its own.

**One declarative policy: this repository.** `references/threshold-policy.json` states the
target trigger, the operational ceiling, the reserve floor and the per-role budgets.
`scripts/context-policy.mjs` is the only code that turns them into reserves, and it is the only
writer of `settings.compaction.modelOverrides` (a locked atomic transaction).

**One declarative ceiling: Pi Herdr orchestration.** `config/context-window.json` declares
`maxContextTokens: 300000` and `targetTriggerTokens: 276000` for orchestrator and child
sessions. It ships a validator, not an enforcer: no runtime reads it to compact.

**pi-ext-roles carries no threshold.** Role files select a model alias; a child session inherits
the same global compaction block as its root. There is no per-scope threshold to reconcile.

Precedence when the numbers disagree: the runtime's registered window and the installed
`reserveTokens` decide what actually happens (observed state), then this repository's policy
(declared target), then the Herdr declaration. `pi-model-fit` reports the difference; it never
writes another domain's configuration without a recorded authorization.

## Consequences

- No double compaction: only Pi core triggers, only pi-vcc rewrites.
- No second configuration owner: `settings.compaction` is written only by the context-policy
  transaction; `ha.json` is written only by the runtime-refresh lock; Herdr's policy file is
  read-only here.
- Root and child sessions share one calculation because they share one settings block; a future
  project-level settings file would be a second owner and needs a new ADR.
- The operational ceiling is a local policy, not a runtime fact. The reserve enforces it only
  where the registered window is exact.
- `references/threshold-policy.json` cites `pi-vcc` precedence (`compactPercent`,
  `compactAtTokens`) that the installed `@sting8k/pi-vcc` `0.13.1` does not implement: its
  config exposes no absolute prompt cap, and the cited package (`@monotykamary/pi-vcc`) is a
  different scope. The precedence entry is documentation, not an available control, until that
  is corrected or the capability ships upstream. Requesting the cap belongs to the pi-vcc
  repository, not to a local workaround.

## Runtime acceptance (2026-12-10)

Verified against the installed versions (Pi `1.8.0`, `@sting8k/pi-vcc` `0.13.1`):

- Three writers, three distinct files, no overlap: `scripts/context-policy.mjs` writes
  `settings.compaction.modelOverrides` (locked, atomic); `scripts/lib/runtime-refresh.mjs` and the
  extension write `ha.json` (locked, atomic); `scripts/preflight.mjs` writes only its cache (atomic).
- No project-level `settings.json` exists in this repository, so a root and a child session resolve
  the same global compaction block, and role files carry no threshold.
- The refresh path never writes `compaction`, so a repeated refresh cannot restore an obsolete
  reserve; `--apply` is idempotent and preserves unrelated fields (regression tests in
  `scripts/context-policy.test.mjs`).
- pi-vcc handles `session_before_compact` (how the history is rewritten), not the trigger (when).

NOT RUN: a live refresh in a restarted Pi session (the gate tracked in #13) and an observed child
session startup. The operational target stays a compaction trigger: no absolute prompt cap is
available in the installed pi-vcc, so no absolute prompt guarantee is claimed.
