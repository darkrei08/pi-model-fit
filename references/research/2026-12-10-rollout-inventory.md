# Rollout inventory - reference clones, installed packages, doctor (2026-12-10)

Ticket #33, read-only wave. No pulls, installs, or service starts were performed.
Baseline for this worktree: `dev` at `cbef7d81bc88` (local HEAD of the pi-model-fit
worktree used for this inventory).

Method (all read-only):

- Bounded locate: `find /root/git /root/.pi -maxdepth 4 -type d
  \( -name pi-extensible-workflows -o -name pi-ext-roles -o -name dotenv \)`.
- Per candidate: `git -C <path> branch --show-current`, `rev-parse HEAD`,
  `remote get-url origin`, `status --porcelain | wc -l` (count only).
- Remote comparison: `git -C <path> ls-remote <remote> HEAD refs/heads/<branch>`
  (no fetch, no pull). Ahead/behind counts are
  `git rev-list --left-right --count HEAD...<remote>/<branch>` against the last
  fetched tracking ref; a count is trusted only where the `ls-remote` SHA equals
  that tracking ref. Where they differ, the count is reported as unknown.
- Upstream release/tag: `gh api repos/<owner>/<repo>/releases/latest` and
  `gh api repos/<owner>/<repo>/tags?per_page=3` (read-only).
- Doctor: `timeout 240 node scripts/model-fit.mjs doctor --json` from this
  worktree (exit 0). Secret-shaped fields were not recorded.

## 1. Reference clones (git toplevels found)

| Path | Branch | HEAD | Dirty lines | origin (ls-remote HEAD of branch) | Ahead/behind vs origin/branch | Upstream latest release / top tags |
|---|---|---|---|---|---|---|
| `/root/git/ref/vekexasia/pi-extensible-workflows` | `main` | `c382741494d8` | 0 | `a8c3e7384031` (vekexasia) | 0 / 3 (tracking `a8c3e7384031`, matches ls-remote) | release `v6.3.0` (2026-10-25); tags `v6.4.0`, `v6.3.0`, `v6.2.2` |
| `/root/git/ref/vekexasia/dotenv` | `master` | `503b0df7319c` | 0 | `a7f9785f26a4f` (vekexasia) | unknown - tracking ref is stale (`503b0df7319c` = local), ls-remote differs | no releases (404); no tags returned |
| `/root/git/fork/vekexasia/pi-extensible-workflows` | `feat/herdr-inline-prompt` | `46144c7ad907` | 0 | `46144c7ad907` (darkrei08 fork, same branch) | 0 / 0 on its branch. Fork default HEAD is `2018e4acc1b9`; upstream (vekexasia) HEAD is `a8c3e7384031` | fork: no releases; tags `v3.4.2`, `v3.4.1`, `v3.4.0` |
| `/root/git/fork/vekexasia/pi-ext-roles` | `main` | `ee7d7a9e56cd` | 2 | `f9de33232ac5` (darkrei08 fork) | 0 / 10 vs `origin/main` (tracking matches ls-remote); 9 / 0 vs stored `upstream/main` (`a7ab192ebca0`, matches ls-remote) | fork: no releases, no tags. Upstream vekexasia: release `v0.2.0` (2026-10-08); tags `v0.2.1`, `v0.2.0`, `v0.1.3` |
| `/root/git/personale/pi.dev/pi-extensible-workflows` | `dev` | `6aff2637337d` | 0 | `c2178e54dce9` (darkrei08 fork, `dev`) | 0 / 5 vs `origin/dev` (tracking matches ls-remote) | same repo as fork row above |

Notes:

- In `/root/git/fork/vekexasia/pi-ext-roles`, `dev` also points at `ee7d7a9e56cd`;
  remote `origin/dev` is `cbef7d81bc88`.
- In the ref workflows clone, the tracked remote for the fork is named `fork`
  (`darkrei08`); vs stored `fork/main` it is 21 ahead / 2 behind, but that
  tracking ref is stale against ls-remote (`2018e4acc1b9`), so no count is
  claimed for `fork/main`.

### Candidates that are not clones

