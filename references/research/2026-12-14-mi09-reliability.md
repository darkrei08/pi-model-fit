# MI-09 — User feedback and reliability research

Date/access: 2026-12-14. Map #272. Ticket #281.
Method: direct primary-URL retrieval (Firecrawl scrape, `maxAge: 0`) of publisher
pages and GitHub issues on 2026-12-14, plus local repo evidence. Firecrawl
search discovery returned empty `data: {}` for all four discovery queries in
this session; direct fetch of known primary URLs was the fallback and is the
only web evidence used below. Reddit retrieval was blocked (see Unknowns):
no Reddit claim is used as evidence. No purchase, no paid inference or probe,
no route/setting/credential/billing/threshold change. Live repro NOT RUN.

Evidence classes, kept separate throughout:
- **A — reproducible primary artifact**: commands/transcripts/measurements in
  the retrieved page itself.
- **B — independent measured benchmark**: retrieved paper/methodology page.
- **C — anecdote**: single-reporter user report; counts are that reporter's
  transcript counts, sample = 1 reporter unless stated. An anecdote never
  becomes a routing decision in this artifact.
- **D — local evidence**: repo files, cited `path` + section. Local evidence
  is NOT a 2026-12-14 retrieval.
- Snippets alone are never evidence and no snippet-only claim is used.

## 1. Effort delivery: selected level silently not applied (Class A)

Publisher: GitHub `earendil-works/pi`, issue #12361, retrieved 2026-12-14.
URL: https://github.com/earendil-works/pi/issues/12361

- Pi 1.6.0, `openai-codex` GPT-6 family (`supportsMidConvoEffort: true`):
  every request sent `reasoning.effort: "medium"`; the selected level went
  only into `configuration_update` input items. Reporter measured the Codex
  backend under-applies that item above medium.
