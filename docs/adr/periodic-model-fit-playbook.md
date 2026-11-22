# Periodic model and effort playbook

This is the manual weekly or monthly procedure for choosing models and effort for `pi-ext-roles` aliases and workflow extensible roles. It does not install anything, does not schedule itself and does not edit canonical files. Start it only with a human command.

## Destination and ordering

The destination is a proposal that says, for every role and alias, `provider/model:effort`, with source and access date for every value. Work in this order; do not open the next step until the current one is closed.

1. Read `references/source-index.md` and `references/source-index.json`. New sources must be registered there before use.
2. Read `references/comparison-canon.md`, the live alias map at `/root/.pi/agent/pi-ext-roles/settings.json`, and the role prompts in `/root/.pi/agent/pi-ext-roles/roles/*.md`. The workflow extensible package reads the `pi-ext-roles/settings.json` aliases, not its own settings file.
3. Read `references/rubric.md` for matching types and floors, `references/contradiction-resolutions/2026-11-21.json` for closed D1-D6 outcomes, `references/benchmarks/2026-11-21/` for local measurements, and `references/research-toolchain.md` for the research hierarchy.
4. Check the stack. Use only layers that are actually available; record a failed layer as unavailable.
5. Run `node scripts/recommend-periodic.mjs --weekly` or `--monthly`. The script reads sources and writes only proposal files.
6. Read the generated report, table and diff. Resolve open contradictions before accepting a value.
7. Apply the proposal manually with `/pi-model-fit` in interactive mode. Script output never writes `references/comparison-canon.md`, `references/model-observations.json`, `references/plan-allowances.json`, live settings, HA groups or credentials.

## Stack list and availability

| Layer | Availability | Use | Boundary |
|---|---|---|---|
| HTTP / Node fetch | available | official JSON, docs and static pages | cheapest, no JS/session |
| Firecrawl local | available | Markdown and structured extraction | anonymous, no login |
| Crawl4AI | available when service is up | crawl and extraction | respects configured service state |
| Scrape01 | available when service is up | self-hosted scraping fallback with persisted history | probe with `doctor --layer scrape01`; respect robots and site terms |
| Agent Reach | installed but gated; probed by `doctor --layer agent-reach` | fallback for pages with missing body or unsupported platform | requires `AGENT_REACH_ENABLED=1` and profile `public-read`; never assume it ran |
| Lightpanda | available | lightweight JS/CDP | narrower compatibility than Chromium |
| BrowserOS | available | logged-in or interactive pages such as Arena | clear cookie dialogs, record filter state |
| Chromium / Playwright | probed via `/health` | complex interaction or screenshots | heaviest layer; a bare-root 404 is not proof of failure |
| lwla.kiq | unavailable | none | not installed; do not invent a procedure from it |
| bladebro | adapter work exists in data-research-stack, not installable/pushed here | host-side browser fallback under evaluation | gate requires installed binary/MCP and a pushed branch; treat as unavailable until then |

Wayfinder is available as a planning method, not as a data source. Use its order: name the destination, map the frontier, create now-specifiable steps, wire dependencies in a second pass, resolve one step at a time, record a resolution pointer, then continue.

## Source weights

Weights are proposal inputs, not truth values. A lower-weight source cannot override a higher-weight source on the same claim; it can only open a hypothesis or mark a conflict.

| Class | Weight | Examples | Rule |
|---|---:|---|---|
| Official vendor model and pricing pages | 1.00 | OpenAI, Anthropic, Google, OpenCode | define vendor context, output, effort ladder and list price; must be dated |
| Official JSON catalogs | 0.90 | models.dev, LiteLLM, OpenCode Go catalog, Pi.dev provider endpoints | machine-readable metadata and deprecation; not entitlement or quota |
| Authenticated local route/probe evidence | 0.85 | `pi --list-models`, gateway sync, bounded inference probes | authoritative for Pi/CLIProxyAPI route shape and actual answer, with date |
| Benchmark operators | 0.70 | Artificial Analysis, Terminal-Bench, llmbenchmark, Arena | require index version, board date, filter state and effort where available |
| Published plan/quota docs | 0.60 | OpenCode Go plan windows, vendor plan pages | never convert dollar allowance to tokens without a vendor formula |
| User feedback and social signals, weak | 0.20 | Reddit, X, forums, anecdotal reports | label weak in tables and report; never override official or measured evidence |
| Unopened or snippet-only sources | 0.00 | search snippets, blocked bodies | excluded until actually opened |

## Matching types

Use only the rubric types from `references/rubric.md:3-13`.

| Type | Decisive measured task | Floor from rubric |
|---|---|---|
| `scout` | exact + summary | context >= 200K, output >= 16K |
| `developer` | exact + code | context >= 200K, output >= 32K |
| `tests-expert` | exact + code | context >= 200K, output >= 32K |
| `reviewer` | exact + review | context >= 200K, output >= 32K, independent model family |
| `researcher` | exact + summary | context >= 272K, output >= 32K |
| `architect-group` | exact + review | context >= 200K, output >= 32K |
| `summarizer` | exact + summary | context >= 128K, output >= 8K |

Roles absent from the rubric reuse the closest type and must be reported as reuse, not as a new type.

## Selection criteria

1. Route gate: exact `provider/model` must be Pi-listed or gateway-listed; entitlement, inference and quota remain separate states.
2. Capability and floor: match the rubric type and declare whether context/output comes from a Pi/CLIProxyAPI route or a vendor API page. A 272K or 200K route cap is not a vendor limit.
3. Measured evidence: prefer the fixed local benchmark result for the type's decisive tasks, then lower median latency, then lower cost, then lower tokens.
4. External benchmarks: use only dated, versioned rows. Do not compare a default-view score with a filtered view or an older index version.
5. Price and quota: use tiered prices and published windows. Unknown plan cost stays `UNKNOWN`; never infer a token quota from a dollar allowance.
6. Social signals: collect them as weak hypotheses. They can decide which claim to verify next, never the final route by themselves.
7. Independence: reviewer/oracle/control roles should not share a failure domain with the writer unless the human explicitly accepts it.
8. Effort: choose the lowest effort that passes the role's decisive tasks. Raise effort only when measured evidence shows a failure at a lower level.

## D1-D6 status

See `references/contradiction-resolutions/2026-11-21.json` for full source, date and action per item.

| Item | Status | Action |
|---|---|---|
| D1 | resolved | split route caps from vendor limits in canon proposals |
| D2 | resolved | write OpenAI Luna prices by tier and mark >272K multiplier |
| D3 | resolved | add `indexVersion`, keep 55/28, add gpt-6-sol 44 |
| D4 | partially resolved | rename stored key to coding, stamp board date, leave unknown column `UNKNOWN` |
| D5 | resolved | Arena reachable via BrowserOS after cookie dialog; filter present and applied |
| D6 | resolved | pin `https://opencode.ai/docs/console/go/`, treat other hosts as aliases |

## Outputs

`scripts/recommend-periodic.mjs` writes only under `reports/`:

- `reports/<date>-periodic-recommendation.md`: human report, source weights, D1-D6 status, model x effort table and mapping.
- `reports/<date>-periodic-recommendation.json`: machine-readable proposal with source and access date per value.
- `reports/<date>-periodic-recommendation.diff`: unified diffs against the canonical matrix and alias map, generated in memory.

The proposal is applied manually with the existing interactive command:

```
/pi-model-fit
```
