# Verifiability inventory for ticket #20 (2026-12-10)

Ticket #20 (`darkrei08/pi-model-fit`, "Wayfinder map: pi-model-fit verifiability
and review harness"), destination quoted in
`references/research/2026-12-10-verifiability-audit.md`:

> The skill's recommendations are reproducible from dated evidence, and every
> change to the skill is reviewed by a harness that covers `.mjs` and `.md` in
> every repository.

This document is the read-only inventory behind that audit: (1) GGA config
truth on this host, (2) every live input of `scripts/report.mjs` with
`file:line` cites, and (3) the exact host-edit command list for wave 2. No
host state was changed to produce it. Baseline: `dev cbef7d8` (421 tests per
brief). Secrets are not quoted; only paths, pattern lists, provider layer
names and counts appear.

Key counts, up front:

| Key count | Value |
| --- | --- |
| Primary pattern gap in the global profile | 1 pattern (`*.rs` missing; 11 tracked extension types / 74 tracked files uncovered in total, see T1) |
| Dangling `.gga` symlinks (repo-root census) | 27 of 36 links (plus `/root/.gga`, a 28th outside the census roots) |
| `report.mjs` live-input classes | 14 (T5), including 6 catalog fetches from 3 sources |
| `.gga` entries at repo roots in scope | 74 (38 regular files, 36 symlinks) |

## 1. GGA config truth

### 1.1 Global profile (effective where no project `.gga` resolves)

`/root/.config/gga/config` (714 bytes, Dec 1), confirmed identical by
`gga config` (GGA v2.10.1, binary `/usr/local/bin/gga` behind the
`/root/.local/bin/gga` wrapper that prepends the pi-dotenv `kilo` bridge shim
to `PATH`):

```
PROVIDER="kilo:reviewer-model"
FILE_PATTERNS="*.ts,*.tsx,*.js,*.jsx,*.mjs,*.md,*.py,*.go"
EXCLUDE_PATTERNS="*.test.ts,*.test.tsx,*.spec.ts,*.spec.tsx,*.test.js,*.test.jsx,*.test.mjs,*.spec.mjs,*.spec.js,*.spec.jsx,*.d.ts,dist/*,build/*,node_modules/*,.worktrees/*,*.log,*.jsonl"
RULES_FILE="AGENTS.md"
STRICT_MODE="true"
TIMEOUT="900"
```

History preserved on disk next to it: `config.pre-mjs` (same provider,
patterns without `*.mjs`/`*.md`, `TIMEOUT="300"`) and
`config.bak-20261030-171303` (`PROVIDER="claude"`, pre-root-capable profile).
`/root/.config/gga/AGENTS.md` is the global rules file.

### 1.2 Where the brief's `*.rs` pattern list actually lives

The brief states live hook output showed
`*.ts,*.tsx,*.js,*.mjs,*.py,*.go,*.rs,*.md`. That exact list is real, but it
is **not** the global profile: it is the untracked regular file
`/root/.herdr/worktrees/pi-model-fit/dev/.gga` (258 bytes), and `gga config`
run in that worktree reports `Project: .gga` with those patterns,
`EXCLUDE_PATTERNS="*.test.*,*.spec.*,*.d.ts,node_modules/*,.worktrees/*"`,
`TIMEOUT="300"`. This resolves the prior audit's discrepancy A2: the list
came from a per-worktree `.gga` file, not from any config the audit searched.
The same 258-byte file (hash `9240dda9`) sits at 5 repo roots in scope
(T3). Three checkouts of this one repository therefore run three profiles:

| Checkout | `.gga` state | Effective `FILE_PATTERNS` | `gga config` Project |
| --- | --- | --- | --- |
| Isolated workflow worktree (this run) | absent | global (T1) | `Not found` |
| `/root/.herdr/worktrees/pi-model-fit/dev` | regular file, `*.rs` variant, `TIMEOUT=300` | `*.ts,*.tsx,*.js,*.mjs,*.py,*.go,*.rs,*.md` | `.gga` |
| `/root/git/personale/pi.dev/pi-model-fit` | dangling symlink (T4) | global (T1) | `Not found` |

### 1.3 T1 - Global patterns vs destination needs

Destination need: every `.mjs` and `.md` change reviewed, in every
repository; this repository's tracked tree (369 files at `cbef7d8`) is the
concrete denominator.

