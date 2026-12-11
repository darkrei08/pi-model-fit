# Bootstrap evidence: decision-complete correction plan (#56, #58, #59)

Date: 2026-12-10. Status: decision-complete specification for the
operator decisions on #58 (ownership) and #59 (canonical record), to
complete the map #56. Implementation belongs to Herdr (see section 4);
this repository defines the contract only. Classification of the
observed duplication itself is #60's research ticket.

## Limitation: #60 findings not yet in this base

`references/research/2026-12-10-bootstrap-duplication.md` does NOT exist
in this worktree at authoring time (verified: the `references/research/`
listing contains no such file, and this base is `dev` at `11a2c16` plus
the README commits). This plan therefore works from the #60 brief facts
as relayed in the commissioning brief:

- Worktree `/root/.herdr/worktrees/pi-model-fit/dev` (path verified to
  exist on this host at authoring time), branch `dev`.
- `BOOTSTRAP_2cd7c0379b424c2196b41cc14f666d34`,
  `BOOTSTRAP_b43cccab44dc434b84d22b7d8a9fdcab`, and
  `BOOTSTRAP_2e8fadba17a043b782fc669a55d290d5` each appear twice with the
  same worktree and branch.

Unresolved until #60 lands: whether each duplicate is a second
execution, a second presentation of one execution, or ambiguous. The
contract in sections 1-2 is correct under either classification: dedupe
is keyed by the `runId` of one execution, and two executions carry two
runIds. Before the Herdr implementation step (section 3, step 2), the
#60 findings must be re-read and `sourceComponent` values and the
identified origin layer reconciled with them.

## 1. Canonical bootstrap evidence record (#59)

Exactly one JSON record per bootstrap run. The record is the evidence;
the `BOOTSTRAP_<runId>` marker printed in panes/transcripts is only a
human pointer to it.

### Schema

The record contains exactly these 11 keys, no more, no fewer. Adding a
key is a new revision of this spec (new ADR note), never a silent
extension.

| Field | Type | Rule |
|---|---|---|
| `runId` | string | Identifies one execution. Matches `^[A-Za-z0-9][A-Za-z0-9_-]*$`. Minted once by the executing component per execution; never reused by a later execution. The human marker is exactly `BOOTSTRAP_<runId>`. |
| `worktree` | string | Absolute canonical path of the worktree the bootstrap ran in. |
| `branch` | string or null | Branch checked out at run start. `null` only for a detached HEAD; `headSha` then carries the identity. |
| `headSha` | string | Full 40-hex lowercase git SHA (`^[0-9a-f]{40}$`) resolved at run start, before the command executes. |
| `startedAt` | string | ISO 8601 UTC timestamp (`...Z`) when execution started. |
| `endedAt` | string | ISO 8601 UTC timestamp when execution finished. Must be >= `startedAt`. |
| `command` | array of strings | Non-empty argv exactly as executed (argv[0] first). Secret-bearing elements are forbidden: an element that would carry a credential value is recorded as `[REDACTED]`, never with the value. |
| `exitCode` | integer | Exit code of the command. `0` means success; any other value is preserved as-is, never normalised. |
| `outputSha256` | string | 64-hex lowercase SHA-256 (`^[0-9a-f]{64}$`) over the exact raw output bytes (stdout and stderr merged in emission order, no trimming, no newline conversion). Raw output is never stored in the record. |
| `sourceComponent` | string | Machine name of the executing/emitting component, format `<owner>.<component>` (e.g. `herdr.worktree-bootstrap`). Only the executing component may emit a record; this spec registers no other initial value. |
| `duplicatesSuppressed` | integer >= 0 | Count of later duplicate emissions of this same `runId` suppressed by the capture layer. Starts at `0`; the only field the capture layer may ever change after storing. |

All fields except `duplicatesSuppressed` are immutable once stored.

### Dedupe rule

The identity of a run is `runId`, nothing else.

