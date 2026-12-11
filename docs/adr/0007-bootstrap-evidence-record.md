# 0007 - Bootstrap evidence record

- **Status:** Accepted (operator decisions on #58 and #59, recorded 2026-12-10)
- **Date:** 2026-12-10
- **Supersedes:** -
- **Superseded-by:** -
- **Spec:** `references/research/2026-12-10-bootstrap-evidence-plan.md`
  (part of the #56 map; #60 duplication findings were not yet merged
  into this base at authoring time, see the spec's limitation note)

## Context

In the `pi-model-fit` Herdr worktree flow, the same worktree and branch
(`/root/.herdr/worktrees/pi-model-fit/dev`, branch `dev`) presented
three distinct `BOOTSTRAP_<id>` markers twice each (#60 brief facts).
Whether each repeat was a second execution or a second presentation of
one execution was not established in this base. Without a canonical
record, marker occurrences in a transcript can be miscounted as runs
or telemetry samples, and a replay can masquerade as a new execution.

## Decision

**One JSON record per bootstrap run, defined here, executed by Herdr**
(#58). The record's exact 11 fields, validation, and dedupe rule are
normative in the spec: identity is `runId` alone; the capture layer
keeps the first record per `runId` and later duplicate emissions only
increment `duplicatesSuppressed`; two executions always carry two
runIds and two records. The executor emits once per execution, the
Herdr capture layer is the only store writer and only deduper, and
the record lands at the repo-local path
`<worktree>/.herdr/bootstrap-evidence/<runId>.json` (created by the
Herdr-side change, git-ignored, no raw output or secrets). The
`BOOTSTRAP_<runId>` marker remains a human pointer to the record, and
replay must reference the `runId`, never re-emit.

## Consequences

- Evidence is counted in stored records, not marker occurrences; a
  repeated block is presentation until a record proves an execution.
- Duplicate delivery and true retry are distinguishable: same `runId`
  collapses to one record with a counter increment; a new execution
  mints a new `runId`.
- A same-`runId` duplicate with differing immutable fields is a
  conflict that blocks trust in that run, never a silent overwrite.
- This repository owns the definition only; the emitter/capture change
  and its live verification (duplicate-delivery, distinct-run control,
  replay) happen on the Herdr side per the spec's sequenced steps.
- Adding a field to the record requires a new revision of the spec,
  not an ad-hoc extension by an emitter.