| Extension | Tracked files | Global `FILE_PATTERNS` | Effective review under global |
| --- | ---: | --- | --- |
| `.md` | 181 | yes | reviewed |
| `.mjs` | 111 (52 of them `*.test.mjs`/`*.spec.mjs`) | yes | 59 reviewed; 52 excluded by `EXCLUDE_PATTERNS` |
| `.ts` | 1 (`extensions/pi-model-fit.ts`) | yes | reviewed |
| `.go` | 1 | yes | reviewed |
| `.py` | 1 | yes | reviewed |
| `.rs` | 1 (`references/benchmarks/native-2026-12-10/rust/main.rs`) | **no** | **not reviewed - the one primary gap** |
| `.json` | 46 | no | not reviewed |
| `.yml` | 4 | no | not reviewed |
| `.gz` | 8 | no | not reviewed |
| `.jsonl` | 3 | no (also explicitly excluded) | not reviewed |
| `.diff` | 3 | no | not reviewed |
| `.gitignore` / `.gitattributes` | 4 | no | not reviewed |
| `.svg`, `.service`, `.timer`, extensionless (`LICENSE`, `rpeort`) | 5 | no | not reviewed |

Totals: global patterns match 295 of 369 tracked files; after the test
exclusions, 243 are actually reviewable (295 - 52). Uncovered: 74 files,
11 extension types. The `*.rs` variant (T3) matches 296 (adds the one `.rs`
file, drops `*.jsx`, of which this repo tracks none) with the same 52 test
exclusions. The canonical shared profile `FILE_PATTERNS="*"` (T3) matches
everything except `.git/*,node_modules/*,.worktrees/*,*.log,*.jsonl` - and,
unlike both lists above, it does **not** exclude tests.

### 1.4 T2 - Test exclusions: where defined

Test exclusions exist in exactly two places: the global `EXCLUDE_PATTERNS`
and per-repo `.gga` files. There is no `.ggaignore` or equivalent (bounded
`find -name '.gga*' ! -name '.gga'` under both roots returns only
`.gga.local` backups, T3 note). Three different definitions coexist:

| Profile | Test exclusion | Effect on `.test.*` |
| --- | --- | --- |
| Global (and its 17 verbatim copies, T3) | enumerated: `*.test.ts,*.test.tsx,*.spec.ts,*.spec.tsx,*.test.js,*.test.jsx,*.test.mjs,*.spec.mjs,*.spec.js,*.spec.jsx` | JS/TS tests excluded; a future `*.test.py` / `*_test.go` would be reviewed |
| Herdr `*.rs` variant (5 files, T3) | `*.test.*,*.spec.*` | every test file of every extension excluded, timeout only 300s |
| Canonical `*` profile (pi-dotenv `reviewer.gga`) | none for tests | tests reviewed; only `.git/*,node_modules/*,.worktrees/*,*.log,*.jsonl` excluded |

### 1.5 T3 - Per-repo `.gga` census

Method: `find /root/.herdr/worktrees /root/git -maxdepth 4 -name .gga`.
Maxdepth 4 is the repo-root depth in both trees
(`/root/git/personale/pi.dev/<repo>/.gga` and
`/root/.herdr/worktrees/<repo>/<worktree>/.gga`). The literal
`-maxdepth 3` from the brief returns 45 entries (29 files, 16 links,
9 dangling) but structurally misses every `pi.dev` repository; the
maxdepth-4 census below is the complete repo-root set: **74 entries -
38 regular files, 36 symlinks (9 resolve, 27 dangle)**. A maxdepth-5 scan
adds only 10 nested non-root files (`.gga` copies inside
`cron-alloggiati-web{,-u2}/<subdir>/`), excluded here. `/root/.pi/agent`
has no `.gga`; `/root/.gga` is a dangling symlink outside the census roots
(T4).

Regular-file variants (last `FILE_PATTERNS=` line wins; several files carry
the stock GGA template comments with example patterns):

| Variant | `FILE_PATTERNS` | Excludes (tests) | Timeout | Count | Where (examples) |
| --- | --- | --- | ---: | ---: | --- |
| Global copy | `*.ts,*.tsx,*.js,*.jsx,*.mjs,*.md,*.py,*.go` | enumerated (T2) | 900 | 17 | 17 of 19 herdr `pi-herdr-orchestration` worktrees |
| Herdr `*.rs` | `*.ts,*.tsx,*.js,*.mjs,*.py,*.go,*.rs,*.md` | `*.test.*,*.spec.*` | 300 | 5 | herdr `pi-model-fit/dev` + `worktree-quiet-meadow-552d`, `cron-albo-pretorio/dev`, `cron-alloggiati-web`, `cron-alloggiati-web-u2` |
| YAML/Node narrow | `*.mjs,*.md,*.yaml,*.yml` | TS tests only | 300 | 2 | herdr `pi-herdr-orchestration/master-orchestration-reconciliation`, `worktree-calm-cloud-51c9` |
| Installer narrow | `*.sh,*.ps1,*.mjs,*.js` | none for tests | 900 | 2 | herdr `setup-ai/directives`, `worktree-issue` |
| Stock TS-only | `*.ts,*.tsx,*.js,*.jsx` | `*.test.ts,*.spec.ts,*.test.tsx,*.spec.tsx,*.d.ts` | 300 | 2 | `apt/apt-dati-errati`, `ref/router-for-me/CLIProxyAPI` |
| All files | `*` | none for tests | 900 | 2 | `pi.dev/setup-ai`, herdr `setup-ai/docs-archify-readme` |
| Partial (no `FILE_PATTERNS` key) | falls back to global (verified with `gga config` in `second-brain-backend`) | global | 900 (default shown) | 7 | `second-brain-{backend,shell,stack}`, `apt-cache-zot-integration`, `apt-zot-cache`, `cliproxy/cliproxy-store`, `data-research-stack-agent-reach` (all `PROVIDER="opencode:..."`, `STRICT_MODE=false`) |
| Partial (only `RULES_FILE`) | falls back to global (verified) | global | 900 | 1 | herdr `pi-data-search/fix-route-matrix` (`.gga` = `RULES_FILE="/root/.pi/agent/AGENTS.md"` only) |

