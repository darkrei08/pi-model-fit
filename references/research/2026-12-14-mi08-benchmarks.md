# MI-08 — Official and independent benchmark comparison

Date/access: 2026-12-14. Map #272, ticket #280. Scope: read-only research.
No purchases, no paid inference/probes, NOT RUN local benchmarks, no route,
threshold, credential or publishing change. Every external score below was
retrieved 2026-12-14 from the primary publisher URL named in its row
(direct fetch or browser render of the publisher page); search snippets
were used for discovery only and are never evidence here. `llmbenchmark.ai`
was discovery only and contributes no evidence row. Scores are compared
ONLY inside one benchmark + one configuration family (model revision,
effort, harness/agent, benchmark version). No cross-benchmark average or
universal index is computed in this ticket; publisher composites
(AA Intelligence Index, Vals Index, Epoch ECI) are reported as published,
with their own version pins, never re-averaged.

Headline model set (from MI-06, local evidence
`references/research/2026-12-14-mi06-model-discovery.md`): gpt-6.3-astra,
gpt-6.2-astra/sol, gpt-6.1-sol/terra, gpt-6-luna, claude-fable-5-2,
claude-opus-5-5, claude-sonnet-5-5, claude-haiku-5-5, gemini-4-neon/carbon/
hydrogen/argon, deepseek-v4.1-flash (+1017 revision), deepseek-v4-pro,
glm-5.3/5.4, grok-4.7, kimi-k3, mimo-v2.6-pro/flash, minimax-m4,
muse-ember-1.1-free, muse-spark-1.3, qwen4-max, hy4. Benchmark rows for
models outside this set appear only where a primary leaderboard's filtered
view contains no headline model (recorded as UNKNOWN for the headline set).

Comparability rule (carried from MI-01 local evidence,
`references/research/2026-12-13-benchmark-taxonomy.md`, evidence table):
a comparison is Grade A only when model revision, effort, harness +
version, benchmark + version, route/tools, context and n are pinned
identically; otherwise cells are side-by-side lookup only.

## 1. Artificial Analysis (AA) — Intelligence Index v5.0.2

Publisher: Artificial Analysis. Retrieved 2026-12-14.
Index composition (v5.0.2): AA-Briefcase v1.1, AutomationBench-AA,
Terminal-Bench 4.1, FrontierCode-AA 2.0, AA-Omniscience v1.1, GDP.pdf,
HLE-Diamond, CritPt v2 (Hard Subset), Terminal-Bench-Science 0.1.
URL: https://artificialanalysis.ai/evaluations/artificial-analysis-intelligence-index
(via model pages below). Unit: index points, higher better. Context: 1M
for both headline models. Harness: AA's own evaluations; per-component
scores below are AA-run, NOT the official Terminal-Bench board scores.

| Model revision | Effort | AA Intelligence Index v5.0.2 | Time/task (min) | Cost/task (USD) | TTFT answer (s) | Context | Date (release) | URL |
|---|---|---|---|---|---|---|---|---|
| GPT-6.3 Astra | persistent | 63 | 24.6 | UNKNOWN (not in retrieved table) | 330.65 | 1M | released 2026-12-11 | https://artificialanalysis.ai/models/gpt-6-3-astra |
| GPT-6.3 Astra | max | 64 | 12.5 | $6.13 | 134.32 | 1M | 2026-12-11 | same |
| GPT-6.3 Astra | xhigh | 62 | 5.7 | UNKNOWN | 36.46 | 1M | 2026-12-11 | same |
| GPT-6.3 Astra | high | 61 | 4.1 | UNKNOWN | 11.97 | 1M | 2026-12-11 | same |
| GPT-6.3 Astra | medium | 57 | 2.2 | UNKNOWN | 3.03 | 1M | 2026-12-11 | same |
| GPT-6.3 Astra | low | 43 | 0.9 | UNKNOWN | 2.33 | 1M | 2026-12-11 | same |
| Claude Fable 5.2 (Max, Default Fallback) | max | 65 | 41.9 | $26.54 | 255.88 | 1M | released 2026-11-09 | https://artificialanalysis.ai/models/claude-fable-5-2 |
| Claude Fable 5.2 | xhigh | 62 | 24.9 | UNKNOWN | 71.60 | 1M | 2026-11-09 | same |
| Claude Fable 5.2 | high | 62 | 15.4 | UNKNOWN | 25.17 | 1M | 2026-11-09 | same |
| Claude Fable 5.2 | medium | 56 | 6.7 | UNKNOWN | 11.12 | 1M | 2026-11-09 | same |
| Claude Fable 5.2 | low | 54 | 5.6 | UNKNOWN | 9.02 | 1M | 2026-11-09 | same |
| DeepSeek V4.1 Flash (base, Sept 2026) | max | N/A (deprecated on AA; Intelligence Index units unknown) | UNKNOWN | UNKNOWN | 35.77 | 1M | released 2026-09-10 | https://artificialanalysis.ai/models/deepseek-v4-1-flash |

AA component scores (AA-run; unit % unless noted; effort = page default
variant stated by AA):
- GPT-6.3 Astra (Persistent): Terminal-Bench 4.1 63.6%, FrontierCode-AA
  2.0 48.1%, HLE-Diamond 74.6%, AutomationBench-AA 74.8%,
  Terminal-Bench-Science 0.1 79.0%. URL as above.
