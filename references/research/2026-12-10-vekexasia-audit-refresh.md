# vekexasia audit refresh — upstream vs installed, doctor, Context7

Date: 2026-12-10 (probes 2026-12-10T23:26Z)
Ticket: `darkrei08/pi-model-fit#33` — "Audit: vekexasia extension updates and MCP server health", steps 4-5 evidence only
Baseline: `dev` at `11a2c16` plus README commits (`98f8a13`)

Question: fresh, dated evidence to replace the unverified filing in #33 — current upstream vs
installed versions for `vekexasia/pi-extensible-workflows`, `vekexasia/pi-ext-roles` and
`vekexasia/dotenv`, plus MCP/research-stack health from a bounded `model-fit doctor` run and one
bounded Context7 `query_docs` call.

Method (read-only):

- Upstream: `gh api repos/<owner>/<repo>`, `.../commits?per_page=3`, `.../tags`, `.../releases`
  (+ `releases/tags/<tag>` where a Release object exists), `.../compare/<filing-sha>...<head>`,
  raw `package.json`/`CHANGELOG.md` at HEAD, and `npm view <name> version dist-tags time.modified`.
- Installed: names/versions only from `~/.pi/agent/npm/package.json` (declared ranges),
  `~/.pi/agent/npm/node_modules/<name>/package.json` (installed version) and
  `npm --prefix ~/.pi/agent/npm ls --depth=0`. No other file under `~/.pi/agent/` was read.
- Doctor: `timeout 240 node scripts/model-fit.mjs doctor --json` (hard timeout, network probes on).
  Completed in about 1s with exit 0; no kill was needed. Layer evidence below is verbatim from that
  JSON output; only credential-shaped values would have been redacted (none were present).
- Context7: resolved then queried once (see Step 5 below).

No package was installed or updated. No reference clone under `/root/git/ref/vekexasia/` was
inspected, fetched or modified: steps 1-3 of #33 stay operator rollout and are quoted verbatim as
text at the end, not executed.

## Per-repo upstream / installed / delta

| Repository | Upstream HEAD (probe) | Upstream version | Installed (`~/.pi/agent/npm`) | Delta |
|---|---|---|---|---|
| `vekexasia/pi-extensible-workflows` | `a8c3e73` 2026-11-16, "chore(release): prepare 6.4.0" | tag `v6.4.0`; npm `latest` 6.4.0 (modified 2026-11-16T19:05:49Z); workspace root `package.json` at HEAD: 6.4.0 | declared `^6.4.0`; `node_modules` 6.4.0; `npm ls` 6.4.0 | Runtime: **none** — installed already equals npm latest and tag. Vs the filing snapshot (`c382741` -> 6.3.0 installed): upstream is 3 commits ahead (`5eea889` "sharedReviewer", `5a2a837` "chore(deps): build against Pi 1.5.2 and minimatch 11", `a8c3e73`), and the installed copy has already moved 6.3.0 -> 6.4.0 since filing. Reference-clone local HEAD: NOT RUN (steps 1-3, operator). |
| `vekexasia/pi-ext-roles` | `a7ab192` 2026-10-15, "fix: enable Pi gallery discovery in v0.2.1" | tag `v0.2.1`; npm `@piewf/pi-ext-roles` `latest` 0.2.1 (modified 2026-10-15T08:31:54Z); `package.json` at HEAD: `@piewf/pi-ext-roles` 0.2.1 | declared `^0.2.1`; `node_modules/@piewf/pi-ext-roles` 0.2.1; `npm ls` 0.2.1 | Runtime: **none** — installed equals upstream HEAD, tag and npm latest. HEAD is unchanged from the filing's upstream snapshot (`a7ab192`). Reference-clone local HEAD: NOT RUN (steps 1-3, operator). |
| `vekexasia/dotenv` | `a7f9785` 2026-12-10T13:38:11Z, "chore(pi): update enabled models to available cliproxyapi models" (default branch `master`) | no tags, no releases, no versioned package for this repo (the npm package named `dotenv`, 18.0.10, is an unrelated project and proves nothing here) | n/a — this is a dotfiles checkout, not an npm install under `~/.pi/agent/npm`; its local HEAD was NOT inspected (no-touch instruction) | Upstream since the filing snapshot `503b0df` (2026-10-12): **2 commits ahead** — `d22683b` 2026-12-10 "switch to npm tool-renderer, add emphasis/cache-expiry extensions, update models and settings", then `a7f9785` same day. Local delta: **unverified** until the operator runs step 1. This is the biggest upstream movement since filing. |

