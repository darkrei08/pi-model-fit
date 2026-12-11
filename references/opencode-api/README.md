# OpenCode API snapshots (derived only)

Tracked files are derived summaries only (#62 posture, operator decision
2026-12-10):

- `<date>-catalog.derived.json` — reduced form of the official catalog
  snapshot: top-level `source`, `accessedAt`, `caveat`, and per-provider
  `models` keeping exactly the fields consumers read (`limit.context` /
  `limit.output` / `limit.input` when published, `cost.input` / `output` /
  `cacheRead` / `cacheWrite`, and the model `type`). `derivedFrom` records
  `{sourceUrl, capturedAt, rawSha256}` of the raw vendor payload.
- `<date>-models-overlay.json` — Pi `models.json` proposal built from the
  derived snapshot by `scripts/opencode-overlay.mjs`; never applied here.
- `<date>-probes.md` — dated probe evidence notes (already reduced).

Local only, never tracked (see `.gitignore`): `<date>-catalog.json`, the raw
vendor snapshot. To re-derive: save the fetched payload locally under that
name, sha256 its exact bytes, write `<date>-catalog.derived.json` with the
reduced fields above and that hash in `derivedFrom`, then run
`node scripts/opencode-overlay.mjs`. Do not `git add -f` the raw file.