- Claude Fable 5.2 (Max, Default Fallback): Terminal-Bench 4.1 61.6%,
  Terminal-Bench 4.0 59.6%, FrontierCode-AA 2.0 48.8%, HLE-Diamond 80.2%,
  AutomationBench-AA 76.4%, Terminal-Bench-Science 0.1 73.3%. URL as above.
- DeepSeek V4.1 Flash (Max): Terminal-Bench 4.1 28.3%, Terminal-Bench 4.0
  26.8%, HLE-Diamond 19.1%, AutomationBench-AA 68.9%. URL as above.
  AA marks this model deprecated in favour of DeepSeek V4.1 Flash 1017.

Comparable read (Grade A inside AA v5.0.2 effort ladders only): within
GPT-6.3 Astra, index rises low 43 -> medium 57 -> high 61 -> xhigh 62 ->
max 64, persistent 63, while time/task rises 0.9 -> 24.6 min. Within
Fable 5.2, low 54 -> max 65. Cross-model at max: Fable 5.2 (65) vs
GPT-6.3 Astra (64) is a 1-point AA-index gap at cost/task $26.54 vs $6.13
and time/task 41.9 vs 12.5 min — same index version, different vendor
effort semantics; effort labels are vendor-defined, not interchangeable.

## 2. Terminal-Bench 4.1 (official board)

Publisher: Terminal-Bench (tbench.ai). Retrieved 2026-12-14 via
https://www.tbench.ai/leaderboard (board version 4.1).
Unit: resolution rate %, +/- reported interval. Columns: model (effort),
agent harness, release date, tokens, cost. Agents differ per row, so
rows are model+agent systems, NOT model-only scores (Grade B).

Filtered to MI-06 headline models present on the retrieved board:
| Model | Effort | Agent | Resolution | Release | Tokens | Cost | URL |
|---|---|---|---|---|---|---|---|
| GPT-6.3 Astra | max | Codex | 68.2% +/-2.1 | 2026-12-11 | 1.5B | $1.7k | https://www.tbench.ai/leaderboard |
| Opus 5.5 | max | Claude Code | 65.8% +/-3.1 | 2026-09-22 | 8.0B | $4.7k | same |
| Fable 5.2 | max | Claude Code | 65.8% +/-2.8 | 2026-11-09 | 15.7B | $16.5k | same |
| Gemini 4 Carbon | high | Antigravity CLI | 64.5% +/-3.2 | 2026-10-28 | 3.8B | $1.4k | same |
| Sonnet 5.5 | max | Claude Code | 63.9% +/-3.0 | 2026-09-28 | 19.4B | $7.3k | same |
| GPT-6.2 Astra | max | Codex | 62.1% +/-2.3 | 2026-11-17 | 1.1B | $1.4k | same |
| GPT-6.2 Sol | max | Codex | 61.5% +/-2.8 | 2026-11-17 | 1.1B | $0.3k | same |
| Gemini 4 Neon | xhigh | Antigravity CLI | 61.2% +/-2.8 | 2026-11-18 | 3.2B | $1.9k | same |
| GPT-6.1 Sol | max | Codex | 60.9% +/-3.0 | 2026-09-29 | 1.5B | $0.6k | same |
| GPT-6 Astra | max | Codex | 60.3% +/-2.8 | 2026-09-03 | 1.5B | $3.3k | same |
| Gemini 4 Hydrogen | high | Antigravity CLI | 56.4% +/-3.0 | 2026-11-12 | 3.6B | $0.8k | same |
| Gemini 4 Argon | high | Antigravity CLI | 55.5% +/-2.8 | 2026-09-30 | 2.8B | $1.1k | same |
| GPT-6.1 Terra | max | Codex | 53.3% +/-3.1 | 2026-10-26 | 8.5B | $0.9k | same |
| GPT-6 Sol | max | Codex | 50.3% +/-3.2 | 2026-09-22 | 5.0B | $1.5k | same |
| Muse Ember 1.1 | xhigh | Muse Code | 47.3% +/-3.6 | 2026-12-07 | 4.9B | $0.0k | same |
| GLM 5.4 | max | Claude Code | 44.2% +/-3.4 | 2026-12-02 | 4.0B | $1.5k | same |
| GLM-5.3 | max | Claude Code | 41.2% +/-3.3 | 2026-08-14 | 8.7B | $2.7k | same |
| Haiku 5.5 | max | Claude Code | 40.0% +/-3.6 | 2026-10-07 | 12.1B | $1.0k | same |
| Grok 4.7 | xhigh | Grok Build | 38.8% +/-3.6 | 2026-09-21 | 5.5B | $3.7k | same |
| DeepSeek V4.1 Flash 1017 | max | Claude Code | 38.5% +/-3.8 | 2026-10-17 | 8.2B | $0.2k | same |
| Hy4 | max | Claude Code | 37.9% +/-3.5 | 2026-11-04 | 5.3B | $0.3k | same |
| Kimi K3 | max | Claude Code | 23.0% +/-3.7 | 2026-07-16 | 4.9B | $1.9k | same |
| MiniMax M3 | none | mini-swe-agent | 7.6% +/-2.8 | 2026-06-01 | 16.5B | $1.1k | same |
| DeepSeek V4 Pro 0813 | max | Claude Code | 6.7% +/-2.5 | 2026-08-13 | 3.8B | $0.7k | same |
| GPT-6 Luna | max | Codex | 15.2% +/-2.7 | 2026-09-22 | 3.9B | $0.1k | same |

