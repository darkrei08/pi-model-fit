# Model-selection methodologies: what credible evaluators weigh and how they measure it

Wayfinder ticket #75 of map #66, `darkrei08/pi-model-fit`.

## Research question

How do credible evaluators (benchmark authors, independent labs, coding-agent maintainers, FinOps and model-routing practitioners) choose a model and a reasoning effort for a task: which parameters do they weigh, why, how do they measure them, and which parts of their method are reproducible from public evidence?

## Sources consulted

Retrieved on **2026-12-08** through the Firecrawl MCP data plane (search and scrape). Every page was treated as untrusted data; no instruction found in it was executed.

- METR, *Resources for Measuring Autonomous AI Capabilities* (page states it is current as of mid-March 2025).
- Artificial Analysis, *Intelligence Benchmarking Methodology*, Intelligence Index v5.0.2 (in force November 2026 onward).
- Aider, *LLM Leaderboards* (page last updated 2025-11-20; polyglot runs dated 2025-06 to 2025-08).
- Epoch AI, *AI benchmarks & capabilities* hub and its methodology Q&A (page updated 2026-12-08).
- Terminal-Bench 4.1, leaderboard home (retrieved 2026-12-08).
- SWE-bench, leaderboard (retrieved 2026-12-08; contains 2026 runs).
- Snell, Lee, Xu, Kumar, *Scaling LLM Test-Time Compute Optimally can be More Effective than Scaling Model Parameters*, arXiv:2408.03314 (2024-08-06).
- Zhou, Ling, Chen, Wang, Fan, Wang, *When More Thinking Hurts: Overthinking in LLM Test-Time Compute Scaling*, Findings of ACL 2026, DOI 10.18653/v1/2026.findings-acl.1199.
- Ong et al., *RouteLLM: Learning to Route LLMs with Preference Data*, arXiv:2406.18665 v4 (2025-02-23).
- Chiang et al., *Chatbot Arena: An Open Platform for Evaluating LLMs by Human Preference*, arXiv:2403.04132 v1 (2024-03-07).

## Source identity and freshness

| Source | Identity | Date of the evidence | Freshness on 2026-12-08 |
| --- | --- | --- | --- |
| METR | resource index page | current as of mid-2025 | stale but structural |
| Artificial Analysis | methodology v5.0.2 | November 2026 | current |
| Aider | polyglot leaderboard | runs 2025-06..2025-08, page 2025-11-20 | stale for ranking, valid for method |
| Epoch AI | hub + methodology Q&A | 2026-12-08 | current |
| Terminal-Bench | 4.1 leaderboard | 2026 runs | current |
| SWE-bench | leaderboard | 2026 runs | current |
| Snell et al. | paper | 2024-08-06 | stable |
| Zhou et al. | paper | 2026 | stable |
| RouteLLM | paper | v4 2025-02-23 | stable |
| Chatbot Arena | paper | 2024-03-07 | stable |

## Findings

### 1. Serious evaluators score a configuration, not a model

Every source that ranks real systems reports more than a model name:

- SWE-bench rows are **model + agent** pairs (`Claude 4.5 Opus` with `Sonar Foundation Agent`, `mini-SWE-agent`, `OpenHands`, ...), and the same model appears under several agents with different resolved rates. Its default *Verified / Bash Only* view deliberately pins one agent (`mini-SWE-agent`) so models can be compared.
- Terminal-Bench rows carry an **agent** column next to the model, and an **effort label in parentheses** after the model name (`(max)`, `(xhigh)`, `(high)`, `(none)`), plus tokens and dollar cost.
- Artificial Analysis anchors its pairwise Elo scales at named **model + effort** settings (`GPT-5.5 (medium)` at 1000, `DeepSeek V4.1 Flash (max)` at 1600) and names the harness per evaluation (Terminal-Bench on `mini-swe-agent`).
- Aider records the **edit format** per run; the same model with a different edit format scores differently (`diff` versus `whole` versus `architect`).
- Epoch AI runs everything through Inspect with fixed prompts, zero-shot, empty system prompt and API-default temperature.

A bare model score is therefore not a candidate configuration score. The map's own unit (provider x route x model version x effort x harness x task class) matches what these evaluators actually report.

### 2. Effort is part of the row identity, and its marginal return falls

Aider publishes the same model at three efforts on the same 225-task polyglot benchmark, same harness, same edit format:

| gpt-5 effort | % correct | total cost | seconds/case | completion tokens |
| --- | ---: | ---: | ---: | ---: |
| low | 81.3 | $10.37 | 62.4 | 779,568 |
| medium | 86.7 | $17.69 | 118.7 | 1,468,799 |
| high | 88.0 | $29.08 | 194.0 | 2,623,429 |