Symlinks (36): 9 resolve, all to the canonical profile
`/root/git/personale/pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga`
(`PROVIDER="kilo:reviewer-model"`, `FILE_PATTERNS="*"`,
`EXCLUDE_PATTERNS=".git/*,node_modules/*,.worktrees/*,*.log,*.jsonl"`,
`TIMEOUT="900"`): `pi.dev/pi-dotenv` (main + 7 herdr worktrees) and
`pi.dev/pi-product-engineering`. The other 27 dangle (T4).

Note on `.gga.local`: 13 such files exist beside repos in scope. They are
**backups, not configuration**: pi-dotenv's `agents/gga-pi/init-repo.sh`
(`backup_path()`) moves a displaced `.gga` to `.gga.local` / `.gga.local.N`
when installing the shared profile, and stock `gga config` ignores them
(proof: `pi-data-search/.gga.local` says `PROVIDER="claude"` while
`gga config` there reports the global `kilo:reviewer-model`). Their contents
are a fossil record of superseded profiles, including the `*.rs` variant.

### 1.6 T4 - Dangling symlinks

Root cause: every dangling target names a `dotenv` directory that no longer
exists. Verified absent:
`/root/git/personale/pi.dev/dotenv` and `/root/git/personale/dotenv`
(`ls: cannot access ...: No such file or directory`). The live canonical
profile is under `pi-dotenv` (602 bytes, present). Effect: GGA silently
falls back to the global profile (`gga config` → `Project: Not found`),
verified in `pi-model-fit`, `pi-data-search` and `pi-herdr-orchestration`
personale checkouts.

Quoted proof (representative; every row below was checked the same way with
`ls -la` + `readlink` + `test -e`):

```
$ ls -la /root/.herdr/worktrees/pi-model-fit/dev/.gga
-rw-r--r-- 1 root root 258 Dec  1 18:48 /root/.herdr/worktrees/pi-model-fit/dev/.gga
$ ls -la /root/git/personale/pi.dev/pi-model-fit/.gga
lrwxrwxrwx 1 root root 45 Oct 28 16:50 /root/git/personale/pi.dev/pi-model-fit/.gga -> ../dotenv/agents/gga-pi/profiles/reviewer.gga
$ readlink /root/git/personale/pi.dev/pi-model-fit/.gga
../dotenv/agents/gga-pi/profiles/reviewer.gga
$ test -e /root/git/personale/pi.dev/pi-model-fit/.gga && echo EXISTS || echo DANGLING_MISSING
DANGLING_MISSING
$ ls -la /root/git/personale/pi.dev/pi-data-search/.gga
lrwxrwxrwx 1 root root 68 Oct 31 13:20 /root/git/personale/pi.dev/pi-data-search/.gga -> ../../../personale/pi.dev/dotenv/agents/gga-pi/profiles/reviewer.gga
$ ls -la /root/git/personale/pi.dev/pi-dotenv/.gga
lrwxrwxrwx 1 root root 35 Oct 30 12:39 /root/git/personale/pi.dev/pi-dotenv/.gga -> agents/gga-pi/profiles/reviewer.gga
$ ls -la /root/.gga
lrwxrwxrwx 1 root root 31 Dec  1 18:57 /root/.gga -> /root/git/personale/dotenv/.gga
```

All 27 dangling repo-root links (+ `/root/.gga`), grouped by intended
target shape (`reviewer.gga` = `agents/gga-pi/profiles/reviewer.gga`):