Board leader (context): Copilot Fusion (max) + GitHub Copilot 71.2%
+/-2.9, 2026-11-17 — not an MI-06 headline model.
Context window per task: UNKNOWN (not stated on board). n: UNKNOWN
(tasks count not rendered on retrieved board).

## 3. SWE-bench variants (official swebench.com)

Publisher: SWE-bench team. Retrieved 2026-12-14.
URLs: https://www.swebench.com/ and https://www.swebench.com/verified.html
Verified = human-filtered subset of 500 instances. Unit: % Resolved.
Two incomparable views: (a) full leaderboard = arbitrary agent systems;
(b) bash-only = every LM in the same mini-SWE-agent harness. The
publisher warns releases 1.x and 2.x are not necessarily comparable
(2.x uses tool calling; 1.x parses strings; temperature handling differs).

Bash-only (mini-SWE-agent) rows retrieved (filtered view; all predate
the MI-06 headline generation):
| Model | Agent release | % Resolved | Avg $ | Date | URL |
|---|---|---|---|---|---|
| Claude 4.5 Opus (high) | mini-SWE-agent 2.0.0 | 76.80 | $0.75 | 2026-02-17 | https://www.swebench.com/ |
| Gemini 3 Flash (high) | 2.0.0 | 75.80 | $0.36 | 2026-02-17 | same |
| MiniMax M2.5 (high) | 2.0.0 | 75.80 | $0.07 | 2026-02-17 | same |
| Claude 4.6 Opus | 2.0.0 | 75.60 | $0.55 | 2026-02-17 | same |
| GLM 5 (high) | 2.0.0 | 72.80 | $0.53 | 2026-02-17 | same |
| GPT 5.2 (high) | 2.0.0 | 72.80 | $0.47 | 2026-02-17 | same |
| GPT 5.2 Codex | 2.0.0 | 72.80 | $0.45 | 2026-02-19 | same |
| Claude 4.5 Opus (medium) | 1.16.0 | 74.40 | $0.72 | 2025-11-24 | same |
| Claude 4.5 Sonnet (high) | 2.0.0 | 71.40 | $0.66 | 2026-02-17 | same |
| Kimi K2.5 (high) | 2.0.0 | 70.80 | $0.15 | 2026-02-17 | same |

Full-leaderboard top retrieved: Claude 4.5 Opus + Sonar Foundation Agent
79.20% (2025-12-05) and Claude 4.5 Opus medium + live-SWE-agent 79.20%
(2025-12-15) — arbitrary systems, not comparable with bash-only rows.
Headline MI-06 models (GPT-6.3 Astra, Fable 5.2, Gemini 4.x, GLM-5.4,
Muse Ember 1.1, DeepSeek V4.1 Flash): UNKNOWN — no bash-only row for
these revisions in the retrieved filtered view; NOT RUN by the
SWE-bench team cannot be asserted from this retrieval. Lite (300),
Multilingual (300), Multimodal (480), Full (2294): NOT RUN in this
ticket (no filtered retrieval); scores UNKNOWN. Note: Vals AI removed
SWE-Bench Verified from its Coding sector stating saturation
(https://www.vals.ai/benchmarks/vals_index, updates 2026-08-13).

## 4. LiveBench 2.0

Publisher: LiveBench. Retrieved 2026-12-14 via browser render of
https://livebench.ai/ (release selector shows 2026-11-06 LiveBench 2.0
as latest; 2.0 released 2026-10-14). Unit: per-suite score (0-100 scale
as rendered). Suites: Agentic, Design, Coding, Browser Use, Data
Analysis, Research, Reasoning; column COST PER SUCCESSFUL TASK (USD).
Effort per row: UNKNOWN (not stated on board except where model name
carries it, e.g. Claude Fable 5.2 (xhigh)). Harness/tools per row:
UNKNOWN from rendered table. v1 and v2 are different task sets and
scores are NOT comparable across editions.

| Model | Overall | Agentic | Coding | Browser Use | Research | Reasoning | Cost/success | URL |
|---|---|---|---|---|---|---|---|---|
| Gemini 4 Neon | 87.4 | 82.6 | 89.7 | 95.6 | 94.5 | 89.6 | $2.654 | https://livebench.ai/ |
| GPT-6.3 Astra | 85.0 | 74.4 | 89.1 | 96.6 | 86.8 | 90.1 | $2.757 | same |
| Claude Fable 5.2 (xhigh) | 84.9 | 82.9 | 79.2 | 86.9 | 94.5 | 88.8 | $9.850 | same |
| GPT-6.2 Astra | 84.9 | 70.8 | 91.9 | 93.0 | 91.5 | 91.6 | $1.941 | same |
| GPT-6 Astra | 84.3 | 74.7 | 87.5 | 91.3 | 90.6 | 92.7 | $5.330 | same |
| Claude Opus 5.5 | 83.4 | 72.8 | 87.1 | 88.4 | 88.9 | 92.2 | $6.723 | same |
| Gemini 4 Carbon | 83.3 | 71.8 | 91.0 | 80.0 | 92.5 | 90.6 | $4.057 | same |
| GPT-6.1 Sol | 81.2 | 64.7 | 82.1 | 93.3 | 90.0 | 92.6 | $0.825 | same |
| GPT-6.2 Sol | 80.3 | 63.6 | 83.7 | 88.2 | 90.1 | 90.6 | $0.523 | same |
| Gemini 4 Argon | 77.7 | 58.5 | 85.7 | 82.8 | 86.8 | 95.1 | $3.323 | same |
| DeepSeek V4.1 Flash 1017 (open) | 70.3 | 38.8 | 80.4 | 67.2 | 78.6 | 89.1 | $0.195 | same |
| Muse Ember 1.1 | 69.9 | 40.1 | 78.2 | 63.7 | 90.9 | 90.6 | $0.036 | same |
| GLM-5.4 | 68.2 | 41.3 | 74.5 | 64.5 | 86.0 | 85.2 | $1.769 | same |
| Grok 4.7 | 67.9 | 45.3 | 73.1 | 49.3 | 89.5 | 82.7 | $4.175 | same |
| GPT-6 Luna | 60.4 | 24.7 | 70.8 | 70.3 | 48.5 | 81.8 | $0.132 | same |

