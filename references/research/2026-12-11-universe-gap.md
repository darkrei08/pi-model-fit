# Universe gap 39: OpenCode Go snapshot vs unroutable — evidence 2026-12-11

Evidence only. This note does not declare any route unroutable and does not
change any role or alias configuration. The decision stays with the operator.

Question (`.ai/todo.md`): 32 `opencode-go/*` outside any CLIProxyAPI snapshot,
5 workflow aliases, 2 needing an authenticated gateway read. Snapshot or
declare unroutable? Plus: the 3 justifiable assignments, the 3 blocking
catalog rows, and the `go/hy4-preview` window.

## Answer first

1. A public machine-readable OpenCode Go snapshot exists today on three
   sources, and they disagree: official Go endpoint 37 models, models.dev
   `opencode-go` 49, pi.dev `opencode-go` 31. models.dev covers 32/32 gap
   routes; the official endpoint covers 30/32; pi.dev covers 30/32.
2. `hy4-preview` window is published on models.dev today:
   `opencode-go/hy4-preview` context 1048576, output 65536, $0.834/$2.501.
   It is absent from the official Go endpoint and from pi.dev today. The
   local gateway snapshot still advertises 272000 — that is the gateway
   default, not the upstream window.
3. Gateway read without a credential: HTTP 401 `Missing API key`. The 2-route
   bucket (`cliproxyapi/subq-savant-1.4-free`, `cliproxyapi/go/subq-savant-1.4-free`)
   stays open until an authenticated read is authorized.
4. Recommendation: snapshot (option 1 below), do not declare unroutable.

## Sources fetched 2026-12-11

All fetched directly, no credential sent, accessed 2026-12-11 (UTC).

| Source | URL | Result | Fields per model |
|---|---|---|---|
| Official OpenCode Go catalog | `https://opencode.ai/inference/go/v1/models` | HTTP 200, 37 models | `limit.context`, `limit.input`, `limit.output`; `cost.text.input.price` + cache read, `cost.text.output.price`; `capabilities.reasoning.effort`; `go` block (`monthly_usage`, `training`, `zdr`, `limited_regions`, `featured`) present on all 37 |
| models.dev | `https://models.dev/api.json` | HTTP 200, provider `opencode-go` = 49 models, `api` = `https://opencode.ai/inference/go/openai/v1` | `limit.context`, `limit.output`; `cost.input`, `cost.output`, `cost.cache_read`, `cost.cache_write` |
| pi.dev provider catalog | `https://pi.dev/api/models/providers/opencode-go` | HTTP 200, 31 entries keyed by model id | `contextWindow`, `maxTokens`, `cost` (+ tiers), effort map |
| OpenCode Go docs/pricing | `https://opencode.ai/docs/console/go/` | HTTP 200 | Plan and allowance prose; no per-model price table for `hy4-preview` (the string does not appear on the page) |

`web_search` was attempted and returned HTTP 429 (provider cooldown), and
`exa` returned "Missing EXA_API_KEY". Neither was needed: the four primary
fetches above are the evidence. No workspace identifier from the search
error is recorded here.

Coverage of the 32 gap routes (full list in
`references/research/2026-12-08-catalog-refresh.md`):

| Source | Gap routes covered | Missing |
|---|---|---|
| models.dev `opencode-go` | 32/32 | none |
| Official Go endpoint | 30/32 | `hy3`, `hy4-preview` |
| pi.dev `opencode-go` | 30/32 | `hy3`, `hy4-preview` |

The three counts (37 / 49 / 31) are different universes, not three copies of
one catalog. Any snapshot adoption must record which source it came from;
merging them silently would invent agreement that does not exist.

Note on the `go` block: the public inference endpoint publishes it today on
every row. This differs from the workspace-scoped console probe recorded on
2026-12-07 (`.ai/todo.md`: block absent on this Go workspace). Different
endpoint, different answer; neither invalidates the other.

## hy4-preview window

| Source | Context | Max output | Price in/out (per 1M) |
|---|---|---|---|
| models.dev `opencode-go/hy4-preview` (2026-12-11) | 1048576 | 65536 | 0.834 / 2.501 |
| Official Go endpoint (2026-12-11) | absent (no such row) | — | — |
| pi.dev `opencode-go` (2026-12-11) | absent (no such row) | — | — |
| Local gateway snapshot 2026-12-06 (`cliproxyapi/go/hy4-preview`) | 272000 | null | 0.834 / 2.501 (opencode-go row) |
| Local gateway snapshot 2026-12-09 (same route) | 272000 | 65536 (`vendor-claim`) | 0.834 / 2.501 |

Reading: upstream publishes a 1048576 window (models.dev today; pi.dev
published 1.0M/65536 for `opencode-go/hy4-preview` in the 2026-12-07 report,
line 266, so pi.dev coverage changed since). The gateway still advertises
272000 because no `max-context-length` is declared for this route in the
gateway stack — the separate stack-owned overlay item in `.ai/todo.md`.
This repository must not copy the models.dev window into the gateway row;
that declaration belongs to the gateway stack. For this repository's own
catalog, 1048576 is a vendor claim until a dated snapshot records it as such.

## Gateway check (local stack, GET only)

Command run 2026-12-11, no credential sent or printed:

```
curl -sS --max-time 10 -o <tmp> -w "%{http_code}" 'http://127.0.0.1:8317/v1/models?client_version=pi'
-> HTTP 401, body {"error":"Missing API key"}
```

Same result as recorded for #94 on 2026-12-08. Consequences:

- Entry count and `opencode-go/*` route count: not obtainable unauthenticated.
- `hy4-preview` `context_window` on the live gateway: not obtainable
  unauthenticated. The newest local evidence remains the 2026-12-09 snapshot
  above (272000).