- The capture layer keeps the **first** record received for a `runId`.
- Any later emission carrying an already-stored `runId` is a duplicate:
  it does not create a record, does not overwrite any immutable field,
  and only increments `duplicatesSuppressed` by 1 on the stored record.
- If a duplicate's immutable fields differ from the stored record (same
  `runId`, different `headSha`, `exitCode`, `outputSha256`, `command`,
  timestamps, `worktree`, `branch`, or `sourceComponent`), the capture
  layer still keeps the first record and increments the counter, but
  writes a conflict entry to its local capture log. A conflict makes
  the run ambiguous: it blocks trust in that run's evidence (section 5)
  and fails verification. It is never merged, averaged, or overwritten.
- A true retry is a new execution and therefore a **new** `runId` and a
  new record. "Rerun twice, assert one record" is only true for
  duplicate delivery of one execution; two executions assert two
  records (section 3, verification cases a and b).

### Example (synthetic values; shape normative)

```json
{
  "runId": "example-run-0001",
  "worktree": "/root/.herdr/worktrees/pi-model-fit/dev",
  "branch": "dev",
  "headSha": "1111111111111111111111111111111111111111",
  "startedAt": "2026-12-10T00:00:00Z",
  "endedAt": "2026-12-10T00:00:05Z",
  "command": ["example-bootstrap", "--verify"],
  "exitCode": 0,
  "outputSha256": "2222222222222222222222222222222222222222222222222222222222222222",
  "sourceComponent": "herdr.worktree-bootstrap",
  "duplicatesSuppressed": 1
}
```

`duplicatesSuppressed: 1` above means this one execution's emission
reached the capture layer twice. A freshly emitted record starts at 0.

### Validation on read

A consumer rejects (does not silently repair) a record that: does not
parse as JSON; has missing or extra keys; violates any type or pattern
above; has `endedAt < startedAt`; or has a non-integer `exitCode` or a
negative/non-integer `duplicatesSuppressed`. A rejected record is not
evidence for the run.

### Accepted and rejected examples (#59)

| Case | Verdict | Why |
|---|---|---|
| Two records, different `runId`s, same worktree/branch | Accepted | Two executions (a true retry). |
| One record, `duplicatesSuppressed: 1`, after its emission was delivered twice | Accepted | One execution, duplicate delivery suppressed by identity. |
| Two files for the same `runId` | Rejected | Violates one-record-per-run; the second file is not evidence. |
| Marker `BOOTSTRAP_<runId>` printed twice, one record, counter `0` | Accepted as presentation | The marker repeating is display; evidence count is files, not marker occurrences. Counter stays `0` unless a duplicate emission reached the capture layer. |
| Replay of a transcript creates a new record | Rejected | Replay references the `runId`; it never emits (section 5). |
| Record missing `exitCode`, or carrying raw output/token values | Rejected | Fails validation; also violates the no-secrets rule. |
| Same `runId`, duplicate with different `outputSha256` | Ambiguous, not trusted | Conflict: first record kept, counter incremented, trust blocked. |

## 2. Emitter/capture boundary

```text
EXECUTING COMPONENT (Herdr worktree bootstrap; the only emitter)
  runs the bootstrap command exactly once per execution
  captures: start time, worktree, branch, headSha at start,
          exact output bytes, exit code, end time
  mints runId once, computes outputSha256 over the exact bytes,
  prints the human marker BOOTSTRAP_<runId> (once per execution)
        |
        | emits ONE record (duplicatesSuppressed = 0)
        v
CAPTURE LAYER (Herdr; the only writer of the evidence store, the only deduper)
  keyed by runId:
    first arrival  -> store atomically (temp file in same directory, then rename)
    later arrival  -> duplicatesSuppressed += 1 on the stored record only;
                      immutable fields never overwritten;
                      differing immutable fields -> local conflict log entry
  store: <worktree>/.herdr/bootstrap-evidence/<runId>.json
         (repo-local path below the worktree root; git-ignored by the
          Herdr-side change in section 3 so evidence is never committed,
          and the record contains no secrets by construction)
        ^
        | reads store, references runId; never emits, never mints
CONSUMERS (workflow result delivery, transcript/TUI rendering, replay,
           Pi session text, reviewers in any repository)
  may display the marker/record any number of times (presentation);
  evidence count is always the number of stored records, never displays.

pi-model-fit (this repository): defines this schema, the dedupe rule,
  and the verification cases. It contains no emitter and no store
  writer for bootstrap evidence, and never writes Herdr's store.
```