Design and Data Analysis columns were rendered but are omitted here
except where noted in UNKNOWNs; full table is at the URL above.
Direct non-browser fetch of livebench.ai returned only a loading shell;
the browser render above is the retrieved evidence.

## 5. Epoch AI

Publisher: Epoch AI. Retrieved 2026-12-14.
URLs: https://epoch.ai/benchmarks , https://epoch.ai/benchmarks/gpqa-diamond ,
https://epoch.ai/eci , CSV https://epoch.ai/data/eci_scores.csv
Methodology (publisher-stated): Inspect harness; API-default temperature;
zero-shot chain-of-thought; empty system prompt; most models run 16 times
on GPQA Diamond and Mock AIME 2024-2025, 8 times on MATH Level 5; error
bars are +/-1 standard error. GPQA Diamond = 198 questions, 4 options,
25% guessing baseline; benchmark version 1.0.6 (format change
2026-02-20). Contamination caveat stated by publisher: models may have
seen similar or exact questions; small prompt/setting changes can move
results materially.

Epoch Capabilities Index (ECI) — CSV retrieved 2026-12-14, unit ECI
points with credible interval; model date = release date in CSV:
| Model | ECI | CI low-high | Date | Org |
|---|---|---|---|---|
| Claude Fable 5.2 | 172.35 | 169.23-175.91 | 2026-11-09 | Anthropic |
| GPT-6.2 Astra | 170.77 | 167.75-174.29 | 2026-11-17 | OpenAI |
| Gemini 4 Neon | 170.75 | 167.70-174.28 | 2026-11-18 | Google DeepMind |
| GPT-6 Astra | 168.50 | 165.84-171.53 | 2026-09-03 | OpenAI |
| Gemini 4 Carbon | 168.45 | 165.69-171.67 | 2026-11-10 | Google DeepMind |
| GPT-6.1 Sol | 167.96 | 165.22-171.05 | 2026-09-29 | OpenAI |
| Claude Opus 5.5 | 167.89 | 165.29-170.88 | 2026-09-22 | Anthropic |
| GPT-6.2 Sol | 167.58 | 164.86-170.73 | 2026-11-17 | OpenAI |
| GPT-6.1 Terra | 166.79 | 164.14-169.84 | 2026-10-26 | OpenAI |
| Gemini 4 Hydrogen | 166.06 | 163.46-169.14 | 2026-11-12 | Google DeepMind |
| Gemini 4 Argon | 165.89 | 163.45-168.70 | 2026-10-13 | Google DeepMind |
| Muse Ember 1.1 | 160.30 | 157.86-162.95 | 2026-12-08 | Meta AI |
| DeepSeek V4.1 Flash 1017 | 158.85 | 156.75-161.13 | 2026-10-17 | DeepSeek |
| DeepSeek V4.1 Flash | 156.84 | 155.07-158.83 | 2026-09-09 | DeepSeek |
| GLM-5.3 | 157.00 | 155.10-159.11 | 2026-08-14 | Z.ai |
| GLM-5.4 | 156.77 | 154.68-159.02 | 2026-11-23 | Z.ai |
| Grok 4.7 | 156.46 | 154.65-158.43 | 2026-09-21 | xAI |
| GPT-6 Luna | 156.74 | 154.95-158.74 | 2026-09-22 | OpenAI |
| Muse Spark 1.2 | 154.87 | 152.58-157.30 | 2026-08-05 | Meta AI |
| Muse Spark 1.3 | 158.33 | 156.36-160.54 | 2026-09-02 | Meta AI |

ECI is Epoch's Bayesian composite over 50+ benchmarks; a 10-point ECI
gap is designed to be equally meaningful across the scale, but ECI is
not a benchmark accuracy and must not be averaged with AA/Vals indices.
GPT-6.3 Astra ECI: UNKNOWN (not present in the retrieved CSV head; full
CSV is the settling source). Per-benchmark GPQA Diamond / MATH Level 5 /
SWE-bench Verified numeric rows for headline models: UNKNOWN (reason:
benchmark pages rendered methodology text, not the per-model results
table, in this retrieval; the ECI CSV progress file was retrieved
instead). Epoch-administered SWE-bench Verified exists as a benchmark
in Epoch's set (publisher methodology) — per-model scores UNKNOWN here.

## 6. Arena (LMArena, now arena.ai)

