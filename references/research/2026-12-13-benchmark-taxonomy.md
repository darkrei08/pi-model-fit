# Benchmark intelligence and reproducible task taxonomy (OI-10)

Ticket #256 (map #261). Baseline `75d9cfb`. This document compares benchmark
evidence using only artifacts already cited in this repository. It runs nothing,
buys nothing, and fetches nothing.

Pain Header (verbatim): "Benchmark claims vary by model version, effort, prompt, route, tools, context, contamination and sample size; naive ranking misleads routing."

## Scope and NOT RUN boundary

- Evidence sources: the local harnesses and fixtures named below
  (`scripts/bench-baseline.mjs`, `scripts/benchmark.mjs`,
  `scripts/ingest-benchmarks.mjs`, `references/benchmarks/2026-11-21/`,
  `references/benchmarks/native-2026-12-10/`,
  `references/benchmarks/bounded-scan-2026-12-10/`), the ingested independent
  rows (`references/independent-benchmarks/2026-12-07.json`,
  `references/model-observations.json`), the community record
  (`references/community-benchmarks/2026-12-07-opencode-free-codecontests.md`),
  and the methodology notes that cite public leaderboards
  (`references/research/2026-12-08-model-selection-methodologies.md`,
  `2026-12-08-effort-matched-benchmarks.md`,
  `2026-12-08-comparison-methodology.md`,
  `2026-12-08-evidence-confidence.md`, `2026-12-09-local-evaluation.md`,
  `2026-12-08-task-complexity.md`).
- NOT RUN: live benchmark campaigns, paid benchmark traffic, and any web
  research beyond the repo-cited evidence above. Zero spend for this ticket.
- Every score or count below cites a repo path. Anything a repo artifact does
  not state is marked `UNKNOWN`, never filled in.

## Comparability grades (defined here, used in the evidence table)

A grade applies to a **comparison** (two or more rows, or one row read against
a different configuration), not to a source in the abstract. The pinned fields
are those of `references/research/2026-12-08-comparison-methodology.md`:
model id and version, effort selected and delivered, harness and harness
version, benchmark and benchmark version, prompt/task set, route, tools,
context size, date, and sample size `n`.