- The 2 gap routes needing an authenticated read remain exactly those 2.
  `subq-savant-1.4-free` as a direct `opencode-go/*` route is covered by
  models.dev (4194304 / 4194304, $0); the two `cliproxyapi/*` spellings are not.

## The 3 justifiable assignments

Identifiable, with one caveat. `references/research/2026-12-08-catalog-refresh.md`
records `node scripts/rank-check.mjs` after #94 (catalog 100, listed 127,
gap 39): 3 assigned / 12 insufficient, unchanged before and after.

| Role | Assignment | Evidence row |
|---|---|---|
| developer | `cliproxyapi/gpt-6-luna:medium` | `bench-2026-11-21:cliproxyapi/gpt-6-luna:medium` (level 4) |
| scout | `cliproxyapi/go/iceman-contributor-free:low` | probe rows, level 4 |
| summarizer | `cliproxyapi/go/iceman-contributor-free:low` | probe rows, level 4 |

Caveat (verified 2026-12-11): re-running `node scripts/rank-check.mjs` in this
worktree today prints `listed 0, gap 0` and `assigned=0 ... unroutable=15`,
because `scripts/inventory.mjs` returns no live Pi routes in this
environment. The 3 assignments above are the last recorded justified set
(2026-12-08, listed 127), not a re-verification today. Applying them is a
role-config change and is out of scope for this ticket.

## The 3 blocking catalog rows: not identifiable as stated

No source names a unique set of 3 rows. Counts per snapshot
(`maxOutput: null` / no prices), computed from
`references/gateway-sync/<date>/catalog.json`:

| Snapshot | Rows | maxOutput null | No price |
|---|---:|---:|---:|
| 2026-11-21 (when the todo line was written, commit `8985546`) | 37 | 17 | 10 |
| 2026-12-06 | 100 | 83 | 14 |
| 2026-12-09 (newest) | 100 | 10 | 14 |

Closest identifiable readings, none of which is "the 3":

- In the developer worked example (`2026-12-08-recommendation-algorithm.md` §5),
  exactly one ranked row has `cost=null`: `cliproxyapi/gemini-3.8-flash-tiered`
  (no price in every snapshot). It blocks its own capacity figure, not a set of 3.
- The same example has a shape-stage exclusion count of 3
  (`codex-auto-review`, `gemini-3.8-flash-high`, `gpt-6-chat-thinking`,
  all `not_pi_listed`). That is a stage count for one role on one date,
  and those rows fail listing, not capacity.
- In 2026-12-09, rows with both `maxOutput: null` and no price number 10
  (the `gemini-decision-1`, `gpt-image-2.5/2.6*`, `gpt-6-luna-decision`, and
  `jev-1.14` pairs/singles).

What is missing for the operator to pin the set: which snapshot, which stage
(`rank-check` capacity vs eligibility `min_output`), and which role set the
"3" ranges over. Until then the line should be read as "some catalog rows
block capacity checks", with the counts above as the current size of the set.
This note does not guess one of the readings above into the todo.

## Options, ranked

### 1. Adopt a dated OpenCode Go snapshot — RECOMMENDED

Snapshot `opencode-go/*` as its own dated directory (same pattern as
`references/gateway-sync/<date>/`), official endpoint as primary source,
models.dev as labelled fill for `hy3` and `hy4-preview` only.

- Covers 32/32 gap routes; published context, output, and price per model.
- `rank-check` gap 39 -> 7 if the 5 workflow aliases are also excluded from
  the model universe (they are pseudo-models with context 0, not routes),
  leaving only the 2 authenticated-gateway routes.
- Cost: about 30–45 minutes if the gateway-sync shape is reused; half a day
  if a new schema is invented (do not invent one).
- Trade-off: a catalog listing is never entitlement, inference, or quota
  proof (repo rule, `.ai/CONTEXT.md`). Snapshot rows must stay labelled
  vendor-claim / third-party-claim per source. The official endpoint's `go`
  block (`monthly_usage` units) is not a token allowance until the quota
  semantics note says how to read it.

### 2. Snapshot from the official endpoint only

- Cleanest provenance (primary source, `go` block included).
- Covers 30/32; gap falls only to 9 (5 workflow + 2 gateway + `hy3` +
  `hy4-preview`). The 2 uncovered routes would sit in an explicit
  "no public row" bucket instead of a silent gap.
- Trade-off: `hy4-preview`'s window then has no primary-source row at all,
  which makes the separate gateway-overlay item harder, not easier, to close.

### 3. Declare the 32 unroutable — NOT RECOMMENDED

- Cheapest in code (zero), most expensive in truth: the routes are Pi-listed
  and two independent public catalogs publish their limits and prices today.
  Absence from a CLIProxyAPI snapshot is a statement about the snapshot,
  not about the route.
- It would also misclassify the 5 workflow aliases if applied to the whole
  gap: aliases are not models and should leave the universe definition,
  not be declared unroutable models.

## Recommendation

Option 1, with the workflow aliases removed from the model universe by
definition (separate small change, operator decision), and the 2 gateway
routes closed by one authorized authenticated read. `hy4-preview`: record
1048576/65536 as a models.dev vendor claim in the new snapshot; the gateway
overlay declaration (272000 -> real window) stays with the gateway stack.

## Limits of this research

- No authenticated gateway read (401 above); live gateway counts unverified.
- No inference, entitlement, or quota probe was run; catalog presence only.
- `rank-check.mjs` could not be re-verified live in this worktree (`listed 0`).
- Public counts are as of 2026-12-11; all three sources change without notice.
