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
