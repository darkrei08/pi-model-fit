# 0008 — CMIAR primary six commands resolve over existing delegates

Date: 2026-12-11. Status: accepted (this change).

## Decision

The public CLI exposes six primary commands — `status`, `refresh`, `fit`,
`doctor`, `bench`, `report` — backed by the single registry in
`scripts/lib/command-registry.mjs`. Two additions make the set resolve:

1. Bare `report` is an alias of `report latest` (consumed=1; the two-word
   spelling keeps priority at consumed=2). Legacy `report latest` behaviour,
   output, and exit codes are unchanged.
2. `status --view quota|routes|candidates|usage` composes the existing
   delegates (`quota.mjs`, `agent-routing.mjs`, `matrix.mjs`, `usage.mjs`)
   in JSON via the same spawn seam as `fit select`. Unknown views exit 2.
   Bare `status` output is byte-identical to before.

No new handler logic duplicates a delegate: views only re-emit delegate JSON
(text mode adds a one-line header plus bounded row lines). Advanced commands
stay discoverable in help; they are not removed or renamed.

## Why

- CMIAR §20 requires the six conceptual operations as the primary interface
  while preserving every legacy command, exit code, and JSON schema.
- Before this change `model-fit report` exited 2 (`choose one of report
  latest`), so five of six primaries resolved and one did not.
- Evidence: `references/research/2026-12-11-cmiar-audit.md` (CMIAR-01).

## Consequences

- `refresh --scope`, `doctor --scope`, `report --diff`, `fit --simulate`
  remain proposed UX, explicitly unimplemented; they are not registered as
  silent no-ops.
- Help/completions are generated from the same registry, so the alias shows
  in `report latest` description only; command count is unchanged (33).
- Rollback: remove the alias and the `--view` branch; no state was written.