Publisher: Arena. Retrieved 2026-12-14 via browser render (direct fetch
returned HTTP 403 bot check). URL: https://arena.ai/leaderboard
Board retrieved: Agent Arena Index (Overall), Pareto Frontier top 15.
Unit: index points (Arena-reported) and $/task. These are human
preference / real-work session outcomes, NOT verified task-success
rates; effort is encoded in the variant name (Max/xHigh/High).
| Rank | Model (effort) | Agent Arena Index | $/task | URL |
|---|---|---|---|---|
| 1 | Claude Fable 5.2 (Max) | 1,431 | $10.99 | https://arena.ai/leaderboard/agent/models/claude-fable-5-2-max-n8f7 |
| 2 | GPT-6.3 Astra (Max) | 1,385 | $4.00 | https://arena.ai/leaderboard/agent/models/gpt-6.3-astra-max-uaqj |
| 3 | Claude Opus 5.5 (Max) | 1,361 | $7.93 | https://arena.ai/leaderboard |
| 4 | Gemini 4 Neon (xHigh) | 1,318 | $2.56 | same |
| 5 | Gemini 4 Carbon (High) | 1,309 | $2.23 | same |
| 10 | GPT-6 Astra (Max) | 1,261 | $6.72 | same |
| 11 | GPT-6.1 Terra (Max) — Daily Driver | 1,237 | $0.97 | same |
| 13 | GPT-6.2 Astra (Max) | 1,231 | $3.60 | same |

Arena also labels Muse Ember 1.1 (Max) as its EFFICIENT frontier pick
with Agent rank 30 (publisher page, retrieved same session); its index
value was not in the retrieved top-15 table: UNKNOWN (reason: below
top-15 cutoff; model page is the settling source). Vote counts / n:
UNKNOWN from retrieved render. Category indices (Coding, Work,
Alignment, Multimodal) exist as separate tabs; per-category numeric
rows beyond the top-3 listings rendered: UNKNOWN in this retrieval.

## 7. Vals AI — Vals Index v2.3

Publisher: Vals AI. Retrieved 2026-12-14.
URL: https://www.vals.ai/benchmarks/vals_index (dated Dec 12, 2026).
Vals Index v2.3 (2026-12-09) = GDP-weighted composite:
Finance 8.0 (Finance Agent v2.1, EMB v1.1), Coding 5.6
(Terminal-Bench 4.1, Vibe Code Bench v1.1.1, Code Migration v1.1 —
subset-scored), Legal 1.2 (Legal Research Bench v2, HLAB-Vals-1.1),
Tax 0.5 (Tax Agent Bench). Unit: accuracy %. Effort per row: UNKNOWN
(index rows do not state effort; Vals publishes a separate
reasoning-effort chart, not retrieved as numeric rows here).
| Rank | Model | Accuracy | Cost/test | Tokens/test | Duration/test |
|---|---|---|---|---|---|
| 1 | GPT-6.3 Astra | 71.74% | $19.70 | 16.75m | 56m38s |
| 2 | Claude Fable 5.2 | 70.35% | $17.93 | 31.31m | 43m42s |
| 3 | Gemini 4 Neon | 69.76% | $7.36 | 15.12m | 31m17s |
| 5 | Gemini 4 Carbon | 69.27% | $10.51 | 18.27m | 47m46s |
| 7 | Gemini 4 Hydrogen | 67.30% | $7.69 | 41.21m | 32m11s |
| 8 | GPT-6.2 Astra | 66.91% | $10.66 | 7.17m | 52m08s |
| 9 | GPT-6.2 Sol | 65.00% | $3.17 | 8.37m | 41m39s |
| 11 | GPT-6.1 Sol | 62.55% | $3.45 | 9.40m | 44m25s |
| 12 | MiniMax-M4 | 61.90% | $2.35 | 26.91m | 1h00m |
| 14 | GPT-6.1 Terra | 59.84% | $2.93 | 17.58m | 39m46s |
| 15 | DeepSeek V4.1 Flash 1017 | 59.70% | $0.66 | 43.89m | 39m51s |
| 16 | Muse Ember | 58.41% | $0.15 | 23.13m | 15m02s |
| 20 | GLM 5.4 | 56.09% | $6.39 | 23.94m | 39m44s |
| 25 | Kimi K3 | 51.15% | $6.97 | 15.32m | 1h15m |
| 26 | GLM 5.3 Flash | 49.57% | $2.05 | 62.40m | 1h03m |

Vals removed SWE-Bench Verified from Coding in v2 (2026-08-13) citing
saturation; Coding now averages Terminal-Bench, Vibe Code Bench and
Code Migration. Component (per-benchmark) columns were rendered
partially; Coding-sector component values per model: UNKNOWN beyond
the index row (reason: truncated render; per-model pages settle it).

## 8. Aider polyglot

Publisher: Aider (Paul Gauthier). Retrieved 2026-12-14.
URL: https://aider.chat/docs/leaderboards/ (page last updated
2025-11-20). Unit: % correct on 2nd attempt, 225 Exercism exercises,
per-case cost and seconds. Harness: Aider, edit format per row.
Headline MI-06 models: NONE in retrieved rows — the board's latest
rows are 2025 models. Effort-matched triplet (same harness/format,
Grade A inside the triplet, local check: taxonomy row 2):
| Model | Effort | % correct (pass@2) | Cost | Sec/case | Edit format | Aider version | Date |
|---|---|---|---|---|---|---|---|
| gpt-5 | high | 88.0% | $29.08 | 194.0 | diff | 0.86.2.dev | 2025-08-23 |
| gpt-5 | medium | 86.7% | $17.69 | 118.7 | diff | 0.86.2.dev | 2025-08-25 |
| gpt-5 | low | 81.3% | $10.37 | 62.4 | diff | 0.86.2.dev | 2025-08-25 |
Other retrieved rows: o3-pro (high) 84.9% $146.32 449.0s/case
2025-06-28; o3 (high) 81.3% $21.23 2025-06-25. All MI-06 headline
models on Aider: UNKNOWN (not run / not published on this board as of
the retrieved page). Aider is stale for current ranking, valid for
effort-method evidence (unchanged from taxonomy row 2).

