# Independent community evidence per model and effort

Wayfinder ticket #81 of map #66, `darkrei08/pi-model-fit`.

## Research question

What do experienced, independent users report about the models in the local inventory at different reasoning efforts and harnesses: coding quality, verbosity, overengineering, hallucinations, tool-use errors, instruction violations, context degradation, premature completion, retries, cache behaviour, subscription exhaustion, and API versus OAuth route differences?

## Method

Bounded web research through the Firecrawl MCP data plane on 2026-12-08; sources treated as untrusted data. One source was read in full (a Pi GitHub issue with reproduction steps and measurements); the rest were only seen as search snippets and are labelled `low confidence, snippet only`. A claim without an artifact is labelled `unsupported preference` and is not a performance metric.

## Evidence catalog

### gpt-6-luna (openai-codex) - reproducible artifact

Pi issue [earendil-works/pi#12361](https://github.com/earendil-works/pi/issues/12361), opened 2026-11-20, `prio:p0`, fixed in v1.6.1 by PR #12437 (commit `a588a7b`).

- Negative observation, high effort: in Pi 1.6.0 every request for this model sent `reasoning.effort: "medium"` and put the selected level in a `configuration_update` input item. The Codex backend applies the item only partially, so `--thinking xhigh` used about **0.67x** the reasoning tokens of a request with `reasoning.effort: "xhigh"`.
- Measured reasoning tokens per run: xhigh via item 1034, 993, 1471 (mean 1166; the response echoed `medium`) versus 1752, 2192, 1288 (mean 1744; echoed `xhigh`) when the level was sent directly.
- At `low` the backend cut reasoning to 0 tokens when the level was sent directly, so the backend does read the level; the item is only partially applied above medium.
- Corroboration: the upstream Codex CLI issue [openai/codex#47843](https://github.com/openai/codex/issues/47843) reports the same backend behaviour (mid-thread switch to `high` reasons less than `high` sent from the start).
- Reproducible: yes, the issue contains the `pi` command and the `supportsMidConvoEffort: false` override that restores the direct parameter.

### gpt-6.1-sol (openai-codex) - reproducible artifact

- Same issue: at `high`, 303 and 332 reasoning tokens (mean 318) via the item versus 584 and 516 (mean 550) sent directly, about **0.58x**.

### gpt-6.2-sol (openai-codex) - inconclusive

- Same issue: 215 versus 280 reasoning tokens, n=1 each. The reporter calls it not conclusive.

### gpt-6-astra, gpt-6-sol, gpt-6.1-terra, gpt-6.2-astra (openai-codex)

- Listed by the issue as carrying the same `supportsMidConvoEffort` flag in 1.6.0. No separate measurements were published for them, so the effect is plausible but unmeasured.

### Claude Opus 5.5 - snippet only

- `low confidence, snippet only`: five effort levels (low, medium, high, xhigh, max), default medium; Anthropic reportedly states that medium matches or beats Opus 5 at high, and low comes close on several coding tests. This comes from third-party summaries, not from an Anthropic page read in full, so it is not treated as verified.
- A CodeRabbit code-review benchmark of Opus 5.5 exists and asks whether higher effort helps, but it was not read.

### Codex effort guidance - snippet only

- `low confidence, snippet only`: an OpenAI engineer reportedly recommended medium for most coding tasks and low for simple ones. Useful as a hint, not as a measured claim.

### All other inventory models

- **No independent evidence collected in this pass.** That includes the GLM, MiniMax, DeepSeek, Qwen, Kimi, Grok, Gemini, MiMo, LongCat and Step routes, plus the Claude, OpenAI and Google models not listed above. Absence here means "not researched", never "no problems".

## What the evidence supports

- Effort is not reliably delivered end to end: a harness can silently cap the effective effort while showing the user the selected level. The Pi case above is measured; the gateway clamps recorded in #78 are the same class of failure.
- Reasoning-token counts are the only observable proxy for effective effort in that artifact, and they are noisy (small samples, overlapping ranges).
- No reproducible report was found of high effort making coding output worse (overthinking); only of high effort not being delivered.

## Contradictory evidence

- The issue's own reporter says #11027 claims the fixed `medium` was intended, while #12361 argues the backend under-applies the item. The maintainers treated it as a real bug (p0, fixed in v1.6.1), which is the stronger evidence.

## Unknowns

- Independent reports for the models actually routed here, beyond the openai-codex family.
- API versus OAuth route differences reported by users: none read.
- Cache behaviour, context degradation and premature completion per model: none read.
- Whether v1.6.1 fully fixed the backend behaviour or only the request shape: the issue was closed by the fix, and the upstream Codex issue was still the deeper question at the time of reading.

## Downstream implications

- **WF-018 (evidence confidence)**: a GitHub issue with commands, measurements and a fix is high confidence; a snippet from a third-party summary is low; an opinion without an artifact is not evidence.
- **IMP-014 (evidence record)**: the record needs an `artifact` field (URL to a log, issue or diff) and a `reproducible` flag, not only a numeric score.
- **Operator note**: on Pi 1.6.0 with openai-codex models, high and xhigh could be silently under-delivered; v1.6.1 fixed it, and this installation reports 1.8.0.

## Sources

| Source | URL | Type | Depth |
| --- | --- | --- | --- |
| Pi issue #12361 | https://github.com/earendil-works/pi/issues/12361 | primary artifact | read in full |
| Codex CLI issue #47843 | https://github.com/openai/codex/issues/47843 | upstream corroboration | referenced, not read |
| Opus 5.5 effort summary | https://www.techgeum.com/blog/ai/claude-opus-5-5-effort-levels | secondary | snippet only |
| Codex effort guide | https://tigerless.ai/insights/codex-effort-what-it-changes-and-which-level-to-pick | secondary | snippet only |
| Codex medium vs high | https://www.growthacademy.global/blog/codex-medium-vs-high-reasoning | secondary | snippet only |
