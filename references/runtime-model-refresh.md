# Runtime model refresh extension

The `pi-model-fit` runtime extension turns a fresh, redacted preflight artifact into a controlled Pi session update. It applies the selected provider/model/effort to the active session and persists the reachable canonical HA groups without changing credentials or unrelated HA settings.

## Quick path

From a local checkout:

```bash
export PI_MODEL_FIT_ROOT=/root/git/personale/pi-model-fit
pi -e "$PI_MODEL_FIT_ROOT/extensions/runtime-model-refresh.mjs"
```

From an installed private skill checkout, replace `PI_MODEL_FIT_ROOT` with the directory that contains `SKILL.md` and `scripts/`.

The extension provides:

1. `/model-fit-refresh`: force a fresh preflight, validate it, persist reachable HA groups, and apply the selected model/effort to the active session.
2. `session_start`: run the same refresh automatically when a new Pi session starts.

For a non-interactive smoke run, load the extension explicitly and invoke the command as a Pi prompt:

```bash
pi --no-session \
  -e "$PI_MODEL_FIT_ROOT/extensions/runtime-model-refresh.mjs" \
  -p "/model-fit-refresh"
```

Capture stdout, stderr, and the exit code. A zero process exit code alone is not proof that the refresh was applied; inspect the command notification and the redacted HA diff.

## Runtime flow

```text
/model-fit-refresh or session_start
        |
        v
node scripts/preflight.mjs --json --refresh
        |
        v
validate expiry + probe + runtime selection + reachable group
        |
        +-- reject -> no session update, no HA write
        |
        v
resolve provider/model through Pi's model registry
        |
        +-- missing route -> reject before acquiring the HA lock
        |
        v
acquire ~/.pi/agent/ha.json.lock
        |
        v
read current HA JSON under the lock
        |
        v
apply model/effort inside the lock callback, then atomically replace only HA groups
        |
        +-- persistence failure -> restore the previous session model/effort when exposed
```

The extension uses Pi's `modelRegistry.find(provider, model)` and passes the resolved model object to `setModel`. It applies the selected effort with `setThinkingLevel` when the artifact contains one. A failed registry lookup or a `setModel` rejection is reported as blocked and does not write the HA file. If persistence fails after session application, the extension attempts to restore the previous `context.model` and `context.thinkingLevel` before returning `applied: false`.

## Artifact contract

`node scripts/preflight.mjs --json --refresh` emits a versioned, credentials-free artifact. The extension requires:

| Field | Requirement |
| --- | --- |
| `expiresAt` | A valid timestamp strictly later than the refresh clock. |
| `probe.status` | Exactly `ok`. `unknown`, timeout, unavailable, and missing states are rejected. |
| `runtime.defaultGroup` | The canonical HA group name. |
| `runtime.selection` | A reachable `{ provider, model, route, state }` selection, or `null` when no reachable route exists. |
| `matrix[defaultGroup]` | A `ready` group containing the selected reachable route. |
| `matrix[group].entries` | Route entries with explicit `state`; only `reachable` entries are persisted. |

The preflight producer keeps route health distinct from entitlement, inference, and quota evidence. Catalog visibility is not proof of a successful provider request. The extension therefore applies only the explicit `probe.status: ok` and `state: reachable` contract; it does not silently infer entitlement or quota.

## Persistence contract

The default target is `~/.pi/agent/ha.json`. The extension:

- takes an exclusive sidecar lock at `ha.json.lock` with a bounded wait;
- reads the current file only after the lock is acquired;
- validates the current JSON object and group structure;
- preserves top-level keys such as `defaultGroup`, `errorHandling`, and credentials without reading them into output;
- preserves unrelated HA groups;
- replaces each refreshed group's entries with normalized `{ "id": "provider/model:effort" }` routes;
- preserves group names and existing group metadata, while retaining reported `cooldownMs` when present;
- writes a temporary mode-0600 file and atomically renames it over `ha.json`;
- removes the sidecar lock after success or failure.

A malformed or missing HA file, a busy lock, an empty matrix, a blocked group, or a write/cleanup failure fails closed. The production writer preserves the previous HA file on an atomic-write failure; if session application already happened, the extension attempts a compensating session rollback and reports rollback failure explicitly. The extension never prints `ha.json`, `auth.json`, access tokens, API keys, or Keeper credentials.

## Fail-closed cases

The extension returns `applied: false` and does not report success when any of these conditions holds:

- the artifact is missing, malformed, expired, or has an invalid expiry timestamp;
- `probe.status` is not `ok`;
- `runtime.defaultGroup`, its matrix group, or `runtime.selection` is missing;
- the selected group is not `ready` or has no reachable entry;
- the selected route is unavailable, unknown, malformed, or absent from the selected group;
- the model is not present in Pi's current model registry;
- Pi rejects the model application;
- the HA lock cannot be acquired;
- the current HA file is missing or malformed;
- the matrix cannot be projected into the established HA `{id}` entry schema.

Rejected evidence and pre-application failures leave the active session and persisted HA state unchanged. A persistence failure returns `applied: false`; the production atomic writer keeps the previous HA file, and the extension attempts to restore the prior session model/effort when Pi exposes them. The implementation tests these cases through the public extension registration, command, Pi registry, lock, and file interfaces, including rollback after a simulated persistence failure.

## Coexistence with the existing preflight extension

`dotenv` may already load `model-preflight.mjs`, which has its own preflight/session-start behavior. Loading both extensions is supported, but both can refresh the catalog on `session_start`. A deployment that wants one automatic refresh should choose one session-start owner and use the other extension only for an explicit command. This repository's runtime extension is the model-fit-owned path; it does not modify `dotenv` or claim ownership of Pi Workflow orchestration.

## Pi Workflow boundary

The extension is a runtime adapter, not an orchestration engine:

| Responsibility | Owner |
| --- | --- |
| Model-fit artifact, route evidence, and HA projection | `pi-model-fit` |
| Active session model and effort application | `runtime-model-refresh.mjs` |
| Durable sequencing, retries, budgets, checkpoints, and worktrees | Pi Workflow |
| Role prompts and role-to-model assignments | `pi-ext-roles` |
| Provider credentials and gateway account state | Pi provider / CLIProxyAPI / Keeper |
| Review authority and native review receipts | Gentle AI / gentle-pi |

The extension does not rewrite role aliases, provider credentials, workflow definitions, or Pi's global settings defaults.

## Verification

From the repository root:

```bash
node --test scripts/runtime-model-refresh.test.mjs scripts/preflight.test.mjs
node --test scripts/*.test.mjs
```

The implementation work unit was verified with 23 focused tests and 27 tests across the complete existing Node ESM suite. For a live smoke test, record:

- the exact Pi command and environment paths, without credentials;
- stdout, stderr, and exit code;
- redacted before/after HA group summaries and a hash of unrelated top-level structure;
- absence of a leftover `.lock` file;
- absence of an unexpected session file or inference request.

## Rollback and distribution

To disable the extension, remove its explicit `-e` load or its package/resource entry and restart Pi. To revert the repository implementation, revert the runtime-refresh work-unit commit and the associated ODD evidence commits; do not delete runtime state as part of a code rollback. If a persistence failure reports a session rollback failure, select the intended model and effort explicitly in Pi before retrying. Restore `ha.json` only from a known-good operator backup if a human deliberately chooses to undo a live matrix update.

This repository has no `package.json` and is not an npm package. Do not run `npm publish` for this extension. The supported distribution path is the private GitHub repository or the Skills CLI installation of the `pi-model-fit` skill; the extension file is shipped inside that skill tree and loaded explicitly by Pi.
