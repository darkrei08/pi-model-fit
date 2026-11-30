# Subscription-aware model fit - 2026-11-22

Run scope: full local fit stack, authenticated gateway sync, online research on official pricing, plans, model IDs, regression feedback and vekexasia's published model choices. No provider inference was called in this pass; the two control-route probes referenced below ran on 2026-11-21. The decisions in this report were applied to canonical and live configuration after the evidence pass; verification results are recorded in `odd/tasks/full-subscription-fit-20261122.md`.

## 1. Executive summary

- OpenCode Go is the only domain in this setup with a published dollar ceiling. `opencode-go/deepseek-v4.1-flash:high` stays the high-frequency default (developer, tests-expert, scout, authoring): $100/month model allowance = $50/week, 5h $20, 384K output. The whole OpenCode Go domain drew $0.71 in the last week against a $57.50 aggregate of per-model ceilings.
- Deep reasoning moves to `opencode-go/deepseek-v4-pro:high` for architect, debugger, release and sre: $15/month = $7.50/week, 384K output, same billing domain, so it does not compete for the Flash ceiling.
- Control roles (reviewer, oracle, security, verifier) stay on `cliproxyapi/gemini-3.8-flash-high`, the user-confirmed opposite-provider route. Entitlement and quota stay UNVERIFIED; two bounded probes timed out on 2026-11-21.
- Four free OpenCode Go routes are recorded as fallbacks only: `beam-free`, `hy4-flash`, `iceman-contributor-free`, `longcat-2.5-free`. Catalog-listed, but entitlement, inference and quota are UNKNOWN.
- Rollbacks: no promotion of Gemini 4 Argon over Gemini 3.8 Flash; canon prefers GPT-6.1 Sol over GPT-6.2 Sol for contested coding. No live alias uses GPT-6.2 Sol, so that rollback is guidance, not a config change.
- Opaque plans (Codex Plus, Anthropic, Google Antigravity) publish no token quota. No weekly token number is invented for them.

## 2. Evidence used

| Layer | Artifact | Key facts |
|---|---|---|
| Local fit stack | `/tmp/fit-run/quota.log`, `usage.log`, `matrix.log`, `prices.log` | 21 role rows, 4 billing domains, 30-day usage over 226 session files and 35,437 assistant messages |
| Gateway sync | `references/gateway-sync/2026-11-22/sync.json` and `catalog.json` | syncedAt 2026-11-22T16:10:40.719Z, endpoint `http://127.0.0.1:8317` HTTP 200, 37 catalog routes, models.dev matched 27 / unmatched 10 |
| Online research | `references/source-index.json`, `references/source-index.md` | official pricing and plan pages, model-ID policy, gateway API contracts, regression feedback |
| Plan evidence | `references/plan-allowances.json` | OpenCode Go dollar windows, free routes, opaque plans recorded as opaque |

Prices drift note: `scripts/prices.mjs` reports `DIFF` for `cliproxyapi/go/deepseek-v4.1-flash` (local $0.15/$0.60, models.dev $0.12/$0.48) and `UNKNOWN` for `gemini-3.8-flash-high`. Local values are the vendor DeepSeek prices re-read 2026-11-22; the models.dev delta is a catalog disagreement, not a billing fact.

## 3. Full comparison