## 9. Official model pages (publisher-reported, vendor harness)

OpenAI GPT-6.3 Astra — https://developers.openai.com/api/docs/models/gpt-6.3-astra
(retrieved 2026-12-14): model id `gpt-6.3-astra`; reasoning efforts
low/medium/high/xhigh/max, or persistent reasoning (effort omitted);
context window 1,050,000; max input 922,000; max output 128,000;
knowledge cutoff 2026-05-18; price $8/$40 per 1M in/out (cached input
$0.40); long-context rates above 272,000 input tokens ($16/$0.80/$60).
No benchmark scores are published on this model page: benchmark fields
UNKNOWN (reason: page states capabilities/pricing only). Official
benchmark claims for GPT-6.x live on OpenAI launch posts, not retrieved
in this ticket: UNKNOWN, not inferred from AA/Vals/Arena rows.

Anthropic Claude Fable 5.2 / Mythos 5.2 —
https://www.anthropic.com/claude-fable-and-mythos-5-2 (2026-11-09,
retrieved 2026-12-14). Publisher rules stated on page: scores show
each model's highest-available effort unless otherwise noted; Fable
scores are WITH safeguards on unless noted; Mythos rows are the same
underlying model without Fable safeguards. Selected cells (unit %,
vendor-run; harness per benchmark in System Card, not retrieved):
FrontierCode 2.0: Fable 5.2 49.1% (Xhigh), Opus 5.5 45.5%, GPT-6 Astra
42.8%, Gemini 4 Carbon 41.1% (Medium effort). FrontierSWE v2: Fable 5.2
69.9%, GPT-6 Astra 65.5%, Opus 5.5 62.3%. AutomationBench: Gemini 4
Carbon 53.9%, Fable 5.2 51.4%, Opus 5.5 42.5%, GPT-6 Astra 41.4%.
Terminal-Bench-Science 0.1: Fable 5.2 74.6% (Mythos 5.2 75.3%), GPT-6
Astra 68.1%. HLE (with tools): Fable 5.2 74.2%, Opus 5.5 67.7%, GPT-6
Astra 57.2%. OSWorld 2.1 (offline, partial): Fable 5.2 89.3%.
Cybersecurity rows are Mythos 5.2 (without safeguards), NOT Fable 5.2
as sold: CyScenarioBench 76.3%, CVE Rediscovery 89.6% — therefore
security-family evidence for the purchasable Fable variant is UNKNOWN
from this table. Price stated: $8/$40 per 1M; fast mode $16/$80.

No official Google model-page benchmark table was retrieved in this
ticket: Gemini 4.x official scores UNKNOWN (reason: only AA/LiveBench/
Vals/Arena/Epoch rows retrieved; ai.google.dev model pages are the
settling source for MI-12/next pass).

## 10. Role-family evidence map (what supports which Pi family)

Families: coding, review, research, long-context, tool-use, security.
"Supports" = a retrieved primary score measures that behaviour under a
pinned configuration. Absence = UNKNOWN, not zero.

- Coding: Terminal-Bench 4.1 official board (model+agent systems,
  Sec.2) and AA FrontierCode-AA 2.0 / Terminal-Bench 4.1 components
  (Sec.1) support coding-agent comparisons inside their own harness.
  SWE-bench bash-only supports LM-only patch resolution but has NO
  headline-model rows retrieved (Sec.3). Aider supports edit-format
  coding for 2025 models only. LiveBench 2.0 Coding suite is a
  separate pinned suite (Sec.4). Cross-harness coding deltas: UNKNOWN.
- Review: no retrieved benchmark directly measures independent review
  quality (finding a planted/other-author defect). AA CritPt/HLE and
  LiveBench Reasoning measure reasoning, not review. Review family:
  UNKNOWN from external benchmarks; local evidence remains the
  taxonomy's single COVERED row (2026-11-21 campaign, local evidence).
- Research: LiveBench 2.0 Research suite (Sec.4), AA HLE-Diamond /
  AA-Omniscience components (Sec.1), Anthropic WANDR agentic search
  82.1% for Fable 5.2 (vendor-run, Sec.9), Epoch GPQA Diamond
  methodology with per-model rows UNKNOWN (Sec.5). Research-role
  comparisons are Grade B at best across publishers.
- Long-context: context-window sizes are retrieved (GPT-6.3 Astra
  1.05M official; Fable 5.2 1M AA) but NO long-context recall score
  (needle/LCR-style) for headline models was retrieved: AA pages list
  AA-LCR v1.1 in prose for some models (Fable 5.2 83.3%, DeepSeek V4.1
  Flash 84.0% on their AA pages) — these are AA-run component scores
  without pinned effort/context in the retrieved render, Grade B,
  and are NOT a substitute for a recall-at-length measurement.
  Long-context family: UNKNOWN (window != recall).
- Tool-use: Terminal-Bench 4.1 (terminal tool use, model+agent),
  LiveBench 2.0 Agentic + Browser Use suites (harness UNKNOWN),
  Arena Agent Arena Index (preference over real agent sessions, not
  verified success). Tool-use comparisons are valid only inside one
  board/harness.
