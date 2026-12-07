# Community benchmark: every free OpenCode model on 15 Codeforces problems

> Third-party claim, recorded 2026-12-07. Structured data: `2026-12-07-opencode-free-codecontests.json`.

Source: `r/opencode` post by `novfulu`, `https://www.reddit.com/r/opencode/s/Y8c5mTpFhP`.

## What it measures

15 problems rated 2400-3400 from DeepMind's CodeContests, filtered to problems with a single
correct output. Each model gets one shot with its highest reasoning variant, no tools, Python
only. The program runs against 6 to 17 hidden stdin/stdout pairs; one failed case kills the
problem. No LLM judge.

## Results

| Model | Solved | Attempted | Tests passed |
| --- | --- | --- | --- |
| Tinsel Alpha | 73.3% (11/15) | 13 | 85% |
| DeepSeek V4.1 Flash | 66.7% (10/15) | 12 | 94% |
| SubQ Savant 1.4 | 66.7% (10/15) | 13 | 71% |
| Nemotron 3.5 Super VL | 60.0% (9/15) | 12 | 83% |
| Seaglass Alpha | 46.7% (7/15) | 13 | 78% |
| Hy4 Flash | 46.7% (7/15) | 13 | 67% |
| Iceman | 40.0% (6/15) | 13 | 74% |
| Flint 40B | 33.3% (5/15) | 12 | 76% |
| MiMo v2.6 Flash | 20.0% (3/15) | 9 | 59% |
| Tidepool Alpha | never answered | 0 | - |

## Why it is not a ranking

- 15 problems, one run each, no temperature control: the gap between 11 and 10 is two problems.
- The two hardest problems (3300, 3400) were answered by nobody, because free-tier limits killed
  those runs. The top of the table is unsettled, not proven.
- Tidepool Alpha returned `model unavailable` on all 15 problems three sessions in a row and was
  excluded rather than scored zero.
- Python only, and Python is a poor fit for these limits, so some failures are timeouts rather
  than wrong logic.

## How this repository uses it

Five of the ten names resolve to a route the local gateway lists: `go/deepseek-v4.1-flash`,
`go/hy4-flash`, `go/iceman-contributor-free`, `go/mimo-v2.6-flash`,
`go/subq-savant-1.4-free`. Tinsel Alpha, Nemotron 3.5 Super VL, Seaglass Alpha, Flint 40B and
Tidepool Alpha are not in the 2026-12-06 catalog.

A community result never proves local registration, entitlement, inference or quota, and the
local benchmark in `references/benchmarks/` does not measure the same thing: it checks exact,
code, review and summary tasks with a small prompt set, not competitive programming. The site
shows both side by side and labels which is which.