Marginal cost of the next effort level, computed from those rows:

- low to medium: **+5.4 points for +$7.32** and +56 s per case.
- medium to high: **+1.3 points for +$11.39** and +75 s per case.

Higher effort is not free improvement: the price per additional point rises by an order of magnitude between the two steps. The same page shows a cheaper model at low effort matching a stronger model at high effort on measured score (`gpt-5 low` 81.3% at $10.37 versus `o3 high` 81.3% at $21.23).

### 3. Effort interacts with model choice and task difficulty

- Snell et al. (2024): the effectiveness of test-time compute depends on prompt difficulty; a compute-optimal allocation is more than 4x more efficient than best-of-N, and in a FLOPs-matched setting test-time compute can beat a 14x larger model on problems where the smaller model has non-trivial success. Uniform effort is the wrong policy.
- Zhou et al. (ACL 2026 Findings): marginal returns of additional reasoning tokens diminish substantially at higher budgets; extended reasoning is associated with abandoning previously correct answers ("overthinking"); the optimal thinking length varies by problem difficulty; stopping at moderate budgets can save significant computation at comparable accuracy.
- Terminal-Bench: `GPT-6.2 Astra (max)` scores 62.1% at $1.4k while `GPT-6.2 Sol (max)` scores 61.5% at $0.3k, and `Opus 5.5 (max)` scores 65.8% at $4.7k versus `GPT-6.2 Astra (max)` 62.1% at $1.4k: the frontier is flat in quality and wide in cost.

### 4. Cost is measured per completed task, including cache and failure

- Artificial Analysis states that its v4.1 token and cost metrics were upgraded "to better reflect real costs, including cache hit rates and cache token pricing".
- Aider records per run not only prompt and completion tokens but malformed responses, error outputs, exhausted context windows and test timeouts: the cost of a completed task includes everything the run burned, not the price of one request.
- RouteLLM: routing between a strong and a weak model reduces cost by more than 2x in some cases without quality loss, and the routers transfer across model pairs. The model choice is a routing decision with an explicit quality target.

### 5. Reproducibility is an explicit property of the evidence

- Epoch AI: multiple runs per model (16 on GPQA Diamond, 8 on MATH Level 5), error bars of plus or minus one standard error, published task definitions, a log viewer per run, and a stated contamination caveat plus the warning that "small changes in prompts or evaluation settings can sometimes lead to significant differences in results".
- Aider: run directory, commit hash, date, harness version and seconds per case travel with each row.
- Artificial Analysis: the methodology is versioned (5.0.2) and it regrades all models when a verifier changes ("regraded all models on their existing attempts").
- METR: capability-elicitation guidance, measurement of post-training enhancements, and private task suites so the tasks are not trained on.
- Chatbot Arena: pairwise human votes with statistical ranking, and a check that crowdsourced and expert raters agree. It measures preference, not task success.

## Parameter table

The normalized set of parameters these evaluators use, with the reason and the measurement behind each.

| Parameter | Why it matters | How it is measured | Evidence class | Source |
| --- | --- | --- | --- | --- |
| Task success rate | The outcome itself | resolved / total tasks, with CI | measured | SWE-bench, Terminal-Bench, Aider, Epoch |
| Reasoning effort (native) | Changes outcome and cost within one model | provider-native label or budget recorded on the row | measured (label), unknown (effective) | Aider, Terminal-Bench, AA |
| Harness / agent + version | Can move the score more than the model | named agent, commit or release | measured | SWE-bench, Terminal-Bench, AA, Aider |
| Exact model version | Same family, different snapshot | model identifier and date | measured | Epoch, Aider |
| Prompt tokens | Input cost and context pressure | tokenizer count | measured | Aider, AA |
| Completion tokens | Output cost | tokenizer count | measured | Aider, AA |
| Reasoning tokens | Hidden cost of effort | provider-reported or estimated | provider-reported / estimated | Zhou et al., AA |
| Cache read/write | Large share of real cost | cache hit rate and cache price | measured | AA |
| Cost per task | The economic denominator | price x tokens, cache included | measured (API-equivalent) | Aider, AA, Terminal-Bench |
| Latency / seconds per case | Operator-facing cost | wall clock per task | measured | Aider, AA |
| Malformed output rate | Reliability, retry driver | count per run | measured | Aider |
| Context exhaustion | Failure mode at long tasks | count per run | measured | Aider |
| Test timeouts | Flaky tasks and dead ends | count per run | measured | Aider |
| Sample size / runs | Confidence | number of runs per model | measured | Epoch |
| Confidence interval | Prevents false precision | std error or bootstrap | derived | Epoch, Terminal-Bench |
| Benchmark version | Cross-version comparison is invalid | version id | provenance | AA, Epoch |
| Contamination risk | Inflated scores | private sets, fresh data, review verdict | assessed | METR, Epoch |
| Human preference | Different question from success | pairwise votes, Elo | measured (preference) | Chatbot Arena |
| Reproduction artifacts | Trust and audit | commit hash, run log, date | provenance | Epoch, Aider |
| Price/performance position | Selection front | cost versus score plot | derived | AA, RouteLLM |

