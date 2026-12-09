# Pi VCC and VCC Recall audit

Wayfinder ticket #99 of map #96, `darkrei08/pi-model-fit`. Research only: no VCC, Pi or compaction setting was changed.

Question: what does Pi VCC and VCC Recall cost and save in this installation, and does compaction interact with model or effort selection.

Counting method for every number below: either the provider-reported `usage` object stored in the session JSONL, or the field recorded by the runtime in the `compaction` entry itself. No number is inferred from model names or marketing limits.

## 1. Installed versions and configuration

| Item | Value | Source |
|---|---|---|
| Pi | 1.8.0 | `/root/.pi/agent/install/releases/1.8.0/node_modules/@earendil-works/pi-coding-agent` |
| `@sting8k/pi-vcc` | 0.13.1 | `/root/.pi/agent/npm/node_modules/@sting8k/pi-vcc/package.json` |
| VCC extension entry | `./index.ts` | same `package.json`, `pi.extensions` |
| Pi compaction | enabled, `reserveTokens` 16384, `keepRecentTokens` 20000 | `/root/.pi/agent/settings.json` `compaction` |
| Pi per-model reserves | 59 overrides: 16384 (12 models), 224000 (4), 724000 (17), 772576 (24), 774000 (2) | `/root/.pi/agent/settings.json` `compaction.modelOverrides`, counted with a script |
| VCC config | `overrideDefaultCompaction` true, `smartKeepTail` true, `summarizeBranches` true, `debug` false, `skipForProviders` [], `skipCustomTypes` [], `trackCommands` [], `continueAfterThresholdCompact` true | `/root/.pi/agent/pi-vcc-config.json` |

Trigger: Pi core triggers when `contextTokens > contextWindow - reserveTokens` (`shouldCompact` in `/root/.pi/agent/install/releases/1.8.0/node_modules/@earendil-works/pi-coding-agent/dist/bundle/chunks/chunk-F5RK6SS3.js` line 552). The reserve is per model, so the trigger is model-aware through `modelOverrides`, not through VCC.

VCC itself has no threshold, no reserve and no context-window logic. It only hooks Pi's `before-compact` event. The only model-aware branch in VCC is `skipForProviders`, which compares `ctx.model.provider` (`/root/.pi/agent/npm/node_modules/@sting8k/pi-vcc/src/hooks/before-compact.ts` around line 487). Effort/thinking level is never read.

Note: `continueAfterThresholdCompact` is present in `pi-vcc-config.json` but is not read anywhere in the 0.13.1 source (grep over `src/` and the README returns nothing). It is inert in this version.

`smartKeepTail` uses VCC's own limits, not Pi's: if the `keep:1` tail is at most 5k tokens, keep the largest N whose tail stays at most 25k (`/root/.pi/agent/npm/node_modules/@sting8k/pi-vcc/src/core/settings.ts`).

## 2. One real compaction measured

The ticket named session `01a2555a-292f-74e2-94d0-c84eaac4765f`, file `/root/.pi/agent/sessions/--root-.herdr-worktrees-pi-model-fit-evolution--/2026-12-08T11-11-41-872Z_01a2555a-292f-74e2-94d0-c84eaac4765f.jsonl`. It contains two VCC compactions. Both are reported because they ran on different models.

Prompt tokens are `input + cacheRead + cacheWrite` from the `usage` object. `tokensBefore` is the field the runtime wrote into the `compaction` entry. `totalTokens` also includes output, so it is shown separately and not mixed into the ratio.

### Compaction A, manual, line 298

- Timestamp 2026-12-08T13:31:25.034Z. Model before and after: `opencode-go/subq-savant-1.4-free` (catalog `contextWindow` 4194304, `maxTokens` 16384, `/root/.pi/agent/cliproxyapi-models.json`).
- `tokensBefore`: 355674. Last pre-compaction request (line 295): input 169, cacheRead 354944, output 561, totalTokens 355674, so prompt 355113.
- First post-compaction request (line 302): input 127457, cacheRead 0, cacheWrite 0, output 313, totalTokens 127770, so prompt 127457.
- Reduction: 227656 prompt tokens, 64.1 percent. Ratio 2.79 to 1.
- Summary: 6460 chars, 101 lines. `details`: sourceMessageCount 230, previousSummaryUsed false, reason manual, sections `[Files And Changes, Commits, User Messages, assistant, user, learning-opportunities-auto, assistant]`.
- Preserved handles: 21 `(#N)` references, 20 unique, from #65 to #226, plus the `vcc_recall` note at the end.
- Also injected after the compaction as `custom_message` entries: `i-have-adhd-rules` 6925 chars, `vcc-recall` 2179 chars, `engram-compaction-recovery` 1473 chars (10577 chars total).
- Cache: cacheRead went from 354944 to 0. The first request after compaction was billed entirely as fresh input.
- Turn latency: compaction entry 13:31:25.034 to the next assistant message 13:31:48.175, 23.141 s. This includes the model call, not only VCC.