- Sample sizes (reporter's own table, small and partly overlapping):
  `gpt-6-luna` xhigh 1034/993/1471 (mean 1166, echo `medium`) vs
  1752/2192/1288 (mean 1744, echo `xhigh`), ~0.67x; `gpt-6.1-sol` high
  303/332 (mean 318) vs 584/516 (mean 550), ~0.58x; `gpt-6.2-sol` high
  n=1 vs n=1, reporter: not conclusive; `gpt-6-luna` low direct n=1.
- Maintainers labelled `prio:p0`, reopened after auto-close, fixed by PR
  #12437 / commit `a588a7b` (pin request effort to initial selection).
- Local corroboration (Class D, pre-existing, not re-retrieved):
  `references/research/2026-12-08-community-evidence.md`, sections
  "gpt-6-luna (openai-codex) - reproducible artifact" and
  "gpt-6.1-sol (openai-codex) - reproducible artifact", records the same
  issue, numbers and fix, and states no other inventory model had
  independent evidence collected in that pass.

Publisher: GitHub `openai/codex`, issue #47843, retrieved 2026-12-14.
URL: https://github.com/openai/codex/issues/47843

- Same backend behaviour via Codex CLI 0.156.1: mid-thread switch to `high`
  via `configuration_update` left `gpt-6-luna` at 0 reasoning tokens
  (as unchanged `low`; `high` from start 179-238) and `gpt-6-sol` ~1.43x
  below `high` from the start (99% paired interval 1.26-1.63).
- Sample sizes: `gpt-6-luna` digit-sum 5 blocks / 40 requests (P arm answer
  wrong 5/5, H/Q 4/5 correct); `gpt-6-sol` knapsack 40 blocks / 320 requests,
  all answers correct in every arm. Issue status at retrieval: Open.
- Conflict with the Pi resolution: the Pi fix pins the *initial* request
  effort; it does not prove the upstream backend applies a mid-thread
  `configuration_update` at full strength. The upstream issue remains the
  open question for mid-thread switching.

Local delivery ground truth (Class D):
`references/research/2026-12-08-applied-effort-observability.md`, sections
"Candidate carriers" and "Delivery verdicts": on Pi 1.8.0 + CLIProxyAPI
8.1.8, the applied effort is reported by no carrier; of 159 probe rows
(636 task records, 2026-11-21), verdicts are `verified 0 | clamped 0 |
unknown 159`; 80 rows failed all four tasks, 316/636 records have a numeric
reasoning count, 120 > 0, 320 null. Reasoning-token counts differ in meaning
by family (subset of output for OpenAI/Anthropic, separate for Gemini).

Effort-dependent quality, measured (Class D, not re-retrieved 2026-12-14):
`references/research/2026-12-08-effort-matched-benchmarks.md`: the only
verified effort-matched triplet in the repo is Aider polyglot `gpt-5`
(n=225 per row): low 81.3% / medium 86.7% (+5.4pts) / high 88.0%
(+1.3pts), with cost rising faster than gain on the second step. That note
also records: no verified effort regression (overthinking making coding
worse) was found in its sources. Transfer to current local routes is
UNKNOWN in that note and remains UNKNOWN here.

## 2. Coding-quality regressions attributed to harness changes (Class A, publisher postmortem)

Publisher: Anthropic, "An update on Claude Code quality reports",
published 2026-04-23, retrieved 2026-12-14.
URL: https://www.anthropic.com/research/april-23-postmortem

Three separate Claude Code (not API) changes, all resolved by 2026-04-20
(v2.1.116), per the publisher:
1. 2026-03-04 default reasoning effort `high` -> `medium` (latency/UI-frozen
   reports at high); reverted 2026-04-07 to `xhigh` (Opus 4.7) / `high`
   (others). Affected Sonnet 4.6, Opus 4.6. Users reported the product
   "felt less intelligent" at medium despite better internal-eval latency.
2. 2026-03-26 caching optimisation (`clear_thinking_20251015`, `keep:1`)
   meant to clear old thinking once after >1h idle instead cleared it every
   turn: forgetfulness, repetition, odd tool choices, plus cache misses
   draining usage faster. Fixed 2026-04-10 (v2.1.101). Affected Sonnet 4.6,
   Opus 4.6.
3. 2026-04-16 system-prompt verbosity limits ("<=25 words between tool
   calls", "<=100 words final") hurt coding quality (one broader eval:
   3% drop for Opus 4.6 and 4.7; that eval's `n` is not published on the
   page: UNKNOWN). Reverted 2026-04-20.

Publisher caveats recorded on the page: API/inference layer unaffected;
internal usage and evals initially did not reproduce the reports; the three
changes hit different traffic slices on different schedules, so aggregate
feedback looked like broad inconsistent degradation. No per-change sample
size is published: UNKNOWN (not published).

Classification value: this is the retrieved primary evidence for
instruction-following harm (item 3, prompt), forgetfulness/repetition and
cache-behaviour harm (item 2), excessive-reasoning latency perception
(item 1), and coding regression as a harness-level, not model-level, event.
It is about Claude Code defaults/prompts in Mar-Apr 2026, not about any
model reachable through this repo's gateway routes in Dec 2026.

## 3. Tool-call reliability (Class C anecdotes, transcript-counted; Class A spec)

Publisher: Meta Model API docs, retrieved 2026-12-14.
URL: https://dev.meta.ai/docs/tool-calling.md

- Spec gate, not a failure rate: `tool_choice` must be `"auto"` on both
  Responses and Chat Completions; `"none"`, `"required"` and named choices
  return HTTP 400 ("only \"auto\" is supported for tool_choice"). Also
  spec'd HTTP-400 shapes: custom tools on Chat Completions, function names
  with >=2 dots, mismatched `call_id`, omitted assistant message before
  tool results, `strict:true` schema violations. No sample, no rate: this
  proves a capability constraint for the Muse family, nothing about
  how often any client violates it.
- Local failure of exactly this class (Class D):
  `references/research/2026-12-13-oi15-session-recap-toolchoice.md`: pi-atelier
  warm path sent `tool_choice="none"` to `opencode-go/muse-ember-1.1-free`
  (Responses-shaped gateway route) and got HTTP 400
  `only "auto" is supported for tool_choice`; root-cause chain verified
  statically on the installed host; live repro NOT RUN (zero-spend). The
  Meta page above corroborates the `"auto"`-only rule for the Muse family;
  it does not by itself prove the OpenCode Go gateway's behaviour.

Class C, GitHub `anthropics/claude-code` #61367, retrieved 2026-12-14.
URL: https://github.com/anthropics/claude-code/issues/61367
- Reporter: 1 user, local transcripts, Claude Code 2.1.145, `claude-opus-4-7`
  (1M), official API directly (no gateway): 75 malformed tool calls across
  7 sessions, 2026-05-20..22; tool call emitted as plain text with literal
  `<invoke>` markup instead of structured `tool_use`; genuine first-misfire
  rate ~0.5% (7 initial misfires / 1447 `tool_use` blocks), gross rate
  inflated by a retry cascade (one session 24 deep) because the malformed
  text stays in context. Onset 2026-05-20 coincides with the reporter's
  plan change Max 20x -> 5x: correlation only, reporter states not
  verifiable client-side. Closed as duplicate of #49747 (canonical tracker
  named in the issue; #49747 itself NOT retrieved in this pass: UNKNOWN).

Class C, GitHub `anthropics/claude-code` #64235, retrieved 2026-12-14.
URL: https://github.com/anthropics/claude-code/issues/64235
- Reporter: 1 user, local transcripts, Claude Code 2.1.158, `claude-opus-4-8`
  (1M), `effortLevel: xhigh`: assistant turn with `stop_reason=tool_use`
  but only a `thinking` block, no `tool_use` block -> harness
  "tool call was malformed" dead turn (looks like premature stopping /
  ignored instruction). Counts: 0 failures in 32,173 `tool_use` turns
  2026-04-23..05-28; 57 on 2026-05-29, 15 on 2026-05-31; 14 sessions,
  4 projects. No content correlation found by reporter; long-thinking +
  large prompt flagged as possible factors, unproven. Closed as
  not planned / duplicate / stale (2026-08-13).
- Conflict/caveat: #61367 (Opus 4.7, onset 2026-05-20, plain-text emission)
  and #64235 (Opus 4.8, onset 2026-05-29, missing block) are different
  signatures, models and dates. Both are single-reporter Class C. Neither
  retrieved page proves a current defect in the models/routes inventoried
  by MI-06, and neither retrieved page is a maintainer-confirmed root cause.

No retrieved primary evidence in this pass quantifies tool-call malformation,
narration-instead-of-call, or argument-shape errors for GLM, DeepSeek, Kimi,
Grok, Gemini, MiMo, Qwen, MiniMax or Muse routes actually routed here:
UNKNOWN (not researched with retrieved primaries), matching the local
2026-12-08 note's gap statement (Class D,
`references/research/2026-12-08-community-evidence.md`, "All other inventory
models": no independent evidence collected; absence means not researched).

## 4. Context degradation (Class B)

Publisher: arXiv (ICML 2025), NoLiMa, arXiv:2502.05167v3, retrieved 2026-12-14.
URL: https://arxiv.org/abs/2502.05167

- 13 LLMs claiming >=128K context; needle question with minimal lexical
  overlap with the needle. At 32K, 11 models drop below 50% of their
  short-context (<1K) baseline; GPT-4o (top exception) 99.3% -> 69.7%.
  Reasoning-enhanced models / CoT prompting also degrade. Per-model `n`
  is in the paper body, not on the retrieved abstract page: UNKNOWN from
  this retrieval beyond the abstract's counts.
- Caveat: this measures retrieval without literal match (NoLiMa's stated
  purpose vs classic NIAH), on 2025-era models. It does not measure any
  MI-06 route, and classic-NIAH-style scores must not be read as
  long-context coding reliability.
- Pre-existing search-snippet summaries of this paper disagreed with the
  abstract (10/12 models vs the abstract's 11): the retrieved primary
  abstract governs; the snippet is discarded, per the no-snippet rule.

Local context state (Class D):
`references/research/2026-12-10-workflow-telemetry-audit.md` ("What the
records contain"): Pi sessions 4145 files 2026-09-21..2026-12-10,
274,762 tool calls, 1006 compaction entries; no generation wall-clock in
Pi/Beacon, CPA latency is per-request gateway latency. No retrieved local
artifact measures model recall vs context length on these routes: GAP,
consistent with `references/research/2026-12-13-benchmark-taxonomy.md`
(task taxonomy: `long-context` = GAP, `retrieval` = GAP, `debugging` = GAP;
only `review` COVERED at n=1 per case).

## 5. Cache behaviour (Classes A + D)

- Retrieved primary (Anthropic postmortem, section 2 above): a cache-
  optimisation bug that dropped prior reasoning every turn both degraded
  behaviour (forgetfulness/repetition) and caused cache misses draining
  usage faster. Publisher-attributed mechanism; no cache-hit numbers
  published: UNKNOWN (not published).
- Local (Class D): `references/research/2026-12-10-workflow-telemetry-audit.md`:
  Pi cache reads are separate from uncached input; Keeper `input_tokens`
  is cache-inclusive; Beacon `input_tokens` semantics unproven, so raw
  totals across sources are not commensurable. Cache writes were 0 in
  every pi-model-fit subset record. `references/research/2026-12-10-telemetry-owners.md`
  (ownership table): Pi emits `cacheRead`/`cacheWrite`, Beacon emits
  cache read/creation, Keeper emits cache read/creation — but no owner
  emits a per-route cache-hit-rate decision field, and Keeper live data
  stops 2026-10-31 in the inspected DB (see section 6).
- No retrieved 2026-12-14 primary quantifies prompt-cache hit rate or
  invalidation for any MI-06 route: UNKNOWN (not retrieved).

## 6. Latency, timeouts, premature stopping (Classes A/B/D, honestly bounded)

- Publisher methodology (Artificial Analysis, retrieved 2026-12-14,
  https://artificialanalysis.ai/methodology/): distinguishes Time to First
  Token (first reasoning token for reasoning models) from Time to First
  Answer Token (first user-visible answer token, includes hidden reasoning),
  Output Speed, Time per Task, Endpoint Error Rate (past 5 days, endpoint-
  side failures incl. timeouts/rate limits, pooled), and Cache Hit Rate
  (cached / cacheable input tokens, multi-turn agentic sessions). No
  per-model values were retrieved in this pass; definitions only, so no
  latency number for any route is claimed here: UNKNOWN (definitions
  retrieved, values NOT RUN).
- Anthropic postmortem (section 2, item 1): `high` effort occasionally
  thought long enough that the UI appeared frozen, with disproportionate
  latency/token use for some users — the stated trigger for the (reverted)
  medium default. No distribution published.
- Local timeout evidence (Class D):
  `references/research/2026-12-13-benchmark-taxonomy.md` row 1: the
  2026-11-21 campaign (159 cases x 4 tasks = 636 runs, n=1 per case, 45s
  timeout) retained 31 timeouts after recheck, recorded as "blocked, not
  quality measurements"; its 0/4 rows conflate timeouts, route-shape
  failures and a literal-word pass rule.
  `references/research/2026-12-13-generation-budgets.md` (answer-first +
  per-role table): role output budgets are NOT ENFORCEABLE in the runtime
  path today (all 7 roles); cliproxyapi wire budget is 16384 while floor
  roles declare 32768 — a truncation-risk class, with no measured
  failure rate in that artifact.
- Premature stopping: the only retrieved primary-shaped evidence is the
  Class C dead-turn signature in #64235 (section 3) and the Anthropic
  verbosity-prompt item (section 2, item 3 was a prompt-induced shortening,
  reverted). No retrieved source gives a premature-stop rate per model or
  route: UNKNOWN (reason: no retrieved primary with a rate).
- Hallucination: no retrieved primary in this pass measures hallucination /
  fabrication rates for any inventoried route. The local 2026-12-08 note
  (Class D) likewise collected none. UNKNOWN (reason: not retrieved with a
  measured primary; anecdotes without artifacts are not counted).
- Instruction following: retrieved primaries cover prompt-induced harm
  (Anthropic item 3: one eval, -3%, n UNKNOWN) and the exact-output screen
  of the local 2026-11-21 campaign (Class D, section 6 above). No per-route
  instruction-following failure rate was retrieved: UNKNOWN.

Local telemetry limits that bound every latency/cache claim (Class D):
`references/research/2026-12-10-telemetry-owners.md`: Pi has no TTFT/TPS/
retry counter/role; Beacon has no provider/effort/duration; Keeper is the
only TTFT/latency owner but is credential-gated and, per
`2026-12-10-workflow-telemetry-audit.md`, its live DB stops at 2026-10-31
(29,203 rows, 2026-10-14..31) although the container is healthy — December
provider consumption is not in the inspected DB. Gateway has no safe
telemetry read path (`GET /v0/management/usage-queue` pops records).
`references/research/2026-12-11-cmiar-wave5-runtime-correctness.md` (W5-03):
mock-only 200s; live upstream, tool-call round-trip, retry/credential-
fallback order and effort transport NOT RUN there either.

## 7. Gateway incompatibility (Class A spec + Class D local)

- `tool_choice` `"auto"`-only constraint: Meta primary spec (section 3)
  for the Muse family; local OI-15 chain (Class D) for the
  `opencode-go/muse-ember-1.1-free` Responses-shaped route. Together:
  a harness that sends `tool_choice="none"`/`"required"` to such a route
  gets HTTP 400, deterministically, by spec. Frequency in the wild:
  UNKNOWN (no retrieved primary counts occurrences).
- Effort-shape incompatibility: Pi #12361 / Codex #47843 (section 1) —
  mid-conversation effort via `configuration_update` is accepted but
  under-applied by that backend above medium. Pi-side fix shipped;
  upstream issue still Open at retrieval.
- Local gateway clamp opacity (Class D):
  `references/research/2026-12-08-applied-effort-observability.md`: Pi clamp
  and gateway `ValidateConfig` exist but neither exposes the post-clamp
  level per route; Keeper `reasoning_effort` mixes requested/sent by
  executor path. Verdict for all 159 probe rows: unknown (section 1).

## 8. What this does to routing (no decision taken)

Per ticket rule, no anecdote above becomes a routing decision. The only
gate-shaped retrieved facts are spec/delivery constraints, each scoped:
(a) `"auto"`-only `tool_choice` on the Muse-family spec and on the locally
traced OpenCode Go route — a compatibility precondition for harnesses that
force tool_choice, not a model-quality ranking; (b) mid-thread effort
switching under-delivers on the GPT-6 Codex backend (Class A, upstream
still Open) — a reason to treat mid-thread `configuration_update` effort
changes as unverified delivery, consistent with the local
`verified 0 | clamped 0 | unknown 159` verdict. Everything else (coding
regression narratives, malformed-tool-call anecdotes, long-context
degradation on 2025 models, cache/latency behaviour) is recorded as
recurring-issue classes with honest sample sizes and UNKNOWN rates for
the routes this repo actually sends traffic to.

## 9. Unknowns, conflicts, NOT RUN

Unknown fields (reason): per-route tool-call malformation/narration rates
for GLM/DeepSeek/Kimi/Grok/Gemini/MiMo/Qwen/MiniMax/Muse routes (no
retrieved primary with counts); hallucination rates (none retrieved);
premature-stop rates (signature retrieved, rate not); instruction-following
failure rates per route/effort (only local n=1 screen + one publisher eval
with n UNKNOWN); prompt-cache hit/invalidation rates per route (definitions
and local semantics retrieved, values not); latency percentiles per route
(AA values not retrieved; local Keeper Dec gap); effort delivered per
route (no carrier, local verdict unknown 159/159); Anthropic item-3 eval
n (not published); NoLiMa per-model n (abstract page only); #49747 canonical
tracker state (referenced by #61367, not retrieved).

Conflicts: Pi #11027 ("fixed medium intended", cited inside #12361) vs
#12361 backend-under-application (maintainers sided with #12361: p0 + fix);
Pi fix vs still-Open upstream #47843 (request-shape fixed, mid-thread
backend behaviour open); #61367 vs #64235 signatures/dates/models differ
(plausibly two defects, both Class C, both closed without retrieved
maintainer root cause); Anthropic "internal evals initially did not
reproduce" vs user reports (publisher's own reconciliation: slice/timing);
NoLiMa snippet (10/12) vs retrieved abstract (11 models): primary governs.

Blocked / NOT RUN: Reddit r/opencode Muse Ember thread retrieval blocked
by network security on 2026-12-14 (page returned a block notice, no thread
body): any Ember narration-vs-call claim from there is UNKNOWN here and is
not used. Firecrawl search discovery returned empty results; direct-fetch
fallback used. Live repro of OI-15, live Keeper/Beacon queries, gateway
authenticated reads, `pi --list-models`, catalog refresh and all inference
probes: NOT RUN (read-only ticket; zero-spend).

Would settle the unknowns: a retrieved maintainer response/root cause on
#49747 and on upstream #47843; per-route tool-call round-trip probes under
operator authorization (counts, dated); Keeper December backfill or a
safe gateway usage read path; a provider echo of applied effort (locally
absent per Class D carriers table); AA per-model/per-endpoint values
retrieved at a stated date (definitions alone settle nothing).

## Sources retrieved 2026-12-14 (publisher, access date)

| Publisher | URL | Class used |
|---|---|---|
| earendil-works/pi (GitHub) | https://github.com/earendil-works/pi/issues/12361 | A |
| openai/codex (GitHub) | https://github.com/openai/codex/issues/47843 | A |
| Anthropic | https://www.anthropic.com/research/april-23-postmortem | A |
| Meta (Model API docs) | https://dev.meta.ai/docs/tool-calling.md | A (spec) |
| arXiv / ICML 2025 | https://arxiv.org/abs/2502.05167 | B |
| Artificial Analysis | https://artificialanalysis.ai/methodology/ | B (methodology) |
| anthropics/claude-code (GitHub) | https://github.com/anthropics/claude-code/issues/61367 | C |
| anthropics/claude-code (GitHub) | https://github.com/anthropics/claude-code/issues/64235 | C |

Local evidence (not 2026-12-14 retrieval): `references/research/2026-12-08-community-evidence.md`;
`references/research/2026-12-08-applied-effort-observability.md`;
`references/research/2026-12-08-effort-matched-benchmarks.md`;
`references/research/2026-12-10-telemetry-owners.md`;
`references/research/2026-12-10-workflow-telemetry-audit.md`;
`references/research/2026-12-11-cmiar-wave5-runtime-correctness.md`;
`references/research/2026-12-13-benchmark-taxonomy.md`;
`references/research/2026-12-13-generation-budgets.md`;
`references/research/2026-12-13-oi15-session-recap-toolchoice.md`.
Input ledgers read first: `references/research/2026-12-14-mi01-decision-ledger.md`,
`references/research/2026-12-14-mi02-italy-subscription-inventory.md`,
`references/research/2026-12-14-mi06-model-discovery.md`.
=== ARTIFACT END ===

COMPACT SUMMARY: {"ticket": "MI-09 #281", "sources": ["https://github.com/earendil-works/pi/issues/12361", "https://github.com/openai/codex/issues/47843", "https://www.anthropic.com/research/april-23-postmortem", "https://dev.meta.ai/docs/tool-calling.md", "https://arxiv.org/abs/2502.05167", "https://artificialanalysis.ai/methodology/", "https://github.com/anthropics/claude-code/issues/61367", "https://github.com/anthropics/claude-code/issues/64235"], "unknown_fields": ["per-route tool-call malformation/narration rates for GLM/DeepSeek/Kimi/Grok/Gemini/MiMo/Qwen/MiniMax/Muse routes (no retrieved primary with counts)", "hallucination rates per route (none retrieved)", "premature-stop rates (signature retrieved in #64235, rate not)", "instruction-following failure rates per route/effort (local n=1 screen only; Anthropic eval n UNKNOWN/not published)", "prompt-cache hit/invalidation rates per route (definitions retrieved, values not)", "latency percentiles per route (AA values NOT RUN; local Keeper DB stops 2026-10-31)", "effort delivered per route (local verdict verified 0 | clamped 0 | unknown 159; no carrier)", "NoLiMa per-model n (abstract page only)", "#49747 canonical tracker state (referenced, not retrieved)"], "conflicts": ["Pi #11027 fixed-medium-intended vs #12361 backend under-application (maintainers p0+fix)", "Pi fix shipped vs upstream Codex #47843 still Open for mid-thread configuration_update", "#61367 Opus 4.7 plain-text emission onset 2026-05-20 vs #64235 Opus 4.8 missing tool_use block onset 2026-05-29: different signatures, both Class C single-reporter, closed without retrieved root cause", "Anthropic internal evals initially did not reproduce user reports (publisher reconciliation: different slices/schedules)", "NoLiMa search snippet 10/12 models vs retrieved primary abstract 11 models below 50% at 32K: primary governs"], "blocked": "Reddit r/opencode Muse Ember thread blocked by network security on retrieval (no thread body; claim marked UNKNOWN, unused). Firecrawl search discovery returned empty data for all queries; direct primary-URL fetch fallback used. Live repro/probes/Keeper/Beacon/gateway queries NOT RUN (read-only, zero-spend).", "summary": "Recurring reliability classes with retrieved primaries: (1) effort silently under-delivered mid-thread on GPT-6 Codex backend (Pi #12361 p0 fixed request-shape; Codex #47843 still Open, n=40 luna / n=320 sol requests); local delivery verdict unknown 159/159. (2) Anthropic publisher postmortem: three Claude Code harness changes Mar-Apr 2026 caused coding regression/forgetfulness/cache-miss/latency harm; API unaffected; eval n UNKNOWN. (3) tool_choice auto-only spec (Meta primary) matches local OI-15 HTTP400 chain on opencode-go/muse-ember-1.1-free. (4) Class C malformed tool-call anecdotes: #61367 Opus4.7 75 events/7 sessions ~0.5% first-misfire + cascade; #64235 Opus4.8 0/32173 before 2026-05-29 then 57+15 dead turns, xhigh/1M unproven factors. (5) NoLiMa Class B: 11/13 models below 50% of short baseline at 32K without lexical overlap. (6) AA methodology retrieved definitions only (TTFT vs first-answer-token, error rate, cache hit rate); no per-route latency/cache/hallucination/premature-stop rates retrieved: UNKNOWN. No anecdote promoted to routing decision. Skipped: Reddit bodies (blocked), AA per-model values, #49747 body. Risk: Dec-2026 route reliability remains unmeasured locally (Keeper Dec gap, no applied-effort carrier)."}