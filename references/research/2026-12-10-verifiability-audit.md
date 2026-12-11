# Verifiability audit for map ticket #20 (2026-12-10)

Ticket #20 (`darkrei08/pi-model-fit`, "Wayfinder map: pi-model-fit verifiability
and review harness") destination, quoted from the issue body:

> The skill's recommendations are reproducible from dated evidence, and every
> change to the skill is reviewed by a harness that covers `.mjs` and `.md` in
> every repository.

Baseline checked: `98f8a13` ("docs(readme): describe pi-vcc token
parameterization under Context policy"), on top of the `11a2c16` + README
commits named in the brief, in an isolated worktree
(branch `pi-extensible-workflows/7c44f23d-.../cd9f7857a0cf8509`).
Audit date: 2026-12-10 (UTC, host clock). Docs-only audit; no code, config, or
deployed-copy changes were made. Secrets are not quoted; only paths, versions,
provider/model layer names, and pattern lists are cited.

## Verdict on the #20 destination: PARTIAL

The narrowed claim holds on this host today: non-test `.mjs` and `.md` changes
in this repository fall under a root-capable GGA profile, and the evidence site
rebuilds byte-identically from committed dated inputs. The destination as
written does not fully hold: the harness does not cover *every* change in
*every* repository (test `.mjs` files are excluded, several tracked file types
are outside the global patterns, some per-repository `.gga` symlinks dangle,
and one checked repository has no pre-commit hook), and a past `report.mjs`
recommendation cannot be regenerated from committed dated inputs alone because
the report reads a live inventory cache and live public catalogs plus the
wall clock. Details and per-criterion evidence follow.

## A. Review harness today (GGA)

### A1. What is actually configured on this host

Sources read read-only:

- `/root/.config/gga/config` (global profile, the effective one here):
  - `PROVIDER="kilo:reviewer-model"`
  - `FILE_PATTERNS="*.ts,*.tsx,*.js,*.jsx,*.mjs,*.md,*.py,*.go"`
  - `EXCLUDE_PATTERNS="*.test.ts,*.test.tsx,*.spec.ts,*.spec.tsx,*.test.js,*.test.jsx,*.test.mjs,*.spec.mjs,*.spec.js,*.spec.jsx,*.d.ts,dist/*,build/*,node_modules/*,.worktrees/*,*.log,*.jsonl"`
  - `RULES_FILE="AGENTS.md"`, `STRICT_MODE="true"`, `TIMEOUT="900"`
- `gga config` run in this worktree (GGA `v2.10.1`): `Global:
/root/.config/gga/config`, `Project: Not found`, and the same values above
(`TIMEOUT: 900s`). No GGA keys exist in `/root/.pi/agent/settings.json`
(checked by key path only).
- Hook: the shared common-dir pre-commit hook at
  `/root/git/personale/pi.dev/pi-model-fit/.git/hooks/pre-commit` runs
  `agents/gga-pi/run-gga.sh run` if that file exists at the worktree top
  level, else `gga run`. This repository has no tracked `agents/gga-pi/`
  and no tracked `.gga` (`git ls-files` shows neither), so the fallback
  `gga` on `PATH` is what fires for commits from this worktree.
- `gga` on `PATH` is the wrapper `/root/.local/bin/gga`, which prepends
  `/root/git/personale/pi.dev/pi-dotenv/agents/gga-pi/bin` (the `kilo` shim)
  and execs `/usr/local/bin/gga`. The shim
  (`.../agents/gga-pi/bin/kilo`) answers GGA's `kilo` provider
  protocol by invoking `pi --print` with the model resolved from the
  `reviewer-model` alias in pi-ext-roles settings, with reviewer HA failover.
  This is the root-capable provider adopted under #26/#27; the old
  `PROVIDER=claude` profile (which refuses to run as root) survives only in
  `/root/.config/gga/config.bak-20261030-171303`, and the pre-widening
  `kilo:reviewer-model` profile without `.mjs`/`.md` survives only in
  `/root/.config/gga/config.pre-mjs` (patterns `*.ts,*.tsx,*.js,*.jsx,*.py,*.go`,
  `TIMEOUT="300"`).

### A2. Discrepancy against the brief's stated live pattern list

The brief states that live hook output during commits in this repository shows
patterns `*.ts,*.tsx,*.js,*.mjs,*.py,*.go,*.rs,*.md`. That exact list was
**not corroborated in any config file found**. The effective global list
(`/root/.config/gga/config` and `gga config` output in both this worktree and
the main checkout) is `*.ts,*.tsx,*.js,*.jsx,*.mjs,*.md,*.py,*.go`: it
contains `*.jsx` and does **not** contain `*.rs`. Bounded searches for a
`*\.rs` pattern found none in `/root/.config/gga/config`,
`/root/.config/gga/config.pre-mjs`,
`pi-dotenv/agents/gga-pi/profiles/reviewer.gga`, `setup-ai/.gga`, or the
depth-2 `.gga` files of the `~/git/personale/pi.dev/*` checkouts. Either the
live output came from a configuration outside the searched set (different
host/profile/environment override) or the list was transcribed with `*.jsx`
dropped and `*.rs` added. Consequence that matters for #20: in this
repository the one tracked Rust file,
`references/benchmarks/native-2026-12-10/rust/main.rs`, is **not** covered by
the global profile, while its sibling `go/main.go` is.

### A3. Coverage is not uniform across repositories

`gga config` was run read-only in four checkouts, and `.gga` presence/symlink
targets were listed for the `~/git/personale/pi.dev/*` set:

| Repository | Project `.gga` | Effective `FILE_PATTERNS` | Pre-commit GGA hook |
| --- | --- | --- | --- |
| `pi-model-fit` (this worktree and main checkout) | none in worktree; main checkout has a **dangling** symlink `.gga -> ../dotenv/agents/gga-pi/profiles/reviewer.gga` | global list (A1) | yes, shared common-dir hook |
| `pi-extensible-workflows` | none | global list (A1) | **no** `pre-commit` in its common dir (only `*.sample` hooks listed); no `core.hooksPath` |
| `pi-dotenv` | `.gga -> agents/gga-pi/profiles/reviewer.gga` (resolves) | `*` | yes |
| `setup-ai` | `.gga` file (resolves) | `*` | yes |
| `pi-product-engineering` | `.gga -> ../pi-dotenv/agents/gga-pi/profiles/reviewer.gga` (resolves) | `*` (same profile) | not checked |
| `pi-data-search`, `pi-herdr-orchestration` | dangling symlinks to `../dotenv/...` / `../../../personale/pi.dev/dotenv/...` targets that do not exist | global fallback (inferred from `gga config` behaviour in `pi-model-fit`) | not checked |

The shared profile at
`/root/git/personale/pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga`
sets `PROVIDER="kilo:reviewer-model"`, `FILE_PATTERNS="*"`,
`EXCLUDE_PATTERNS=".git/*,node_modules/*,.worktrees/*,*.log,*.jsonl"`,
`TIMEOUT="900"`. So three tiers coexist: global extension list (this repo,
`pi-extensible-workflows` if run manually), per-repo `*` profile
(`pi-dotenv`, `setup-ai`, `pi-product-engineering`), and dangling-symlink
repos that silently fall back to the global list. `/root/.gga` is likewise a
dangling symlink (`-> /root/git/personale/dotenv/.gga`, target absent), so it
contributes nothing. The #26/#27 decision (one widened global profile, proven
with staged reviews in two repositories, recorded in the #20 body and in
`references/research/2026-12-07-map-reconcile.md`) is therefore only partly
the lived reality: the `*` per-repo profile is broader than the global list
where it resolves, and several intended profile links point at a `dotenv`
path that no longer exists (the live profile now sits under `pi-dotenv`).

### A4. "Every `.mjs` and `.md` change" has explicit holes

Even where the global profile applies:

- `*.test.mjs` and `*.spec.mjs` are in `EXCLUDE_PATTERNS`. This repository
  tracks 51 `*.test.mjs`/`*.spec.mjs` files under `scripts/`; none of them is
  ever GGA-reviewed under the global profile.