| Modello | Provider | Piano | Quota settimanale | Indici | Prezzi | Token | Feedback | Effort consigliato |
|---|---|---|---|---|---|---|---|---|
| `deepseek-v4.1-flash` | OpenCode Go (native + `cliproxyapi/go`) | Go $10/mo; Plus $40; Teams $20/member | $50 published (50% of $100/mo model allowance); domain week $0.71 / $57.50 | Coding 56.6; TB4 19.7%; decode 182.1 t/s at high | $0.15/$0.60 off-peak; $0.30/$1.20 peak 01-04 and 06-10 UTC Mon-Fri; cache $0.003/$0.006 | 1M ctx / 384K out | Fast, reasoning-heavy; 8,203 requests and $15.01 observed in 30 days (WEAK community reports, own usage measured) | `high` |
| `deepseek-v4-pro` | OpenCode Go | Go $10/mo | $7.50 published (50% of $15/mo model allowance) | AA v5 intelligence 23 at max, 21 at high; no coding index | $0.66/$1.98 off-peak; $1.32/$3.96 peak; cache $0.022/$0.044 | 1M ctx / 384K out | Strong quality but fast allowance burn and occasional timeouts (WEAK) | `high` |
| `gemini-3.8-flash-high` | Google Antigravity via CLIProxyAPI | opaque | UNKNOWN (no published token quota) | Intelligence 41, disputed 59; decode 120.3 t/s high | $0.75/$3.75 through 2026-12-31, then $1.50/$7.50; free tier available | 1M ctx / 65.5K out route (64K vendor) | No task-matched feedback for this route; two probes timed out 2026-11-21 | id-embedded `high` (no suffix) |
| `gemini-4-argon` | Google Antigravity; OpenCode Go $30/mo | opaque; Argon $30/mo on Go | UNKNOWN (no published token quota) | Intelligence 50 high / 48 medium | $2/$10 until 2026-11-30, then $4/$20 | 1M ctx / 64K streaming, 32K non-streaming | Forum: about 1.2x Gemini 3.8 Flash, underwhelming coding (WEAK) | none; keep 3.8 Flash |
| `gpt-6.2-sol` | OpenAI Codex via CLIProxyAPI | Plus, opaque | UNKNOWN | llmbenchmark overall vibe 83.2 (2026-11-19); Coding Agent Index 3 below 6.1 per secondary review | $2/$10 | 500K route / 128K out (vendor 1.05M) | Task regression vs 6.1, issue 62195 2026-11-18; SWE-Atlas-QnA -14 (secondary) | none; prefer 6.1 |
| `gpt-6.1-sol` | OpenAI Codex via CLIProxyAPI | Plus, opaque | UNKNOWN | Intelligence 55; TTFT 315 s at max | $2/$10 | 500K route / 128K out | HN and X coding feedback 2026-11-20 (WEAK) | `high`, batch only |
| `beam-free` | OpenCode Go | $0 route | UNVERIFIED (no published monthly figure) | UNKNOWN | $0 | 1M ctx / 131K out; effort low..max | none read | fallback only |
| `hy4-flash` | OpenCode Go | $0 route | UNVERIFIED (no published monthly figure) | UNKNOWN | $0 | 1M ctx / 65K out; effort none/high | none read | fallback only |
| `iceman-contributor-free` | OpenCode Go | $0 route | UNVERIFIED (no published monthly figure) | UNKNOWN | $0 | 262K ctx / 131K out | none read | fallback only |
| `longcat-2.5-free` | OpenCode Go | $0 route | UNVERIFIED (no published monthly figure) | UNKNOWN | $0 | 1M ctx / 262K out | none read | fallback only |
| `claude-opus-5-5` | Anthropic | Max (opaque); native OAuth expired 2026-10-31 | UNKNOWN | AA intelligence 59 max / 52 high | $8/$40 Pi catalog | 1M ctx / 128K out | Contested degradation reports around 2026-11-16 (WEAK) | none |

Indices are the captured 2026-11-19 to 2026-11-21 values in `references/model-observations.json`; no new index number was invented in this pass. Comparative claims from press or forum posts stay out of the index columns.

## 4. Quota math and observed draw

| Domain | Plan | Published allowance | Observed (30 days) | Status |
|---|---|---|---|---|
| opencode-go | Go-eligible, detected plan UNKNOWN | $100/mo Flash, $15/mo V4 Pro; windows 5h 20%, week 50%, month 100% | 5h $0.00/$23.00+?, week $0.71/$57.50+?, month $15.03/$115.00+? | dollar-metered, published |
| openai-codex | plus | none published | week 550.28M tok, month 3,197.03M tok | opaque |
| anthropic | UNKNOWN | none published | 0K tok in every window | opaque |
| google-antigravity | UNKNOWN | none published | week 0K, month 652.86M tok | opaque |

Reading the dollar cells: the denominator sums the per-model monthly ceilings actually used on the domain (`$100 + $15`), so `$57.50` is a week of that aggregate and `+?` marks the free route that publishes no monthly figure. It is not the plan price ($10/month) and not a plan-level quota. Observed cost is not remaining allowance.

