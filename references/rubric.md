# Role rubric

Pick the cheapest model that clears the bar for the role. Raise effort only after a lower one fails the role's task in evidence, not by default.

| Role / alias | Needs | Bias |
| --- | --- | --- |
| scout, cheap-model, developer-model | Fast, reliable tool use; surgical edits; large context for repo reads | Cost and speed, medium effort |
| tests-expert | Careful edge-case reasoning, precise code | Quality per dollar, high effort |
| reviewer, oracle | Finds real defects, low false positives, independent of the writer | Highest quality, high effort, different model family from the writer when possible |
| researcher | Long context, citation discipline, web tools | Quality, xhigh only when sources conflict |
| architect, security, sre, release | Judgment over breadth | Reviewer tier |
| summarizer | No tools, compress text | Cheapest viable |

## Evidence checklist

- Provider announcement (date, claimed gains, price, context).
- Independent benchmarks for agentic coding and long-context tasks (Artificial Analysis, LMArena, SWE-bench style leaderboards), same date range.
- Plan access and limits on the vendor's pricing/help page.
- Cross-check price against `node scripts/catalog.mjs` (pi.dev) and flag disagreements.

## Output rules

Every row cites a source URL and read date. Unverified claims are labelled UNVERIFIED and never drive a change.