- Security: only vendor-reported Anthropic cyber rows, and those are
  Mythos 5.2 without safeguards (Sec.9) — they do not evidence the
  safeguarded Fable 5.2 product. No independent security benchmark
  rows for headline models retrieved: UNKNOWN. Epoch Cyber ECI exists
  (publisher methodology, Sec.5) but no per-model values retrieved:
  UNKNOWN.

## 11. Cross-check vs 2026-12-13 benchmark taxonomy (what changed)

Local baseline (local evidence, `references/research/2026-12-13-benchmark-taxonomy.md`):
16 evidence rows graded (1 narrow Grade-A triplet, several Grade B,
rest Grade U); 9 task families = 1 COVERED (review), 5 PARTIAL, 3 GAP
(debugging, retrieval, long-context). Nothing in this ticket ran a
local model, so local coverage is UNCHANGED: still 1 covered / 5
partial / 3 gaps locally. What changed is external evidence freshness:

- Row 2 (Aider effort triplet): UNCHANGED. Re-retrieved primary board
  confirms gpt-5 low/medium/high 81.3/86.7/88.0 (Sec.8); still the only
  Grade-A effort triplet, still stale for headline models.
- Row 3 (SWE-bench): PARTIALLY UPDATED. Bash-only mini-SWE-agent
  2.0.0 rows now retrieved with dates/costs (Sec.3), but headline
  MI-06 models still have no retrieved bash-only rows. Grade U for
  effort routing stands; Grade B inside pinned-agent view stands.
- Row 4 (Terminal-Bench): UPDATED. Board is now 4.1 (was 4.1-cited
  with UNKNOWN n; intervals, tokens, cost, agent and effort now
  retrieved per row, Sec.2). Still agent-confounded: Grade B.
- Row 5 (AA v5.0.2): UPDATED with per-effort ladders and component
  scores for GPT-6.3 Astra / Fable 5.2, plus the DeepSeek base-model
  deprecation (Sec.1). Cross-version arithmetic remains forbidden.
- Row 6 (Epoch): PARTIALLY UPDATED. Methodology, runs (16x GPQA) and
  ECI CSV retrieved (Sec.5); per-benchmark headline rows still UNKNOWN
  because the results table did not render. Contamination caveat
  restated by publisher.
- Row 8 (Arena): UPDATED. Agent Arena Index top-15 retrieved via
  browser (Sec.6); still preference, still Grade U for task success.
- Row 9 (independent ingest, 2026-12-07): SUPERSEDED in freshness by
  Sec.1-8 primary retrievals; the stored ingest remains Grade U
  lookup (setting null on 118/216 rows, local evidence) and is not
  used as evidence here.
- Rows 1, 7, 10-16: UNCHANGED (local campaigns, METR method row,
  CodeContests record, tool benchmarks — no new local runs, NOT RUN).
- Family coverage: debugging/retrieval/long-context remain GAP
  locally. Externally, LiveBench 2.0 Research/Browser suites and AA
  LCR components (Sec.4, Sec.10) improve hypothesis shortlists for
  retrieval/research but do not convert any local GAP to COVERED.

## 12. Conflicts and caveats (explicit, unresolved here)

- C-A: AA vs official Terminal-Bench board disagree for the same
  model names because harness/effort differ: GPT-6.3 Astra AA-run
  Terminal-Bench 4.1 63.6% (Persistent variant page) vs official
  board 68.2% +/-2.1 (max + Codex agent). Fable 5.2: AA 61.6% vs
  board 65.8% +/-2.8 (max + Claude Code). These are different
  configurations; neither refutes the other. Do not subtract.
- C-B: DeepSeek V4.1 Flash base (AA page, deprecated, no Intelligence
  Index score) vs DeepSeek V4.1 Flash 1017 (board/Vals/Epoch rows).
  MI-06 headline id `deepseek-v4.1-flash` maps to which revision on
  each route is UNKNOWN in this ticket.
- C-C: Vals Index ranks GPT-6.3 Astra #1 (71.74%) while AA Index ranks
  Fable 5.2 #1 (65 vs 64) and Epoch ECI ranks Fable 5.2 first among
  retrieved rows (172.35). Different composites, different sector
  weights — ranking flips are expected, not contradictions to resolve.
- C-D: Anthropic security rows are Mythos (no safeguards), while all
  other Fable 5.2 rows are safeguarded Fable. Reading Mythos cyber
  scores as Fable product evidence would be a category error.
- C-E: SWE-bench 1.x vs 2.x mini-SWE-agent rows are publisher-warned
  as not necessarily comparable (tool-calling vs string parsing).
- Effort labels (`max`, `xhigh`, `high`) are vendor-defined and differ
  across OpenAI/Anthropic/Google; same-label cross-vendor deltas are
  Grade B at best even inside one benchmark.
- AA Intelligence Index v5.0.2 and Vals Index v2.3 and Epoch ECI are
  each publisher composites; this ticket never averages them together
  or with raw benchmark percentages.

## 13. Unknowns / NOT RUN summary

