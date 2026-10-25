# Token-efficient model-fit update (2026-10-25)

## Scope

Reusable prompt guidance and a read-only role/effort comparison refresh. No aliases, role files, credentials, HA state, or provider configuration changed.

## Reusable guidance

- Be concise and omit unrelated output.
- Batch changes and test once at the end unless an intermediate check prevents compounding errors.
- Plan complex work in phases before implementation.
- Use the smallest sufficient model and effort; escalate only for a named risk, concrete failure, or unresolved evidence.
- Treat mockups as an optional first pass for visual-fidelity questions, not as a replacement for requirements or runtime checks.

The supplied claims that Sol/Luna cover 95% of prompts, that Astra Extra High consumes a specific allowance, that a route reaches a particular tokens-per-second rate, or that Extra High/Max should wait for two failures remain anecdotal. They guide research only.

## Current configured role routes

| Roles | Route | Effort | Pi-listed | Context/output |
|---|---|---:|---|---|
| architect, oracle, reviewer, security | `cliproxyapi/claude-opus-4-6-thinking` | `off` | PASS | 200K / 64K |
| developer, qa, release, sre | `cliproxyapi/claude-sonnet-4-6` | `off` | PASS | 200K / 64K |
| researcher | `cliproxyapi/gpt-5.6-luna` | `xhigh` | PASS | 272K / 128K |
| tests-expert | `cliproxyapi/gpt-5.6-luna` | `high` | PASS | 272K / 128K |
| scout | `cliproxyapi/gemini-3.8-flash-high` | `medium` | PASS | 1.0M / 65.5K |
| summarizer | `cliproxyapi/gemini-3.5-flash-lite` | `low` | PASS | 1.0M / 65.5K |

Inventory: 70 Pi-listed models. Providers listed as logged in: `anthropic`, `openai-codex`, `opencode-go`, `google-antigravity`.

## Catalog and research comparison

The local Pi catalog lists these OpenAI candidates:

- `gpt-5.6-luna`: 272K context, 128K output, `minimal|xhigh|max`, catalog metadata $0.20/$1.20 per million.
- `gpt-6.1-sol`: 500K context, 128K output, `minimal|low|medium|high|xhigh|max`, catalog metadata $2/$10 per million.
- `gpt-6-luna`: 272K context, 128K output, `off|minimal|low|medium|high|xhigh|max`, catalog metadata $0.10/$0.50 per million.
- `gpt-6-astra`: 272K context, 128K output, `minimal|low|medium|high|xhigh|max`, catalog metadata $10/$50 per million.

These are catalog values, not proof of entitlement, quota, or gateway billing. The exact user-mentioned `gpt-6.0-luna` spelling was not used; the catalog exposes `gpt-6-luna`.

Official references checked:

- [GPT-5.6 Luna](https://developers.openai.com/api/docs/models/gpt-5.6-luna): model limits and pricing metadata.
- [GPT-6.1 Sol](https://developers.openai.com/api/docs/models/gpt-6.1-sol): model limits and pricing metadata.
- [Reasoning effort](https://developers.openai.com/api/docs/guides/reasoning): effort is model-dependent and higher effort generally increases latency/token use.
- [Token counting](https://developers.openai.com/api/docs/guides/token-counting): reasoning and tool-generated tokens count toward output usage.
- [Codex plan usage](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan): allowance depends on model, task, context, effort, speed, and tools.

Community usage anecdotes were not used as quality, quota, speed, or default evidence.

## Static verification

Commands were run once after the batch:

- `node --test scripts/*.test.mjs`: PASS, 1/1.
- `node --check scripts/benchmark.mjs`: PASS.
- `node --check scripts/report.mjs`: PASS.
- `node scripts/benchmark.mjs --json`: correctness PASS; context safety UNKNOWN because the unlisted native Claude alias lacks metadata; inference/latency NOT RUN; quota UNKNOWN.
- `node scripts/report.mjs --json --out /tmp/pi-model-fit-final-report.json`: PASS.
- `git diff --check`: PASS.

The benchmark now preserves role effort in exact routes, and the report's configured-role table displays effort explicitly. No inference probe was authorized.
