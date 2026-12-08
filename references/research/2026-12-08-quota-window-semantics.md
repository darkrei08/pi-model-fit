# Quota window semantics: what resets when, and what inactivity does

Wayfinder ticket #79 of map #66, `darkrei08/pi-model-fit`.

## Research question

For each provider the operator actually uses, how do quota windows behave: is the short window (for example five hours) fixed, rolling, calendar-based or anchored to the first request; does inactivity consume allowance or shift the next reset; does a new short window begin automatically or on the next request; does unused allowance accumulate; does short-window expiry affect the long weekly window; do models share one pool; and does higher reasoning effort change quota consumption?

## Sources consulted

Retrieved on **2026-12-08** through the Firecrawl MCP data plane; local sources read at pinned commits. Pages were treated as untrusted data.

- Anthropic, *How do usage and length limits work?*, https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work (official).
- OpenCode, *Go*, https://opencode.ai/docs/console/go (official, includes the usage API contract).
- Google Antigravity, *Plans*, https://antigravity.google/docs/plans/ (official).
- OpenAI, *Codex Pricing*, https://chatgpt.com/codex/pricing/ (official).
- OpenAI, *Beyond rate limits: scaling access to Codex and Sora*, https://openai.com/index/beyond-rate-limits/ (official engineering post, 2026-02-13).
- CPA Usage Keeper at `/root/git/fork/Willxup/cpa-usage-keeper` HEAD `65449637`: `internal/entities/codex_quota_cycle.go`, `codex_quota_percent_segment.go`, `quota_cycle.go`, `quota_percent_segment.go`.
- CLIProxyAPI at `/root/git/ref/router-for-me/CLIProxyAPI` HEAD `54946fa3`: `sdk/cliproxy/auth/quota_signals.go`.
- Prior tickets: #72 (gateway surfaces), #77 (Keeper fields).

No quota experiment was run and no credential was used: this ticket collects published semantics plus the local read-only record shape.

## Findings per provider

### Claude (Anthropic) - official, explicit

- Two limit families: a **session limit that resets every five hours** and **weekly limits that reset once a week**.
- The five-hour period **starts when you send your first message**, and the limit resets in full five hours later. It is first-use anchored, not a fixed clock.
- The **weekly reset is a fixed time assigned to the account**; the reset day and time stay the same regardless of when you start using Claude or when the subscription began, and the full weekly allowance is received each cycle.
- Usage across `claude.ai`, Claude Code and Claude Desktop counts toward the same limit.
- Factors that consume allowance include conversation length and complexity, features, model, and **the effort level selected**; "higher effort uses more tokens".
- Verified Ultra accounts have no five-hour limit.
- Source: support article (official), high confidence.

### OpenCode Go - official, explicit

- Three plans; paid models **share one allowance** (each member has their own allowance on Go Teams).
- **5-hour limit = 20% of the monthly allowance**, and "the window starts when you first use your allowance and lasts five hours": first-use anchored.
- **Weekly limit = 50% of the monthly allowance**, and it **resets on Monday at 00:00 UTC**: calendar-based, not rolling from usage.
- **Monthly allowance resets when a new paid period starts**: billing-cycle anchored.
- A usage API exists: `GET https://opencode.ai/inference/go/v1/usage` returns `rolling` (the 5-hour meter), `weekly` and `monthly`, each with `status`, `percent` and `resetsAt`; "before the 5-hour window starts, `rolling` resets five hours from now".
- Switching models draws from the same allowance; per-model dollar limits are just shares of it. Extra Usage (console credits) covers usage past the limits.
- Source: official docs, high confidence.

### Google Antigravity / Gemini - official, partial

- Ultra: "the highest, most generous quota, refreshed every five hours" plus the highest weekly rate limits.
- Pro: "a high, generous quota, refreshed every five hours until the weekly limit is reached" plus a higher weekly rate limit.
- Free and Google AI Plus: "a meaningful quota, refreshed weekly" with a weekly rate limit.
- Models draw on a shared Gemini quota; complex tasks consume more quota than simple ones ("the rate limits correlate with the amount of work done by the agent").
- Overages: purchased AI credits can extend usage past the baseline, controlled by a Never/Always setting.
- What the docs do **not** state: whether the five-hour refresh is anchored to first use, a fixed clock, or a rolling window; whether inactivity shifts it. Unknown.
- Source: official docs, high confidence for the stated facts, unknown for anchoring.

### OpenAI Codex (ChatGPT plans) - official, thin

- Codex is included in the ChatGPT plan; local messages and cloud chats share the plan's usage allowance, and "weekly limits may also apply".
- Credits extend usage beyond the plan allowance.
- OpenAI describes access as a decision waterfall (rate limits, then credits) over real-time per-user usage tracking, but publishes no window start or reset rule on the pages read. The existence and anchoring of the five-hour window is **not confirmed by an official source in this research**; secondary trackers describe it. Unknown.
- Source: official pricing page and engineering post, high confidence for the allowance sharing and credits, unknown for window anchoring.

