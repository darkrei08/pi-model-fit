---
description: "Refresh research and write today's report"
argument-hint: "[scope, e.g. cliproxyapi|opencode-go|all]"
---
Work in the pi-model-fit skill root: `/root/git/personale/pi.dev/pi-model-fit`.

Scope: ${1:-all}.

**1. Evidence scripts** (keep output bounded: counts, the table itself, `--stat`):

Read `references/source-index.json` first. It is the fixed source registry for this and every later price/model refresh. Preserve each record's provider, scope, evidence type, URL or deployment template, access method, verification status, access date, refresh cadence, and caveat. Follow the registry's fallbackOrder, each source's primary/fallback access fields, and the detailed hierarchy in step 2; use the data-search stack and Agent Reach when available. Never commit a deployment hostname or token.

```
node scripts/doctor.mjs
node scripts/preflight.mjs --json --refresh
node scripts/cliproxyapi-catalog.mjs --url "$CLIPROXYAPI_MODELS_URL" --token-env CLIPROXYAPI_TOKEN --json
node scripts/plan.mjs
node scripts/quota.mjs --table
node scripts/inventory.mjs
node scripts/catalog.mjs
node scripts/matrix.mjs --table --aliases
node scripts/prices.mjs
node scripts/benchmark.mjs --json
```

Run `scripts/report.mjs` only when its timestamped generator still matches the sections below; otherwise write the report directly. `doctor.mjs` decides which research layers are usable, so read its verdict before the next step.

**2. Research loop** (SKILL.md step 5, providers in scope only). Follow the source order in `references/research-toolchain.md`: HTTP fetch for APIs/RSS/JSON/static pages, then Firecrawl or Crawl4AI for Markdown and PDFs, then Lightpanda for lightweight JS/CDP work, then an explicitly authorized BrowserOS or Chromium/Playwright session when the page needs real interaction. Name the reason whenever a layer is skipped.

Cover every candidate: each model already used by a role or alias, plus every `NEW` row from the catalog. For each one, read the vendor model/release page, the pricing or plan page, and one independent task-matched source. Read comparison pages in their real state: set the vendor's filters, select the same effort level on every side, expand the same columns, and record the filter state and URL beside the numbers. A value from a default render is labelled `default view`. At most two targeted passes per unresolved claim, then mark it `UNVERIFIED`; never run an open-ended search loop.

**3. Update the data, not just the prose:**

- every material cell goes into the canonical parameter table in `references/comparison-canon.md`, all parameters filled or `UNKNOWN` with the reason; ambiguous vendor claims stay disputed with both values;
- update `references/source-index.json` only when a fixed source URL, endpoint template, verification state, or caveat changes; retain unavailable and deployment-specific states instead of deleting them;
- `references/model-observations.json` gains a row only where a real measurement was read, with its source and access date;
- `references/plan-allowances.json` gains prices, allowances or retention only from the vendor's own page;
- rerun `node scripts/matrix.mjs --table --aliases` after those edits and confirm the rows changed as expected.

**4. Write `reports/<today>.md`** with, in this order: source access status and provider availability (`ok` / `UNKNOWN` / `NOT RUN`); the toolchain verdict; the role and alias matrix; the plan and allowance section; a `Comparison` table for the routes in scope using the canonical parameters; the recommended deltas against the live `pi-ext-roles/settings.json`; what did not change and why; and an `Open items` list naming every `UNKNOWN` and every unresolved claim.

**Rules:** never state a token quota an opaque plan does not publish; never convert a dollar allowance into tokens without the vendor's own formula; never recommend a route that is not Pi-listed here; never edit `pi-ext-roles`, `ha.json` or provider configuration from this command — report deltas, then ask.