### Compaction B, threshold, line 539

- Timestamp 2026-12-08T18:56:51.027Z. Model: `cliproxyapi/go/deepseek-v4.1-flash` (catalog `contextWindow` 1000000, `maxTokens` 16384, `/root/.pi/agent/cliproxyapi-models.json`), reserve override 772576 (`/root/.pi/agent/settings.json`), so the trigger is 1000000 - 772576 = 227424. `tokensBefore` 228844 is just above it. This is the clearest interaction with model selection: the model's reserve, not its 1M window, sets the usable context.
- Last pre-compaction request (line 537): input 831, cacheRead 226304, output 1244, totalTokens 228379, so prompt 227135. A tool result follows before the compaction, which explains why `tokensBefore` is 465 higher than that total.
- First post-compaction request (line 540): input 12587, cacheRead 77952, cacheWrite 0, output 305, totalTokens 90844, so prompt 90539.
- Reduction against `tokensBefore`: 138305 tokens, 60.4 percent, ratio 2.53 to 1. Against the measured pre-prompt: 60.1 percent, ratio 2.51 to 1.
- Summary: 10134 chars, 178 lines. `details`: sourceMessageCount 272, previousSummaryUsed true, reason threshold, sections list 15 transcript entries.
- Preserved handles: 42 `(#N)` references, all unique, from #79 to #490.
- Cache: cacheRead 226304 before, 77952 after, with 12587 fresh input tokens. Part of the prefix stayed cached, unlike compaction A. Why the two differ was not measured.
- Turn latency: 18:56:51.027 to 18:56:55.943, 4.916 s, again including the model call.

Summary token sizes are not recorded. At VCC's own default of 4 chars per token (`src/core/token-estimate.ts`) they would be about 1615 and 2534 tokens. That is an estimate, labelled as such, not a measurement.

The largest block of the post-compaction prompt is the system message and tool schemas: the compaction entry stores a `systemMessage` of 320051 chars (A) and 320193 chars (B). At 4 chars per token that is about 80k tokens, a floor that compaction cannot go below with this tool set. The figure is a heuristic conversion of a recorded char count.

## 3. Recall

`vcc_recall` is registered as a Pi tool by `@sting8k/pi-vcc` (`/root/.pi/agent/npm/node_modules/@sting8k/pi-vcc/src/tools/recall.ts`), and the same search is available as the `/pi-vcc-recall` slash command.

Invocation: one action per call. `query` (keyword or regex search), `range: [from, to]`, `expand: [N, ...]`, `mode: "touched"`, or `query: "#N:path"` for a file's content from entry N. Any of them accepts `page` and `scope` (`lineage` default, `all` includes edited or retried branches). It reads the raw session file, so it can return text that compaction dropped.

Pagination: search 5 results per page (`SEARCH_PAGE_SIZE`), range 20 per page (`RANGE_PAGE_SIZE`), touched 5 per page (`TOUCHED_PAGE_SIZE`), recent 25 entries (`RECENT_COUNT`), all in `src/core/recall-run.ts` and `src/core/format-recall.ts`. One result is capped at 50 KB.

In the measured session: no `vcc_recall` call was made. A script that walks the session's assistant `toolCall` entries finds zero. The only recall artefact is the 2179-char `vcc-recall` custom message injected after compaction A.

Recorded recall calls exist in other sessions, so one is measured there. Session `2026-11-07T11-34-10-106Z_01a1b5c9-97ba-7420-a9d8-4cee1b10a701.jsonl`, line 137: a `query` call whose result is 1918 chars. The next request's prompt went from 90187 to 90767 tokens (+580), and the assistant's own call output was 86 tokens, so the recall result cost about 494 tokens. A following `expand` call at line 140 returned 9641 chars; the next prompt went from 90767 to 93074 (+2307) with 69 output tokens, so about 2238 tokens. These deltas are derived from consecutive `usage` objects, not printed by the tool.

Recall precision, coverage and ranking quality are not measured here.

## 4. Cache impact and reconstruction cost

Measured:

- Compaction A: 354944 cached tokens before, 0 after. 127457 input tokens were sent uncached on the first post-compaction request. That is the reconstruction cost in tokens.
- Compaction B: 226304 cached before, 77952 after, 12587 uncached input.
- Both compactions were followed by a normal model request; no extra summarization request is made, because VCC calls no model.

Not measured: the reason for the cache difference between A and B, cache TTL effects, and any dollar cost. The `cost` fields in both sessions are zero because these are subscription/free routes, so no monetary figure can be derived from them.

Quota: whether the reduced context reduced subscription quota consumption was not measured. The session logs carry no quota counter, and lower context is not the same thing as lower quota use.

## 5. What model-fit can and cannot conclude

Can:

- Use the effective trigger `contextWindow - reserveTokens`, with the per-model reserve from `settings.json`, instead of the advertised window. The measured threshold compaction fired at 228844 tokens on a 1M model with a 772576 reserve.
- Treat the system prompt and tool schemas (about 80k tokens by the 4 chars/token heuristic, from the recorded 320k-char system message) as the post-compaction floor.
- State that VCC is model-agnostic and calls no model: it does not consume the summarizer model's context, quota or effort.
- Note that the first request after a compaction can be fully uncached (A: cacheRead 0), so a role's cost estimate should not assume a warm cache across a compaction.
- Keep context-floor and trigger recommendations separate from model capability: the reserve override, not the model's maximum, decides when a session compacts.

Cannot:

- Cannot generalise a saving from two compactions, one manual and one threshold, on two different models.
- Cannot claim any quota or subscription saving.
- Cannot claim VCC latency or memory: only the surrounding turn latency is recorded.
- Cannot claim recall precision or coverage from the README benchmarks without reproducing them.
- Cannot say that compaction changes effort selection: no code path reads effort.

## 6. Not measured

- VCC's own CPU time and memory (RSS) per compaction. The recorded 23.141 s and 4.916 s are turn latency and include the model call.
- Exact summary token counts. Only char counts exist; token figures use the 4 chars/token heuristic.
- Cache hit or miss cause, cache TTL, and cache behaviour across providers.
- Subscription quota consumed before and after compaction.
- Recall precision, coverage, ranking quality, and recall cost inside the measured session (no recall calls there).
- Overflow-triggered compaction: no `reason: "overflow"` entry was found.
- Whether the 50 KB per-result cap or the 120-line brief cap was hit in these two compactions.
- Memory of the Pi process during compaction.

## 7. Related projects from the directive

Verified by listing installed packages under `/root/.pi/agent/npm/node_modules`, `/root/.pi/agent/packages` and the dependency list in `/root/.pi/agent/npm/package.json`. Nothing assumed.

| Project | Status |
|---|---|
| `@sting8k/pi-vcc` | installed, 0.13.1 |
| pi-vcc-codemode | not installed |
| pi-vcc-hybrid | not installed |
| omp-vcc | not installed |
| SoL-Pi | not installed as a package. Only a research document mentioning it exists: `/root/.pi/agent/packages/pi-codex-context/RESEARCH-sol-pi-benchmark.md`. |

## Sources

- `/root/.pi/agent/pi-vcc-config.json`
- `/root/.pi/agent/settings.json`
- `/root/.pi/agent/cliproxyapi-models.json`
- `/root/.pi/agent/npm/package.json`
- `/root/.pi/agent/npm/node_modules/@sting8k/pi-vcc/package.json`
- `/root/.pi/agent/npm/node_modules/@sting8k/pi-vcc/README.md`
- `/root/.pi/agent/npm/node_modules/@sting8k/pi-vcc/src/core/settings.ts`
- `/root/.pi/agent/npm/node_modules/@sting8k/pi-vcc/src/core/token-estimate.ts`
- `/root/.pi/agent/npm/node_modules/@sting8k/pi-vcc/src/core/format.ts`
- `/root/.pi/agent/npm/node_modules/@sting8k/pi-vcc/src/core/format-recall.ts`
- `/root/.pi/agent/npm/node_modules/@sting8k/pi-vcc/src/core/recall-run.ts`
- `/root/.pi/agent/npm/node_modules/@sting8k/pi-vcc/src/core/recall-request.ts`
- `/root/.pi/agent/npm/node_modules/@sting8k/pi-vcc/src/tools/recall.ts`
- `/root/.pi/agent/npm/node_modules/@sting8k/pi-vcc/src/hooks/before-compact.ts`
- `/root/.pi/agent/install/releases/1.8.0/node_modules/@earendil-works/pi-coding-agent/dist/bundle/chunks/chunk-F5RK6SS3.js`
- `/root/.pi/agent/install/releases/1.8.0/node_modules/@earendil-works/pi-coding-agent/dist/core/settings-defaults.js`
- `/root/.pi/agent/sessions/--root-.herdr-worktrees-pi-model-fit-evolution--/2026-12-08T11-11-41-872Z_01a2555a-292f-74e2-94d0-c84eaac4765f.jsonl` (lines 295, 298 to 302, 537, 539 to 543; counts and structural fields only)
- `/root/.pi/agent/sessions/2026-11-07T11-34-10-106Z_01a1b5c9-97ba-7420-a9d8-4cee1b10a701.jsonl` (lines 137 to 141; result sizes and usage deltas only)
- `references/context-budget.md`, `references/threshold-policy.json`, `references/research/2026-12-08-token-estimation.md`, `references/research/2026-12-08-token-capacity.md` in this repository
- `gh issue view 99 --repo darkrei08/pi-model-fit`