- Tracked file-type census of this repository (`git ls-files` extension
  counts): 169 `.md`, 108 `.mjs`, 59 `.json`, 8 `.gz`, 4 `.yml`, 3 `.jsonl`,
  3 `.diff`, 1 `.ts`, 1 `.rs`, 1 `.go`, plus `.service`/`.timer`/`.svg`/
  `LICENSE`/`rpeort`. The global patterns cover `.md`, non-test `.mjs`,
  `.ts`, `.go`; they do not cover `.json`, `.yml`, `.rs`, `.diff`, `.service`,
  `.timer`, or `.svg`. The `*` profile covers all of these except its own
  excludes, but only in the repositories where it resolves.

## B. Dated-evidence reproducibility

### B1. Committed dated inputs exist and are the site's only inputs

- `reports/`: 38 dated `.md` reports (`2026-10-08.md` … `2026-12-07.md`,
  plus `README.md`) and dated JSON sidecars (e.g.
  `2026-11-21-periodic-recommendation.json` next to its `.md`).
- `references/gateway-sync/<date>/` (`2026-11-21`, `2026-11-22`,
  `2026-11-24`, `2026-11-25`, `2026-12-06`, `2026-12-07`, `2026-12-09`), each
  with `catalog.json`, `gateway-models.raw.json`, `prices.raw.json`,
  `sync.json`. The latest (`2026-12-09/sync.json`) records
  `syncedAt: 2026-12-09T18:30:21.163Z`, `modelCount: 100`, credential
  recorded as `redacted`.
- `references/benchmarks/2026-11-21/` (`summary.json` etc.),
  `references/benchmarks/native-2026-12-10/` (`results.json`, `run.mjs`),
  `references/community-benchmarks/2026-12-07-opencode-free-codecontests.json`,
  `references/opencode-api/2026-12-06-models-overlay.json`,
  `references/independent-benchmarks/2026-12-07.json`,
  `references/observed-usage/2026-12-07.json` and `2026-12-09.json`,
  `references/research/2026-12-07-*.md` … `2026-12-10-*.md` (46 files).

### B2. Site rebuild from committed files: reproduced byte-identically (bounded test)

Exact commands run in this worktree, following the `PAGES_OUTPUT_DIR` pattern
of `.github/workflows/pages.yml` (`PAGES_SOURCE_DIR: reports`,
`PAGES_OUTPUT_DIR: ${{ runner.temp }}/pi-model-fit-pages`,
`node .github/pages/build.mjs`):

```sh
PAGES_SOURCE_DIR=reports PAGES_OUTPUT_DIR=/tmp/pmf-pages-a node .github/pages/build.mjs
PAGES_SOURCE_DIR=reports PAGES_OUTPUT_DIR=/tmp/pmf-pages-b node .github/pages/build.mjs
diff -rq /tmp/pmf-pages-a /tmp/pmf-pages-b
```

Result: both runs exit 0 and print
`pages build: 44 files, 100 routes, 38 reports`; each output holds 44 files
(43 `.html` + `.nojekyll`); `diff -rq` reports no differences (`IDENTICAL`).
The rendered index names its dated inputs explicitly:
`references/gateway-sync/2026-12-09/`, `references/opencode-api/2026-12-06-…`,
`references/benchmarks/2026-11-21/`, and
`references/community-benchmarks/2026-12-07-opencode-free-codecontests.json`.

Caveat: `.github/pages/data.mjs` selects inputs with `latestDir(...)`
(lexicographically latest dated directory) and hard-coded `2…` prefixes; there
is no date parameter. A past site state is therefore reproducible **at the
commit that held those inputs**, not from HEAD by naming a date. Git history
is the date selector.

### B3. `report.mjs` recommendations are not regenerable from committed dated inputs alone

`scripts/report.mjs` (683 lines) builds its recommendations from:

- `getInventorySnapshot()` (`scripts/lib/inventory-snapshot.mjs`), which
  serves the preflight file cache (`~/.cache/pi-model-fit/preflight.json`,
  or `PI_MODEL_PREFLIGHT_CACHE`) while fresh, else probes the live gateway —
  not a committed dated snapshot;
- `loadCatalogs()` (`scripts/sources.mjs`), which fetches live public
  catalogs (models.dev, LiteLLM, pi.dev) whose URLs come from
  `references/source-index.json`;
- `new Date().toISOString()` for the timestamp and the target report date;
- `references/threshold-policy.json` (the single threshold home from #28:
  `capturedAt: 2026-11-29`, 200K context floor, 32K output floor, 64K
  preferred output, 276K/300K local orchestration policy,
  `reporting.thresholdFailure: "ADVISORY"` — advisory, never blocking).

No `--date`/snapshot input flag was found in `report.mjs`. Re-running it
today would produce today's report from today's cache/catalogs, not
`reports/2026-12-07.md`. The committed dated report (and its JSON sidecars
where present) is the evidence record; regeneration is intentionally
forward-only. The same applies to the weekly path:
`scripts/weekly-refresh.mjs` runs live syncs first
(`cliproxyapi-sync.mjs`, `opencode-overlay.mjs --check`,
`observed-usage.mjs --days 7`, `ingest-benchmarks.mjs`), then
`report.mjs --out reports/<today>.md`, then a scratch site build, then
commits the dated evidence and pushes. Its own header states it runs on this
host, not on GitHub, because the gateway is local-only; there is no
weekly-refresh workflow (`.github/workflows/` holds only `pages.yml` and
`publish.yml`), and `pages.yml` triggers on pushes to `main` touching
`reports/**`, `references/**`, or `.github/pages/**`. Fresh evidence
generation is thus host- and live-service-dependent by design; only the
rendering step is reproducible from committed files.

### B4. Deployed-copy parity (#29): detector works, trees are not currently identical

`node scripts/skill-parity.mjs` (read-only check mode; exit 1 = divergent)
was run against the deployed copy at `/root/.agents/skills/pi-model-fit`:
it reported the trees divergent at audit time, naming the differing paths
(`modified`/`missing`/`extra`, 362 tracked files compared). The mechanism
from #29 (repository authoritative, named differences, one-way refresh with
dated backups) exists and functions; the deployed tree being behind this
worktree's HEAD is the expected pre-refresh state, not a detector failure.
The refresh itself was **not run** in this docs-only audit.

## C. Per-criterion verdicts