Notes on tags vs Releases: `v6.4.0` (pi-extensible-workflows) and `v0.2.1`
(pi-ext-roles) exist as tags but have **no GitHub Release object** (`releases/tags/<tag>`
answers 404). npm is therefore the version authority for both, corroborated by the tag and by
`package.json` at HEAD. `dotenv` has neither tags nor Releases.

## Breaking-change notes (release metadata only)

- **pi-extensible-workflows 6.4.0** (`CHANGELOG.md` at HEAD, section `[6.4.0] - 2026-11-16`;
  no Release object): declared breaking — the extension no longer shows its own release-notes
  notice at startup (Pi >= the recorded PR shows the package changelog under "Extension Updates"
  instead), and `<agentDir>/pi-extensible-workflows/changelog-state.json` is no longer read or
  written and can be deleted. New `worktreeSetup` setting (shell commands run in order inside each
  newly created workflow/subagent worktree; a failing or 10-minute-timed-out command fails the run
  with `WORKTREE_FAILED` and removes the worktree), `reviewLoop` `sharedReviewer: true`, build/test
  against Pi 1.5.2, `minimatch` 11.0.8. Because installed is already 6.4.0, these are live
  behaviour on this machine, not pending rollout — the operator should confirm no local config
  still depends on the removed startup notice / `changelog-state.json`.
- **pi-extensible-workflows 6.3.0** (Release object exists, published 2026-10-25): declared
  breaking — TUI migration to the Pi `/agents` workspace (`/workflow` and `/subagents` dashboards
  removed, `createInlineConfirm` no longer exported, Alt+O no longer a registered shortcut).
  Already superseded by the installed 6.4.0; recorded here only because the filing treated 6.3.0
  as the current installed version.
- **pi-ext-roles 0.2.1**: no Release object and no `CHANGELOG.md` at HEAD (404). The only release
  metadata is the commit message at `a7ab192` ("fix: enable Pi gallery discovery in v0.2.1") and
  the preceding `7697f9b` ("Add pi-role --identify..."). No breaking-change statement exists in
  release metadata; none is inferred here.
- **dotenv**: no releases or tags. The only upstream signals are the two commit messages above
  (npm tool-renderer switch, two added extensions, enabled-model and settings churn). Whether
  they break local role/workflow configuration cannot be assessed from release metadata and was
  not assessed: that review is step 2, operator-run.

## Step 4 evidence — `model-fit doctor --json`

Command: `timeout 240 node scripts/model-fit.mjs doctor --json`
Started 2026-12-10T23:26:35Z, exit 0, elapsed about 1s (240s hard timeout not approached).
Verdict, verbatim:

> Verdict: partial research is possible (down: cdp); fallback: Firecrawl API -> Firecrawl MCP -> Crawl4AI -> BrowserOS/Playwright/Bladebro interactive browsing; interactive browser comparison is available.

Verdict fields: `status=partial`, `states={crawl: up, cdp: down, browser: up}`.

