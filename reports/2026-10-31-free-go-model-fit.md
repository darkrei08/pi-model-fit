# Free OpenCode Go models: fit verdict for Beam and Iceman (2026-10-31)

## Decision boundary

This report records evidence and a role verdict. It changes no configuration: no alias, no role `model:` value, no `ha.json` chain, no failover matrix, no provider credential.

Outcome: both free routes are `manual-only` at best (`beam-free`) or `never` (`iceman-contributor-free`). Neither enters a chain, an alias, or a default.

## Local evidence

All commands below were run on 2026-10-31 against the local runtime.

### 1. The binding gate is the gateway, not the catalog

`pi --list-models` reports:

| Route | Context | Max output |
|---|---:|---:|
| `cliproxyapi/beam-free` | 500K | 16.4K |
| `cliproxyapi/iceman-contributor-free` | 500K | 16.4K |
| `opencode-go/beam-free` | 1.0M | 131.1K |
| `opencode-go/iceman-contributor-free` | 262.1K | 131.1K |

`references/context-budget.md` section 3 (Gateway Authority) makes the gateway-registered limit authoritative for `cliproxyapi/*` routes. Every alias in `pi-ext-roles/settings.json` resolves to a `cliproxyapi/*` route (29 aliases checked, 0 direct `opencode-go/*` alias), so the reachable output ceiling for any role today is 16.4K.

16.4K is below the output floor that `references/rubric.md` sets at 32K for `developer`, `tests-expert`, `reviewer`, `oracle`, `architect`, `security`, `sre`, `release`, `researcher`, `market-researcher`, `marketing-strategist`, `debugger`, `qa`, `verifier`. The "131K output" figure exists only on the direct `opencode-go/` route, which no alias uses.

### 2. Iceman is broken on every role that uses tools except one

`pi-ext-roles/roles/*.md` declares tools per role. Reading all 16 files:

- 15 roles declare at least one tool (`read`, `grep`, `bash`, `edit`, `write`, `web_search`, `tool_search`, ...).
- Only `summarizer.md` declares `tools: ["!*"]`.

The reported deterministic 422 on `function_call_output` (GitHub issue #60076, closed as "not planned") hits every tool result, so it removes 15 of 16 roles. The only survivor is the role that receives the most sensitive material and produces the text every downstream agent trusts.

### 3. Promotion policy already exists in code, with a hole

`scripts/opencode-go-fit.mjs` states "OpenCode Zen free entries are time-limited promotions, never a stable default", but `openCodePromotion` only recognizes `opencode-zen`. `scripts/opencode-go-fit.test.mjs` pins `null` for `opencode-go/beam-free`, so `stableDefault` becomes `true` for a free Go route, contradicting the documented "limited time" nature of the promotion. This is code/documentation drift. It is recorded here only; `scripts/` is not changed by this report.

### 4. No free model is currently in a chain

`grep -icE 'beam-free|iceman|cat-jam'` returns 0 matches for `ha.json`, `ha-failover.example.json`, and `pi-ext-roles/settings.json`. The recommendation below therefore requires no configuration change.

### 5. Cost of putting a free model in failover

Measured on `ha.json`: `retryTimeoutMs 300000`, `maxRetriesPerTurn 2`, `defaultCooldownMs 3600000`, `capacityErrorAction next_provider`. A busy model in a chain can burn roughly 10 minutes before the next provider is reached, and it shares the `opencode-go` failure domain with `deepseek-v4.1-flash`, which is already present in every chain and is strictly better.

## Decision table

| Model | Role | Verdict | Reason |
|---|---|---|---|
| `beam-free` | scout | manual-only | 500K/16.4K clears the 200K/16K floor; real value (up to 1M direct) on re-checkable reads at zero cost |
| `beam-free` | summarizer | manual-only | tool-free, so immune to the 422, but summaries are trusted downstream and `gemini-3.5-flash-lite:low` is already cheap |
| `beam-free` | researcher | never | 16.4K output < 32K and citation discipline not demonstrated |
| `beam-free` | developer, tests-expert, debugger, qa, verifier | never | 16.4K < 32K; a time-limited free model is never a primary; wrong code lands in the repo |
| `beam-free` | reviewer, security | never | independent bug-finding 2.08/10: no blocking verdict on that basis |
| `beam-free` | oracle | never | the rule asks for evidence of strength in the role and the only independent number contradicts it |
| `beam-free` | architect | never | 16.4K < 32K and a wrong plan propagates to every downstream role |
| `beam-free` | sre, release | never | 16.4K < 32K; rollout and versioning are not improvised |
| `beam-free` | market-researcher, marketing-strategist | never | 16.4K < 32K; low stakes do not buy back a missed floor |
| `iceman-contributor-free` | summarizer | never | the only tool-free role, but the contributor tier logs prompts and completions for training and the summary contains repo code, paths and decisions |
| `iceman-contributor-free` | all other 15 roles | never | deterministic 422 on every tool result, stream without `finish_reason`, ignores the working directory |

GGA reviewer: `never` for both, because GGA must mirror the model of the `reviewer` role.

## Operating rule

1. Neither free model enters `ha.json`, an alias, or a failover chain. They stay explicit manual choices (`pi --model opencode-go/beam-free:...`), and only Beam, and only on `scout` and `summarizer`.
2. Beam never touches review, security, oracle or architect, and never writes code. If it is used, it reads and maps, nothing more, and sessions run in a worktree because of the reported destructive-shell behaviour.
3. Iceman never receives repository code, credentials, or customer data. Since every role except the summarizer uses tools, and the summarizer is exactly the consumer of that material, the answer is: never.

## Open questions left to the caller

- Whether the `manual-only` designation of Beam on `scout` is worth keeping: the fleet does not need it, and the gain is $0 margin on large reads, not quality.
- Whether to accept the 16.4K (gateway) versus 131K (direct) delta: opening a direct `opencode-go/beam-free` route for `scout` only is a configuration change that requires explicit authorization, and would stay manual-only.
- Whether to file the `openCodePromotion` gap (it covers `opencode-zen` only) as an issue: not touched here.

## Sources

| Source | Type | Date read / dated |
|---|---|---|
| `pi --list-models` on the local runtime | local, Pi-listed routes and limits | 2026-10-31 |
| `pi-ext-roles/roles/*.md` (16 role files) | local, tool declarations | 2026-10-31 |
| `scripts/opencode-go-fit.mjs`, `scripts/opencode-go-fit.test.mjs` | local, promotion policy and pinned expectations | 2026-10-31 |
| `ha.json`, `ha-failover.example.json`, `pi-ext-roles/settings.json` | local, chain membership and retry policy, read only | 2026-10-31 |
| `references/context-budget.md` section 3, Gateway Authority | repository rule | 2026-10-31 |
| `references/rubric.md`, role floors and output budget constraints | repository rule | 2026-10-31 |
| GitHub issue #60076, 422 on `function_call_output`, closed "not planned" | upstream report, supplied | supplied 2026-10-31 |
| OpenCode Zen/Go free-promotion terms | vendor tracking, supplied | supplied 2026-10-31 |

## Unverified

- Real inference on both free routes: no authorized probe was run, so latency, tool-call reliability and the 422 reproduction are `NOT RUN` / `UNVERIFIED` locally.
- Current state of GitHub issue #60076 and the Reddit thread behind the 2.08/10 bug-finding score: taken from supplied facts, not re-checked.
- Go plan quota and entitlement: `UNVERIFIED`.

Risk: if the Go plan lapses, or Beam leaves the free tier, the manual designation lapses on its own, while inserting either model into a chain would break retries.
