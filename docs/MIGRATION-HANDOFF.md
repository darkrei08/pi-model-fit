# Migration handoff

Emergency consolidation record for replacing the current development server.
Generated 2026-12-16. The machine-readable companion is
[`RECOVERY-MANIFEST.json`](./RECOVERY-MANIFEST.json), built from actual Git
state, not from memory.

## 1. Repository

| Field | Value |
| --- | --- |
| Repository | `darkrei08/pi-model-fit` |
| Remote | `https://github.com/darkrei08/pi-model-fit.git` |
| Integration branch | `dev` |
| Release branch | `main` (not touched by this mission) |
| Integration baseline | `origin/dev` at `2fbd7ee9817b4eaae9c9a05a63fc2a35c46b68dd` |
| Release baseline | `origin/main` at `ff5c1639fd033855020d94db81fb0f5d871428ab` |
| CI on `dev` | GitHub Actions `CI` run `49820838818` on `2fbd7ee9`: success |

`dev` was already fully pushed when this mission started: local `dev`, `origin/dev`
and the consolidated tree agree at `2fbd7ee`.

## 2. What was preserved

Every local branch whose tip commit no remote ref reached was republished under
`refs/heads/prestaged/recovery/20261216-153755/<branch-with-dashes>`. 37 refs,
each verified against `git ls-remote` with an exact SHA match (see the manifest
for the full table).

The branches that carried real unpublished history:

| Branch | Tip | Commits not on any remote |
| --- | --- | --- |
| `review/rdd-slices-raw-split` | `99805a406` | 25 |
| `feat/prompt-cache-optimization` | `39cd3c8fc` | 17 |
| `feat/runtime-model-refresh-extension` | `cae30829e` | 16 |
| `archive/pre-split-main` | `8349b8d8e` | 14 |
| `feat/researched-role-pack` | `f2c41c87c` | 6 |
| `feat/free-failover-models` | `d2d927b40` | 5 |
| `review/rdd-slices-20261123` | `8e4bfe2a6` | 5 |
| `docs/free-go-model-fit` | `872c3400f` | 4 |
| `checkpoint/weekly-recovery-20261214` | `73f35aad4` | 1 |
| `docs/memory-docs` | `0e732164f` | 1 |
| `feat/memory-arbitration-check` | `eca791a88` | 1 |
| `perf/fast-anything-integration` | `dbdb30aab` | 1 |
| `release/v0.4.16` | `867e55bec` | 1 |
| plus 11 `pi-extensible-workflows/*` worktree refs and 10 older topic branches | see manifest | 1 each |

Those 37 branches are recovery material, not integration candidates. Most of
their content already reached `dev` through squash merges; the branches are kept
because the individual commits are the only record of how the work was produced.

Worktrees: 33 registered (5 for this repository under `/root/.herdr/worktrees`,
28 Pi workflow run worktrees under `/root/.pi/workflows`). All 33 are clean; no
worktree carried uncommitted work at consolidation time. No stashes existed.

## 3. Not in Git

These never belonged in a public repository and are **not** preserved by this
mission. They must be copied by the operator before the machine is retired.

| Item | Path | Handling |
| --- | --- | --- |
| Pi auth and gateway key | `/root/.pi/agent/auth.json`, `/root/.pi/agent/cliproxyapi.json` | Copy over a secure channel, or re-authenticate on the new host |
| Stack secrets | `cliproxy-stack/.env`, `cliproxy-stack/config/cliproxyapi/keeper.env` | Copy over a secure channel |
| Gateway account files | `cliproxy-store` auth JSONs (11 files: 9 antigravity, 2 codex) | Copy over a secure channel |
| Keeper production data | `/root/git/cpa-usage-keeper/data` (Postgres/SQLite, logs) | Copy only if historical telemetry is still wanted; contains no credentials but does contain production usage records |
| Machine-local Pi runtime | `/root/.pi/agent/{settings.json,models.json,ha.json,pi-ext-roles,.gga}` | Recreate from `pi-dotenv` and the environment section below; `.gga` holds a local provider pin |