| id | layer | state | capability | evidence (verbatim) |
|---|---|---|---|---|
| firecrawl-mcp | http | up | not-checked | MCP HTTP 200, handshake answered |
| firecrawl-api | http | up | not-checked | HTTP 200 |
| crawl4ai | crawl | up | unproven | HTTP 200 |
| agent-reach | crawl | missing | not-checked | AGENT_REACH_ENABLED is not 1 (opt-in disabled) |
| lightpanda-cdp | cdp | down | not-checked | ECONNREFUSED |
| browseros-neo | browser | up | not-checked | MCP HTTP 200, handshake answered |
| playwright-chromium | browser | down | unavailable | ECONNREFUSED |
| bladebro | browser | up | not-checked | found at /root/.local/bin/bladebro |
| scrape01 | crawl | up | usable | HTTP 200 |
| cpa-usage-keeper | billing | up | not-checked | HTTP 200 |
| container-firecrawl-mcp | http | up | not-checked | Up 3 days (healthy) |
| container-firecrawl-api | http | up | not-checked | Up 3 days (healthy) |
| container-crawl4ai | crawl | up | not-checked | Up 3 days (healthy) |
| container-lightpanda | cdp | down | not-checked | not present in docker ps |
| container-browseros-neo | browser | up | not-checked | Up 3 days (healthy) |
| container-playwright-chromium | browser | down | not-checked | not present in docker ps |
| container-scrape01 | crawl | up | not-checked | Up 3 days (healthy) |
| container-cpa-usage-keeper | billing | up | not-checked | Up 27 hours (healthy) |
| chromium | browser | up | not-checked | found at /usr/bin/chromium |
| node | http | up | not-checked | found at /root/.nvm/versions/node/v22.23.4/bin/node |
| docker | http | up | not-checked | found at /usr/bin/docker |
| curl | http | up | not-checked | found at /usr/bin/curl |

Reading (bounded by what doctor proves): both MCP endpoints (`firecrawl-mcp`,
`browseros-neo`) answered a real JSON-RPC `initialize` handshake with HTTP 200 — stronger
evidence than the filing's bare-GET 405/406, which proved reachability only. Doctor defines no
functional probe for the two MCP layers, so ordinary Firecrawl search and BrowserOS read-only
checks remain **unproven by this run**, not established working or broken. `crawl4ai` liveness is
up but its capability is `unproven` because `CRAWL4AI_API_TOKEN` is not set in the doctor
environment (name only; no value was read or recorded), so its `POST /md` probe was not sent.
`scrape01` is the only layer whose capability doctor proved (`usable`, summary JSON returned).
`cdp` is the one down state in the verdict: the Lightpanda container is absent from `docker ps`
and its CDP port refuses connections; Playwright Chromium is likewise down. Neither affects the
browser state, which is up via BrowserOS Neo and Bladebro.

## Step 5 evidence — Context7 `query_docs`

RUN. A Context7 MCP toolset is actually available in this session
(`mcp__context7__resolve_library_id`, `mcp__context7__query_docs`), so step 5's bounded
Context7 call was executed rather than skipped:

1. `resolve_library_id` ("Pi coding agent") returned `/earendil-works/pi` as the top Pi match
   (benchmark 72.25; also listed `/gotgenes/pi-packages` 65.01, `/websites/pi_dev` 69.16).
2. One `query_docs` against `/earendil-works/pi` asking how Pi packages declare
   `pi.extensions` and how npm Pi packages are installed. The call returned documented
   `package.json` manifest examples and `pi install npm:...` guidance sourced from Pi's own
   `packages.md`/`extensions.md` — i.e. end-to-end functional execution, not mere reachability.
   The returned snippets are not reproduced here; this records only that the call succeeded on
   2026-12-10.

## NOT RUN

- Steps 1-3 in full (reference-clone inspection/fetch/pull, breaking-change diff review against
  local config, rollback rehearsal): quoted below as exact operator commands; none executed, no
  reference clone touched, no package installed or updated.
- Ordinary Firecrawl search, Codegraph indexing/project query, Engram `mem_doctor`, BrowserOS
  read-only account check (the remainder of issue step 5): outside this ticket's bounded
  doctor + Context7 scope; doctor's MCP rows prove handshake only.
- Crawl4AI `POST /md` capability probe and Playwright `POST /scrape` capability probe: doctor
  itself left both unproven/unavailable (token env unset; Playwright liveness down).
- Builds, migrations, restores: none performed; nothing in this refresh asserts release readiness.

## Operator rollout — steps 1-3 (exact commands, DO NOT treat as run)