| # | Link | Stored target |
| ---: | --- | --- |
| 1 | `/root/.herdr/worktrees/apt-basilicata-osservatorio-automation/docs-archify-readme/.gga` | `../../../personale/pi.dev/dotenv/.../reviewer.gga` |
| 2 | `/root/.herdr/worktrees/pi-ext-roles/archify-readme/.gga` | `/root/git/personale/dotenv/.../reviewer.gga` |
| 3 | `/root/.herdr/worktrees/setup-ai/graphify-windows/.gga` | `../dotenv/.../reviewer.gga` |
| 4 | `/root/.herdr/worktrees/setup-ai/worktree-dev/.gga` | `../dotenv/.../reviewer.gga` |
| 5 | `/root/git/fork/Willxup/cpa-usage-keeper/.gga` | `../../pi.dev/dotenv/.../reviewer.gga` |
| 6 | `/root/git/fork/micio86dev/Engineering-Excellence/.gga` | `../../../personale/pi.dev/dotenv/.../reviewer.gga` |
| 7 | `/root/git/fork/microsoft/SkillOpt/.gga` | `../../../personale/pi.dev/dotenv/.../reviewer.gga` |
| 8 | `/root/git/fork/vekexasia/pi-ext-roles/.gga` | `../dotenv/.../reviewer.gga` |
| 9 | `/root/git/fork/vekexasia/pi-extensible-workflows/.gga` | `/root/git/personale/pi.dev/dotenv/.../reviewer.gga` |
| 10 | `/root/git/personale/apt/apt-basilicata-osservatorio-automation/.gga` | `../../../personale/pi.dev/dotenv/.../reviewer.gga` |
| 11 | `/root/git/personale/apt/apt-basilicata-osservatorio-backend-lerd/.gga` | `../../pi.dev/dotenv/.../reviewer.gga` |
| 12 | `/root/git/personale/apt/apt-basilicata-osservatorio-backend/.gga` | `../../../personale/pi.dev/dotenv/.../reviewer.gga` |
| 13 | `/root/git/personale/apt/apt-basilicata-osservatorio-frontend-echarts/.gga` | `../../pi.dev/dotenv/.../reviewer.gga` |
| 14 | `/root/git/personale/apt/apt-basilicata-osservatorio-frontend-readme/.gga` | `../../pi.dev/dotenv/.../reviewer.gga` |
| 15 | `/root/git/personale/apt/apt-basilicata-osservatorio-frontend/.gga` | `../../../personale/pi.dev/dotenv/.../reviewer.gga` |
| 16 | `/root/git/personale/apt/apt-basilicata-osservatorio/.gga` | `../../pi.dev/dotenv/.../reviewer.gga` |
| 17 | `/root/git/personale/apt/cron-albo-pretorio/.gga` | `/root/git/personale/dotenv/.gga` |
| 18 | `/root/git/personale/cliproxy/cliproxy-stack/.gga` | `../../pi.dev/dotenv/.../reviewer.gga` |
| 19 | `/root/git/personale/data-research-stack/.gga` | `../../../personale/pi.dev/dotenv/.../reviewer.gga` |
| 20 | `/root/git/personale/github-starred-portfolio/.gga` | `/root/git/personale/dotenv/.gga` |
| 21 | `/root/git/personale/media-distillation-toolkit/.gga` | `../../../personale/pi.dev/dotenv/.../reviewer.gga` |
| 22 | `/root/git/personale/pi.dev/pi-data-search/.gga` | `../../../personale/pi.dev/dotenv/.../reviewer.gga` |
| 23 | `/root/git/personale/pi.dev/pi-herdr-orchestration/.gga` | `../dotenv/.../reviewer.gga` |
| 24 | `/root/git/personale/pi.dev/pi-model-fit/.gga` | `../dotenv/.../reviewer.gga` |
| 25 | `/root/git/personale/polform/.gga` | `../../../personale/pi.dev/dotenv/.../reviewer.gga` |
| 26 | `/root/git/personale/realme-GT-Master-edition-RMX3363GDPR_11_F.18_2024062021490080/.gga` | `/root/git/personale/dotenv/.gga` |
| 27 | `/root/git/ref/HKUDS/CLI-Anything/.gga` | `../../../personale/pi.dev/dotenv/.../reviewer.gga` |
| +1 | `/root/.gga` (outside census roots) | `/root/git/personale/dotenv/.gga` |

### 1.7 Per-repo pre-commit hook presence

Hook checked at the git common dir (`git rev-parse --git-common-dir` +
`hooks/pre-commit`), `core.hooksPath` unset in every repo sampled. The
standard hook (265 bytes, identical in `pi-model-fit` and `pi-dotenv`):

```bash
#!/usr/bin/env bash
# ======== GGA START ========
# Gentleman Guardian Angel - Code Review
gga_pi="$(git rev-parse --show-toplevel)/agents/gga-pi/run-gga.sh"
if [ -x "$gga_pi" ]; then "$gga_pi" run || exit 1; else gga run || exit 1; fi
# ======== GGA END ========
```

(`setup-ai`'s hook is a 351-byte variant calling the pi-dotenv bridge +
`gga run --diff-only` directly.)

