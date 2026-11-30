# Role rubric

Pick the cheapest and fastest model that clears the bar for the role, while satisfying minimum context window and output token constraints. Raise effort only after a lower one fails the role's task in evidence, not by default.

| Role / alias | Capability Needs | Context ($C$) & Output Budget | Speed & Latency Tier | Bias & Recommended Effort | Source |
| --- | --- | --- | --- | --- | --- |
| **scout**, **cheap-model** | Fast tool use, directory mapping, file searches | See `references/threshold-policy.json` role `scout` | Flash / High throughput | Cost and speed, medium or low effort | `references/context-budget.md` (2026-10-21); `https://vekexasia.github.io/pi-extensible-workflows/developers.html` (read 2026-10-21) |
| **developer**, **developer-model** | Reliable tool use, surgical edits, code generation, error recovery | See `references/threshold-policy.json` role `developer` | Balanced / Standard | Quality per dollar, medium effort | `references/context-budget.md` (2026-10-21); `https://docs.anthropic.com/en/docs/claude-code/sub-agents` (read 2026-10-26) |
| **tests-expert** | Edge-case analysis, test generation, test runners | See `references/threshold-policy.json` role `tests-expert` | Deep reasoning | Precision and edge cases, high effort | `references/context-budget.md` (2026-10-21); `https://docs.github.com/en/copilot/how-tos/copilot-in-your-ide/use-copilot-agents/use-custom-agents` (read 2026-10-26) |
| **reviewer**, **oracle**, **GGA** | Real defect finding, low false positives, independent from writer | See `references/threshold-policy.json` roles `reviewer` and `oracle` | Deep reasoning | Highest quality, high effort, independent model family | `references/context-budget.md` (2026-10-21); `reports/2026-10-21.md` (2026-10-21); `https://vekexasia.github.io/pi-extensible-workflows/developers.html` (read 2026-10-21) |
| **researcher** | Long-context ingestion, citation discipline, web scraping | See `references/threshold-policy.json` role `researcher` | Balanced / High context | Quality, high or xhigh only when sources conflict | `references/context-budget.md` (2026-10-21); `https://docs.cloud.google.com/architecture/multiagent-ai-system` (read 2026-10-26) |
| **architect**, **security**, **sre**, **release** | High-level judgment, threat modeling, operational resilience | See `references/threshold-policy.json` role entries | Deep reasoning | Reviewer tier (high quality, high effort) | `references/context-budget.md` (2026-10-21); `https://learn.microsoft.com/en-us/agents/center-of-excellence/roles-responsibilities` (read 2026-10-26) |
| **summarizer** | Text compression, deduplication, no tools needed | See `references/threshold-policy.json` role `summarizer` | Flash / Maximum speed | Cheapest viable, low/medium effort | `references/context-budget.md` (2026-10-21); `https://vekexasia.github.io/pi-extensible-workflows/developers.html` (read 2026-10-21) |

## Context Budget Constraints (vekexasia Best Practices)

- Apply output floors from `references/threshold-policy.json` to every role listed in `floorRoles`.
- Apply context floors from `references/threshold-policy.json` to every configured role; research roles use their explicit role entry.
- Compaction trigger reserve must satisfy $\text{reserveTokens} \ge \max(\text{maxTokens}, \text{defaults.reserveFloor})$.
- For long tool-heavy sessions, target the trigger percentages from `references/threshold-policy.json`: $\text{reserveTokens} = C - \lfloor p \times C \rfloor$.
- A below-threshold route produces an `ADVISORY`, never a threshold `FAIL`; entitlement, inference and quota gates remain separate.

## Evidence Checklist

- Provider announcement (date, claimed gains, price, context, maxTokens).
- Independent benchmarks for agentic coding and long-context tasks (Artificial Analysis, LMArena, SWE-bench style leaderboards), same date range.
- Plan access and limits on the vendor's pricing/help page.
- Cross-check price and context against `node scripts/catalog.mjs` and `pi --list-models`.
- Verify CLIProxyAPI model exposure via `pi --list-models cliproxyapi`.
- For free OpenCode Go claims, verify the authenticated gateway catalog with `node scripts/opencode-go-fit.mjs`; catalog suitability is not successful inference and does not change consumer defaults.

## Output Rules

Every row cites a source URL and read date. Unverified claims are labelled UNVERIFIED and never drive a change.