From #33, unchanged. Run step 1 first and stop on any dirty tree or divergent history; record
full pre-update HEADs outside this task before proceeding.

Step 1 — preserve state and inspect changes before syncing:

```bash
for spec in 'pi-extensible-workflows main' 'pi-ext-roles main' 'dotenv master'; do
  read -r repo branch <<< "$spec"
  p="/root/git/ref/vekexasia/$repo"
  git -C "$p" status --short --branch || break
  git -C "$p" rev-parse HEAD || break
  git -C "$p" fetch origin || break
  git -C "$p" log --oneline "HEAD..origin/$branch" || break
  git -C "$p" diff --stat "HEAD...origin/$branch" || break
done
npm --prefix /root/.pi/agent/npm ls pi-extensible-workflows @piewf/pi-ext-roles --depth=0
```

Step 2 — review breaking changes and rollback before updating (no commands; operator checklist):
inspect the fetched diffs against the notes in this file — 6.4.0 startup-notice removal and
`changelog-state.json`, `worktreeSetup` side effects in new worktrees, Pi 1.5.2/minimatch bumps;
`dotenv` tool-renderer switch and settings/model churn. Verify package/lock/changelog version
consistency and a tested restore procedure against the HEADs recorded in step 1 and config
backups before any fast-forward.

Step 3 — fast-forward only after clean trees and intended branches (fail-closed by design):

```bash
test "$(git -C /root/git/ref/vekexasia/pi-extensible-workflows branch --show-current)" = main && git -C /root/git/ref/vekexasia/pi-extensible-workflows pull --ff-only origin main
git -C /root/git/ref/vekexasia/pi-ext-roles switch main && git -C /root/git/ref/vekexasia/pi-ext-roles pull --ff-only origin main
test "$(git -C /root/git/ref/vekexasia/dotenv branch --show-current)" = master && git -C /root/git/ref/vekexasia/dotenv pull --ff-only origin master
```

No runtime npm upgrade is justified by this refresh: both npm packages are already at their
upstream `latest` (6.4.0 and 0.2.1). Step 3 concerns only the reference clones, and only the
`dotenv` upstream actually moved since filing.

## Appendix — Ticket #33 rollout execution (2026-12-11)

Date: 2026-12-11T00:37Z-00:39Z (probes). Execution of #33 steps 1-5 as scoped in the
rollout brief. Repo change is this appendix only; host actions were limited to
`git fetch` / `git pull --ff-only` on the named clones below. No push, merge, tag,
stash, reset, clean, or service start was performed. `references/research/2026-12-10-rollout-inventory.md`
was not present at baseline `cbef7d8`; wave-1 inventory values were taken from the brief
and re-verified live before acting.

### Step 1 - reference clones: fetch, fast-forward check, pull

Rule applied per clone: pull `--ff-only` only if clean tree AND behind `origin` AND
`HEAD` is an ancestor of `origin/<branch>`; otherwise skip with reason.

