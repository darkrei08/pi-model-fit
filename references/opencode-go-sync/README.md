# OpenCode Go sync snapshots (derived only)

Tracked files per dated snapshot are derived summaries only, same posture as
`references/gateway-sync/` (#62):

- `catalog.json` — wrapper `{schemaVersion, derivedFrom, syncedAt, modelCount, rows}`.
  `rows` is the normalized per-route catalog: `id`, `route` (`opencode-go/<id>`),
  `providerType` (`opencode-go-snapshot`), `context`, `maxOutput`
  (+ `maxOutputSource`), `effort`, `evidence`, `preferredPriceProvider`, `prices[]`.
- `sync.json` — sync metadata plus the same `derivedFrom`.

Primary source is the official OpenCode Go endpoint
(`https://opencode.ai/inference/go/v1/models`); models.dev `opencode-go`
(`https://models.dev/api.json`) is labelled fill only for models the official
endpoint does not publish (`hy3`, `hy4-preview` in the 2026-12-11 snapshot),
recorded as `models.dev third-party-claim` in each fill row's `evidence` and
in `derivedFrom.fillLabel` / `derivedFrom.modelsDev.label`.

Local only, never tracked (see `.gitignore`): `official.raw.json` and
`modelsdev.raw.json`. The hashes in `derivedFrom` are computed over exactly
those bytes. Do not `git add -f` them.
