# 0010 - Keeper events pagination: cursor walk to the record limit, truncation surfaced (#202)

Status: accepted, implemented on the ticket worktree branch (not yet merged).

## Context

`fetchKeeperObservations` (`scripts/lib/telemetry-sources.mjs`) sent one
request with `page_size` mapped from `limit` (default 500 -> 100) and read
only the first page. The envelope fields the Keeper returns were ignored, so
`total` counted only the rows fetched and `truncated` compared them against
the 5000-record normalization cap: with at most 100 rows back, `truncated`
was always false. The sole production consumer, `buildObservations`
(`scripts/observed-usage.mjs`), also dropped `keeper.truncated`. A first-page
sample was therefore reported as a complete window, end to end.

Live totals recorded on #202 (page_size 50 probes): 2805 events `today`,
15568 over `7d`, 51424 over `30d`. The default usage audit (`--days 7`)
fetched 100 of 15568 Keeper events (0.64%) and said nothing. No quota or
model verdict consumes these records — audit model rows come from the Beacon
aggregate and quota evidence from the separate task-based Keeper leg — so
the loss hit only the completeness claim of the audit's Keeper observations
slice, exactly what #199 track B says must never read as complete.

The pinned Keeper source (fork `cpa-usage-keeper@65449637`,
`internal/api/usage_events.go`, `internal/api/usage_filter.go`,
`internal/repository/usage.go`) defines the contract: response envelope
`{events,total_count,page,page_size,total_pages,next_cursor,has_more}`,
`page_size` in {20,50,100}, cursor mode via `cursor_mode=true` + `cursor`
(next_cursor from the last row, ORDER timestamp DESC, id DESC, `has_more`
authoritative; cursor continuations report `total_count=-1`,
`total_pages=0`). Page-mode also exists (`page` + `total_pages`). Event rows
carry a stable string `id`.

Reproduction (hermetic fake upstream implementing that contract, 1200 rows,
audit call shape): before the fix, 1 request, 100 records, `total=100`,
`truncated=false`, built audit `truncated=false`. After: 5 requests, 500
records, `total=1200`, `truncated=true` in both layers.

## Decision

- Cursor-walk the events endpoint (`cursor_mode=true`, follow `next_cursor`)
  until the window is exhausted, instead of the first-page shortcut. The
  walk mode is latched from the first response: in cursor mode `has_more`
  is authoritative (a stale earlier `total_count` cannot extend an
  exhausted walk); a server that ignores cursor mode answers page-mode
  (`has_more=false` with real `total_pages`) and latches the
  `page`-increment fallback at the first response, where `next_cursor` is
  never followed. A non-advancing (repeated) `next_cursor` in cursor mode
  fails the walk loud. A legacy envelope-free payload
  has no continuation signal and remains a single page.
- Stop at the caller's existing record limit (default 500, bounded by
  `OBSERVATIONS_CAP=5000`) — cap-aware sampling, not full iteration: the
  consumer caps at 5000 shared records anyway, so fetching 51424 rows for a
  30d audit would buy requests whose records are discarded. Windows at or
  below the limit are fetched completely.
- Hard page bound (`KEEPER_PAGINATION_MAX_PAGES=50`, overridable via
  `maxPages` for tests). Reaching the record limit or the page cap with
  upstream rows remaining returns `truncated=true`, the upstream
  `total_count` (first non-negative value seen), and a `reason` naming the
  bound. In latched page fallback the walk never passes `total_pages` even when `has_more` claims otherwise, and a completed walk whose upstream `total_count` exceeds the unique fetched rows is truncated with a reason naming both counts (propagated by `buildObservations` as `reason`). A failure mid-walk (HTTP error, transport error, non-advancing
  cursor) discards the partial walk: `availability=unreachable`, empty
  records, reason naming the failed page — never a silent partial sample.
- Dedupe rows by stable event `id` (first occurrence wins, upstream order
  preserved) so overlapping/drifting pages cannot double-count. Rows
  without an id are kept as-is (no stable key to dedupe on).
- `buildObservations` propagates `keeper.truncated` so the usage audit
  JSON surfaces the truncation to the user. Keeper records are filtered by
  the same `since` window as the other sources (the Keeper range fetch is
  coarser than `--days`: 7d/30d). The upstream total is range-wide, so its
  unfetched remainder is added to the audit total only for
  unbounded-window builds; with a window, rows arrive newest-first — if
  the fetched sample already reaches before `since`, every in-window row
  was fetched and the window is complete, otherwise truncation is flagged
  without inventing a window count. Both audit
  entrypoints fetch Keeper with the same call shape: the registry
  `composeUsageAudit` and the standalone `observed-usage.mjs` CLI (which
  previously built its artifact without a Keeper leg at all).

## Consequences

- The Keeper observations slice is now an honest sample: complete when the
  window fits the limit, explicitly truncated with the upstream total when
  it does not. Raising `limit` at the audit call site raises the sample;
  the 5000 bound remains the system-wide observations cap.
- Cost: one audit now makes up to `ceil(limit/100)` sequential requests
  (5 by default, each with the existing per-request timeout) instead of 1.
- Cursor mode is insert-stable (new events land before the cursor and are
  not re-read); page-mode fallback relies on id dedupe.
- Live-server behavior of this walk is NOT VERIFIED (no live Keeper call was
  made for #202); the contract is pinned from source and exercised against
  fakes mirroring it, including continuation `total_count=-1` semantics.