| Clone | Branch | HEAD before | Dirty | After fetch: ahead/behind, ff? | Action | HEAD after |
|---|---|---|---|---|---|---|
| `/root/git/ref/vekexasia/pi-extensible-workflows` | `main` | `c382741494d8bf54af043dc7441f76b716a33723` | 0 | 0/3, yes (`origin/main` `a8c3e7384031316e14fa38a633d78a607023e9b5`) | DONE `git pull --ff-only origin main`, exit 0, 28 files ff | `a8c3e7384031316e14fa38a633d78a607023e9b5` |
| `/root/git/ref/vekexasia/dotenv` | `master` | `503b0df7319c5936f7a5b6b830b098670c6971c0` | 0 | 0/2, yes (`origin/master` `a7f9785f26a4f2c62a560be2f8d68f0bde171e34`) | DONE `git pull --ff-only origin master`, exit 0, 50 files ff | `a7f9785f26a4f2c62a560be2f8d68f0bde171e34` |
| `/root/git/personale/pi.dev/pi-extensible-workflows` | `dev` | `6aff2637337da1987df4a57ea1a834200bac2a82` | 0 | 0/5, yes (`origin/dev` `c2178e54dce9ff3d54f5fbae9dbc1fa0cbc1db1a`) | DONE `git pull --ff-only origin dev`, exit 0, 10 files ff | `c2178e54dce9ff3d54f5fbae9dbc1fa0cbc1db1a` |
| `/root/git/fork/vekexasia/pi-extensible-workflows` | `feat/herdr-inline-prompt` | `46144c7ad907cd9275f406b936639b293dd5986b` | 0 | 0/0, yes (tracking = HEAD) | SKIPPED - not behind, nothing to pull (`git fetch origin` only) | `46144c7ad907cd9275f406b936639b293dd5986b` |
| `/root/git/fork/vekexasia/pi-ext-roles` | `main` | `ee7d7a9e56cdf816c0bc3d431e1bc5087d306ee8` | 2 (` M odd/pi-ecosystem-capability-audit/audit.md`, `?? odd/tasks/role-mcp-scoping.md`) | 0/10, yes (`origin/main` `f9de33232ac5f0e22791d9871c56b9b67fc16e93`) | SKIPPED - dirty tree (2 entries); never stash/reset/clean per brief, operator decides | `ee7d7a9e56cdf816c0bc3d431e1bc5087d306ee8` (unchanged) |

Post-pull `git status --short --branch` re-check: the three pulled clones are clean and
even with their tracking branches; the fork workflows clone is clean and even; the fork
pi-ext-roles clone is unchanged with the same 2 dirty entries, still behind 10.
Note: no `/root/git/ref/vekexasia/pi-ext-roles` clone exists; the pi-ext-roles clone in
the wave-1 inventory is the fork path above.

### Step 2 - npm installs: skipped, already at latest (rechecked)

Bounded recheck, no speculation:

- `npm view pi-extensible-workflows version dist-tags` -> `6.4.0`, `latest: 6.4.0`.
- `npm view @piewf/pi-ext-roles version dist-tags` -> `0.2.1`, `latest: 0.2.1`.
- `npm --prefix /root/.pi/agent/npm ls pi-extensible-workflows @piewf/pi-ext-roles --depth=0`
  -> `pi-extensible-workflows@6.4.0`, `@piewf/pi-ext-roles@0.2.1`; `pi list` (read-only)
  confirms both installed under `/root/.pi/agent/npm/node_modules/`.

Installed equals npm `latest` for both packages, so no `pi install npm:<pkg>@<version>`
update was run. SKIPPED with reason: no newer npm version exists.

### Step 3 - doctor re-run (bounded 240s)

Command: `timeout 240 node scripts/model-fit.mjs doctor --json`, started
2026-12-11T00:38:47Z, exit 0 (well inside the 240s bound, as in wave 1). Verdict,
verbatim:

> Verdict: partial research is possible (down: cdp); fallback: Firecrawl API -> Firecrawl MCP -> Crawl4AI -> BrowserOS/Playwright/Bladebro interactive browsing; interactive browser comparison is available.

Verdict fields: `status=partial`, `states={crawl: up, cdp: down, browser: up}`.
Delta vs wave 1 (2026-12-10T23:26Z): none in verdict or per-layer state. All 22 layers
unchanged (`firecrawl-mcp`/`browseros-neo` up with handshake, `crawl4ai` up/unproven,
`lightpanda-cdp` down ECONNREFUSED, `playwright-chromium` down/unavailable,
`scrape01` up/usable, all containers up except lightpanda/playwright-chromium absent);
the only textual change is `container-cpa-usage-keeper` uptime 27h -> 28h. No
credential-shaped values were present in the doctor output.

### Step 4 - CDP diagnose only (no service started)

Doctor config (`scripts/doctor.mjs`): `lightpanda-cdp` = TCP `127.0.0.1:9222`,
`container-lightpanda` = docker container `data-research-stack-lightpanda-1`,
`playwright-chromium` = HTTP `http://127.0.0.1:3000/health` in `../pi-data-search`.
No systemd unit is named for CDP in doctor config; nothing was started.

