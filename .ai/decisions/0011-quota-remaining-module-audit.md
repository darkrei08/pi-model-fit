# 0011 - quota-remaining.mjs stays one module: D2 audit deferred a split (#199 track C)

Status: accepted (deferred decision), measured 2026-12-12 on dev @3f2a678 + #232 fix.

## Context

#199 track C asks whether `scripts/lib/quota-remaining.mjs` (611 lines) should
split along its internal seams (Keeper leg / OpenCode Go leg / snapshot store).
The D2 decision rule (same method as #221, PR #240): implement a deepening
only on concrete evidence — duplicated behavior blocks (>= 2 instances) or a
>1-caller seam with divergent copies — extracted as a verbatim move under
characterization tests. Line count alone never justifies a split. Quota
semantics are frozen (SYS-01 #219, SYS-02 #220, opaque-admission #226): any
change beyond a verbatim move is out of bounds for this audit.

## Audit measurements (grep over scripts/**, 2026-12-12)

Exports: 17 (5 env-name/URL constants, `domainForProvider`,
`normalizeKeeperQuotaTask`, `OPENCODE_GO_WINDOW_KEYS`,
`normalizeOpenCodeGoUsage`, `aggregateQuotaEntries`,
`fetchKeeperQuotaEvidence`, `fetchOpenCodeGoQuotaEvidence`,
`QUOTA_SNAPSHOT_TTL_MS`, `QUOTA_SNAPSHOT_SCHEMA`,
`resetQuotaEvidenceCacheForTests`, `getQuotaEvidenceSnapshot`,
`resolveQuotaRemainingEvidence`).

Production callers: only 2 of 17 exports have any.

| Export | Prod files (refs) | Test files (refs) |
| --- | --- | --- |
| `getQuotaEvidenceSnapshot` | 1: command-registry.mjs (4) | 3 (32) |
| `resolveQuotaRemainingEvidence` | 2: preflight.mjs (2), command-registry.mjs (3) | 1 (2) |
| `normalizeKeeperQuotaTask` | 0 | 4 (28) |
| `normalizeOpenCodeGoUsage` | 0 | 4 (14) |
| `aggregateQuotaEntries` | 0 | 2 (9) |
| `fetchKeeperQuotaEvidence` | 0 | 4 (28) |
| `fetchOpenCodeGoQuotaEvidence` | 0 | 1 (2) |
| `resetQuotaEvidenceCacheForTests` | 0 | 2 (14) |
| 9 constants + `domainForProvider` | 0 | 0-1 each (`KEEPER_EMBED_SESSION_ENV`/`KEEPER_PASSWORD_ENV`: 1 file, 2 refs) |

Duplication instances found:

- `num`/`str` one-line guards verbatim at quota-remaining.mjs:43-44 and
  telemetry-sources.mjs:87-88 (1 pair, identical copies, each called only
  inside its own module; a third near-copy `numberOrNull` exists in
  skillopt.mjs:54). No divergent semantics, no >1-caller seam.
- Stale-marking loop skeleton `for (const map of [evidence, byBillingPool,
  byCredential])` x3 inside the module (quota-remaining.mjs:382 partial,
  :461 fresh-sanitize, :466 stale-mark) with different per-entry assignments.
- First-line error idiom (`... .split("\n")[0]` on the error text) x5
  in-module (:387, :404 use `error?.name ?? error`; :579, :587, :588 use
  `error?.message ?? error`), same idiom across the registry.
- `mkdirSync(dirname(path), { recursive: true, mode: 0o700 })` also at
  preflight.mjs:254 and health-probe.mjs:216 (store-setup idiom, 3 files).

None of these is a duplicated behavior block behind a divergent >1-caller
seam; extracting the 1-line guards or loop skeletons into a shared helper
would add a module/import edge to save single lines without deepening any
interface.

Coupling: imports node:crypto (credential fingerprint), node:fs
(exists/mkdir/read), node:path, `KEEPER_ENV` from telemetry-sources.mjs,
`cacheDir` from state-paths.mjs, `withFileLock` from runtime-refresh.mjs.
Env surface: the 5 exported env-name constants plus KEEPER url/token and the
`PI_MODEL_FIT_QUOTA_SNAPSHOT` path override. All fs/lock coupling is confined
to the snapshot-store section; both fetch legs are env+fetchImpl injected.

Test seams: 103 `test()` cases in 5 files consume this module
(quota-remaining.test.mjs 29, quota-wave3.test.mjs 31, quota-wave5.test.mjs
22, keeper-contract.test.mjs 7, snapshot-concurrency.test.mjs 14).
Injectables already isolate every leg: `env`, `fetchImpl`, `now`,
`resolveImpl` (memory-only hermetic seam), `snapshotPath`, `deadlineMs`.

## Decision

Deferred: quota-remaining.mjs stays one module. The internal seams
(Keeper normalization, OpenCode Go normalization, aggregation, snapshot
store) already sit behind small exported functions consumed almost entirely
by tests; the production interface is the 2 snapshot/evidence entrypoints.
Splitting the file would create modules with zero production callers and
churn frozen SYS-01/SYS-02/#226 semantics for no leverage gain.

## Revisit triggers

- A second production caller appears for any leg (Keeper fetch, Go fetch,
  aggregation, normalization), or a leg gains a divergent copy in another
  module.
- The `num`/`str` pair diverges, or a third production module copies the
  stale-marking loop skeleton with different assignments.
- The snapshot store gains a second consumer besides
  `getQuotaEvidenceSnapshot` (e.g. a Keeper/HerdR lease consumer, SYS-02
  review item 9 on #226), making the store its own seam.
- `quota-verdict.mjs` ownership changes such that evidence production and
  verdict evaluation must be separated by module boundary.

## Consequences

No code change from D2 for this module. The audit counts above are the
baseline a future split proposal must beat with new caller/duplication
evidence, per the #221 method.
