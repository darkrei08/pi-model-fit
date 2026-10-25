# Canonical matrix and failover refresh 2026-10-25
Repository: `darkrei08/pi-model-fit`.
Scope: verify the current canonical model/effort matrix and failover, apply it through the runtime refresh extension, and deliver the tested pi-model-fit changes; coordinate versioned dotenv evidence without changing credentials.

## Specs

1. **S1**: "procedi con verifiche test e valurazione nuova matrice canonica e failover e test efort ed applicala e pusga la modifica"
2. **S2**: Apply only reachable routes from fresh preflight evidence; preserve route, entitlement, inference, and quota distinctions.
3. **S3**: Do not commit live HA state, credentials, caches, or unrelated untracked files.
4. **S4**: Push only tested, coherent commits for each affected repository.

## Tasks

- T1 (S1-S4): Reconcile the fresh preflight matrix with versioned dotenv aliases, groups, role bindings, and GGA route. Route: evidence. Commit: pending.
- T2 (S1-S2): Add focused isolated tests for matrix persistence and effort application. Route: implementation/test. Commit: pending.
- T3 (S1-S3): Apply the matrix through the runtime refresh extension to live HA only after tests pass; record sanitized evidence. Route: runtime verification. Commit: no live-state commit.
- T4 (S1,S4): Update versioned dotenv evidence only where a real discrepancy or verification result exists, then commit and push tested repository changes. Route: cross-repository delivery. Commit: pending.

## Log

L1: "procedi con verifiche test e valurazione nuova matrice canonica e failover e test efort ed applicala e pusga la modifica"

2026-10-25: Fresh preflight reported seven ready groups and reachable entries. The versioned dotenv `ha-failover.example.json`, role-group mapping, aliases, and GGA route already match the current canonical matrix; no routing change is inferred from catalog visibility alone. Live application remains a separate authorized runtime action.

2026-10-25: Added isolated runtime-refresh coverage for reachable matrix persistence, selected effort application, fail-closed unavailable selection, HA preservation, and lock cleanup. pi-model-fit tests passed 3/3; dotenv configuration and focused failover/effort tests passed 24/24.

2026-10-25: Applied the fresh matrix through `pi --no-session -e extensions/runtime-model-refresh.mjs -p /model-fit-refresh`. Exit code was 0. Live HA routes before and after were identical across all seven groups, and no lock remained. This confirms the live target already matched the canonical matrix; no live-state file was committed.

2026-10-25: Delivered in pi-model-fit commit `6442737` on `feat/runtime-model-refresh-extension`, pushed to origin.