Found by the same bounded search, excluded because they are not git toplevels:

- `/root/.pi/agent/npm/node_modules/pi-extensible-workflows` - npm-installed
  package (see section 2), not a clone.
- `/root/.pi/agent/pi-ext-roles` - Pi config directory (`settings.json`, `roles/`).
- `/root/.pi/agent/pi-extensible-workflows` - Pi config directory (`settings.json`).
- `/root/.pi/agent/pi/agent/pi-extensible-workflows` - nested Pi config directory.
- `/root/git/personale/data-research-stack/.pi/pi-extensible-workflows` and
  `/root/git/personale/github-starred-portfolio/.pi/pi-extensible-workflows` -
  per-project Pi config directories (only `settings.json` inside); the enclosing
  repos are those projects, not workflows clones.

### Supplementary: Pi-managed clone (outside the maxdepth 4 bound)

`pi list` shows the active roles install is a Pi-managed git clone at
`/root/.pi/agent/git/github.com/darkrei08/pi-ext-roles` (depth 5 under
`/root/.pi`, so outside the bounded search): branch
`chore/toolchain-npm12-normalisation`, HEAD `58b4031932ba`, dirty lines 1,
`package.json` version `0.2.1`. It is managed by Pi; no manual pull is proposed
for it in wave 2.

## 2. Installed npm versions vs npm latest

| Package | Installed (on disk) | npm `latest` dist-tag | Delta |
|---|---|---|---|
| `pi-extensible-workflows` | `6.4.0` (`/root/.pi/agent/npm/node_modules/pi-extensible-workflows/package.json`, also `^6.4.0` in `/root/.pi/agent/npm/package.json`) | `6.4.0` (`next`: `5.5.0-rc.1`) | none - installed equals latest |
| `@piewf/pi-ext-roles` | `0.2.1` (`/root/.pi/agent/npm/node_modules/@piewf/pi-ext-roles/package.json`, also `^0.2.1` in `/root/.pi/agent/npm/package.json`) | `0.2.1` | none - installed equals latest |

Caveat on roles: the npm copy at `0.2.1` is not the active Pi source. `pi list`
resolves `pi-ext-roles` from
`git:github.com/darkrei08/pi-ext-roles@58b4031932ba887c24eb26b31b8a82461f644f0a`
(the Pi-managed clone above), and `/root/.pi/agent/settings.json` pins that same
commit. Both copies report version `0.2.1`.

Upstream (vekexasia) `pi-extensible-workflows` latest release is `v6.3.0` while
its newest tag is `v6.4.0`, which matches the npm `latest` of `6.4.0`. Upstream
`pi-ext-roles` latest release is `v0.2.0`, newest tag `v0.2.1`, matching npm
`latest` `0.2.1`.

## 3. Doctor (with probes, bounded 240s)

Command: `timeout 240 node scripts/model-fit.mjs doctor --json` - exit 0.

Verdict: **partial** - "partial research is possible (down: cdp); fallback:
Firecrawl API -> Firecrawl MCP -> Crawl4AI -> BrowserOS/Playwright/Bladebro
interactive browsing; interactive browser comparison is available."

Layer states: `crawl=up`, `cdp=down`, `browser=up`.
Result counts: 22 probes - 17 `up`, 4 `down`, 1 `missing`.

Non-up probes (id, state, evidence as reported by doctor):

| Probe | State | Capability | Evidence |
|---|---|---|---|
| `agent-reach` | missing | not-checked | `AGENT_REACH_ENABLED` is not 1 (opt-in disabled) |
| `lightpanda-cdp` (127.0.0.1:9222) | down | not-checked | `ECONNREFUSED` |
| `container-lightpanda` | down | not-checked | not present in docker ps |
| `playwright-chromium` (127.0.0.1:3000/health) | down | unavailable | `ECONNREFUSED`; functional probe not run because liveness is down |
| `container-playwright-chromium` | down | not-checked | not present in docker ps |

Capability highlights: `scrape01` is `usable` (functional probe returned JSON);
`crawl4ai` liveness is `up` but capability is `unproven` (its API token env var
is not set, so the functional POST would answer 401 - no value recorded); all
other `up` probes are `not-checked` (no functional probe defined).