- Binaries: `lightpanda` not found (`command -v` empty; absent from
  `/root/.local/bin`, `/usr/bin`, `/usr/local/bin`); `chromium` present at `/usr/bin/chromium`.
- Containers: no lightpanda or playwright-chromium container in any state
  (`docker ps -a` filtered: none); unrelated `data-research-stack-firecrawl-playwright-1`
  is up 3 days but is not the doctor target.
- Listen state: `9222` and `3000` not listening (`ss -ltn`); TCP connect to
  `127.0.0.1:9222` refused (exit 1); `curl http://127.0.0.1:3000/health` -> HTTP 000,
  curl exit 7.
- Systemd: no `cdp|lightpanda|playwright|chromium` unit listed; `lightpanda` unit
  `not-found` / `inactive`. The enabled-but-down exception therefore does not apply;
  reported here instead of starting anything.

### Step 5 - Context7 (one bounded query_docs call)

DONE, exactly one fresh `query_docs` call (no resolve call; library `/earendil-works/pi`
already proven in wave 1). Query: "How do Pi packages declare pi.extensions in
package.json and how is an npm Pi package installed with pi install?" Result head:
returned documented `package.json` manifest examples (`pi.extensions` entry points,
`pi-package` keyword) and `pi install npm:...` guidance sourced from Pi's
`packages.md`/`extensions.md`/`cli.md` (github.com/earendil-works/pi) - end-to-end
functional execution, as in wave 1. Snippets not reproduced.

### Checkbox mapping for #33 steps 1-5

- [x] 1. Preserve/inspect before syncing - DONE for the 5 inventory clones: HEADs, dirty
  counts, fetch, ahead/behind and ff-ancestor check recorded above before any pull.
- [ ] 2. Review breaking changes and rollback - SKIPPED in this rollout scope: the brief
  authorized only pulls of clean/behind/ff clones, dist-tag recheck, doctor, CDP diagnose
  and one Context7 call. Breaking-change review against local config and rollback
  rehearsal remain operator work; release-metadata notes are in the body above.
- [x] 3. Fast-forward only after clean trees - DONE where eligible: 3 pulls `--ff-only`,
  exit 0 each; fork workflows skipped (not behind), fork pi-ext-roles skipped (dirty 2).
  No runtime npm upgrade (step 2 above: both already at latest).
- [x] 4. Diagnose limited MCP/CDP services - DONE bounded: CDP diagnosed above
  (binary/container/listen/systemd), no service started, no secret read or printed.
- [x] 5. Verify end-to-end and record evidence - PARTIAL by brief scope: doctor re-run
  and one Context7 `query_docs` DONE and recorded; Firecrawl ordinary search, Codegraph
  project query, Engram `mem_doctor` and BrowserOS read-only check NOT RUN here.

### NOT RUN in this appendix

- Step 2 breaking-change/rollback review against local config (operator).
- Any npm install/update (none justified: installed = latest).
- Starting Lightpanda/CDP, Playwright or any systemd/docker service.
- Ordinary Firecrawl search, Codegraph indexing/query, Engram `mem_doctor`,
  BrowserOS account check; Crawl4AI/Playwright capability probes (doctor still
  leaves them unproven/unavailable).
- Push, merge, tag, stash, reset or clean on any clone; config edits (none needed,
  so no backups taken).
## APPENDIX — #33 close-out audit, 2026-12-11

Date: 2026-12-11 (fresh probes 2026-12-11T01:06Z–01:07Z)
Ticket: `darkrei08/pi-model-fit#33` — "Audit: vekexasia extension updates and MCP server health"
Scope: close-out mapping of issue #33's 5 checkboxes against the rollout appendix above,
plus fresh bounded read-only probes. No fetch, switch, pull, install, config edit or
secret read was performed in this audit; no host state was changed.

### Fresh probe evidence (2026-12-11)