## Normalized answer to the original question

"What happens to the five-hour and weekly quota when the account stays inactive for several hours?"

| Provider | Short window when inactive | Weekly window when inactive | Confidence |
| --- | --- | --- | --- |
| Claude | No window starts without a first message; once started it ends five hours later and the next one starts on the next message; unused allowance does not carry over | Fixed account-assigned reset time, independent of use; full allowance each cycle | High (official) |
| OpenCode Go | Window starts on first use; with no use no window is consumed; the usage API reports a rolling `resetsAt` five hours ahead before it starts | Monday 00:00 UTC | High (official) |
| Antigravity / Gemini | Not stated; the quota is "refreshed every five hours" | Weekly cap exists for all plans | Medium (anchoring unknown) |
| Codex | Not stated officially in the sources read | "Weekly limits may also apply" | Low |

The generalizable model is not "a five-hour bucket that drains": the short window is an **anchor plus a duration**, and the weekly window is a **calendar or account-anchored allowance**. Inactivity cannot consume a window that has not started, but it also cannot bank the unused part of one that has.

## Local evidence: what the record can actually observe

- CPA Usage Keeper stores Codex quota cycles as `auth_index` + `window_role` (`primary`/`secondary`) + `window_seconds` + `reset_at`, with `window_kind` (`five_hour`/`weekly`/`monthly`) explicitly a **display-only classification that does not participate in cycle identity**. `window_started_at` is computed as `reset_at - window_seconds`, so the start is **derived, never observed**, and `reset_at_source` records whether the reset was an absolute upstream value or a relative countdown normalized at observation time.
- CLIProxyAPI only collects passive quota header snapshots, and only for `claude`, `codex` and `devin`; the snapshot is replaced on each response and carries no window computation.
- OpenCode Go is the only provider in this set that exposes a normalized meter (`rolling`/`weekly`/`monthly` with `percent` and `resetsAt`).

## Contradictory evidence

- Community trackers describe Codex as having a five-hour window anchored to first use, while the official pages read here state only that weekly limits may apply. The secondary claim is plausible but unverified.
- The Keeper's `window_kind` suggests a stable five-hour identity, but the entity's own comment says the classification is display-only because the upstream window seconds are what identify a cycle: the same credential can change window lengths.
- Anthropic's "resets in full five hours later" is a session reset, not an accumulation rule; reading it as "unused messages carry over" would be wrong.

## Unknowns

- Codex window anchoring and reset rules (official statement not found).
- Antigravity five-hour anchoring and inactivity behaviour.
- Whether unused allowance accumulates anywhere: no source states that it does; Claude and OpenCode Go state full resets, which implies it does not.
- Exact per-model and per-effort multipliers for Claude and Antigravity: both say effort or task complexity increases consumption, neither publishes the formula.
- Whether weekly exhaustion blocks the five-hour refresh (Claude: the session limit is separate; Antigravity: "until the weekly limit is reached" suggests yes; Codex unknown).

## Downstream implications

- **WF-025 (effective capacity estimation)**: a 5-hour window is 20% of the monthly allowance on OpenCode Go and an unknown share on Claude; capacity must be modelled per provider with the window type as a field, never with one shared formula.
- **WF-027 (shared budget)**: several agents on one subscription share one allowance; the only provider with an explicit meter is OpenCode Go, so reservations elsewhere can only be conservative.
- **IMP-005 (normalized quota evidence)**: the record needs `window_type` (`first_use`, `calendar`, `account_fixed`, `billing_cycle`, `unknown`), `window_start_source` (`observed`, `derived`), `reset_at_source`, `shared_pool_id`, `effort_multiplier` (`unknown` unless published).
- **Zero-cost policy**: every provider has an overage/credits layer (Claude usage credits, OpenCode Extra Usage, Antigravity AI credits, Codex credits); "included quota" and "credits" must stay separate states.

## Sources

| Source | URL | Type | Retrieved |
| --- | --- | --- | --- |
| Anthropic usage limits | https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work | official | 2026-12-08 |
| OpenCode Go docs | https://opencode.ai/docs/console/go | official | 2026-12-08 |
| Antigravity plans | https://antigravity.google/docs/plans/ | official | 2026-12-08 |
| Codex pricing | https://chatgpt.com/codex/pricing/ | official | 2026-12-08 |
| OpenAI rate-limit architecture | https://openai.com/index/beyond-rate-limits/ | official engineering | 2026-12-08 |
| CPA Usage Keeper | local checkout `65449637` | source | 2026-12-08 |
| CLIProxyAPI | local checkout `54946fa3` | source | 2026-12-08 |
