# Evidence confidence scale

Wayfinder ticket #83 of map #66, `darkrei08/pi-model-fit`.

This note closes WF-018: how confidence is assigned to a model-fit evidence item, how contradictions are handled, and when a recommendation is not allowed.

## The scale

Four levels. A row gets the highest level whose requirements it fully meets; one missing requirement drops it to the next level.

| Level | Name | Requirements |
| --- | --- | --- |
| 4 | `artifact-backed` | A primary artifact (issue, log, diff, commit or official document) that is reproducible: commands or steps, an observed result, and a date. Read in full, not a snippet. |
| 3 | `measured` | A published number from an official benchmark or vendor page, with model, effort, harness and benchmark version identified. No reproduction available, but the source itself is primary. |
| 2 | `snippet-only` | A claim seen only in a search snippet or a third-party summary, with the original source not read. Usable as a hint, never as a basis for ranking. |
| 1 | `opinion` | A preference or impression with no artifact and no measurement. Recorded for completeness, never counted as a metric. |

Anything that does not reach level 3 cannot move a recommendation. Anything at level 1 is labelled `unsupported preference`.

## Requirements in detail

- **Primary means the source that produced the fact**, not a page that repeats it. An aggregator quoting Aider is not Aider.
- **Reproducible at level 4** requires the exact command or steps plus the environment (version, date), so another operator could re-run it.
- **Measured at level 3** requires `n` (sample size) when the source publishes it, and an explicit `unknown` when it does not.
- **A snippet is a pointer**, not a fact: level 2 rows carry the URL of the snippet, never an invented quote from the page behind it.
- **Self-reported vendor numbers** are level 3 at most, and are marked `vendor-reported` even when the page is official.

## Contradiction rule

When two sources disagree:

1. If one is out of scope (different harness, benchmark version, model version or route), **reject it for this question**; do not average it in.
2. If both are in scope and one is level 4 and the other lower, the level 4 row wins and the other is recorded as `contradicted`.
3. If both are level 4 and disagree, record both, mark the item `disputed`, and do not rank until the discrepancy is explained or reproduced.
4. Never down-weight a contradiction into a slightly lower score; a contradiction is a state, not a penalty.

## Propagation to a recommendation

- A recommendation needs at least two level-3 rows for the compared configurations, or one level-4 row.
- If any pinned field differs between the rows, the recommendation is not allowed even when both are level 4 (see #82).
- When the levels are insufficient, the output is exactly: `insufficient evidence`, plus which rows would settle it.
- A recommendation derived from a level-2 or level-1 item is a defect, not a low-confidence recommendation.

## Where the current map findings sit

| Finding | Level | Why |
| --- | --- | --- |
| Pi #12361: high/xhigh under-delivered on openai-codex in 1.6.0 | 4 | Primary issue with commands, measurements and a fix |
| gpt-5 Aider polyglot low/medium/high rows | 3 | Official benchmark numbers, no reproduction |
| OpenCode Go window rules (first use, Monday UTC, paid period) | 3-4 | Official docs, read in full, no independent reproduction |
| Claude five-hour and weekly reset rules | 3-4 | Official support article, read in full |
| Antigravity "refreshed every five hours" | 3 | Official docs, anchoring not stated |
| Codex five-hour window anchoring | 2 | Only community trackers describe it |
| Opus 5.5 effort summaries | 2 | Third-party summaries, not read at source |
| "Model X feels smarter at high effort" (no artifact) | 1 | Unsupported preference |

## Downstream implications

- **IMP-014**: the evidence record needs a `confidence` enum with these four values, plus `disputed` and `contradicted` flags and a `vendor_reported` boolean.
- **#82**: the ranking rule applies only to rows that reach level 3.
- **Report gate**: a final model recommendation may not cite a level-2 item as support.

## Sources

- #75 research note: evidence classes and weighting.
- #80 research note: effort-matched rows vs aggregate rows.
- #81 research note: artifact-backed vs snippet-only evidence.