No secrets, private keys, environment files or production data were committed or
pushed by this mission. All commits published here were scanned for key-like
patterns before publication; the committed Engram chunk cache was decompressed
and scanned the same way (0 hits).

Engram: `.engram/chunks/*.jsonl.gz` (38 files, ~492 KB) is now committed so the
memory cache survives without the local Engram database. It was previously
excluded by `.git/info/exclude` on this host only.

## 4. Environment required on the new server

The package has **zero runtime and dev dependencies**, so reproduction is thin.

| Requirement | Verified value here |
| --- | --- |
| OS / arch | Debian 13 (trixie), x86_64 |
| Node | v22.23.4 (`engines.node: >=22`) |
| npm | 12.2.3 |
| Pi coding agent | 1.10.0 (runtime harness tests skip without it) |
| GitHub CLI | 2.46.0, authenticated as `darkrei08` |
| Docker | 26.1.5 (only for the gateway stack, not for this package) |
| Harness repo | `darkrei08/pi-dotenv` at `ff3a20219a0cb5346ac0164391e1df8d2d97d1b4` |

Resume commands:

```bash
git clone https://github.com/darkrei08/pi-model-fit.git
cd pi-model-fit
git switch dev
npm test                 # node --test scripts/*.test.mjs
npm run package:check
node scripts/model-fit.mjs status
```

Gateway-dependent commands (`refresh`, `routes`, `inventory`, live quota) need a
reachable CLIProxyAPI plus its key. Without it they fail closed, and the runtime
harness tests skip rather than lie.

## 5. Verification evidence at consolidation time

| Gate | Result |
| --- | --- |
| `npm test` on the consolidation branch | 901 tests, 867 pass, 34 skipped, 0 fail |
| `npm run package:check` | PASS |
| `git diff --check` | clean |
| CI on `dev` (`49820838818`, `2fbd7ee9`) | success (test + runtime jobs) |
| Recovery ref verification | 37/37 exact SHA match via `git ls-remote` |
| Secret scan of unpublished commits | 100 commits scanned, 0 suspects |
| Worktree cleanliness | 33/33 clean |
| GGA pre-commit review | ran on every commit in this mission |

The 34 skips are environment-gated: runtime harness tests skip when the pinned Pi
runtime is absent, and several tests are declared `CONTRACT-BLOCKED` against
upstream behaviour. They are counted skips, not passes.

NOT VERIFIED: live gateway refresh, live quota propagation, and the real systemd
weekly elapse. All three need credentials or a host service that this machine
cannot currently supply.

## 6. Open work

Wayfinder map [#328](https://github.com/darkrei08/pi-model-fit/issues/328)
(Connected Subscription Intelligence & Role Allocation) is the active programme.
Its children #329-#341 remain open. Also open: #192 (quota env legs, operator
action), #259 (weekly elapse), #261 (Operational Intelligence map), #263 (upstream
pi-atelier defect), #264, #265, #291, #292, #320, #325, #326.

Nothing is left half-committed: every branch state has a remote ref.

Known defects carried forward:

- `#263`: pi-atelier returns HTTP 400 on `openai-responses` models through
  `opencode-go`; upstream still unfixed, local patch never pushed.
- `#320`: Pi role aliases can resolve to models absent from `enabledModels`; the
  verifier workflow is blocked by it.
- Codex stream closes (`upstream stream closed before a terminal event, last
  event: response.in_progress`) originate in CLIProxyAPI when the upstream closes
  before a terminal event. Keeper records those attempts as failed with real token
  consumption; `keeper-pg-aggregate` now reports that consumption separately
  instead of dropping it.

## 7. Next action on the new server

1. Clone, `git switch dev`, `npm test`, `npm run package:check`.
2. Restore credentials (section 3), then `node scripts/model-fit.mjs refresh`.
3. Resume the Wayfinder map at
   [#336](https://github.com/darkrei08/pi-model-fit/issues/336) (real-portfolio
   capacity estimation), which consumes the Keeper aggregate merged in `PR #347`.
4. Only then pick up the remaining CSI children #337-#341.

Recovery branches are not integration candidates. Do not merge them; read them if
a specific piece of history is needed.