| # | Criterion (from the #20 destination and its children #26–#29) | Verdict | Evidence |
| --- | --- | --- | --- |
| 1 | Global GGA profile covers `.mjs` and `.md` (#26) | MET | `/root/.config/gga/config` `FILE_PATTERNS` includes `*.mjs,*.md`; confirmed by `gga config` in this worktree and in the main checkout (A1) |
| 2 | Brief's stated live pattern list (`*.rs` in, `*.jsx` out) matches config files | BLOCKED | No searched config contains `*.rs`; effective list has `*.jsx`, no `*.rs` (A2). The claim is uncorroborated as stated; `rust/main.rs` is uncovered by the global profile |
| 3 | Root-capable provider, no interactive step (#26/#27) | MET (configuration) | `PROVIDER="kilo:reviewer-model"` via `/root/.local/bin/gga` wrapper and pi bridge shim; `TIMEOUT="900"`, `STRICT_MODE="true"` (A1). A live pass on this commit is NOT RUN by this audit (see §D) |
| 4 | Every change to the skill is reviewed | PARTIAL | Non-test `.mjs`/`.md` covered; 51 tracked `*.test.mjs` excluded by `EXCLUDE_PATTERNS`; `.json`/`.yml`/`.rs`/`.diff` tracked types outside global patterns (A4) |
| 5 | In every repository | PARTIAL | `pi-dotenv`/`setup-ai`/`pi-product-engineering` use `FILE_PATTERNS="*"`; `pi-model-fit` falls back to global (dangling `.gga` in main checkout); `pi-extensible-workflows` has no project `.gga` **and no pre-commit hook**; `pi-data-search`/`pi-herdr-orchestration` symlinks dangle (A3) |
| 6 | Thresholds configurable, single home, advisory only (#28) | MET | `references/threshold-policy.json` (`capturedAt: 2026-11-29`); `reporting.thresholdFailure: "ADVISORY"`; `report.mjs` loads it via `scripts/threshold-policy.mjs` (B3) |
| 7 | Deployed skill copy matches repository, divergence named (#29) | PARTIAL | `scripts/skill-parity.mjs` check run: exit 1, named `modified`/`missing`/`extra` paths. Trees not identical at audit time; `--refresh` NOT RUN (B4) |
| 8 | Site/recommendations reproducible from committed dated evidence | PARTIAL | Site: MET bounded — two scratch rebuilds to `/tmp`, 44 files / 100 routes / 38 reports, `diff -rq` identical (B2). Report recommendations: BLOCKED for regeneration — live inventory cache + live catalogs + wall clock, no dated-snapshot input (B3) |

## D. NOT RUN

- A live GGA review pass (no `gga run` was executed by this audit; whether
  the commit carrying this document passes the hook is a property of that
  commit event, not evidence collected here).
- `scripts/report.mjs` regeneration of any dated report.
- `scripts/weekly-refresh.mjs` (live syncs, commit, push) — by design.
- `node scripts/skill-parity.mjs --refresh` (would modify the deployed copy).
- GitHub Pages deployment (`pages.yml`); only the identical local build step
  was run, to scratch directories under `/tmp`.
- Hook presence in `pi-data-search`, `pi-herdr-orchestration`, and
  `pi-product-engineering` (only `.gga` targets and, for four repos,
  `gga config` were checked).
- Any repository outside the `~/git/personale/pi.dev/*` set scanned in A3.

## E. Residuals for the #20 map

1. Fix or remove the dangling `.gga` symlinks (`pi-model-fit`,
   `pi-data-search`, `pi-herdr-orchestration`, `~/.gga`) so the intended
   `*` profile is the one that applies, or explicitly accept the global list
   as the single profile and delete the links.
2. Decide the `*.test.mjs` exclusion and the `.json`/`.yml`/`.rs` gap
   against the destination's "every change" wording; either widen
   `FILE_PATTERNS` (and accept the cost) or narrow the destination text.
3. Install the pre-commit GGA hook in `pi-extensible-workflows` (or record
   manual `gga run` as its accepted substitute).
4. If past `report.mjs` recommendations must be regenerable, add a
   dated-snapshot input (e.g. read `references/gateway-sync/<date>/` plus a
   frozen catalogs file) instead of the live cache/catalogs; until then the
   committed report is the record and the site is the reproducible artifact.
5. Reconcile the `*.rs` discrepancy (A2): either the live hook output came
   from an unexamined profile — name it — or correct the recorded list.

## F. Appendix — wave 2 implementation evidence (2026-12-11)

Wave 1 inventory file (`2026-12-10-verifiability-inventory.md`) was absent from
the `cbef7d8` base, so the census was re-derived on this host with the same
command shape: `find /root/git /root/.herdr/worktrees -maxdepth 4 -name .gga`
gave 74 entries (38 files + 36 symlinks), 27 of them dangling, plus
`/root/.gga` dangling — 28 repairs in total. Baseline test count: 421.

### F1. Host GGA config: `*.rs` added (LEG A1)

- Backup: `/root/.config/gga/config.bak-pre-rs-20261210` (`cp -p`, mode 644
  preserved, `cmp` identical to the pre-edit file).
- Exactly one line changed; no other setting touched:

```diff
-FILE_PATTERNS="*.ts,*.tsx,*.js,*.jsx,*.mjs,*.md,*.py,*.go"
+FILE_PATTERNS="*.ts,*.tsx,*.js,*.jsx,*.mjs,*.md,*.py,*.go,*.rs"
```

- Verified after the edit: `gga config` shows
  `FILE_PATTERNS: *.ts,*.tsx,*.js,*.jsx,*.mjs,*.md,*.py,*.go,*.rs`
  (`TIMEOUT: 900s`, provider unchanged). This closes criterion 2 of section C
  for the global profile only; the per-repo `*` profile already covered `.rs`
  wherever its link resolved.

### F2. Dangling `.gga` symlink repairs (LEG A2)

Every dangling link pointed at a removed `dotenv` tree
(`../dotenv/...`, `../../pi.dev/dotenv/...`, `/root/git/personale/dotenv/.gga`).
The canonical profile is
`/root/git/personale/pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga`
(`FILE_PATTERNS="*"`, exists). Each link was repointed to that target with a
relative path computed from the link's own directory — the same style as the
already-working `pi-product-engineering` link
(`../pi-dotenv/agents/gga-pi/profiles/reviewer.gga`); `/root/.gga` kept its
previous absolute style. Before/after `ls -la` + `readlink` + `test -e`
evidence was recorded per link during the repair (28/28 `RESOLVES` after).
No link was removed: a valid target existed for every one. Only the link
itself was touched in each checkout; the repairs are uncommitted
working-tree changes in those repositories (including the `pi-model-fit`
main checkout) for their owners to commit — this ticket commits nothing
outside its own worktree.

| Link | New target | Pre-commit hook in common dir |
|---|---|---|
| `/root/.herdr/worktrees/apt-basilicata-osservatorio-automation/docs-archify-readme/.gga` | `../../../../git/personale/pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/.herdr/worktrees/pi-ext-roles/archify-readme/.gga` | `../../../../git/personale/pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/.herdr/worktrees/setup-ai/graphify-windows/.gga` | `../../../../git/personale/pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/.herdr/worktrees/setup-ai/worktree-dev/.gga` | `../../../../git/personale/pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/fork/Willxup/cpa-usage-keeper/.gga` | `../../../personale/pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/fork/micio86dev/Engineering-Excellence/.gga` | `../../../personale/pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/fork/microsoft/SkillOpt/.gga` | `../../../personale/pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/fork/vekexasia/pi-ext-roles/.gga` | `../../../personale/pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/fork/vekexasia/pi-extensible-workflows/.gga` | `../../../personale/pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/personale/apt/apt-basilicata-osservatorio-automation/.gga` | `../../pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/personale/apt/apt-basilicata-osservatorio-backend-lerd/.gga` | `../../pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/personale/apt/apt-basilicata-osservatorio-backend/.gga` | `../../pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/personale/apt/apt-basilicata-osservatorio-frontend-echarts/.gga` | `../../pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/personale/apt/apt-basilicata-osservatorio-frontend-readme/.gga` | `../../pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/personale/apt/apt-basilicata-osservatorio-frontend/.gga` | `../../pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/personale/apt/apt-basilicata-osservatorio/.gga` | `../../pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/personale/apt/cron-albo-pretorio/.gga` | `../../pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/personale/cliproxy/cliproxy-stack/.gga` | `../../pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/personale/data-research-stack/.gga` | `../pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/personale/github-starred-portfolio/.gga` | `../pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | ABSENT |
| `/root/git/personale/media-distillation-toolkit/.gga` | `../pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/personale/pi.dev/pi-data-search/.gga` | `../pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/personale/pi.dev/pi-herdr-orchestration/.gga` | `../pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/personale/pi.dev/pi-model-fit/.gga` | `../pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/personale/polform/.gga` | `../pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/git/personale/realme-GT-Master-edition-RMX3363GDPR_11_F.18_2024062021490080/.gga` | `../pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | ABSENT |
| `/root/git/ref/HKUDS/CLI-Anything/.gga` | `../../../personale/pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | PRESENT |
| `/root/.gga` | `/root/git/personale/pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` | n/a (not a repo) |

After: the same census recounts 36/36 symlinks resolving, 0 dangling, and
`/root/.gga` resolves. The two `ABSENT` hooks
(`github-starred-portfolio`, `realme-GT-Master-edition-...`) are noted, not
fixed: installing hooks was outside LEG A.

### F3. Frozen-input replay for `report.mjs` (LEG B)

- A live run now freezes everything it consumed into
  `<userReportsDir>/inputs-<date>/` (mode 0700/0600; holds local paths and
  provider names, never credential values; freezing fails closed — the
  report is refused before its target is touched if the snapshot cannot be
  written; a second live run on the same day lands in a timestamped sibling
  `inputs-<date>-<HHMMSS>` instead of overwriting the first snapshot):
  `metadata.json` (date, timestamp, node version),
  `snapshot.json` (raw inventory, preflight payload, plan detection, bridge
  listing, GGA provider override/metadata, role-group map, merged history,
  threshold policy, source/parameter/provider registries, weekly-refresh
  outcome), `catalogs.json` (the fetched public catalog payloads), and
  `preflight-cache.json` (verbatim copy of the preflight cache file when
  present). The weekly-refresh path gets this for free because it runs
  `report.mjs`; the inputs land in the host user reports dir, not in the
  repository, so the weekly evidence commit is unchanged.
- `node scripts/report.mjs --from-evidence <inputs-dir>` regenerates the
  report offline from those files only: no `pi --list-models` probe, no
  catalog fetch, no plan endpoint, no bridge `--list-models`, injected clock
  and node version from `metadata.json`. A missing or incomplete evidence
  dir fails closed (exit 1, `missing metadata.json ... cannot replay
  offline`) before anything is written. Default live behavior is unchanged
  apart from the additional snapshot write.
- Size note: `catalogs.json` dominates (about 19 MB on this host today,
  mostly the LiteLLM payload). It is host-local evidence under the user
  reports dir, never committed by weekly-refresh.

### F4. Verification (this worktree, baseline `cbef7d8`)

- `npm test`: 423 pass, 0 fail (421 baseline + 2 new replay tests in
  `scripts/report.test.mjs`: frozen replay byte-identical to the
  snapshot-fed original with every live input sabotaged — empty PATH bin,
  empty pi dir, missing preflight cache, different `GGA_PROVIDER` — and
  missing-evidence fail-closed). One earlier full-file run hit a 180 s
  spawn timeout in the pre-existing live default-report test under host
  load; isolated rerun passed in 7.8 s and the full suite then passed.
- `npm run package:check`: exit 0 (`package metadata check passed`).
- `gga config`: `*.rs` present in `FILE_PATTERNS` (F1).
- Symlink census recount: 36/36 resolving, 0 dangling, `/root/.gga` resolves (F2).

NOT RUN: a live GGA review pass on this change (property of the commit
hook event at commit time, subject to the outage protocol); a live
`scripts/weekly-refresh.mjs` run; replay of a real host inputs dir (proof
above is the hermetic fixture test); GitHub Pages deployment. Residuals
unchanged by wave 2: `*.test.mjs` exclusion and the `.json`/`.yml` pattern
gap in the global profile (section A4/E2), and hook absence in
`pi-extensible-workflows` main checkout (E3, outside LEG A; its fork
checkout's link and hook are recorded in the F2 table).
## G. Appendix — close-out re-audit (2026-12-11)

Close-out audit for #20, judged from this tree (baseline `cbef7d8`,
"421 tests" per the ticket brief) plus verifiable host state read-only
(`gga config` output, `.gga` symlink resolution, frozen-replay test
presence). Audit date: 2026-12-11 (host clock, `date -u`). No host
configuration was changed by this audit; no live GGA pass, live report
generation, or deployed-copy refresh was run. Note on numbering: the
wave-2 commit `ce117cc` (branch
`pi-extensible-workflows/d0fee7f0-.../f056f588cf9739ad`, not an ancestor
of this HEAD) already appends its own "## F" wave-2 section to this file;
the merge owner must reconcile the duplicate section letter.

### F-verdict: NOT met (destination as written)

Neither destination clause holds completely in this tree today. The
sub-verdicts below say exactly which parts moved since sections A-E;
"NOT met" is the close-out verdict for the destination text, not a claim
that nothing improved: the global `*.rs` gap (criterion 2) is cured at
the global tier, all dangling symlinks found in wave 1 resolve, and the
site still rebuilds byte-identically. What still fails is "every change"
and "every repository" in (a), and the frozen-replay mechanism is not
present in this tree at all in (b).

### F1. (a) Harness coverage: `.mjs` / `.md` / `.rs`, census-wide

Host state re-verified read-only on 2026-12-11:

- `gga config` in this worktree: `Project: Not found` (no `.gga` in this
  worktree), global `/root/.config/gga/config` effective:
  `FILE_PATTERNS: *.ts,*.tsx,*.js,*.jsx,*.mjs,*.md,*.py,*.go,*.rs`,
  `EXCLUDE_PATTERNS` unchanged (still includes `*.test.mjs`/`*.spec.mjs`),
  `PROVIDER: kilo:reviewer-model`, `TIMEOUT: 900s`. The `*.rs` addition
  claimed by wave 2 is present (backup
  `/root/.config/gga/config.bak-pre-rs-20261210` still shows the pre-edit
  list without `*.rs`). Criterion 2 of section C is therefore cured for
  the global profile; this repo's one tracked Rust file
  (`references/benchmarks/native-2026-12-10/rust/main.rs`) is now inside
  the global patterns.
- Symlink resolution: the wave-1 dangling links are repaired. Recount
  `find /root/git /root/.herdr/worktrees -maxdepth 4 -name .gga`: 75
  entries (39 regular files + 36 symlinks), 36/36 symlinks resolve, 0
  dangling, and `/root/.gga` resolves to the canonical `*` profile. The
  main `pi-model-fit` checkout's `.gga` now resolves to
  `../pi-dotenv/agents/gga-pi/profiles/reviewer.gga` (`FILE_PATTERNS="*"`,
  confirmed by `gga config` there: `Project: .gga`, patterns `*`).
- Census coverage (pattern + exclude lines read from the resolved `.gga`
  of every census root, hook presence read via each root's git common
  dir; effective patterns spot-checked with `gga config` in 5 roots
  covering each tier, including a no-`FILE_PATTERNS` root, which resolves
  to the global list):

  | Effective `FILE_PATTERNS` tier | Roots | `.mjs` | `.md` | `.rs` | test `.mjs` |
  |---|---|---|---|---|---|
  | `"*"` (canonical profile) | 38 | yes | yes | yes | yes |
  | none in project `.gga` → global (now incl. `*.rs`) | 8 | yes | yes | yes | no (global excludes) |
  | `*.ts,*.tsx,*.js,*.mjs,*.py,*.go,*.rs,*.md` (excludes `*.test.*`) | 6 | yes | yes | yes | no |
  | `*.ts,*.tsx,*.js,*.jsx,*.mjs,*.md,*.py,*.go` (no `*.rs`) | 17 | yes | yes | no | no |
  | `*.mjs,*.md,*.yaml,*.yml` | 2 | yes | yes | no | yes |
  | `*.sh,*.ps1,*.mjs,*.js` | 2 | yes | no | no | yes |
  | `*.ts,*.tsx,*.js,*.jsx` | 2 | no | no | no | no |

  Totals over the 75-root census: `.mjs` 73/75, `.md` 71/75, `.rs` 52/75,
  test `.mjs` files reviewed in only 42/75 roots (excluded in 33/75,
  plus in every global-fallback root). Pre-commit hook present in
  70/75 census roots; absent in 5 (`apt-dati-errati`,
  `cron-alloggiati-web`, `cron-alloggiati-web-u2`,
  `github-starred-portfolio`,
  `realme-GT-Master-edition-RMX3363GDPR_11_F.18_2024062021490080`).
- Checked-vs-inventory accounting: the pattern/hook state above was read
  for 75/75 census roots (100% of the maxdepth-4 `.gga` census under
  `/root/git` and `/root/.herdr/worktrees`; entries are checkout/worktree
  roots, so distinct upstream repositories are fewer). Two further roots
  without any `.gga` were sampled explicitly and are outside that
  denominator: this worktree (global profile; common-dir hook present in
  the main checkout) and the `pi-extensible-workflows` main checkout
  (`/root/git/personale/pi.dev/pi-extensible-workflows`: no `.gga`,
  `gga config` falls back to global, and still no pre-commit hook — the
  section E3 residual stands; its fork checkout does carry a resolving
  `.gga`). Repositories with no `.gga` elsewhere on the host, or outside
  the searched trees/depth, were not inventoried: "every repository" is
  therefore not proven by this census, only bounded by it.
- Test-file exclusion rationale: **absent — residual doc gap, not a
  recorded policy.** Searches of this tree, of the wave-2 commit
  `ce117cc`, and of both live config files found no statement that the
  `*.test.mjs`/`*.spec.mjs` exclusion is deliberate policy or why. Wave 1
  recorded the exclusion and left the decision open (A4, E2); wave 2
  recorded it as an unchanged residual (its F4: "`*.test.mjs` exclusion
  ... unchanged by wave 2") without adding a rationale; the global
  config comment above `EXCLUDE_PATTERNS` explains only GGA's
  explicit-suffix mechanics, not a policy reason, and the canonical `*`
  profile excludes no test files at all, so the tiers are inconsistent.
  This audit invents no policy: either record the rationale (and why the
  `*` tier differs) or remove the exclusion.

### F2. (b) Dated-evidence reproducibility: frozen replay proof

- In this tree: **absent.** `scripts/report.mjs` has no `--from-evidence`
  mode and `scripts/report.test.mjs` has no replay test (grep: zero
  hits). Section B3 therefore still describes this tree: `report.mjs`
  reads the live preflight cache, live public catalogs, and the wall
  clock, with no dated-snapshot input. Criterion 8 (report half) remains
  BLOCKED here.
- In the unmerged wave-2 commit `ce117cc` (not an ancestor of this HEAD):
  present, as two tests in `scripts/report.test.mjs`:
  1. `report freezes live inputs and --from-evidence replays
     byte-identically offline` — proves a live run freezes
     `metadata.json`, `snapshot.json`, `catalogs.json`, and
     `preflight-cache.json` into `inputs-<date>/`, and that replaying
     `--from-evidence <inputs-dir>` with every live input sabotaged
     (empty `PATH` bin, empty agent dir, missing preflight cache, bogus
     `GGA_PROVIDER`) reproduces the snapshot-fed original byte-for-byte
     (`Buffer.equals` assertion), and that a second same-day live run does
     not overwrite the first frozen snapshot.
  2. `report --from-evidence fails closed when the evidence dir is
     missing` — proves missing, incomplete, and argument-less evidence
     dirs exit non-zero, write no output, and print the
     `missing metadata.json ... cannot replay offline` error.
  Wave 2 recorded `npm test` at 423 pass (421 baseline + these 2); this
  audit did not re-run them (the code is not in this tree), and neither
  wave replayed a real host `inputs-<date>` directory — the proof is the
  hermetic fixture test only.
- Unchanged and re-verified here: the site half of criterion 8. Two
  scratch rebuilds (`PAGES_SOURCE_DIR=reports`, outputs under `/tmp`)
  both printed `pages build: 44 files, 100 routes, 38 reports` and
  `diff -rq` reported no differences.

### F3. Residuals carried out of #20

1. Frozen replay is not in this tree: merge `ce117cc` (or land its
   `report.mjs`/`report.test.mjs` changes) before claiming criterion 8;
   reconcile the duplicate "## F" appendix lettering between that commit
   and this one. Even then, replay of a real host inputs dir remains
   unproven (hermetic fixture only), and frozen inputs are host-local
   (`<userReportsDir>/inputs-<date>/`), not committed dated evidence.
2. No recorded rationale for the test-file exclusion (F1): record the
   policy or drop the exclusion; until then "every change" is not met
   for the 52 tracked `*.test.mjs` files in this repo under the global
   tier (they are covered only where the `*` profile applies, e.g. the
   main checkout).
3. Census-wide gaps remain: `.md` missing in 4/75 roots, `.mjs` in 2/75,
   `.rs` in 23/75 (the 17-root no-`*.rs` global copy was not updated by
   the global-profile edit); `.json`/`.yml` tracked types are still
   outside the global tier (covered only by the `*` tier and the two
   `*.mjs,*.md,*.yaml,*.yml` roots).
4. Hooks absent in 5/75 census roots, and the `pi-extensible-workflows`
   main checkout still has neither `.gga` nor a pre-commit hook (E3
   stands); repositories without `.gga` outside the census were not
   inventoried, so "every repository" remains unproven beyond the
   bounded census.
5. NOT RUN by this audit: the wave-2 replay tests (code absent here), a
   live GGA review pass (property of the commit-hook event), live
   `report.mjs`/`weekly-refresh.mjs` runs, and `skill-parity --refresh`
   (criterion 7 unchanged from B4).

## H. Appendix — residual completion (2026-12-11)

Residual completion for ticket #20 on this host, after PRs #161-178
(brief baseline: 437 tests). Host edits were limited to the global GGA
config backup and hook installs below; nothing was committed in any
host repository, and no tracked file in a host repository was edited.
This appendix is the only repository change.

### H1. Global profile: `*.jsx` present alongside `*.rs`

- Backup first: `/root/.config/gga/config.bak-pre-jsx-20261210`
  (`cp -a`; `cmp` against the live config: identical, 719 bytes).
- At execution time `FILE_PATTERNS` already contained `*.jsx` next to
  `*.rs`, so no line edit was needed or made; claiming a one-line diff
  would be false. Verified after the backup with `gga config`
  (ANSI-stripped):

```
  Global:  /root/.config/gga/config
  Project: Not found
  FILE_PATTERNS:     *.ts,*.tsx,*.js,*.jsx,*.mjs,*.md,*.py,*.go,*.rs
```

  The line in the file is
  `FILE_PATTERNS="*.ts,*.tsx,*.js,*.jsx,*.mjs,*.md,*.py,*.go,*.rs"`.

### H2. Missing pre-commit hooks: standard-mechanism installs

Method: the inventory's established mechanism is
`/root/git/personale/pi.dev/pi-dotenv/agents/gga-pi/init-repo.sh`
(read in full before any run; it offers no dry-run mode). It links
`.gga` to the canonical profile, links `agents/gga-pi/`, runs
`gga install` if the hook is absent, and rewrites the hook to the
265-byte bridge form. Effective hook state was evaluated per root via
`git rev-parse --path-format=absolute --git-common-dir` plus
`hooks/pre-commit` (executable), or `core.hooksPath` where set — not
by `.git/hooks` file presence alone (worktrees share the common dir).
Before the repairs, the `.gga` census (H3, census A) had 5 roots
without an effective hook and 70/75 with one.

Installed (2 roots), run as `init-repo.sh <root>` without `--replace`
(exit 0, `Initialized shared GGA profile in <root>`); before: hook
absent; after: hook present, executable (`-rwxr-xr-x`, 265 bytes,
bridge form calling `agents/gga-pi/run-gga.sh` else `gga run`):

| Root | `.gga` (resolvable before) | Hook path after |
|---|---|---|
| `/root/git/personale/github-starred-portfolio` | symlink to canonical `*` profile | `/root/git/personale/github-starred-portfolio/.git/hooks/pre-commit` |
| `/root/git/personale/realme-GT-Master-edition-RMX3363GDPR_11_F.18_2024062021490080` | symlink to canonical `*` profile | `/root/git/personale/realme-GT-Master-edition-RMX3363GDPR_11_F.18_2024062021490080/.git/hooks/pre-commit` |

Mechanism collateral in those 2 roots, recorded plainly: an untracked
`agents/gga-pi` symlink to the pi-dotenv bridge (shown as `?? agents/`
in `git status`); no tracked file was modified and nothing was
committed in either repository.

Not installed (3 census-A roots), with evidence:

| Root | Why not installed via the standard mechanism |
|---|---|
| `/root/git/personale/apt/cron-alloggiati-web` | `.gga` is a tracked regular file (258-byte `*.rs` variant; `git ls-files --error-unmatch .gga` succeeds). `init-repo.sh` without `--replace` exits 2 before touching any hook — `.gga profile already exists: ... (use --replace to preserve it as a .local backup)` — verified, no `agents/` created, hook still absent. `--replace` would replace the tracked `.gga` with the `*` symlink, i.e. edit a tracked file, which this ticket forbids. |
| `/root/git/personale/apt/cron-alloggiati-web-u2` | Worktree sharing `cron-alloggiati-web`'s common dir (same hook path above) and the same tracked-`.gga` constraint in that repository; one hook install there would cover both roots but is blocked by the same reason. Its own `.gga` resolves and covers `.mjs`/`.md`/`.rs`. |
| `/root/git/personale/apt/apt-dati-errati` | Not a repository root of its own: no `.git` entry, and `git -C <root> rev-parse --show-toplevel` is `/root/git` (the `/root/git` meta-repository). `init-repo.sh` resolves the repository root the same way, so it would act on `/root/git`, not on this root. Effective hook evaluated at `/root/git/.git/hooks/pre-commit`: absent. Flagged residual; its stock `.ts`-only `.gga` also lacks `.mjs`/`.md`/`.rs` (H3). |

### H3. Effective-coverage recount AFTER repairs

Recount script (bounded, run after H1/H2):
`find /root/git /root/.herdr/worktrees -maxdepth 4 -name .gga` for
census A and `-name .git` for census B; per root, effective
`FILE_PATTERNS`/`EXCLUDE_PATTERNS` = last non-comment assignment in
the resolved `.gga` (symlink target read through the link), falling
back per missing key to the global `/root/.config/gga/config`, and to
global entirely when `.gga` is absent/dangling; `*` covers every
extension. Effective hook = `core.hooksPath/pre-commit` if
`core.hooksPath` is set, else `<git-common-dir>/hooks/pre-commit`,
must be a file and executable. Parser spot-checked against
`gga config` in four tier-representative roots (`*` root:
`github-starred-portfolio`; global fallback:
`pi.dev/pi-extensible-workflows`; no-`.mjs` root:
`ref/router-for-me/CLIProxyAPI`; no-`.md` root:
`setup-ai/directives` worktree) — all agreed.

Census A — `.gga` roots (comparable to appendix G; 75 roots, 0
dangling symlinks):

```
mjs=73 md=71 rs=52 test_mjs=42 hook=72
tiers:
   38  *
   17  *.ts,*.tsx,*.js,*.jsx,*.mjs,*.md,*.py,*.go        (no *.rs)
    8  *.ts,*.tsx,*.js,*.jsx,*.mjs,*.md,*.py,*.go,*.rs   (global incl. *.rs)
    6  *.ts,*.tsx,*.js,*.mjs,*.py,*.go,*.rs,*.md
    2  *.mjs,*.md,*.yaml,*.yml
    2  *.sh,*.ps1,*.mjs,*.js                              (no *.md)
    2  *.ts,*.tsx,*.js,*.jsx                              (no *.mjs/*.md/*.rs)
```

Hook count moved 70 -> 72/75 with the two installs in H2. Still
absent in exactly the 3 blocked roots of H2.

Census B — `.git`-entry roots (supplementary; 164 roots, i.e. every
checkout/worktree top at maxdepth 4, including roots with no `.gga`
falling back to the global tier; entries are roots, distinct
upstream repositories are fewer):

```
mjs=163 md=161 rs=142 test_mjs=42 hook=121
no-hook roots: 43 (full list in the recount output retained with
the work papers; the 2 census-A blocked roots
apt/cron-alloggiati-web{,-u2} are among them, plus 3 stale
worktree entries whose gitdir points at an absent /tmp path and
7 herdr worktree roots under 3 main checkouts
(pi-companion, pi-skill-fit, proxmox-remote-operations-playbook)
whose shared common-dir main checkout itself has no hook)
```

Counting rule for `test_mjs`: `.mjs` covered and
`EXCLUDE_PATTERNS` contains none of `*.test.mjs`, `*.spec.mjs`,
`*.test.*`, `*.spec.*`.

Flagged roots — effective `.mjs` or `.md` coverage still absent:

| Root | Missing | Effective patterns |
|---|---|---|
| `/root/git/personale/apt/apt-dati-errati` | `.mjs`, `.md` (and `.rs`) | `*.ts,*.tsx,*.js,*.jsx` |
| `/root/git/ref/router-for-me/CLIProxyAPI` | `.mjs`, `.md` (and `.rs`) | `*.ts,*.tsx,*.js,*.jsx` |
| `/root/.herdr/worktrees/setup-ai/directives` | `.md` (and `.rs`) | `*.sh,*.ps1,*.mjs,*.js` |
| `/root/.herdr/worktrees/setup-ai/worktree-issue` | `.md` (and `.rs`) | `*.sh,*.ps1,*.mjs,*.js` |

In census B the same roots minus `apt-dati-errati` (not a `.git`
root) are the only `.mjs`/`.md` gaps: `.mjs` absent in 1/164
(`CLIProxyAPI`), `.md` absent in 3/164 (above minus apt-dati).
`.rs` remains absent in 23/75 census-A roots (22/164 in census B):
the 17-root no-`*.rs` global-copy tier was not rewritten by this
ticket (host edits were authorized only for the global config and
hook installs).

Residual hook absence beyond census A: census-B roots without an
effective hook and without a resolvable `.gga` were not installed
(the ticket's eligibility rule) — including the
`pi.dev/pi-extensible-workflows` main checkout, which still has
neither `.gga` nor hook (patterns fall back to global, so
`.mjs`/`.md`/`.rs` are pattern-covered but never hook-fired). Full
census-B no-hook list (43): `.herdr/worktrees/gga-upstream`,
`pi-companion/{docs-archify-readme,fix-companion-typecheck}`,
`pi-skill-fit/docs-archify-readme`,
`proxmox-remote-operations-playbook/{brave-river-de40,dev,worktree-paperless-second-brain-media,worktree-reactive-thinker}`,
`repo/pi-extensible-workflows-run-a-{725b98e10499b98f,eab701326de211b6,ec7faa09648e5354}`
(stale gitdirs), `/root/git` (meta-repo), fork checkouts
`Gentleman-Programming/{engram,gentle-ai,gentle-shell,gentleman-guardian-angel}`,
`boadij/pi-herdsman`, `darkrei08/pi-tool-display`, `earendil-pi`,
`elie222/rakazo`, `michaelmjhhhh/pi-atelier`,
`vekexasia/pi-high-availability`, `/root/git/heeler-pr816`
(worktree of a herdr plugin checkout), `local/pi-codex-image`,
`personale/cv-kit`, `personale/pr-agent`,
`personale/pr-worktrees/pi-{codex-image-pr1,high-availability-pr36}`,
`personale/proxmox-remote-operations-playbook`, and ref checkouts
`Gentleman-Programming/{Gentleman.Dots,gentle-ai-community-docs,gentleman-guardian-angel,gentleman-kanagawa-blur}`,
`thonean/pi-context-hint`, `vekexasia/{dotenv,pi-extensible-workflows}`,
plus `personale/pi.dev/{pi-companion,pi-extensible-workflows,pi-skill-fit,pi-upstream,taskview-stack}`
and the 2 blocked census-A cron roots.

### H4. Test-exclusion policy (recorded rationale)

The global tier excludes `*.test.mjs`/`*.spec.mjs` deliberately:
the CI suite (437 tests at the brief baseline, including hermetic
unit/compat/smoke tests) gates every test file on each commit, so
per-file AI review is reserved for shipped code and docs. Canonical
`*-profile` repositories have no test exclusion: there, test files
are reviewed per-file as well. Both tiers coexist by design; the
recount above reports shipped-`.mjs` coverage and test-`.mjs`
coverage as separate columns (`test_mjs=42` in both censuses) so the
difference stays visible rather than absorbed into one number.

### H5. Verification and NOT RUN

- `gga config`: `FILE_PATTERNS: *.ts,*.tsx,*.js,*.jsx,*.mjs,*.md,*.py,*.go,*.rs` (H1).
- Recount script/output: H3 (run after repairs; `hook=72` in census A).
- `npm run package:check`: exit 0 (`package metadata check passed`).
- Repository diff: only this appendix in
  `references/research/2026-12-10-verifiability-audit.md`; no code
  changes.
- NOT RUN: a live GGA review pass (the commit hook event is subject
  to the GGA outage protocol), the full `npm test` suite (docs-only
  change; `package:check` run instead), `init-repo.sh --replace`
  anywhere, and any live report/weekly-refresh/skill-parity run.
  No authenticated endpoint was contacted and no health-probe was
  run. Secrets: none read, printed, or committed; only config
  paths, pattern lists, and counts appear above.

## I. Appendix — final host completion (2026-12-11)

Final completion wave for ticket #20 (brief baseline: `dev`, 448 tests).
The operator authorized completing tracked `.gga` edits in his own
repos/clones this wave: backups first, verify after each step, no
commits in host repositories (working-tree edits below are left for
their owners), except the upstream ref clone skip in I3. This appendix
is the only repository change. Host census had drifted slightly since
appendix H (census A 75 -> 76 entries before this wave, one new
`cron-alloggiati-web/docs-archify-readme` herdr worktree sharing the
cron common dir); before/after counts below use this wave's own
pre-repair recount as the baseline, with appendix H quoted for
comparison where it differs.

### I1. Hookless census-A roots: installs and one skip

Mechanism (as in H2): `init-repo.sh` from pi-dotenv, read in full.
Backups first per root (`cp -a <root>/.gga
<root>/.gga.bak-pre-final-20261210`). `--replace` used only where a
blocker was proven (see apt-dati-errati bridge below).

| Root | Tree state before | Action | Verified after |
|---|---|---|---|
| `/root/git/personale/apt/apt-dati-errati` | Not a repo root: `git rev-parse --show-toplevel` = `/root/git` (meta-repo, `.gitignore` `/*/`; status clean). No `/root/git/.gga`, no hook in `/root/git/.git/hooks` | DONE at toplevel `/root/git`: nested `.gga` backed up to `.bak-pre-final-20261210`; first installer run (no `--replace`, arg = apt-dati-errati) created resolving `/root/git/.gga` symlink then exited 2 at the bridge link — `/root/git/agents/gga-pi` was a pre-existing DANGLING symlink to the removed `../personale/pi.dev/dotenv/agents/gga-pi`. Second run with `--replace` (blocker proven by the exit-2 evidence) backed that link up to `agents/gga-pi.local`, relinked it to `../personale/pi.dev/pi-dotenv/agents/gga-pi`, installed the hook. Exit 0 | Hook `/root/git/.git/hooks/pre-commit` executable (`-rwxr-xr-x`, 265 bytes, bridge form); `/root/git/.gga -> personale/pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` resolves; `gga config` in `/root/git`: `Project: .gga`, `FILE_PATTERNS: *`. Meta-repo status after: only `?? .gga` (agents/ is ignored) |
| `/root/git/personale/apt/cron-alloggiati-web` | DIRTY in tracked files beyond `.gga` (`M backend, cli, contracts/{errors.md,openapi.json,validate.py}, contracts/schemas/job-state.schema.json, docs/.../13-vector-search.md, frontend, infra, worker`, plus one untracked wayfinder doc) | SKIPPED as installer target (ticket rule: dirty tracked tree beyond `.gga`) | Its `.gga` file was not touched; hook now present anyway via the shared common dir (next row). Status after unchanged (same dirty list) |
| `/root/git/personale/apt/cron-alloggiati-web-u2` | Clean; worktree sharing `cron-alloggiati-web`'s common dir; tracked `.gga` file resolving, patterns already cover `.mjs`/`.md`/`.rs` | DONE: backup sibling made, then `init-repo.sh --replace` (inventory/H2 prove the tracked file `.gga` is the blocker for the installer). Installer backed the displaced file up to `.gga.local` itself | `.gga -> ../../pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga` resolves; hook `/root/git/personale/apt/cron-alloggiati-web/.git/hooks/pre-commit` executable (265 bytes) — covers the main checkout and the `docs-archify-readme` herdr worktree (same common dir) too; `gga config` in `-u2`: `*`. Status after: ` T .gga`, `?? .gga.bak-pre-final-20261210`, `?? .gga.local`, `?? agents/` |

### I2. `pi-extensible-workflows` main checkout

| Root | Tree state before | Action | Verified after |
|---|---|---|---|
| `/root/git/personale/pi.dev/pi-extensible-workflows` | Clean; no `.gga`, no hook (E3 residual) | DONE: `init-repo.sh <root>` (no `--replace` needed; nothing to back up) — created `.gga` symlink in the same relative style as the repaired siblings, untracked `agents/gga-pi` bridge symlink, and the hook via `gga install` + bridge rewrite. Exit 0 | `.gga -> ../pi-dotenv/agents/gga-pi/profiles/reviewer.gga` resolves; hook executable (265 bytes); `gga config`: `Project: .gga`, `FILE_PATTERNS: *`, canonical excludes. Status after: `?? .gga`, `?? agents/` |

### I3. Local `.gga` files lacking `*.rs`: widen by appending `*.rs`

Rule applied per file: backup `cp -a .gga .gga.bak-pre-rs-20261210`
first, edit only where `git status --porcelain -- .gga` was empty,
preserve format/quoting exactly (only the last non-comment quoted
`FILE_PATTERNS="..."` line gains `,*.rs`; a diff check against the
backup confirmed exactly one line changed per file). No commits made
in any of these repositories; each edited file shows `M .gga` in its
worktree status for its owner. 22/23 files done:

- DONE `*.rs` appended (17 global-copy files in herdr
  `pi-herdr-orchestration` worktrees): `archify-readme`, `dev`,
  `docs-archify-readme`, `eahg-01`, `eahg-02`, `eahg-05`,
  `release-1.10.0`, `ticket-241-args-guard`, `ticket-242-review-scope`,
  `ticket-243-execution-graph-observability`, `ticket-244-repo-memory`,
  `ticket-245-supervision-attach`, `ticket-246-live-visibility`,
  `ticket-247-run-history`, `ticket-260-test-changed`,
  `ticket-261-withworktree-capability`, `worktree-dev` — each
  `*.ts,*.tsx,*.js,*.jsx,*.mjs,*.md,*.py,*.go` ->
  `*.ts,*.tsx,*.js,*.jsx,*.mjs,*.md,*.py,*.go,*.rs`
  (all under `/root/.herdr/worktrees/pi-herdr-orchestration/`).
- DONE `*.rs` appended (2 YAML/Node files, same herdr tree):
  `master-orchestration-reconciliation`, `worktree-calm-cloud-51c9` —
  `*.mjs,*.md,*.yaml,*.yml` -> `*.mjs,*.md,*.yaml,*.yml,*.rs`.
- DONE `*.rs` appended: `/root/git/personale/apt/apt-dati-errati`
  (nested ignored file; `*.ts,*.tsx,*.js,*.jsx` ->
  `*.ts,*.tsx,*.js,*.jsx,*.rs`; status for the file empty before and
  after because the meta-repo ignores it — see I5 residual).
- SKIPPED: `/root/git/ref/router-for-me/CLIProxyAPI` — upstream
  ref clone (read-only reference): no hook/profile edit, by ticket
  rule. Also independently ineligible: its `.gga` is untracked
  (`?? .gga`), so the clean-for-file rule fails too. Its effective
  patterns stay `*.ts,*.tsx,*.js,*.jsx` (I5).

### I4. setup-ai worktrees missing `.md`: widened (`*.md`, `*.rs`)

Both effective profiles are local tracked files, clean for `.gga`
before the edit, so the I3 rules apply (backup
`.gga.bak-pre-rs-20261210` per file, quoted line only):

| Root | Before | After | Status after |
|---|---|---|---|
| `/root/.herdr/worktrees/setup-ai/directives` | `*.sh,*.ps1,*.mjs,*.js` | `*.sh,*.ps1,*.mjs,*.js,*.md,*.rs` | `M .gga` |
| `/root/.herdr/worktrees/setup-ai/worktree-issue` | `*.sh,*.ps1,*.mjs,*.js` | `*.sh,*.ps1,*.mjs,*.js,*.md,*.rs` | `M .gga` |

Spot-check after (`gga config` in `setup-ai/directives`):
`FILE_PATTERNS: *.sh,*.ps1,*.mjs,*.js,*.md,*.rs`,
`EXCLUDE_PATTERNS: logs/*,*.log,*.jsonl` (unchanged).

### I5. Effective-coverage recount after repairs (census A+B)

Same methodology as H3 (last non-comment assignment in the resolved
`.gga`, per-key fallback to the global config, `*` covers all,
hook = executable `pre-commit` in the git common dir or
`core.hooksPath`). Recount script used for both the before and
after runs (`/tmp/recount.py` on this host; logic quoted here so
the numbers are reproducible):

```python
# census A: find /root/git /root/.herdr/worktrees -maxdepth 4 -name .gga
# census B: find ... -maxdepth 4 -name .git (roots; .gga read if present)
# per root: effective FILE_PATTERNS/EXCLUDE_PATTERNS = last non-comment
# assignment in resolved .gga, fallback per missing key to global
# /root/.config/gga/config; absent/dangling .gga -> global entirely.
# covers(ext): '*' in patterns or '*.ext' in patterns.
# test_mjs: .mjs covered and EXCLUDE_PATTERNS contains none of
#   *.test.mjs, *.spec.mjs, *.test.*, *.spec.*
# hook: core.hooksPath/pre-commit if set, else
#   <git-common-dir>/hooks/pre-commit, file + executable.
```

Before -> after (this wave's pre-repair recount -> post-repair):

| Census | n before -> after | mjs | md | rs | test_mjs | hook |
|---|---|---|---|---|---|---|
| A (`.gga` roots) | 76 -> 78 | 74 -> 76 | 72 -> 76 | 53 -> 77 | 42 -> 45 | 72 -> 78 |
| B (`.git` roots) | 166 -> 168 | 165 -> 167 | 163 -> 167 | 144 -> 167 | 42 -> 45 | 122 -> 129 |

Denominator notes: census A +2 entries are the `.gga` files this wave
created at real repo roots (`/root/git/.gga`,
`pi.dev/pi-extensible-workflows/.gga`, both `*` tier with hook);
`-u2` converted file->symlink without changing the count. Census B
drift (+2) is host worktree churn during the wave (new herdr
worktree roots appearing between recounts), not edits made here.
Post-repair census-A tiers:

```
mjs=76 md=76 rs=77 test_mjs=45 hook=78   (n=78, 0 dangling, 39/39 links resolve)
   41  *
   25  *.ts,*.tsx,*.js,*.jsx,*.mjs,*.md,*.py,*.go,*.rs
    6  *.ts,*.tsx,*.js,*.mjs,*.py,*.go,*.rs,*.md
    2  *.mjs,*.md,*.yaml,*.yml,*.rs
    2  *.sh,*.ps1,*.mjs,*.js,*.md,*.rs
    1  *.ts,*.tsx,*.js,*.jsx,*.rs          (apt-dati-errati nested file)
    1  *.ts,*.tsx,*.js,*.jsx               (CLIProxyAPI, skipped upstream)
```

Census B post-repair: `mjs=167 md=167 rs=167 test_mjs=45 hook=129`
(n=168); `.mjs`/`.md`/`.rs` gap in census B is only CLIProxyAPI.
Parser agreed with `gga config` in spot-checked roots after the
repairs (`pi-extensible-workflows` main, `cron-alloggiati-web{-u2}`,
`/root/git`, `apt-dati-errati` nested, `setup-ai/directives`,
`pi-herdr-orchestration/dev`). Symlink resolution count:
`find ... -maxdepth 4 -name .gga -type l` = 39 links, 0 dangling;
`/root/.gga` resolves. The H4 test-exclusion policy is unchanged:
test `.mjs` review remains tier-dependent by design (`test_mjs`
45/78 in census A, 45/168 in census B — moved only because `-u2`
and the two new roots joined the no-test-exclusion `*` tier).

### I6. Residual roots (final) and destination verdict

Census-A pattern residuals (file-read, 2/78):

1. `/root/git/personale/apt/apt-dati-errati/.gga` — nested ignored
   file inside the `/root/git` meta-repo, `*.ts,*.tsx,*.js,*.jsx,*.rs`
   after I3: still lacks `.mjs`/`.md` when GGA runs with that
   directory as cwd (nearest `.gga` wins; `gga config` there shows
   the nested list). The actual repo toplevel `/root/git` now has
   the canonical `*` profile + hook (I1), so commits at the toplevel
   are covered; the nested file is not a repo root and the
   installer cannot target it. Fixing it means replacing/widening
   that nested file beyond this wave's `*.rs` rule — operator call.
2. `/root/git/ref/router-for-me/CLIProxyAPI/.gga` — upstream ref
   clone, deliberately untouched (I3): lacks `.mjs`/`.md`/`.rs`.

Census-A hook residuals: none (78/78 executable).

Census-B hook residuals (39/168 roots, outside this wave's scope:
roots without a resolvable `.gga` that were not census-A hookless
targets): `.herdr/worktrees/gga-upstream`,
`pi-companion/{docs-archify-readme,fix-companion-typecheck}`,
`pi-skill-fit/docs-archify-readme`,
`proxmox-remote-operations-playbook/{brave-river-de40,dev,worktree-paperless-second-brain-media,worktree-reactive-thinker}`,
`repo/pi-extensible-workflows-run-a-{725b98e10499b98f,eab701326de211b6,ec7faa09648e5354}`
(stale gitdirs), fork checkouts
`Gentleman-Programming/{engram,gentle-ai,gentle-shell,gentleman-guardian-angel}`,
`boadij/pi-herdsman`, `darkrei08/pi-tool-display`, `earendil-pi`,
`elie222/rakazo`, `michaelmjhhhh/pi-atelier`,
`vekexasia/pi-high-availability`, `/root/git/heeler-pr816`,
`local/pi-codex-image`, `personale/cv-kit`, `personale/pr-agent`,
`personale/pr-worktrees/pi-{codex-image-pr1,high-availability-pr36}`,
`personale/proxmox-remote-operations-playbook`, ref checkouts
`Gentleman-Programming/{Gentleman.Dots,gentle-ai-community-docs,gentleman-guardian-angel,gentleman-kanagawa-blur}`,
`thonean/pi-context-hint`, `vekexasia/{dotenv,pi-extensible-workflows}`,
and `personale/pi.dev/{pi-companion,pi-skill-fit,pi-upstream,taskview-stack}`.

Destination verdict recommendation: **not met** as written
("covers `.mjs` and `.md` in every repository"). Within this wave's
authorized scope every action completed except the two named
census-A file residuals above (one deliberate upstream skip, one
non-root nested file whose repo toplevel is repaired). Census-wide
the remaining gaps are exactly: CLIProxyAPI (patterns, upstream
skip), apt-dati-errati nested `.gga` (patterns, non-root), and the
39 census-B hookless roots listed above (pattern-covered by the
global tier where applicable, but never hook-fired). Reviewing
test files per-file also remains tier-dependent under the recorded
H4 policy. Repositories outside the maxdepth-4 census under
`/root/git` and `/root/.herdr/worktrees` remain uninventoried, as
in G/H.

### I7. Verification and NOT RUN

- `gga config` spot-checks after repairs: I1/I2 tables and I4
  (global tier unchanged: `*.ts,*.tsx,*.js,*.jsx,*.mjs,*.md,*.py,*.go,*.rs`).
- Symlink resolution: 39/39 census-A links resolve, 0 dangling;
  `/root/.gga` resolves.
- Hook executables spot-checked: `/root/git/.git/hooks/pre-commit`,
  `cron-alloggiati-web/.git/hooks/pre-commit`,
  `pi-extensible-workflows/.git/hooks/pre-commit` — all `-rwxr-xr-x`,
  265 bytes, bridge form.
- Recount script/output: I5 (script logic + before/after tables;
  run twice post-repair with identical counts).
- `npm run package:check` in this worktree: exit 0
  (`package metadata check passed`).
- Host working-tree edits left uncommitted for owners: 21 tracked
  `.gga` widenings (`M .gga` in 19 herdr `pi-herdr-orchestration`
  worktrees + 2 setup-ai worktrees), `-u2` ` T .gga` + backups +
  `?? agents/`, `pi-extensible-workflows` `?? .gga` + `?? agents/`,
  `/root/git` `?? .gga`; apt-dati nested widening is ignored by the
  meta-repo. Backups: `.gga.bak-pre-final-20261210` (cron-u2,
  apt-dati nested), `.gga.bak-pre-rs-20261210` (22 widened files),
  plus installer `.gga.local` / `agents/gga-pi.local` preserves.
- NOT RUN: a live GGA review pass (commit-hook event, GGA outage
  protocol applies), the full `npm test` suite (docs-only change;
  `package:check` run instead), any commit/push/merge/tag, and any
  live report/weekly-refresh/skill-parity or authenticated-endpoint
  run. No health-probe was run. Secrets: none read, printed, or
  committed; only paths, pattern lists, and counts appear above.