Boundary invariants:

- Who may emit: only the executing component (`sourceComponent`).
- Who dedupes: only the capture layer, by `runId`, at store time.
- Where the record lands: the repo-local store path above, one file per
  `runId`, never committed, never containing raw output, environment
  values, tokens, or `auth.json`/`ha.json` contents.
- No consumer (including this repository, workflow delivery, TUI
  rendering, and replay) may mint a record, re-emit one, or increment
  the counter. Rendering the marker again is not an emission.

## 3. Correction steps, sequenced

| Step | Where | Action | Done when |
|---|---|---|---|
| 0 | This repository | Re-read the #60 findings once `references/research/2026-12-10-bootstrap-duplication.md` lands; reconcile the origin layer and `sourceComponent` naming with section 1. The schema and dedupe rule do not change unless #60 proves the emitter mints a fresh `runId` per presentation, in which case the Herdr fix must mint once per execution. | #60 findings cited or their absence re-confirmed in the Herdr change description. |
| 1 | This repository (here) | Land this spec and `docs/adr/0007-bootstrap-evidence-record.md`. | `npm run package:check` exits 0; every path cited in both documents exists (the Herdr store path is explicitly proposed, not existing). |
| 2 | Herdr side (`pi-herdr-orchestration` / Herdr integration, per #58) | Implement the emitter and capture layer to sections 1-2: mint `runId` once per execution, capture start identity and exact output bytes, hash, emit once, atomic store at `<worktree>/.herdr/bootstrap-evidence/<runId>.json`, dedupe by `runId` with counter-only increments, conflict log, git-ignore rule for the store directory, and repository tests. This repository does not edit that code. | Herdr-side change merged in its own repository with its tests passing. |
| 3 | Herdr flow, on a worktree designated by the Herdr owner for verification | Run the verification cases below. | All assertions hold; outputs recorded in the Herdr change, not committed as bootstrap evidence here. |
| 4 | #56 map | Close #58, #59, and #56 with links to step 1 (definition) and step 3 (verification evidence). #60 closes on its own findings. | Issues reference the landed spec and the recorded verification. |

Verification cases (step 3). "Rerun bootstrap twice, assert one record"
is case (a) only when the same emission is delivered twice; case (b) is
the control that proves the dedupe does not collapse distinct runs.

- (a) Duplicate delivery: deliver one execution's emission to the
  capture layer twice. Assert exactly one `<runId>.json` exists,
  `duplicatesSuppressed` is `1`, and every immutable field is unchanged
  from the first emission.
- (b) Distinct-run control: execute the bootstrap twice as two runs.
  Assert two records with two different `runId`s, each presenting its
  own marker once.
- (c) Replay: replay/render the captured pane or transcript again.
  Assert no new record file appears and `duplicatesSuppressed` is
  unchanged: replay references the `runId`, it does not emit.
- (d) Failure path: run a bootstrap whose command exits non-zero.
  Assert one record with that exact `exitCode` preserved.
- (e) Conflict and secrets: deliver a same-`runId` emission with a
  different `outputSha256`. Assert the stored record is unchanged
  except the counter, a conflict is logged, and no stored record
  contains raw output, environment values, or credential values.

Exact commands for step 3 belong to the Herdr-side change (step 2),
which owns the CLI; this spec pins the assertions, not their surface.

## 4. Ownership (#58)

Operator decision recorded for #58: this repository defines the
contract; Herdr executes (capture/emitter dedupe).

| Concern | Owner | Boundary |
|---|---|---|
| Canonical record schema, dedupe rule, truthfulness rules, verification assertions | `pi-model-fit` (this repository) | Defines only. No bootstrap emitter, no evidence store writer, no Herdr code changes here. Normative copy: this plan and `docs/adr/0007-bootstrap-evidence-record.md`. |
| Executing the bootstrap, minting `runId`, emitting the record | Herdr worktree bootstrap component | Emission happens once per execution, at completion, by the component named in `sourceComponent`. |
| Capture layer: dedupe by `runId`, counter increments, conflict log, atomic store, git-ignore for the store | Herdr | The only writer of `<worktree>/.herdr/bootstrap-evidence/<runId>.json` (proposed path, created by step 2). |
| Workflow result delivery and transcript/TUI presentation | `pi-extensible-workflows` / Herdr integration presentation layers | Transport and display only. May reference `runId` and the stored record; must not mint, re-emit, or count displays as runs. |
| Replay | Consumer of the store | References the record id (`runId`). Never re-emits, never increments `duplicatesSuppressed`. |
| Model selection, provider routing, quota policy, GGA policy, performance optimisation | Unchanged, outside this correction | Not decided or altered by #58/#59; explicitly out of scope per both tickets. |

## 5. Telemetry truthfulness rules

- One execution produces one record. Evidence is counted in stored
  records per `runId`, never in marker occurrences, transcript blocks,
  pane captures, or replays.
- No duplicated blocks as evidence: a repeated marker/command/output
  block is presentation until an execution record proves otherwise. It
  must not be counted as a second run or as a second telemetry sample.
- No misleading replay: replay must reference the record id (`runId`)
  and show the stored record. A replay that re-emits the block as if a
  new execution happened is a defect, not evidence.
- `duplicatesSuppressed` counts duplicate emissions received by the
  capture layer only. Replays, re-renders, and transcript copies do not
  increment it.
- Any duration/token/throughput figure attached to a bootstrap run must
  cite its `runId` and use the stored record's fields
  (`startedAt`, `endedAt`, `exitCode`, `outputSha256`). Unattached or
  duplicated blocks are excluded from aggregation. This rule is
  consistent with `references/research/2026-12-10-telemetry-owners.md`:
  figures are copied only from fields a source literally emits, never
  invented or re-derived from duplicated displays.
- A same-`runId` conflict (section 1) makes the run ambiguous: its
  figures are excluded and the conflict is reported, never silently
  resolved by picking the later block.
- The record proves the hash captured at emission time. Trust in the
  raw output additionally requires the capture layer's retained bytes
  to hash to `outputSha256`; the record alone never embeds that output.

## Verification for this plan (this change)

- `npm run package:check` — exit 0 required (see final report for the
  recorded run).
- Cited-path check: `references/research/2026-12-10-bootstrap-evidence-plan.md`
  (this file), `docs/adr/0007-bootstrap-evidence-record.md`,
  `docs/adr/0006-local-context-policy-ownership.md`,
  `.ai/decisions/0006-local-context-policy-ownership.md`,
  `.ai/decisions/0007-bootstrap-evidence-record.md`,
  `.ai/manifest.yml`, `docs/agents/domain.md`,
  `references/research/2026-12-10-telemetry-owners.md`, and `package.json`
  must exist; `/root/.herdr/worktrees/pi-model-fit/dev` is cited from
  #60 as an observed path, not as a deliverable. The Herdr store path
  `<worktree>/.herdr/bootstrap-evidence/<runId>.json` is proposed for
  step 2 and is not claimed to exist.
- NOT RUN here: any Herdr emitter/capture change, bootstrap execution,
  duplicate-delivery/replay verification (section 3, step 3), and the
  #60-origin tracing. Those belong to steps 0, 2, and 3 above.
