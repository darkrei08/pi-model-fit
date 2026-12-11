# 0007 - Bootstrap evidence record

Status: accepted (operator decisions on #58/#59, 2026-12-10). Canonical
ADR: `docs/adr/0007-bootstrap-evidence-record.md`; normative spec:
`references/research/2026-12-10-bootstrap-evidence-plan.md`. Keep this
file in sync with the ADR when the decision changes.

## Context

The `pi-model-fit` Herdr worktree flow presented three distinct
`BOOTSTRAP_<id>` markers twice each in the same worktree
(`/root/.herdr/worktrees/pi-model-fit/dev`, branch `dev`; #60 brief
facts — the #60 findings file was not yet in this base). Without a
canonical record, transcript occurrences can be miscounted as runs and
a replay can masquerade as a new execution.

## Decision

One JSON record per bootstrap run, defined by this repository,
executed by Herdr (#58). Identity is `runId` alone; the Herdr capture
layer keeps the first record per `runId` and later duplicate emissions
only increment `duplicatesSuppressed`; two executions always carry two
runIds. The executing component emits once; the capture layer is the
only store writer and deduper; the record lands at the repo-local,
git-ignored path `<worktree>/.herdr/bootstrap-evidence/<runId>.json`
(created Herdr-side, no raw output or secrets). `BOOTSTRAP_<runId>`
remains a human pointer, and replay references the `runId`, never
re-emits. Record fields, dedupe/conflict rules, ownership, sequenced
correction steps, and telemetry truthfulness rules are normative in
the spec cited above.

## Consequences

Evidence is counted in stored records, not marker occurrences;
duplicate delivery collapses by `runId` while a true retry mints a new
`runId`; a same-`runId` conflict blocks trust in that run. This
repository owns the definition only — the emitter/capture change and
live duplicate-delivery, distinct-run, and replay verification happen
on the Herdr side. Adding a record field requires a spec revision.