- **Grade A**: the compared rows pin all of the above identically (same
  harness and version, same benchmark and version, same model version, same
  effort label, same route/tools/prompt, `n` known, dates in one campaign).
  Only effort deltas inside an A-grade set may be subtracted
  (`references/research/2026-12-08-comparison-methodology.md`, "Mergeable vs
  comparable").
- **Grade B**: partial comparability. One or more pins differ or are missing
  (for example effort delivered is `unknown`, `n` is 1 per case, harness or
  model version is not recorded, or the comparison is valid only inside one
  narrow campaign). Rows may be cited side by side with the differing pin
  named; pooling and subtraction across the differing pin are not allowed.
- **Grade U**: unknown or non-comparable for routing. Effort, route, harness,
  `n`, or contamination is unstated in the stored artifact, the metric does
  not measure task success, or the artifact does not measure model inference
  at all. Grade U rows are lookup or method evidence only, never a delta.

Contamination is graded separately in the table notes: `stated` only where a
repo artifact says so, `UNKNOWN` everywhere else. No row in this repository
proves a contamination-free measurement for current local routes.

## Benchmark evidence table

| # | Artifact (repo path) | What was measured | Pins present / missing | n | Grade | Contamination and limits |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `references/benchmarks/2026-11-21/report.md`, `summary.md`, `matching-types.md` | 4 fixed no-tool prompts (`exact`, `code`, `review`, `summary`) over gateway routes at selected efforts, 45 s timeout, same command shape | Route + selected effort pinned per row; harness command shape stated in `matching-types.md`; `harnessVersion`, `modelVersion`, `benchmarkVersion` missing (`scripts/rank-check.mjs` reports `pinnedMissing` for these rows); effort delivered `UNKNOWN` | 159 cases x 4 tasks = 636 runs, 1 run per task per case (`summary.md` header) | B (inside this campaign only) | Prompts are fixed and published in `matching-types.md`, so re-runs are not contamination-controlled; no private holdout is cited: contamination `UNKNOWN`. 31 timeouts remained after recheck and are "blocked, not quality measurements"; the `summary` pass rule requires the literal word `gateway`; `ultra` is in the catalog but not in the route normalizer (all per `report.md`, "Not verified") |
| 2 | `references/research/2026-12-08-effort-matched-benchmarks.md` (gpt-5 Aider rows verified in `2026-12-08-model-selection-methodologies.md`) | Aider polyglot success and cost at low/medium/high for one model family | Same benchmark, harness, and edit format across the triplet; effort in the configuration name; route and effort delivered not stated in the repo notes; runs dated 2025-06 to 2025-08, page 2025-11-20 (`2026-12-08-model-selection-methodologies.md`) | 225 tasks per row | A for the effort delta inside this triplet; U for transfer to any current local route | Public task set, contamination `UNKNOWN` in repo artifacts. Stale for current ranking, valid for method (repo note's own judgement). This is the only effort-matched numeric triplet verified in the repo |
| 3 | `references/research/2026-12-08-model-selection-methodologies.md` (SWE-bench) | Model + agent resolved rates on SWE-bench leaderboards | Agent column exists; effort is not published per row ("rows are per model, not per effort", `2026-12-08-effort-matched-benchmarks.md`); a pinned-agent view exists (`mini-SWE-agent`) | `UNKNOWN` in repo artifacts | U for effort routing; B only inside the pinned-agent view | Contamination `UNKNOWN`. A model+agent score must never be read as a model-only score (repo note, finding 1) |
| 4 | `references/research/2026-12-08-model-selection-methodologies.md` (Terminal-Bench 4.1) | Terminal-Bench rows with agent column, effort label in parentheses, tokens and dollar cost | Effort labelled, agent named; agents are mixed across rows, so rank reflects agent quality too | `UNKNOWN` in repo artifacts | B (effort-labelled, agent-confounded) | Contamination `UNKNOWN`. Copying a row into a model comparison imports the agent effect (repo note) |
| 5 | `references/research/2026-12-08-model-selection-methodologies.md` (Artificial Analysis v5.0.2) | Weighted composite index (9 evaluations, 4 categories) plus per-effort model variants | Methodology versioned (5.0.2); separate entries per effort variant; composite hides per-benchmark detail | `UNKNOWN` in repo artifacts | B (same index version and effort variant only) | Contamination `UNKNOWN`. Cross-version index arithmetic is forbidden by the repo methodology note |
| 6 | `references/research/2026-12-08-model-selection-methodologies.md` (Epoch AI) | Per-benchmark results with repeated runs and error bars (16 runs on GPQA Diamond, 8 on MATH Level 5, as cited) | Fixed prompts, zero-shot, Inspect harness stated; contamination caveat stated by the source | As cited per benchmark; `n` absent from the stored rows in row 9 | B (where runs and error bars are published) | Contamination: explicitly caveated in the cited note ("small changes in prompts or evaluation settings can sometimes lead to significant differences"). The stored ingest rows (row 9) drop `n` and intervals, so they inherit grade U |
| 7 | `references/research/2026-12-08-model-selection-methodologies.md` (METR) | Capability-elicitation guidance and private task suites | Method evidence only; no numeric rows stored in this repo | `UNKNOWN` | U (no score to compare) | Private suites are the contamination control the note credits ("so the tasks are not trained on"); no local route was measured on them |
| 8 | `references/research/2026-12-08-model-selection-methodologies.md` (Chatbot Arena / LMArena rows in row 9) | Human pairwise preference (Elo), not task success | Preference measured; success not measured | Vote counts exist upstream but are excluded by `scripts/ingest-benchmarks.mjs` (`NOT_A_QUALITY_SCORE`) | U for task-success routing | Contamination `UNKNOWN`. Preference is correlated with, not equal to, task completion (repo note) |
| 9 | `references/independent-benchmarks/2026-12-07.json`, produced by `scripts/ingest-benchmarks.mjs` | 216 stored scores over 26 matched gateway models from 5 kept upstreams (`aa-api` 46, `arena` 48, `epoch` 48, `livebench` 30, `vals-more` 44; counts derived from the JSON) | `sourceUrl` and `observedAt` kept per score; `setting` is `null` on 118 of 216 rows (derived count), `Max` on 74; no harness version, route, tools, or `n` stored; `aider` is in `KEEP_SOURCES` but contributes 0 stored rows in this file | `UNKNOWN` per row | U for any cross-model or cross-effort delta; lookup only | Contamination `UNKNOWN` per row (not stored). The ingest caps 2 scores per source per model and states "there is no merged rank"; heterogeneous sources must not be pooled |
| 10 | `references/model-observations.json` (captured 2026-11-19) | Third-party speed, latency, and index rows per model id, with access dates | Mixed index versions are flagged inside the file itself (for example a coding index "not comparable with the current Intelligence Index"); one disputed value is recorded unresolved (both values cited, neither resolved) | `UNKNOWN` | U across versions; B only for same-page, same-effort, same-index reads | Contamination `UNKNOWN`. The file's own note forbids silent cross-version comparison |
| 11 | `references/community-benchmarks/2026-12-07-opencode-free-codecontests.md` (+ `.json`) | 15 CodeContests problems (rated 2400-3400), one shot, highest effort variant, no tools, Python only, graded by 6-17 hidden stdin/stdout tests, no LLM judge | Same task set and deterministic grading for all rows; temperature uncontrolled; effort is "highest variant offered", not a pinned label | 15 problems, 1 run each | B inside this campaign for competitive programming; U for general coding routing | Contamination `UNKNOWN` (public problem set). The record itself says a 2-problem gap "is not a ranking", the two hardest problems were killed by free-tier limits, and one model was excluded as unavailable rather than scored zero |
| 12 | `scripts/benchmark.mjs` (snapshot builder) | Static route-shape and context/output policy checks only | Route, effort, role thresholds pinned; latency, efficiency, inference are `NOT RUN` by design; consumption `UNKNOWN` | Per-route static rows, no inference repeats | U for capability (by design); deterministic for the static gates it codes | Not a contamination question: no task is executed. This harness must never be cited as an inference measurement |
| 13 | `scripts/bench-baseline.mjs` (read-only here; sibling surface) | Wall time, exit code, stdout size of this repo's own entrypoints, cold then warm series, default 5 runs per series | Same-host, same-command repeats; cold is defined in the file header (first series from idle, page cache not dropped); CPU/RSS are `null` without GNU time | 5 runs per series by default (`--runs`) | U for model quality; B for entrypoint overhead on the recorded host only | No model inference and no task content, so contamination does not apply. Measures harness cost around a task, never the task |
| 14 | `references/benchmarks/native-2026-12-10/README.md` + `results.json` | Node vs Go vs Rust implementations of workloads W1-W6 (startup, JSONL scan, aggregation, table rendering/filtering) | One seeded generated fixture set for every arm; correctness gate recorded (`correctnessGatePass: true` in `results.json`); runs: W1 100, W2-W6 30 each | 100 / 30 runs per workload | B for the language-runtime question on the recorded fixtures; U for model routing | Fixtures are generated and seeded, not a public task set; this is a tool benchmark (`references/research/2026-12-10-node-go-rust-benchmark.md`), not evidence about any model |
| 15 | `references/benchmarks/bounded-scan-2026-12-10/README.md` + `results.json` | Bounded scanning vs wide grep on a generated 20 MiB single-line bundle with a planted needle (1044 occurrences) | Deterministic generated fixture (`sha256` stable across reruns, per README); 1 warm-up + 5 measured runs per arm | 5 measured runs per arm | B for the scanning-strategy question; U for model routing | Generated fixture, no public-task contamination question. Measures tools a navigating agent would call, not the agent |
| 16 | `references/research/2026-12-08-model-selection-methodologies.md` (Snell et al.; Zhou et al.; RouteLLM) | Test-time-compute scaling, overthinking at high budgets, and learned routing | Published papers as cited; no local rows, routes, or efforts measured | `UNKNOWN` for this repo | U for local route scores; method evidence only | Contamination `UNKNOWN` for local transfer. Supports "effort scales with difficulty" as method, not as a local measurement |

Evidence table: 16 rows. Grades used: A (1 row, scoped to its own triplet),
B (rows 1, 3-pinned-view, 4, 5, 6, 11-scoped, 13/14/15 tool-scoped), U (the
remainder, and every transfer of rows 1-16 to a current local route).

## Task taxonomy mapped to existing fixtures and harnesses

Coverage vocabulary: `COVERED` = a local model fixture was actually run in a
repo campaign. `PARTIAL` = only a proxy task, a tool-side harness, or an
externally-cited benchmark exists. `GAP` = no existing fixture or harness
covers the family; the row says so explicitly instead of implying coverage.

`scripts/bench-baseline.mjs` covers **no** family below as a model task: it
times this repo's entrypoints (row 13). It bounds harness overhead for any
future fixture, and that is its only taxonomy role. The proposed local suite
in `references/research/2026-12-09-local-evaluation.md` (one versioned task
per role family with scripted checks) is a contract proposal, not an existing
fixture, so it is cited as the gap-closing direction, never as coverage.

| Family | Observable signals (from `2026-12-08-task-complexity.md` and `references/rubric.md`) | Existing fixture / harness | Coverage |
| --- | --- | --- | --- |
| navigation | Directory mapping, file search, fast tool use (`scout` in `references/rubric.md`) | Tool-side only: `references/benchmarks/bounded-scan-2026-12-10/` (needle search over a hostile 20 MiB bundle) and the W2/W5 scans in `references/benchmarks/native-2026-12-10/`. The 2026-11-21 campaign ran with `--no-tools`, so no model navigated anything | PARTIAL |
| small fixes | One-to-three files, reversible, tests already cover the area (`trivial-edit`, `bounded-implementation`) | No local edit-and-test fixture exists. The 2026-11-21 `code` task generates one function from a prompt; it applies no patch and runs no repo test. Aider polyglot (row 2) is externally cited edit evidence, not a local fixture | PARTIAL |
| debugging | Failing behaviour, no root cause yet, needs a feedback loop | No fixture: nothing in the repo campaigns presents a failing behaviour to a model, and the CodeContests record forbade debugging. The class is defined in `2026-12-08-task-complexity.md` with level-2 evidence and no harness | GAP |
| architecture | Trade-off decision, no code, decision must be recorded (`architecture-decision`, `architect` role) | Proxy only: the 2026-11-21 `review` one-liner was the decisive task for `architect-group` (`matching-types.md` derivation rule 1). No architecture artefact, ADR task, or judgment check exists | PARTIAL |
| review | Artifact evaluated independently of its producer (`reviewer`, `oracle`) | Local fixture run: the 2026-11-21 `review` prompt (find the single defect in a one-line snippet, pass on naming concatenation/string coercion), 1 run per case, 636-run campaign | COVERED |
| tests | Edge-case analysis and test generation with a runner (`tests-expert`) | Proxy only: `tests-expert` also used the 2026-11-21 `review` task as its decisive task. Hidden stdin/stdout tests in row 11 grade programs; they do not measure authoring tests. No test-generation fixture with a red/green check exists | PARTIAL |
| docs | Compression, deduplication, citation discipline (`summarizer`, `researcher`, `technical-writer` via rubric mapping) | Proxy only: the 2026-11-21 `summary` one-sentence task, whose literal-`gateway` pass rule is a documented flaw (`report.md`, "Not verified"). No documentation-editing fixture exists | PARTIAL |
| retrieval | Long-context ingestion and citation discipline (`researcher`) | No model retrieval fixture: the bounded-scan needle is found by tools, not recalled by a model, and the `livebench_browser` rows in row 9 are external, setting-`null`, `n`-less ingest rows | GAP |
| long-context | Context need exceeds the reading budget; degradation over long horizons (`long-horizon-run`) | No model long-context fixture: the 2026-11-21 report states long context was not measured, and `scripts/benchmark.mjs` checks context floors statically (row 12). The W2 JSONL scan is tool-side ingestion, not model recall | GAP |

Taxonomy coverage: 9 families. Covered: 1 (`review`, narrow, `n`=1 per case).
Partial: 5 (`navigation`, `small fixes`, `architecture`, `tests`, `docs`).
Gap: 3 (`debugging`, `retrieval`, `long-context`).

## Routing-relevant conclusions

This section is interpretation of the evidence table above. It is kept
separate from the evidence table, and no raw-score ranking in it is presented
as a routing verdict.

1. **Route configurations, not models.** The unit of evidence is the pinned
   configuration row (`2026-12-08-comparison-methodology.md`). Until model
   version, effort delivered, harness and version, route, tools, context, and
   `n` are pinned, the correct routing output for that comparison is
   "insufficient evidence" plus the rows that would settle it
   (`2026-12-08-evidence-confidence.md`), not a ranking.
2. **Effort is a marginal purchase, measured in exactly one place.** The only
   grade-A effort triplet in the repo (row 2) shows diminishing points per
   added dollar and second as effort rises, and the repo methodology forbids
   transferring it to local routes whose effort delivered is `UNKNOWN`.
   Routing conclusion: do not default a family to maximum effort on benchmark
   folklore; escalate effort inside a family only when a same-harness row at
   the lower effort has actually failed (`references/rubric.md` output rules
   say the same).
3. **The local 2026-11-21 campaign is a liveness screen, not a capability
   ranking.** Under identical tiny no-tool prompts it detects routes that
   answer at all, follow an exact-output instruction, and finish inside
   45 s. Its 0/4 rows conflate timeouts, route-shape failures, and (for
   `summary`) a literal-word pass rule, and each case is `n`=1, so it must not
   be subtracted, pooled, or read as repo-work quality for any family. Its
   own type mapping inherits those limits (`report.md`).
4. **Independent ingest rows are a shortlist lookup, nothing more.** With
   `setting` unstated on most rows, sources heterogeneous, and no merged rank
   by design (row 9), they can justify "this route's model family has
   published scores worth a local probe" and nothing stronger.
5. **Tool benchmarks bound the harness, never the model.** `bench-baseline`
   (row 13), the native workloads (row 14), and bounded scanning (row 15)
   legitimately inform how expensive navigation and scanning tooling is
   around a model. They say nothing about which model navigates, debugs, or
   recalls better, and must not be cited in a model route decision.
6. **Contamination is UNKNOWN almost everywhere, so no grade above B is
   available for current routes.** The only contamination controls the repo
   can point to are method-level (private suites at METR, row 7; the stated
   contamination caveat at Epoch, row 6). A future local suite needs a private or freshly
   generated holdout before any family can be graded A; until then public,
   tiny, or single-run tasks cap every local comparison at B and most at U.
7. **The three GAP families are routing blind spots, not defaults.** For
   `debugging`, `retrieval`, and `long-context` there is no local model
   fixture, so a route chosen for those families from `review`/`code` proxy
   scores is unsupported preference (evidence level 1,
   `2026-12-08-evidence-confidence.md`), however plausible it feels. The
   versioned task suite proposed in `2026-12-09-local-evaluation.md` is the
   repo's stated path to close them; this ticket does not pretend it exists.

## Reproducing the harnesses (cited commands, NOT RUN here)

- Local model probe: contract first in
  `references/benchmarks/2026-11-21/matching-types.md`; raw outputs in
  `raw.jsonl`, `results.json`, `summary.json` beside it. Re-running it is a
  live inference campaign and was NOT RUN for this ticket.
- Independent ingest: `node scripts/ingest-benchmarks.mjs` (fetches the
  dataset named in its header). NOT RUN here; the stored output is
  `references/independent-benchmarks/2026-12-07.json`.
- Static snapshot: `node scripts/benchmark.mjs` and `benchmark.test.mjs`
  pin its fail-closed shape (inference `NOT RUN`, consumption `UNKNOWN`).
- Entrypoint timing: `node scripts/bench-baseline.mjs` (sibling-owned
  surface; read-only for this ticket, campaign NOT RUN here).
- Tool benchmarks: build/run commands in
  `references/benchmarks/native-2026-12-10/README.md` and
  `references/benchmarks/bounded-scan-2026-12-10/README.md`. NOT RUN here.

## Explicitly not verified

- Live benchmark campaigns: NOT RUN. Paid benchmark traffic: none, zero spend.
- Web research beyond repo-cited evidence: none for this ticket. External
  leaderboard numbers appear only as already cited inside repo artifacts,
  with their repo-local caveats.
- Effort delivered by any backend, per-task quota consumption, and human
  perceived quality: `UNKNOWN`, per `2026-12-09-local-evaluation.md`.
- Any current route recommendation: this document changes no route, alias,
  or role setting.