- Reference clones (HEAD / branch / dirty count only; no `fetch`, so ahead/behind is vs the
  cached remote-tracking ref):
  - `pi-extensible-workflows`: `/root/git/ref/vekexasia/pi-extensible-workflows`,
    branch `main`, HEAD `a8c3e73`, dirty count 0, 0 ahead / 0 behind vs cached `origin/main`.
  - `dotenv`: `/root/git/ref/vekexasia/dotenv`, branch `master`, HEAD `a7f9785`,
    dirty count 0, 0 ahead / 0 behind vs cached `origin/master`.
  - `pi-ext-roles` at the issue's path `/root/git/ref/vekexasia/pi-ext-roles`: **absent**.
    The roles-like clone found by search is `/root/git/fork/vekexasia/pi-ext-roles`
    (remotes: fork `origin`, `upstream` = `vekexasia/pi-ext-roles`): branch `main`,
    HEAD `ee7d7a9`, **dirty count 2** (1 modified, 1 untracked), 10 behind vs cached
    fork `origin/main`. This is not the issue's reference path and is not treated as it.
- Upstream (read-only `gh api` + `npm view`): `pi-extensible-workflows` HEAD `a8c3e73`
  (2026-11-16), tag `v6.4.0`, npm latest `6.4.0`; `pi-ext-roles` HEAD `a7ab192`
  (2026-10-15), tag `v0.2.1`, npm latest `0.2.1`; `dotenv` HEAD `a7f9785` (2026-12-10),
  no tags. Installed (`npm --prefix /root/.pi/agent/npm ls --depth=0`):
  `pi-extensible-workflows@6.4.0`, `@piewf/pi-ext-roles@0.2.1` — both equal npm latest.
- Doctor: `timeout 240 node scripts/model-fit.mjs doctor --json` exit 0, verdict
  `partial` — "partial research is possible (down: cdp)"; states
  `{crawl: up, cdp: down, browser: up}`. Layer states otherwise match the 2026-12-10 run
  above (`firecrawl-mcp`/`browseros-neo` MCP HTTP 200 handshake answered, `crawl4ai` up /
  capability `unproven`, `scrape01` up / `usable`, `lightpanda-cdp` down `ECONNREFUSED`
  with `container-lightpanda` not present in `docker ps`, `playwright-chromium` down /
  `unavailable` with its container likewise absent). No credential-shaped values appeared.
- Step-4 curls (reachability only): `http://127.0.0.1:3010/mcp` HTTP 405;
  `http://127.0.0.1:9010/mcp` HTTP 406. `codegraph --help` answered (57 lines);
  `.codegraph/` absent in this worktree.

### Checkbox mapping (DONE = checkbox fully executed as written)