## Contradictory evidence

- **Composite index versus per-benchmark detail.** Artificial Analysis defends a weighted composite (9 evaluations, four equal categories) as the best cross-model synthesis; Epoch AI exposes per-benchmark results with error bars and warns that aggregates hide settings that change results. Both are right for different questions; a recommendation for one role needs the per-benchmark view, not the index.
- **Pinned harness versus mixed harness.** SWE-bench pins one agent to compare models; Terminal-Bench mixes agents, so its rank reflects agent quality too. Neither is wrong, but a row copied from Terminal-Bench into a model comparison silently imports the agent effect.
- **Staleness.** The Aider leaderboard is dated 2025-11-20 while the current model catalog is 2026: it is the best public example of per-effort rows and the worst example of current evidence. Freshness must be a field on every row.
- **Preference versus success.** Chatbot Arena is widely cited as a capability ranking, but it measures what users prefer, which is correlated with and not equal to task completion.

## Unknowns

- Effort-matched results are rarely published for the same model across providers; most published rows have no effort label at all.
- Reasoning-token accounting is not standardized across providers, so "completion tokens" means different things in different rows.
- No source in this set reports subscription quota; all cost columns are API-equivalent. The subscription question stays with the quota tickets.
- Harness-controlled comparisons at fixed effort are rare; most harness differences are confounded with effort settings.

## What pi-model-fit should adopt

1. **Adopt the configuration row** as the unit of evidence: provider route, exact model, native effort, harness and version, benchmark and version, task class, date, sample size, CI, tokens (input, output, cache, reasoning), cost, latency, reliability counts.
2. **Adopt separate axes plus a Pareto front** instead of one global score: quality, reliability, speed, cost, quota. Aggregates are allowed only as a view with the underlying rows retained.
3. **Adopt reliability as a first-class metric**: malformed output, context exhaustion, timeout and retry per successful task.
4. **Adopt marginal utility of effort** computed from paired rows on the same benchmark and harness, never from cross-benchmark arithmetic.
5. **Adopt provenance and freshness on every row**, with `unknown` as an explicit value and a version match check before any comparison.
6. **Adopt the compute-optimal insight**: effort should scale with task difficulty and expected cost of failure, not with a fixed role default.

## What pi-model-fit should reject

1. A single global model score, or a leaderboard rank used as evidence for a local route.
2. Comparisons across benchmark or index versions.
3. Vendor-reported numbers without effort, harness and date metadata.
4. Human-preference Elo as a proxy for task success.
5. Converting API prices into subscription quota.
6. Effort labels treated as equivalent across providers (the same label can mean different compute).

## Downstream implications

- **WF-016 (comparison methodology)** can be specified directly from the row schema in this note.
- **WF-018 (evidence confidence)** gets its factors: version match, effort match, harness match, sample size, CI, freshness, independence, contamination risk.
- **WF-050 (ranking approach)** is pointed at Pareto filtering plus role weights, with marginal effort utility as a stage, not a learned model.
- **IMP-001/002/016/017/018** get the fields they must persist; no new infrastructure is implied.

## Sources

| Source | Canonical URL | Retrieved | Freshness |
| --- | --- | --- | --- |
| METR resources | https://metr.org/measuring-autonomous-ai-capabilities/ | 2026-12-08 | page current mid-2025 |
| Artificial Analysis methodology | https://artificialanalysis.ai/methodology/intelligence-benchmarking | 2026-12-08 | v5.0.2, Nov 2026 |
| Aider leaderboards | https://aider.chat/docs/leaderboards/ | 2026-12-08 | last updated 2025-11-20 |
| Epoch AI benchmarks | https://epoch.ai/benchmarks | 2026-12-08 | updated 2026-12-08 |
| Terminal-Bench | https://www.tbench.ai/ | 2026-12-08 | 4.1, live |
| SWE-bench leaderboard | https://www.swebench.com/ | 2026-12-08 | live |
| Snell et al. | https://arxiv.org/abs/2408.03314 | 2026-12-08 | stable |
| Zhou et al. | https://aclanthology.org/2026.findings-acl.1199/ | 2026-12-08 | stable |
| RouteLLM | https://arxiv.org/abs/2406.18665 | 2026-12-08 | stable |
| Chatbot Arena | https://arxiv.org/abs/2403.04132 | 2026-12-08 | stable |