Role-level route and allowance from the final `quota.mjs` readback: developer, tests-expert and scout on `opencode-go/deepseek-v4.1-flash:high` with floor ok at 384K; architect, debugger, release and sre on `opencode-go/deepseek-v4-pro:high` with floor ok at 384K; reviewer, oracle, security and verifier on `cliproxyapi/gemini-3.8-flash-high` with floor ok at 65.5K. Remaining low-complexity roles stay on `cliproxyapi/go/deepseek-v4.1-flash` at the effort shown in the final matrix.

## 5. Choices

| Roles | Route:effort | Reason |
|---|---|---|
| developer, tests-expert, scout, high-frequency authoring | `opencode-go/deepseek-v4.1-flash:high` | 384K output clears the 32K floor; $50/week published ceiling; largest observed headroom |
| architect, debugger, release, sre | `opencode-go/deepseek-v4-pro:high` | Deep reasoning at $7.50/week on the same billing domain; AA v5 23 max / 21 high |
| reviewer, oracle, security, verifier | `cliproxyapi/gemini-3.8-flash-high` | Control roles must sit on the opposite provider domain; user-confirmed route; 65.5K output |
| companion, summarizer, technical-writer | `cliproxyapi/go/deepseek-v4.1-flash:low` | Cheap summary work on the same paid route |
| HA fallback only | `beam-free`, `hy4-flash`, `iceman-contributor-free`, `longcat-2.5-free` | $0 and catalog-listed, but no published ceiling and no verified inference; never an automatic primary |

## 6. Rollbacks and rejections

| Decision | Evidence | Why it is not a measured downgrade |
|---|---|---|
| Keep Gemini 3.8 Flash for control roles; do not promote Gemini 4 Argon | Argon AA 50 high / 48 medium vs 3.8 Flash 41 (disputed up to 59); Argon forum feedback about 1.2x 3.8 Flash with weak coding (WEAK); Argon price doubles on 2026-12-01 | The 3.8 Flash index cell is disputed and the negative feedback is weak, so the choice is no-regression plus no cost increase, not a proven Argon deficit |
| Prefer GPT-6.1 Sol over GPT-6.2 Sol for contested coding | openai/codex issue 62195 (2026-11-18, labels `bug` and `model-behavior`); secondary review reports Coding Agent Index 3 below 6.1 and SWE-Atlas-QnA -14 | Task-matched issue plus independent coding drop; the index deltas are secondary and were not written into canon scores. No live alias uses 6.2 |
| No change for Claude Opus 5.5 | Reddit degradation thread around 2026-11-16, contested, no vendor acknowledgement | WEAK; excluded from decisions |

## 7. Vekexasia comparison

| Question | Finding |
|---|---|
| Published model list | None. `roles.html` and `subagents.html` document role files, settings-resolved aliases and effort written as suffix `provider/model:high`; both pages are model-agnostic |
| Model endorsed by vekexasia | Cannot be cited. `https://github.com/vekexasia/dotfiles` returns HTTP 404, and a 404 is not evidence that no list exists |
| Fit against local quotas | Not computable as a model match. The comparable part is the contract: role + `provider/model:effort` + alias resolution, which is exactly what this repository does, so a vekexasia role maps onto the same weekly ceilings when it names the same vendor model |
| Conclusion | No vekexasia-endorsed model enters this fit. Any claim otherwise would be invented |

## 8. Sources