## 4. CDP-down diagnosis (read-only, port 9222)

Expected service: the Lightpanda CDP endpoint. `scripts/doctor.mjs` defines
probe `lightpanda-cdp` as TCP `127.0.0.1:9222` ("Lightpanda CDP") and probe
`container-lightpanda` as docker container `data-research-stack-lightpanda-1`.

Findings: nothing listens on 9222 (`ss -ltnp` shows no `:9222` listener; a TCP
connect to 127.0.0.1:9222 is refused); no `lightpanda` binary is on PATH
(`which lightpanda` empty, while host `chromium` exists at `/usr/bin/chromium`
and doctor reports it `up`); no `lightpanda` container exists in any state
(`docker ps -a` has no match); and no file under
`/root/git/personale/data-research-stack/compose/` currently defines a
lightpanda service (searched excluding the compose `data/` directory). No
systemd `lightpanda` unit is loaded.

Conclusion (one line): CDP is down because the expected Lightpanda service is
absent - no binary, no container, no compose definition, no listener on 9222 -
not because a running service crashed. Restoring it is a wave-2 operator
decision (data-research-stack domain); nothing was started here.

## 5. Wave-2 command list (exact; for a later, separately authorized wave)

Rules applied: ff-only pull only where the clone is clean and confirmed behind
(tracking SHA equals ls-remote SHA); `pi install` commands only where a newer
version exists - none does (section 2), so there are no pi install commands.

Eligible ff-only pulls:

```bash
# ref workflows: clean, 0/3 behind origin/main (vekexasia)
git -C /root/git/ref/vekexasia/pi-extensible-workflows pull --ff-only origin main

# personale workflows: clean, 0/5 behind origin/dev (darkrei08 fork)
git -C /root/git/personale/pi.dev/pi-extensible-workflows pull --ff-only origin dev
```

Behind, but behind-count not provable without a fetch (tracking ref stale).
`pull --ff-only` aborts rather than merging if the update is not a fast-forward,
so it is safe to run in wave 2 after re-checking `status --porcelain` is empty:

```bash
# ref dotenv: clean; ls-remote origin/master a7f9785f26a4f != local 503b0df7319c
git -C /root/git/ref/vekexasia/dotenv pull --ff-only origin master
```

Not eligible - do not pull in wave 2 until the operator decides:

```bash
# /root/git/fork/vekexasia/pi-ext-roles: main is 0/10 behind origin/main
# (f9de33232ac5) BUT dirty (2 porcelain lines). Resolve the dirty state by an
# explicit operator decision first; only then:
# git -C /root/git/fork/vekexasia/pi-ext-roles pull --ff-only origin main
```

No action:

- `/root/git/fork/vekexasia/pi-extensible-workflows` - checked-out branch
  `feat/herdr-inline-prompt` is clean and in sync with `origin` (same SHA).
- Pi-managed roles clone (`/root/.pi/agent/git/github.com/darkrei08/pi-ext-roles`)
  - managed by Pi, pinned at `58b4031932ba`; do not pull manually.
- npm installs: `pi-extensible-workflows` 6.4.0 and `@piewf/pi-ext-roles` 0.2.1
  already equal npm `latest`; no `pi install` / `npm update` command is listed
  because no newer version exists. (Switching the active roles source from the
  pinned git install to the npm package would be a separate config change
  requiring its own authorization; it is not a version upgrade.)

## 6. NOT RUN

- No `git fetch` / `git pull` / checkout / stash in any clone (ls-remote and
  stored tracking refs only); no ancestry counts beyond the stored refs.
- No `pi install`, `npm install`, or `npm update`; npm state was read with
  `npm view ... dist-tags` only.
- No service/container starts (Lightpanda was not started; CDP left down).
- No authenticated-endpoint probes beyond what `doctor --json` itself performs.
- Tests: `npm run package:check` was run after writing this file (see the
  ticket report for the exit code). The full test suite was not run - this is a
  docs-only change; the 421-test baseline was not re-verified here.