| # | Checkbox | Verdict | Evidence / already-done sub-evidence | Skipped remainder and reason |
|---|---|---|---|---|
| 1 | Preserve state and inspect changes before syncing (incl. `fetch`, `log HEAD..origin/<branch>`, `diff --stat`, `npm ls`); stop on dirty/divergent; record pre-update HEADs outside the task | **SKIPPED** | Bounded substitute DONE 2026-12-11: HEAD/branch/dirty counts above; workflows and dotenv ref clones clean (0) at upstream HEAD; `npm ls` re-run (6.4.0 / 0.2.1). The full step-1 script was NOT RUN in the base rollout (quoted above, not executed). | Full script (fetch + ahead/behind + diffstat, HEADs preserved outside the task) not executed — this audit is read-only and performs no fetch. Blocker: issue-path `pi-ext-roles` clone absent; the fork clone found instead is **dirty (2 entries)**, which trips step 1's own stop condition. |
| 2 | Review breaking changes and rollback before updating (fetched diffs vs local config, package/lock/changelog consistency, documented migrations, tested restore) | **SKIPPED** | Release-metadata review DONE in the base file: 6.4.0 startup-notice removal + `changelog-state.json` no longer read/written, `worktreeSetup` side effects, Pi 1.5.2/minimatch 11; 6.3.0 TUI migration; pi-ext-roles 0.2.1 has no Release object and no `CHANGELOG.md` at HEAD; dotenv movement is the two commits `d22683b`, `a7f9785`. | Fetched-diff review against local config, lockfile-level consistency beyond version equality, and any tested restore/rollback procedure: NOT RUN. No rollback evidence exists to close this checkbox. |
| 3 | Fast-forward only after clean trees and intended branches (`pull --ff-only` on the three clones; no runtime npm upgrade) | **SKIPPED** | No-op outcome for two clones as of 2026-12-11: workflows ref HEAD `a8c3e73` and dotenv ref HEAD `a7f9785` already equal the `gh api` upstream HEADs, clean, on `main`/`master`. Installed runtime already at npm latest (above), so no npm upgrade is justified. | No `switch`/`pull --ff-only` executed (read-only audit; not authorized here). Blocked for roles: issue path absent and the fork clone is dirty (2) and 10 behind cached fork `origin/main` — fast-forwarding it would violate the step's fail-closed precondition. Operator must preserve the dirty fork changes and resolve which clone is the intended reference clone. |
| 4 | Diagnose limited MCP services (curl 3010/9010, `codegraph --help`, `test -d .codegraph`; inspect Firecrawl credential/entitlement privately; restore Alexandria only if required; test ordinary search; select indexing command from installed help) | **SKIPPED** | Diagnostic sub-evidence DONE, fresh and in base: curls HTTP 405 (3010) / 406 (9010) on 2026-12-11; doctor MCP handshakes HTTP 200 for both endpoints; `codegraph --help` answered; `.codegraph` absent. | Private Firecrawl credential/entitlement inspection, Alexandria restore decision, ordinary-search test, and indexing-command selection/creation: NOT RUN. Infra reason: `cdp` state is down (`lightpanda-cdp` `ECONNREFUSED`, container absent; Playwright Chromium down/unavailable, container absent), so CDP-dependent checks cannot pass today; doctor proves handshake only, not functional search. |
| 5 | Verify end-to-end and record evidence (bounded Context7 `query_docs`, ordinary Firecrawl search, post-index Codegraph query, Engram `mem_doctor`, read-only BrowserOS check; reconcile servers, timestamps/latencies; validate migrated workflows/roles, builds, rollback) | **SKIPPED** | Context7 sub-item DONE 2026-12-10 (base file): resolved `/earendil-works/pi`, one `query_docs` call succeeded end-to-end. Fresh partial evidence 2026-12-11: doctor exit 0 with the layer table above; curl reachability recorded with codes. | Remainder NOT RUN: ordinary Firecrawl search (doctor capability `not-checked`), Codegraph project query (`.codegraph` absent; indexing syntax never selected from help), Engram `mem_doctor` rerun, BrowserOS read-only check beyond handshake/curl, discovery reconciliation, and migrated workflow/role + build + rollback validation. Reasons: `.codegraph` absent and `cdp` infra down block the Codegraph/CDP parts; the rest were outside this audit's bounded read-only scope. `crawl4ai` capability also remains `unproven` (token env name unset in doctor environment; no value read). |

### Close-out verdict (2026-12-11)

Not all steps are done. Checkbox verdicts: 1 SKIPPED, 2 SKIPPED, 3 SKIPPED, 4 SKIPPED,
5 SKIPPED — each with the completed sub-evidence listed in the table (bounded clone
inspection, release-metadata review, doctor + curl diagnostics, Context7 call).
Exact blockers: (a) dirty clone — `/root/git/fork/vekexasia/pi-ext-roles` has 2 dirty
entries and the issue-path reference clone is absent, tripping steps 1/3 stop conditions;
(b) cdp infra down — Lightpanda and Playwright containers absent, `ECONNREFUSED`, CDP
capability unprovable; (c) `.codegraph/` absent, so no post-index Codegraph query.
Runtime installs need no upgrade (6.4.0 / 0.2.1 already equal npm latest and upstream tags).
#33 stays OPEN as operator rollout: preserve the dirty fork changes, run full step 1
(fetch included), review steps 2–3 against local config with a tested restore, resolve the
intended roles clone path, and complete step 5's remainder before closing.