| URL | Date | What it establishes |
|---|---|---|
| https://api-docs.deepseek.com/quick_start/pricing | 2026-11-22 | Flash and Pro prices, cache prices, peak windows 01-04 and 06-10 UTC Mon-Fri |
| https://opencode.ai/docs/console/go/ | 2026-11-22 | Go $10, Plus $40, Teams $20/member; 5h 20%, week 50%, month 100%; per-model allowances |
| https://opencode.ai/inference/go/v1/models | 2026-11-22 | Current Go catalog and the four $0 routes |
| https://ai.google.dev/gemini-api/docs/models | 2026-11-22 | Gemini 4 Argon limits and effort; Gemini 3.8 Flash pricing window and free tier |
| https://aistudio.google.com/docs/pricing | 2026-11-22 | Argon $2/$10 until 2026-11-30 then $4/$20 |
| https://developers.openai.com/api/docs/models | 2026-11-22 | GPT-6.2 Sol 1.05M/128K, $2/$10, effort range |
| https://platform.claude.com/docs/en/about-claude/models/model-ids-and-versions | 2026-11-22 | Pinned IDs are snapshots; infrastructure changes can alter behaviour |
| https://github.com/router-for-me/CLIProxyAPIHome/blob/main/docs/user/api.md | 2026-11-22 | `/models/accessible` proves caller-scoped routing permission only |
| https://github.com/router-for-me/CLIProxyAPI/blob/main/docs/management-api-v8.md | 2026-11-22 | `/billing` is gateway spend, not upstream subscription quota |
| https://github.com/openai/codex/issues/62195 | 2026-11-18 | GPT-6.2 Sol task regression against 6.1 |
| https://www.eesel.ai/blog/gpt-6-2-sol-review | 2026-11-18 | Coding Agent Index 3 below 6.1, SWE-Atlas-QnA -14, cost and time improved |
| https://thenewstack.io/astra-hides-coding-failures/ | 2026-11-17 | GPT-6.2 Astra about 2x as likely to hide coding failures |
| https://discuss.ai.google.dev/t/how-bad-is-gemini-4-argon/190009 | 2026-10-16 to 2026-11-05 | Argon about 1.2x 3.8 Flash, weak coding (WEAK) |
| https://www.reddit.com/r/ClaudeCode/comments/1xxi29c/wtf_happened_to_opus_55/ | about 2026-11-16 | Contested Opus 5.5 degradation (WEAK) |
| https://news.ycombinator.com/item?id=49897054 | 2026-11-20 | GPT-6.1/6.2 coding feedback (WEAK) |
| https://x.com/JamesMalsawm/status/2123755745367695693 | 2026-11-20 | GPT-6.1/6.2 coding feedback (WEAK) |
| https://vekexasia.github.io/pi-extensible-workflows/roles.html | 2026-11-22 | Model-agnostic roles and `provider/model:high` effort suffix |
| https://vekexasia.github.io/pi-extensible-workflows/subagents.html | 2026-11-22 | Same contract for subagents; aliases from settings |
| https://github.com/vekexasia/dotfiles | 2026-11-22 | HTTP 404, no public model list |

## 9. UNVERIFIED and NOT RUN

UNVERIFIED
- Weekly or token quota for Codex Plus, Anthropic Max and Google Antigravity: not published, not derivable from `/billing`.
- Remaining live allowance on every account, including OpenCode Go.
- Entitlement and inference of `cliproxyapi/gemini-3.8-flash-high`: user-confirmed route, two bounded probes timed out 2026-11-21, not retried.
- Entitlement, inference and quota of `beam-free`, `hy4-flash`, `iceman-contributor-free`, `longcat-2.5-free`.
- Whether Argon and GPT-6.2 feedback survives a task-matched measurement.
- models.dev vs vendor price delta for DeepSeek Flash ($0.12/$0.48 vs $0.15/$0.60); local vendor page wins, delta unexplained.
- `grok-4.7` max output and the Qwen named effort levels, unchanged from the 2026-11-22 research pass.

NOT RUN
- Provider inference: 0 calls in this pass.
- Control-route probe retry: 0.
- Configuration application of the role choices: NOT RUN in this evidence pass; applied separately afterward. The pre-application `/tmp/fit-run/quota.log` still shows the live matrix on `cliproxyapi/go/*` for authoring and operations roles.
- vekexasia model match: not computable, no published list.

## 10. Evidence commands

| Command | Outcome |
|---|---|
| `node scripts/doctor.mjs --json` | local stack inventory recorded in `/tmp/fit-run/doctor.log` |
| `node scripts/preflight.mjs --json --refresh` | `/tmp/fit-run/preflight.log` |
| `node scripts/quota.mjs --table` | `/tmp/fit-run/quota.log`, 21 role rows |
| `node scripts/usage.mjs --table` | `/tmp/fit-run/usage.log`, 30-day draw per route and domain |
| `node scripts/matrix.mjs --table` | `/tmp/fit-run/matrix.log`, TB4 19.7% and 384K floor checks |
| `node scripts/cliproxyapi-sync.mjs` | `references/gateway-sync/2026-11-22/`, 37 routes, 27 price matches |
| `node --test scripts/*.test.mjs` | 103 tests pass after the evidence edits |
