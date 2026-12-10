# Catalog maxOutput provenance and the output floor

Date: 2026-12-09. Ticket: #104 (map #91).

## Question

83 of the 100 rows in the gateway catalog carried `maxOutput: null`, so every role with an
output floor (32768) excluded them. Which value may the catalog hold, and what does the floor
mean when the value is unknown?

## Evidence

- `references/gateway-sync/2026-12-06/catalog.json`: 83 of 100 rows `maxOutput: null`.
- CLIProxyAPI `openai-compatibility` model entries have no output-token field, so
  `/v1/models?client_version=pi` publishes no `max_tokens` for those routes and Pi keeps its
  16384 default.
- `references/gateway-sync/2026-12-09/catalog.json` (live sync, committed in `ea3dcc6`):
  73 rows `vendor-claim`, 17 `gateway`, 10 `unknown`, 0 null. A vendor-claim value is the
  preferred price source's `limit.output` (models.dev or the provider catalog), e.g.
  `go/deepseek-v4-pro` 384000.
- `pi --list-models` on the same host: `cliproxyapi/deepseek-v4-pro` and
  `cliproxyapi/go/deepseek-v4-pro` report `maxOut 16.4K`, `cliproxyapi/gpt-6-luna` reports `128K`.
- `node scripts/rank-check.mjs` after the refresh: `min_output` still excludes the same 83
  candidates; `roles=15 assigned=3 insufficient=12`.

## Decision

1. **The catalog stores the vendor value, labeled.** `maxOutputSource` is `gateway` when the
   gateway published it, `vendor-claim` when it came from a price source, `unknown` otherwise.
   A vendor claim is never rendered as a gateway fact (`rank-check` prints `(vendor claim)`).
2. **The runtime shape still wins for ranking.** #89 is unchanged: a live route's shape from
   `pi --list-models` overrides the catalog. A vendor claim never overrides a live value,
   because the live value is what a request will actually get.
3. **A missing output limit stays a hard exclusion.** An unknown output limit cannot satisfy a
   mandatory capability floor; the floor fails closed (`min_output` with `observed: null`).
   Ranking an unknown as if it were enough would be invented evidence.
4. **The binding constraint is the runtime default, not the catalog.** For
   `openai-compatibility` routes Pi caps output at 16384, below every 32768 floor. Unblocking
   those roles requires the gateway or provider extension to publish an output limit, or the
   operator to declare `max_tokens` per model in the Pi model registry. That is an upstream or
   operator action, not a ranking rule, and this repository does not decide it.

## Effect on the 83 rows

The catalog rows are no longer blind: capacity display, price joins and future reports see a
labeled value. Eligibility is unchanged, because the runtime shape is the effective cap. The
`(vendor claim)` marker makes the difference visible instead of hidden.
