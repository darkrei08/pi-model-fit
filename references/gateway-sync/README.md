# Gateway sync snapshots (derived only)

Tracked files per dated snapshot are derived summaries only (#62 posture,
operator decision 2026-12-10):

- `catalog.json` — wrapper `{schemaVersion, derivedFrom, syncedAt, modelCount, rows}`.
  `rows` is the normalized per-route catalog consumers read: `id`, `route`,
  `providerType`, `context`, `maxOutput` (+ `maxOutputSource` where present),
  `effort`, `evidence`, `preferredPriceProvider`, `prices[]`.
- `sync.json` — sync metadata (syncedAt, redacted gateway endpoint/status,
  prices url/status, matched/unmatched counts) plus the same `derivedFrom`.

`derivedFrom` records `{sourceUrl, capturedAt, rawSha256}` for the gateway
payload and a nested `prices` entry for the models.dev payload, so every
number stays reproducible from the local raw capture. For snapshots taken
before #62, the local prices capture was the builder's selected-rows file
(`{source, syncedAt, rows}`), so that era's `prices.rawSha256` identifies
the local capture rather than the full vendor response; syncs from #62 on
write the full fetched payload locally and hash exactly those bytes.

Local only, never tracked (see `.gitignore`): `gateway-models.raw.json` and
`prices.raw.json`. `scripts/cliproxyapi-sync.mjs` still writes them next to
the derived files on the operator host; the hashes in `derivedFrom` are
computed over exactly those bytes. Do not `git add -f` them.