UNKNOWN (reason): SWE-bench headline-model rows (not in retrieved
filtered view); SWE-bench Lite/Multilingual/Multimodal/Full scores
(not retrieved); Epoch per-benchmark headline rows and GPT-6.3 Astra
ECI (results table / CSV head not rendered); Arena vote counts and
Muse Ember 1.1 index value (below top-15 render); Vals per-component
coding values and per-row effort (truncated render); Aider headline
models (board stale, last updated 2025-11-20); OpenAI official
benchmark scores (model page publishes none); Google official scores
(not retrieved); LiveBench per-row effort/harness/n; Terminal-Bench
task count/context (not rendered); per-score contamination for every
row (only Epoch states a caveat); long-context recall at length;
review-quality and security-quality for safeguarded headline products.
NOT RUN: all local benchmarks/probes; SWE-bench Lite/Multilingual/
Multimodal reruns; any paid inference.

What would settle the open questions: (1) Epoch CSV/API export filtered
by model for GPQA/MATH/SWE rows; (2) swebench.com bash-only filter
export for MI-06 ids or a team-run 2.x batch; (3) publisher per-model
pages (Arena model pages, Vals model pages) for n/effort/components;
(4) Google/OpenAI official launch benchmark tables with harness pins;
(5) a local versioned task suite (per 2026-12-09-local-evaluation
proposal, local evidence) for review/debugging/retrieval/long-context,
which no external leaderboard can substitute.

## Sources (primary, retrieved 2026-12-14)

- https://artificialanalysis.ai/models/gpt-6-3-astra
- https://artificialanalysis.ai/models/claude-fable-5-2
- https://artificialanalysis.ai/models/deepseek-v4-1-flash
- https://www.tbench.ai/leaderboard
- https://www.swebench.com/ and https://www.swebench.com/verified.html
- https://livebench.ai/ (browser render, LiveBench 2.0 2026-11-06 release)
- https://epoch.ai/benchmarks , https://epoch.ai/benchmarks/gpqa-diamond ,
  https://epoch.ai/eci , https://epoch.ai/data/eci_scores.csv
- https://arena.ai/leaderboard (browser render)
- https://www.vals.ai/benchmarks/vals_index
- https://aider.chat/docs/leaderboards/
- https://developers.openai.com/api/docs/models/gpt-6.3-astra
- https://www.anthropic.com/claude-fable-and-mythos-5-2
Local evidence (not 2026-12-14 retrieval): references/research/2026-12-14-mi01-decision-ledger.md,
references/research/2026-12-14-mi02-italy-subscription-inventory.md,
references/research/2026-12-14-mi06-model-discovery.md,
references/research/2026-12-13-benchmark-taxonomy.md,
references/independent-benchmarks/2026-12-07.json,
references/model-observations.json.

--- compact summary ---
{"ticket": "MI-08 #280", "sources": ["https://artificialanalysis.ai/models/gpt-6-3-astra", "https://artificialanalysis.ai/models/claude-fable-5-2", "https://artificialanalysis.ai/models/deepseek-v4-1-flash", "https://www.tbench.ai/leaderboard", "https://www.swebench.com/", "https://www.swebench.com/verified.html", "https://livebench.ai/", "https://epoch.ai/benchmarks", "https://epoch.ai/benchmarks/gpqa-diamond", "https://epoch.ai/eci", "https://epoch.ai/data/eci_scores.csv", "https://arena.ai/leaderboard", "https://www.vals.ai/benchmarks/vals_index", "https://aider.chat/docs/leaderboards/", "https://developers.openai.com/api/docs/models/gpt-6.3-astra", "https://www.anthropic.com/claude-fable-and-mythos-5-2"], "unknown_fields": ["SWE-bench headline-model bash-only rows (not in retrieved filtered view)", "Epoch per-benchmark GPQA/MATH/SWE headline rows and GPT-6.3 Astra ECI (results table not rendered)", "Arena vote counts and Muse Ember 1.1 index value (below top-15 render)", "Vals per-component coding values and per-row effort (truncated render)", "Aider headline models (board stale 2025-11-20)", "OpenAI/Google official benchmark tables with harness pins (not retrieved)", "LiveBench per-row effort/harness/n", "Terminal-Bench task count and context (not rendered)", "long-context recall, review-quality, safeguarded-product security scores"], "conflicts": ["AA-run Terminal-Bench 4.1 vs official board differ by harness/effort (GPT-6.3 Astra 63.6% AA Persistent vs 68.2% board max+Codex; Fable 5.2 61.6% AA vs 65.8% board max+Claude Code) — different configurations, do not subtract", "DeepSeek V4.1 Flash base deprecated on AA vs 1017 revision elsewhere; route-to-revision mapping UNKNOWN", "Vals #1 GPT-6.3 Astra vs AA/ECI #1 Fable 5.2 — different composites/weights", "Anthropic cyber rows are Mythos without safeguards, not safeguarded Fable 5.2", "SWE-bench mini-SWE-agent 1.x vs 2.x not necessarily comparable (publisher warning)"], "blocked": false, "summary": "Primary filtered benchmark data retrieved 2026-12-14 for AA v5.0.2, Terminal-Bench 4.1, SWE-bench Verified bash-only, LiveBench 2.0, Epoch ECI+methodology, Arena Agent Index, Vals Index v2.3, Aider triplet, plus OpenAI/Anthropic official pages. Comparable only inside pinned configurations; no universal index computed. Taxonomy local coverage unchanged (1 covered/5 partial/3 gaps); external freshness improved in rows 3-6,8. Review/long-context/security for safeguarded headline products remain UNKNOWN. Direct fetches that failed (LiveBench shell, Arena 403, Epoch results table) were recovered by browser render or CSV where noted; llmbenchmark.ai used for discovery only."}