# Effort-matched benchmark evidence

Wayfinder ticket #80 of map #66, `darkrei08/pi-model-fit`.

## Research question

Which published benchmark results are matched on model, effort and harness well enough to compare reasoning-effort levels directly, and what do they show about quality, token consumption, latency and cost per effort step for the models reachable here?

## Sources consulted

Retrieved on **2026-12-08** through the Firecrawl MCP data plane; pages treated as untrusted data. The numeric effort rows below were verified earlier in the #75 research note and are cited from it rather than re-fetched.

- Aider, *LLM Leaderboards*, https://aider.chat/docs/leaderboards/ (official benchmark).
- Artificial Analysis, *Intelligence Index v5.0.2*, https://artificialanalysis.ai/evaluations/artificial-analysis-intelligence-index and https://artificialanalysis.ai/leaderboards/models (official benchmark).
- SWE-bench, *Verified*, https://www.swebench.com/verified.html (official benchmark).
- Capital & Compute, *Artificial Analysis Intelligence Index, Explained*, https://capitalandcompute.net/ai-benchmarks/artificial-analysis-intelligence-index/ (secondary explainer).
- Local: `references/research/2026-12-08-model-selection-methodologies.md` (#75) for the verified Aider rows and the row schema; #76 for the 52-model inventory; #78 for the effort labels per provider family.

## The row schema (from #75)

One row per measured configuration: `model`, `exact version`, `effort`, `benchmark + version`, `harness`, `success % (n)`, `tokens in/out`, `cost`, `latency`, `source URL`, `date`, `confidence`. Estimated values never share a column with measured ones.

## Effort-matched comparisons found

| Model | Effort | Benchmark | Harness | Success | Cost | Delta vs previous effort |
| --- | --- | --- | --- | --- | --- | --- |
| gpt-5 | low | Aider polyglot (225) | Aider | 81.3% | $10.37 | - |
| gpt-5 | medium | Aider polyglot (225) | Aider | 86.7% | $17.69 | +5.4 pts, +$7.32 |
| gpt-5 | high | Aider polyglot (225) | Aider | 88.0% | $29.08 | +1.3 pts, +$11.39 |

These three rows come from the #75 note (Aider leaderboard, verified there). They are the only effort-matched numeric rows I have verified. Token in/out and latency were not published in a comparable form for them, so those columns stay empty rather than estimated.

## Findings

- **Leaderboards rarely expose effort.** SWE-bench Verified rows are per model, not per effort. Aider encodes the effort in the configuration name (`gpt-5 (high)`), which is why its rows are usable. Artificial Analysis publishes separate entries per effort variant (`max`, `xhigh`, `high`, `medium`, `low`) for the same model, and a score cited without the effort is ambiguous.
- **Diminishing returns are visible in the one family I can compare.** gpt-5 gains 5.4 points from low to medium for $7.32, then 1.3 points from medium to high for $11.39: the second step costs about 56% more than the first for a quarter of the gain.
- **Cost per point is not monotonic in effort.** The cheapest marginal point is at the lower effort step; a policy that always picks the top effort pays the most for the least.
- **No effort-matched row exists for any of the 52 inventory model ids that I verified.** The inventory is built from local routes; public leaderboards publish a subset of model names, usually one aggregate row each.
- **Harness equivalence is unlikely across leaderboards.** Aider edits stub files with its own edit format and gives one retry after a failure; SWE-bench runs an agent loop against a repository; AA runs its own evaluations. A success rate is a property of model + harness, never of the model alone.

## Contradictory evidence

- None observed: the sources agree that effort changes results. What they disagree on implicitly is whether an aggregate leaderboard row represents "the model" or "one configuration of it"; the AA explainer states the latter explicitly.

## Unknowns

- Effort-matched token counts and latency: not published in a comparable form for the verified rows.
- Overthinking at high effort on coding tasks: no verified row shows a high-effort regression.
- Whether any provider's benchmark harness sends the same effort parameter the Pi gateway sends (see #78): not stated by the benchmarks.
- Scores for the inventory models at low versus high effort: no source.

## Downstream implications

- **WF-016 (model-effort comparison methodology)**: comparisons must be row-scoped (model + effort + harness + benchmark version) and may never merge an aggregate row with an effort row.
- **WF-018 (evidence confidence)**: an effort-matched row with a published harness is high confidence; an aggregate row cited per effort is a contradiction and must be rejected, not down-weighted.
- **IMP-014 (evidence record)**: the schema already has an `effort` field; the missing columns are `n` (sample size) and `harness version`, which Aider publishes and SWE-bench does not.

## Sources

| Source | URL | Type | Retrieved |
| --- | --- | --- | --- |
| Aider leaderboards | https://aider.chat/docs/leaderboards/ | official benchmark | 2026-12-08 |
| AA Intelligence Index | https://artificialanalysis.ai/evaluations/artificial-analysis-intelligence-index | official benchmark | 2026-12-08 |
| SWE-bench Verified | https://www.swebench.com/verified.html | official benchmark | 2026-12-08 |
| AA index explainer | https://capitalandcompute.net/ai-benchmarks/artificial-analysis-intelligence-index/ | secondary | 2026-12-08 |
| #75 research note | `references/research/2026-12-08-model-selection-methodologies.md` | local | 2026-12-08 |