| Repository (`/root/git/personale/pi.dev/`) | `.gga` | Hook |
| --- | --- | --- |
| `pi-companion` | none | **none** |
| `pi-data-search` | dangling (#22) | yes |
| `pi-dotenv` | link, resolves (`*`) | yes |
| `pi-extensible-workflows` | none | **none** (note: the separate fork checkout `/root/git/fork/vekexasia/pi-extensible-workflows` does have a hook, on a different common dir) |
| `pi-herdr-orchestration` | dangling (#23) | yes |
| `pi-model-fit` | dangling (#24) | yes (also serves this isolated worktree via the shared common dir) |
| `pi-product-engineering` | link, resolves (`*`) | yes |
| `pi-skill-fit` | none | **none** |
| `pi-upstream` | none | **none** |
| `second-brain-backend` / `-shell` / `-stack` | partial files (T3) | yes |
| `setup-ai` | file (`*`) | yes (variant) |
| `taskview-stack` | none | **none** |

Total: 9 of 14 have the hook; 5 have neither `.gga` nor hook.

## 2. `report.mjs` input inventory

### 2.1 T5 - Every live input, with cites

`scripts/report.mjs` (687 lines at `cbef7d8`) has four CLI flags: `--out`,
`--json`, `--stdout`, and `--threshold-policy` (consumed inside the threshold
loader). There is no `--date`, snapshot, or replay flag. Live-input classes
(count = 14):

| # | Live input | Where read | Notes |
| ---: | --- | --- | --- |
| L1 | Wall clock (3 sites) | `report.mjs:67` `targetDateStr`, `report.mjs:181` `timestamp`, `sources.mjs:174` `accessedAt`; also `preflight.mjs:232` `generatedAt` / `:160` `expiresAt` | Determines output filename, both printed timestamps, catalog access date, cache freshness |
| L2 | `pi --list-models` probe | `report.mjs:167` `getInventorySnapshot()` → `inventory-snapshot.mjs:146` (`refresh = true` default) → `preflight.mjs:138` (`PI_BIN` env, `:133`) | Default `refresh=true` bypasses the fresh cache and re-probes every run; gateway catalog enters only through this Pi surface, never by direct HTTP from `report.mjs` |
| L3 | Preflight cache file | `preflight.mjs:214` / `inventory-snapshot.mjs:154`: `$PI_MODEL_PREFLIGHT_CACHE` else `$XDG_CACHE_HOME/pi-model-fit/preflight.json` else `~/.cache/pi-model-fit/preflight.json` | With `report.mjs` defaults this is a write target (atomic write `preflight.mjs:197-209`), not a read; it becomes the input only in a `refresh=false`/`cacheOnly` replay |
| L4 | HA config `ha.json` | `inventory-snapshot.mjs:155` / `preflight.mjs:215,30`: `$PI_MODEL_PREFLIGHT_HA_CONFIG` else `$PI_CODING_AGENT_DIR/ha.json` | Read on the probe path to build the failover matrix (`preflight.mjs:232`); also a credential source for plan detection (L10) - treat as secret-adjacent, snapshot only derived groups |
| L5 | Pi dir config keys: `models.json`, `auth.json` | `preflight.mjs:74-80` (configured provider names), `inventory-snapshot.mjs:106` (`loggedInProviders` = `auth.json` keys) | Only key names enter the report, never values |
| L6 | Workflow roles + settings | `inventory-snapshot.mjs:55-98`: `<piDir>/pi-ext-roles/roles/*.md` (`model:` lines) and `pi-ext-roles/settings.json` (`modelAliases`), legacy `pi-extensible-workflows/` fallback | `piDir` = `$PI_CODING_AGENT_DIR` else `~/.pi/agent` (`inventory-snapshot.mjs:143`) |
| L7 | Role-to-HA-group map | `report.mjs:304` → `role-routes.mjs:24`: `<piDir>/pi-ha-role-groups.json` | `{}` on any read failure |
| L8 | GGA provider source | `report.mjs:359` `$GGA_PROVIDER` else `.gga` `PROVIDER=` line under `inventory.piDir` or skill root (`report.mjs:322` `readGgaProvider`, consumed at `:359-361`) | Only the non-secret `PROVIDER` line is consumed |
| L9 | Bridge model listing (live exec) | `report.mjs:370`: `execFileSync(bridgeCommand, ["--list-models", provider])` (`kilo` for the `kilo:` bridge) | Result (`Bridge-listed`/`UNVERIFIED`/`UNKNOWN`) gates the GGA recommendation |
| L10 | Subscription plan detection | `report.mjs:172` `detectPlans()` → `plan.mjs:14` live `GET https://api.anthropic.com/api/oauth/profile` with the Anthropic token from `auth.json`/`ha.json` (`plan-status.mjs:22-27`); OpenAI plan decoded locally from the `openai-codex` token (`plan-status.mjs:29-37`) | One live authenticated fetch; only the plan enum (`max`/`pro`/org/`unknown`) reaches the report. **Forbidden to snapshot the token** |
| L11 | Public catalog fetches (6 URLs, 3 sources) | `report.mjs:178` `loadCatalogs()` → `sources.mjs:148-152`: `https://models.dev/api.json`, `https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json`, and `https://pi.dev/api/models/providers/{openai-codex,anthropic,google,opencode-go}` | URLs resolved from `references/source-index.json` ids `models-dev-api`, `litellm-model-price-map`, `pi-dev-provider-catalog-template` (`sources.mjs:11-22`, template at `:149`); 20s timeout, 16 MiB cap (`sources.mjs:25-26`); failures degrade to `unavailable`, so a replay must snapshot failures too |
| L12 | Prior dated reports (history) | `report.mjs:60-61,182-190`: user reports dir (`$PI_MODEL_FIT_REPORTS_DIR` else `$XDG_CACHE_HOME/pi-model-fit/reports`, `lib/state-paths.mjs:24-29`) merged with legacy package `reports/`; `history.mjs:19-26` reads the newest 2 dated `.md` per dir before `currentDate` | Whole prior report files are parsed for role rows |
| L13 | Environment scalars | `report.mjs:481` `$WEEKLY_REFRESH_OUTCOME` (JSON, `lib/weekly-refresh-outcome.mjs:parseOutcomeEnv`); `$GGA_PROVIDER` (L8); `$PI_MODEL_FIT_THRESHOLD_POLICY` / `--threshold-policy` (`report.mjs:115`, `threshold-policy.mjs:24-31`) | Outcome section printed verbatim when present |
| L14 | Host environment probes | `report.mjs:485` `process.version`; `:98` `git rev-parse --show-toplevel` (output-path containment, refusal-only); `inventory-snapshot.mjs:105,108-111` `hasCommand` for pi/claude/codex/opencode/gemini + package-dir existence (JSON output only); `lib/table.mjs:5-13` `terminalWidth()` = `process.stdout.columns` else 100 (benchmark section wrapping); no-arg `toLocaleString()` number formatting in the budget table | Byte-identity needs the same Node version string, a non-TTY stdout (width 100) or pinned columns, and the same ICU/locale |

Explicit non-input: **usage logs are not read.** No keeper/usage-log path is
touched anywhere in the `report.mjs` transitive closure (no matches for
usage/keeper/observed-usage in `report.mjs`, `sources.mjs`, `preflight.mjs`,
`inventory-snapshot.mjs`, `plan*.mjs`, `history.mjs`, `benchmark.mjs`,
`threshold-policy.mjs`, `role-routes.mjs`). `scripts/weekly-refresh.mjs`
writes observed-usage evidence separately; it is not a report input.

Committed (static) inputs, for completeness: `references/threshold-policy.json`
(via L13 path resolution), `references/source-index.json`,
`references/parameter-index.json`, `references/provider-index.json`
(`report.mjs:117-122`), and the code itself. `buildBenchmarkSnapshot`
(`benchmark.mjs:48`) consumes only inventory/preflight/history/threshold plus
the `now` timestamp from L1 - no additional live reads.

### 2.2 Frozen-inputs replay design

A dated recommendation regenerates byte-identically offline iff every L1-L14
input is pinned. Proposed bundle (design only; no code in this wave):
`references/report-replay/<date>/` containing

- `manifest.json` - `date`, `capturedAt`, `nodeVersion`, `stdoutColumns`
  (100 = piped), `locale`, and `inputs[]`: `{name, urlOrPath, sha256, bytes,
  fetchedAt, httpStatus}` for every file below.
- `clock.json` - `{targetDateStr, timestamp, catalogsAccessedAt}` (L1).
- `preflight.json` - byte copy of the preflight cache at capture time (L2/L3).
  Replay must inject `now = generatedAt` or bypass `cacheIsFresh`
  (`preflight.mjs:190-191`): a past snapshot is otherwise stale by
  construction and would be discarded/re-probed.
- `catalogs/` - the 6 raw response bodies (L11), one per URL, including
  failure records (`{url, status, error}`) for any fetch that failed; replay
  substitutes file reads in `fetchJson` (`sources.mjs:29`) keyed by URL and
  sets `accessedAt` from the manifest, never from the wall clock.
- `inventory/` - derived, credential-free snapshots only: role `model:` lines
  per role (L6), `modelAliases` object (L6), `pi-ha-role-groups.json` copy
  (L7), configured/logged-in provider **names** (L5), HA failover groups as
  derived by `buildFailoverMatrix` (L4) - never raw `ha.json`, `auth.json` or
  `models.json`; `harnesses` booleans and package-existence booleans (L14, for
  `--json` parity).
- `plans.json` - `{openai, anthropic}` enums only (L10). The Anthropic token
  and the profile response body stay on the host; the fetch is not replayed.
- `gga/` - the single `PROVIDER=` value (L8) and the raw bridge
  `--list-models` output text (L9).
- `history/` - copies of the ≤2 prior dated report `.md` files actually read
  per directory (L12), or their `parseHistorySnapshot` output, plus the
  `currentDate` used to filter them.
- `registries/` - copies (or git blob hashes at the capture commit) of
  `source-index.json`, `parameter-index.json`, `provider-index.json`,
  `threshold-policy.json`.
- `outcome.json` - parsed `WEEKLY_REFRESH_OUTCOME` or explicit `null` (L13).

Replay entry point (sketch for wave 2 code, not this wave):
`report.mjs --replay references/report-replay/<date>` short-circuits L1
(clock from `clock.json`), L2/L3 (`cacheOnly` against the frozen
`preflight.json` with injected `now`), L4-L7 (frozen `inventory/`), L9/L10
(stubs from `gga/` + `plans.json`), L11 (file-backed catalogs), L12 (history
dir pointed at the bundle), L14 (pinned width 100, Node version from the
manifest). Open question for wave 2: `--json` sibling output embeds the full
`inventory` object, so the frozen inventory must be the complete
`buildInventory` output shape, not only the fields the markdown prints.

## 3. Wave 2 host-edit command list (NOT executed here)

Decision gate first (no command runs before this is answered): destination
profile = (A) canonical `*` profile via pi-dotenv `reviewer.gga` (one profile,
tests reviewed), or (B) widened global list (add `*.rs`; decide tests and
`*.json`/`*.yml`/`*.yaml`/`*.sh`/`*.ps1`). The commands below implement (A),
with the (B) delta at step 3. The canonical installer already exists and does
link + backup + hook + bridge wiring in one shot:
`/root/git/personale/pi.dev/pi-dotenv/agents/gga-pi/init-repo.sh [--replace]
<repo>` - it symlinks `.gga` to the canonical profile (relative target),
backs up any displaced `.gga` to `.gga.local[.N]`, symlinks
`agents/gga-pi/` into the repo, installs the pre-commit hook via
`gga install` if absent, and rewrites it to the bridge form. It is a no-op
for a repo whose `.gga` already resolves to the same profile.

### Step 0 - Backups (all host edits below are preceded by these)

```bash
TS=$(date +%Y%m%d-%H%M%S)
cp -a /root/.config/gga/config /root/.config/gga/config.bak-$TS
mkdir -p /root/.config/gga/backups/$TS
# Record every dangling link's stored target before touching anything:
find /root/.herdr/worktrees /root/git -maxdepth 4 -name .gga -type l \
  ! -exec test -e {} \; -print -exec readlink {} \; \
  > /root/.config/gga/backups/$TS/dangling-links.txt
mv /root/.gga /root/.gga.bak-$TS          # mv preserves the link itself
cp -a /root/.herdr/worktrees/pi-model-fit/dev/.gga \
      /root/.config/gga/backups/$TS/herdr-pi-model-fit-dev.gga
# init-repo.sh additionally keeps an automatic <repo>/.gga.local backup per repo.
```

### Step 1 - Repoint the 27 dangling links + `/root/.gga` (option A)

One `init-repo.sh --replace` per repository root (herdr worktrees are
per-worktree roots; each needs its own run, or fix the herdr template that
materializes `.gga` - wave 2 must discover that template before editing 74
worktree files by hand):

```bash
INIT=/root/git/personale/pi.dev/pi-dotenv/agents/gga-pi/init-repo.sh
# pi.dev repositories (T4 #22-24) and no-hook repositories (T1.7):
for repo in pi-data-search pi-herdr-orchestration pi-model-fit \
            pi-companion pi-extensible-workflows pi-skill-fit \
            pi-upstream pi-product-engineering taskview-stack; do
  "$INIT" --replace /root/git/personale/pi.dev/$repo
done
# Remaining dangling repositories (T4 #1-21, #25-27), one line each in wave 2:
"$INIT" --replace /root/git/personale/data-research-stack
"$INIT" --replace /root/git/personale/media-distillation-toolkit
"$INIT" --replace /root/git/personale/github-starred-portfolio
"$INIT" --replace /root/git/personale/polform
"$INIT" --replace /root/git/personale/cliproxy/cliproxy-stack
"$INIT" --replace /root/git/personale/apt/apt-basilicata-osservatorio
"$INIT" --replace /root/git/personale/apt/apt-basilicata-osservatorio-automation
"$INIT" --replace /root/git/personale/apt/apt-basilicata-osservatorio-backend
"$INIT" --replace /root/git/personale/apt/apt-basilicata-osservatorio-backend-lerd
"$INIT" --replace /root/git/personale/apt/apt-basilicata-osservatorio-frontend
"$INIT" --replace /root/git/personale/apt/apt-basilicata-osservatorio-frontend-echarts
"$INIT" --replace /root/git/personale/apt/apt-basilicata-osservatorio-frontend-readme
"$INIT" --replace /root/git/personale/apt/cron-albo-pretorio
"$INIT" --replace /root/git/personale/realme-GT-Master-edition-RMX3363GDPR_11_F.18_2024062021490080
"$INIT" --replace /root/git/fork/Willxup/cpa-usage-keeper
"$INIT" --replace /root/git/fork/micio86dev/Engineering-Excellence
"$INIT" --replace /root/git/fork/microsoft/SkillOpt
"$INIT" --replace /root/git/fork/vekexasia/pi-ext-roles
"$INIT" --replace /root/git/fork/vekexasia/pi-extensible-workflows
"$INIT" --replace /root/git/ref/HKUDS/CLI-Anything
# Herdr worktrees carrying dangling links (T4 #1-4): --replace per worktree root.
"$INIT" --replace /root/.herdr/worktrees/apt-basilicata-osservatorio-automation/docs-archify-readme
"$INIT" --replace /root/.herdr/worktrees/pi-ext-roles/archify-readme
"$INIT" --replace /root/.herdr/worktrees/setup-ai/graphify-windows
"$INIT" --replace /root/.herdr/worktrees/setup-ai/worktree-dev
ln -s git/personale/pi.dev/pi-dotenv/agents/gga-pi/profiles/reviewer.gga /root/.gga
```

Caveats for wave 2: `init-repo.sh` also creates an `agents/gga-pi` symlink
directory inside each repo - expect untracked `agents/gga-pi` in
`git status` and confirm it is gitignored or intended before committing
anything in those repos. Verify `/root/git/personale/pi.dev/pi-extensible-workflows`
is the live checkout before installing its hook (the fork checkout already
has one). Do not run `--replace` on repositories whose `.gga` is a partial
file the operator still wants (T3 `opencode` partials) without a per-repo
decision.

### Step 2 - Herdr regular-file `.gga` copies

The 38 regular files (T3) override the global/canonical profile per
worktree. Wave 2 options: delete them (global fallback) or convert them with
the same installer (`"$INIT" --replace <worktree-root>` backs the file up to
`.gga.local` first). Named minimum set:

```bash
"$INIT" --replace /root/.herdr/worktrees/pi-model-fit/dev
"$INIT" --replace /root/.herdr/worktrees/pi-model-fit/worktree-quiet-meadow-552d
```

then discover why herdr materializes the 17 global-copy files in
`pi-herdr-orchestration` worktrees and fix that source once, instead of
editing each worktree.

### Step 3 - Option B delta (only if the gate chooses the global list)

```bash
# after the Step 0 backup, edit /root/.config/gga/config:
#   FILE_PATTERNS="*.ts,*.tsx,*.js,*.jsx,*.mjs,*.md,*.py,*.go,*.rs"
# (add *.json,*.yml,*.yaml,*.sh,*.ps1 only by explicit decision;
#  test exclusions stay or go by the same decision - see T2)
gga config   # must print the new list; repeat inside each repo from T1.7
```

Under option B, step 1 becomes deleting the dangling links
(`rm <repo>/.gga`, after the Step 0 `dangling-links.txt` record) instead of
repointing them; the per-repo regular files in T3 still need the step-2
treatment, since a repo file beats the global list.

### Step 4 - Verification (read-only, after edits)

```bash
for repo in /root/git/personale/pi.dev/*/; do
  (cd "$repo" && gga config 2>&1 | sed -E 's/\x1b\[[0-9;]*m//g' \
    | grep -E 'Project:|FILE_PATTERNS|EXCLUDE_PATTERNS|TIMEOUT')
done
find /root/.herdr/worktrees /root/git -maxdepth 4 -name .gga -type l \
  ! -exec test -e {} \; -print     # must print nothing
ls -la /root/.gga; readlink /root/.gga; test -e /root/.gga && echo EXISTS
```

## 4. NOT RUN / out of scope

- No host edits: no config, symlink, hook or worktree file was modified;
  `gga install`, `init-repo.sh`, `report.mjs`, and live GGA reviews were not
  run. `gga config` was the only GGA command executed (read-only).
- No authenticated endpoint was contacted by this inventory; the Anthropic
  profile fetch (L10) and bridge listing (L9) are cited from source, not
  executed. No credential-shaped value was read or quoted.
- Repos outside `/root/.herdr/worktrees` + `/root/git` (e.g. other home
  directories) were not scanned; nested subdir `.gga` files (maxdepth 5,
  10 files) are counted but not inventoried per-file.
- Hook contents were sampled (identical 265-byte hook in `pi-model-fit` and
  `pi-dotenv`, variant in `setup-ai`); every pi.dev repo's hook *presence*
  was checked, not its byte content.
- The frozen-replay bundle is a design (2.2); implementing `--replay` is
  code work for a later wave, not a host edit.
