# Role rubric

Pick the cheapest and fastest model that clears the bar for the role, while satisfying minimum context window and output token constraints. Raise effort only after a lower one fails the role's task in evidence, not by default.

| Role / alias | Capability Needs | Context ($C$) & Output Budget | Speed & Latency Tier | Bias & Recommended Effort | Source |
| --- | --- | --- | --- | --- | --- |
| **scout**, **cheap-model** | Fast tool use, directory mapping, file searches | $C \ge 200\text{K}$, Out $\ge 16\text{K}$ | Flash / High throughput | Cost and speed, medium or low effort | `references/context-budget.md` (2026-10-21); `https://vekexasia.github.io/pi-extensible-workflows/developers.html` (read 2026-10-21) |
| **developer**, **developer-model** | Reliable tool use, surgical edits, code generation, error recovery | $C \ge 200\text{K}$, Out $\ge 32\text{K}$ (prefer $64\text{K}$+) | Balanced / Standard | Quality per dollar, medium effort | `references/context-budget.md` (2026-10-21); `https://docs.anthropic.com/en/docs/claude-code/sub-agents` (read 2026-10-26) |
| **tests-expert** | Edge-case analysis, test generation, test runners | $C \ge 200\text{K}$, Out $\ge 32\text{K}$ | Deep reasoning | Precision and edge cases, high effort | `references/context-budget.md` (2026-10-21); `https://docs.github.com/en/copilot/how-tos/copilot-in-your-ide/use-copilot-agents/use-custom-agents` (read 2026-10-26) |
| **reviewer**, **oracle**, **GGA** | Real defect finding, low false positives, independent from writer | $C \ge 200\text{K}$, Out $\ge 32\text{K}$ | Deep reasoning | Highest quality, high effort, independent model family | `references/context-budget.md` (2026-10-21); `reports/2026-10-21.md` (2026-10-21); `https://vekexasia.github.io/pi-extensible-workflows/developers.html` (read 2026-10-21) |
| **researcher** | Long-context ingestion, citation discipline, web scraping | $C \ge 272\text{K}$ (prefer 1M), Out $\ge 32\text{K}$ | Balanced / High context | Quality, high or xhigh only when sources conflict | `references/context-budget.md` (2026-10-21); `https://docs.cloud.google.com/architecture/multiagent-ai-system` (read 2026-10-26) |
| **architect**, **security**, **sre**, **release** | High-level judgment, threat modeling, operational resilience | $C \ge 200\text{K}$, Out $\ge 32\text{K}$ | Deep reasoning | Reviewer tier (high quality, high effort) | `references/context-budget.md` (2026-10-21); `https://learn.microsoft.com/en-us/agents/center-of-excellence/roles-responsibilities` (read 2026-10-26) |
| **summarizer** | Text compression, deduplication, no tools needed | $C \ge 128\text{K}$, Out $\ge 8\text{K}$ | Flash / Maximum speed | Cheapest viable, low/medium effort | `references/context-budget.md` (2026-10-21); `https://vekexasia.github.io/pi-extensible-workflows/developers.html` (read 2026-10-21) |

## Context Budget Constraints (vekexasia Best Practices)

- Never assign a model with $\text{maxTokens} < 32\text{K}$ to `developer`, `tests-expert`, or `reviewer`.
- Never assign a model with $\text{contextWindow} < 200\text{K}$ to `researcher` or repository-wide `scout`.
- Compaction trigger reserve must satisfy $\text{reserveTokens} \ge \max(\text{maxTokens}, 16384)$.
- For long tool-heavy sessions, reserve tokens should target an 80–85% trigger threshold: $\text{reserveTokens} = C - \lfloor p \times C \rfloor$.

## Evidence Checklist

- Provider announcement (date, claimed gains, price, context, maxTokens).
- Independent benchmarks for agentic coding and long-context tasks (Artificial Analysis, LMArena, SWE-bench style leaderboards), same date range.
- Plan access and limits on the vendor's pricing/help page.
- Cross-check price and context against `node scripts/catalog.mjs` and `pi --list-models`.
- Verify CLIProxyAPI model exposure via `pi --list-models cliproxyapi`.
- For free OpenCode Go claims, verify the authenticated gateway catalog with `node scripts/opencode-go-fit.mjs`; catalog suitability is not successful inference and does not change consumer defaults.

## Output Rules

Every row cites a source URL and read date. Unverified claims are labelled UNVERIFIED and never drive a change.
