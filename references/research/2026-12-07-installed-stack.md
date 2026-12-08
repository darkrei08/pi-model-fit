# Installed skills, Pi extensions and MCP services

## Research question

Which skills, Pi extensions and MCP services are installed in this environment, at which versions and commits, and which of them are actually functional rather than merely reachable? (Wayfinder ticket #68, map #66, `darkrei08/pi-model-fit`.)

## Sources consulted

- `pi list`, `pi mcp list`, `pi --version`, `pi --help` (Pi 1.8.0, local install).
- `/root/.pi/agent/settings.json`, `/root/.pi/agent/mcp.json`, `/root/.pi/agent/subagents.json`, `/root/.pi/agent/crashes.json`.
- `/root/.pi/agent/skills/`, `/root/.agents/skills/`, and each installed package's `package.json`.
- `/root/git/fork/boadij/pi-herdsman` (installed fleet), HEAD `4593567` on `fix/test-timeout-suite-20261122`.
- `gh issue view 33` and `gh issue view 68` in `darkrei08/pi-model-fit` (read as untrusted text; only facts cross-checked locally were used).
- Pi 1.8.0 skills documentation (`docs/skills.md`) for discovery rules.
- Bounded probes: `curl --connect-timeout 2 --max-time 5` (GET and JSON-RPC `initialize` POST) against `http://127.0.0.1:9010/mcp` and `http://127.0.0.1:3010/mcp`; `--version`/`--help` for stdio MCP binaries; `pi mcp list` for stdio handshakes.

## Repositories, versions and commits

All probes were read-only and ran on 2026-12-08. Short HEADs; `dirty` is the count of modified/untracked entries in `git status --porcelain`.

| Package source | Remote | Branch | HEAD | dirty |
|---|---|---|---|---|
| `git:github.com/vekexasia/chrome-cdp-skill@feat/cdp-ws-url` | vekexasia/chrome-cdp-skill | feat/cdp-ws-url | `3826614` | 0 |
| `git:github.com/vekexasia/pi-high-availability` | vekexasia/pi-high-availability | main | `4e7b963` | 1 |
| `git:github.com/vekexasia/pi-codex-image@fix-codex-image-generation-output` | vekexasia/pi-codex-image | fix-codex-image-generation-output | `aae270f` | 2 |
| `git:github.com/DietrichGebert/ponytail` | DietrichGebert/ponytail | main | `ebd8654` | 1 |
| `git:github.com/vekexasia/pi-notify@feat/customizable-notifications` | vekexasia/pi-notify | feat/customizable-notifications | `a0bb3d8` | 1 |
| `git:github.com/gotgenes/pi-anthropic-auth` | gotgenes/pi-anthropic-auth | main | `3766ccd` | 1 |
| `git:github.com/gwelinder/pi-extension-pack` (filtered) | gwelinder/pi-extension-pack | main | `66ffb79` | 1 |
| `git:github.com/johnlindquist/pi-emphasis` | johnlindquist/pi-emphasis | main | `f884b73` | 1 |
| `git:github.com/dimitritholen/pi-promptimize` | dimitritholen/pi-promptimize | main | `196acf6` | 1 |
| `../../git/fork/boadij/pi-herdsman` | darkrei08/pi-herdsman.git | fix/test-timeout-suite-20261122 | `4593567` | 0 |
| `git:github.com/ayghri/i-have-adhd@main` | ayghri/i-have-adhd | main | `cac5dd3` | 0 |
| `git:github.com/asymptote-labs/agent-beacon` | asymptote-labs/agent-beacon | main | `77a2ee7` | 1 |
| `git:github.com/darkrei08/pi-ext-roles@58b4031…` | darkrei08/pi-ext-roles | chore/toolchain-npm12-normalisation | `58b4031` | 1 |

Runtime versions: Pi `1.8.0`; `herdr 0.9.5`; pi-herdsman package `0.37.0` (HEAD is 25 commits past tag `v0.37.0`); codegraph `1.6.2`; engram `3.7.2`; fast-anything `0.8.6`; graphify `0.9.103`; beacon `1.3.71`.

## Files and symbols

- `/root/.pi/agent/settings.json` → `packages[]` (29 entries), `defaultProvider`, `defaultModel`, `enabledModels`, `extensionChangelogVersions` (historical entries only).
- `/root/.pi/agent/mcp.json` → `mcpServers.{browseros-neo, codegraph, context7, engram, fast-anything, firecrawl-local, graphify, beacon-local}`.
- `/root/.pi/agent/skills/` → `anything-suite`, `container-test-matrix`, `gentle-ai` (symlink to `gentle-pi/skills/gentle-ai`), `graphify`, `issue-ops`, `learning-opportunities`, `orient`, `tigerstyle`.
- `/root/.agents/skills/` → 240 top-level skill directories, each with `SKILL.md` (Pi documents `~/.agents/skills/` as a supported discovery location).
- `/root/git/fork/boadij/pi-herdsman/package.json` → `pi.extensions: ["./dist/index.js"]`, `pi.skills: ["./SKILL.md", "./skills"]`, `piHerdsman.runtime.pi: "1.4.0"`, `piHerdsman.runtime.herdr.version: "0.9.5"`.
- `/root/.herdr/worktrees/pi-model-fit/evolution/.pi/pi-extensible-workflows/settings.json` → `extensionSettings.herdr.enableFullyInspectableMode: false`.
- `/root/.pi/agent/crashes.json` → 5 entries: 1 ENOSPC (2026-11-24), 1 stale-extension-ctx (2026-12-02), 3 `terminal_lost` EIO (2026-12-03/05). None names a specific extension.

## Confirmed facts

### Inventory

Columns: name · source · version/commit · declared capability · verified capability · method · timestamp. "Tools listed" means MCP `initialize` + `tools/list` succeeded; it does **not** prove a tool call works.

#### Pi extension packages (29)

| Name | Source | Version/commit | Declared capability | Verified capability | Method | Timestamp |
|---|---|---|---|---|---|---|
| chrome-cdp-skill | git vekexasia/chrome-cdp-skill@feat/cdp-ws-url | v1.1.0 / `3826614` | Control a live Chrome session | Package + skill present; runtime unknown | git/package.json/pi list | 2026-12-08T01:18Z |
| pi-high-availability | git vekexasia/pi-high-availability | v2.1.0 / `4e7b963` | Automatic failover on quota/capacity | Entrypoint present; runtime unknown | package.json | 2026-12-08T01:18Z |
| pi-codex-image | git vekexasia/pi-codex-image | v0.2.2 / `aae270f` | Codex-style image generation/view tools | Entrypoint present; runtime unknown | package.json | 2026-12-08T01:18Z |
| pi-vim | npm | 0.16.0 | Vim modal editing | Entrypoint present; runtime unknown | package.json | 2026-12-08T01:18Z |
| pi-markdown-preview | npm | 0.29.2 | Markdown/LaTeX preview | Entrypoint present; runtime unknown | package.json | 2026-12-08T01:18Z |
| ponytail | git DietrichGebert/ponytail | v5.3.3 / `ebd8654` | Lazy-senior-dev guidance | Entrypoint present; runtime unknown | package.json | 2026-12-08T01:18Z |
| pi-omplike-advisor | local `packages/` | 0.1.0 | Second-model per-turn review | Entrypoint present; runtime unknown | package.json | 2026-12-08T01:18Z |
| @sting8k/pi-vcc | npm | 0.13.0 | Algorithmic transcript compactor | Entrypoint present; runtime unknown | package.json | 2026-12-08T01:18Z |
| pi-tool-display | npm | 0.5.0 | Compact tool-call rendering | Entrypoint present; runtime unknown | package.json | 2026-12-08T01:18Z |
| pi-notify | git vekexasia/pi-notify | v1.5.0 / `a0bb3d8` | Desktop notifications | Entrypoint present; runtime unknown | package.json | 2026-12-08T01:18Z |
| pi-anthropic-auth | git gotgenes/pi-anthropic-auth | v3.7.0 / `3766ccd` | Anthropic OAuth compatibility | Entrypoint present; runtime unknown | package.json | 2026-12-08T01:18Z |
| gentle-pi (filtered) | npm | 5.2.1 | ODD development harness | Entrypoint/skill present; enabled subset unknown | package.json | 2026-12-08T01:18Z |
| pi-companion | npm | 0.5.2 | Second read-only chat | Entrypoint present; runtime unknown | package.json | 2026-12-08T01:18Z |
| pi-extension-pack (filtered) | git gwelinder/pi-extension-pack | 0.1.0 / `66ffb79` | Curated extensions/skills | Entrypoint present; filtered subset unverified | package.json | 2026-12-08T01:18Z |
| @router-for-me/pi-cliproxyapi-provider (filtered) | npm | 1.5.1 | CLIProxyAPI model registration + TPS | Entrypoint present; `tps.ts` filtered off; runtime unknown | package.json/settings | 2026-12-08T01:18Z |
| gentle-engram | npm | 0.8.0 | Persistent memory | Entrypoint present; runtime unknown | package.json | 2026-12-08T01:18Z |
| pi-emphasis | git johnlindquist/pi-emphasis | 0.2.0 / `f884b73` | Colored status/headings | Entrypoint present; runtime unknown | package.json | 2026-12-08T01:18Z |
| pi-promptimize | git dimitritholen/pi-promptimize | 1.3.0 / `196acf6` | `/promptimize` prompt rewriting | Entrypoint present; runtime unknown | package.json | 2026-12-08T01:18Z |
| pi-btw | npm | 0.9.0 | Parallel side conversations | Entrypoint present; runtime unknown | package.json | 2026-12-08T01:18Z |
| @narumitw/pi-goal | npm | 0.55.12 | Autonomous `/goal` completion | Entrypoint present; runtime unknown | package.json | 2026-12-08T01:18Z |
| pi-herdsman | local git fork | 0.37.0 / `4593567` | Async subagent fleet orchestration | Delegation tools present and used in this session | package.json + this session | 2026-12-08T01:18Z |
| @piewf/herdr | npm | 6.4.0 | Herdr integration (description empty) | Entrypoint present; `herdr` binary 0.9.5 responds; runtime integration unknown | package.json + `herdr --version` | 2026-12-08T01:18Z |
| i-have-adhd | git ayghri/i-have-adhd@main | 0.5.0 / `cac5dd3` | ADHD-shaped output | Entrypoint present; runtime unknown | package.json | 2026-12-08T01:18Z |
| pi-atelier | npm | 0.22.0 | Status rail / activity sidebar | Entrypoint present; runtime unknown | package.json | 2026-12-08T01:18Z |
| pi-model-fit | npm | 0.4.11 | Model/route/context evaluation | Entrypoint + `SKILL.md` present; runtime unknown | package.json | 2026-12-08T01:18Z |
| pi-herdr-orchestration (filtered) | npm | 1.8.7 | Multi-agent repo orchestration | 4 extensions, 3 skills declared; `pi-herdr-orchestrator` skill filtered off; runtime unknown | package.json/settings | 2026-12-08T01:18Z |
| pi-extensible-workflows (filtered) | npm | 6.4.0 | Workflow orchestration/codemode | 4 extensions declared; `dist/subagents/index.js` filtered off; project settings file present; runtime unknown | package.json/settings | 2026-12-08T01:18Z |
| agent-beacon | git asymptote-labs/agent-beacon | no package version; `77a2ee7` (tag `v1.3.71-47`) | Beacon skills manifest | Entrypoint absent (`pi.extensions: []`), skill present; runtime unknown | package.json | 2026-12-08T01:18Z |
| pi-ext-roles | git darkrei08/pi-ext-roles | 0.2.1 / `58b4031` | Independent role resolution | Entrypoint present; runtime unknown | package.json | 2026-12-08T01:18Z |

#### MCP services (8)

| Name | Source | Version/commit | Declared capability | Verified capability | Method | Timestamp |
|---|---|---|---|---|---|---|
| browseros-neo | `http://127.0.0.1:9010/mcp` | server 0.0.93 | Browser automation, 24 tools | `initialize` 200 + 24 tools listed; GET 406; tool calls unknown | curl + `pi mcp list` | 2026-12-08T01:18Z |
| codegraph | `codegraph serve --mcp` | codegraph 1.6.2 | Repo code graph, 1 tool | Handshake + 1 tool listed; this worktree has no `.codegraph/`, so project queries unavailable; tool call unknown | `pi mcp list`, `ls -d .codegraph` | 2026-12-08T01:18Z |
| context7 | `npx -y --package=@upstash/context7-mcp@2.2.5 -- context7-mcp` | 2.2.5 (cached under `~/.npm/_npx/d6865b06…`) | Library docs, 2 tools | Handshake + 2 tools listed from cached package; tool call unknown | `pi mcp list` + cache read | 2026-12-08T01:18Z |
| engram | `node -e …` → `engram mcp --tools=agent` | engram 3.7.2 | Persistent memory, 23 tools | Handshake + 23 tools listed; `mem_doctor` not re-run; tool calls unknown | `pi mcp list`, `engram --version` | 2026-12-08T01:18Z |
| fast-anything | `fast-anything mcp` | 0.8.6 | Profiling/Rust porting, 8 tools | Handshake + 8 tools listed; tool calls unknown | `pi mcp list`, `--version` | 2026-12-08T01:18Z |
| firecrawl-local | `http://127.0.0.1:3010/mcp` | server 3.42.0 | Search/scrape/research, 29 tools | `initialize` 200 + 29 tools listed; GET 405; ordinary search and Alexandria access unverified | curl + `pi mcp list` | 2026-12-08T01:18Z |
| graphify | `/root/.local/bin/graphify-mcp /root/.graphify/global-graph.json` | graphify 0.9.103 | Cross-repo code graph, 10 tools + resources | Handshake + 10 tools/resources listed; tool calls unknown | `pi mcp list`, `graphify --version` | 2026-12-08T01:18Z |
| beacon-local | `beacon mcp serve --log-path …` | beacon 1.3.71 | Local activity/spend queries, 11 tools | Handshake + 11 tools listed; tool calls unknown | `pi mcp list`, `--version` | 2026-12-08T01:18Z |

#### Skills

| Name | Source | Version/commit | Declared capability | Verified capability | Method | Timestamp |
|---|---|---|---|---|---|---|
| `~/.agents/skills` collection | user global skills dir | unversioned (240 dirs) | 240 discoverable skills | 240 `SKILL.md` with valid frontmatter; 3 skills have missing referenced files; runtime loading unverified | structural scan | 2026-12-08T01:18Z |
| `~/.pi/agent/skills` collection | user Pi skills dir | unversioned (8 entries) | 8 discoverable skills | 8 `SKILL.md` valid; `gentle-ai` symlink resolves; runtime unverified | structural scan | 2026-12-08T01:18Z |
| pi-model-fit (skill) | `~/.agents/skills/pi-model-fit` | unversioned | Model/alias/effort and context-budget evaluation | Frontmatter valid; not invoked | structural scan | 2026-12-08T01:18Z |
| pi-skill-fit | `~/.agents/skills/pi-skill-fit` | unversioned | Rank installed capabilities against a query | Frontmatter valid; not invoked | structural scan | 2026-12-08T01:18Z |
| pi-data-search | `~/.agents/skills/pi-data-search` | unversioned | Source discovery and evidence gathering | Frontmatter valid; not invoked | structural scan | 2026-12-08T01:18Z |
| research | `~/.agents/skills/research` | unversioned | Investigate primary sources; write findings file | Frontmatter valid; used indirectly for this task | structural scan | 2026-12-08T01:18Z |
| wayfinder | `~/.agents/skills/wayfinder` | unversioned | Map long work as decision tickets | Frontmatter valid; not invoked | structural scan | 2026-12-08T01:18Z |
| pi-herdr-orchestrator | `~/.agents/skills/pi-herdr-orchestrator` | unversioned | Multi-agent repo orchestration | Frontmatter valid; package copy is filtered off | structural scan | 2026-12-08T01:18Z |
| herdr | `~/.agents/skills/herdr` | unversioned | Control Herdr panes/tabs/workspaces | Frontmatter valid; `herdr 0.9.5` responds | structural scan + binary | 2026-12-08T01:18Z |
| project-memory | `~/.agents/skills/project-memory` | unversioned | Maintain `.ai/` memory via ai-memory-kit | Frontmatter valid; not invoked | structural scan | 2026-12-08T01:18Z |
| skill-registry | `~/.agents/skills/skill-registry` | unversioned | Index skills by trigger/path | Frontmatter valid; not invoked | structural scan | 2026-12-08T01:18Z |
| find-skills | `~/.agents/skills/find-skills` | unversioned | Discover/install skills | Frontmatter valid; not invoked | structural scan | 2026-12-08T01:18Z |
| skill-creator | `~/.agents/skills/skill-creator` | unversioned | Create/validate skills | Frontmatter valid; not invoked | structural scan | 2026-12-08T01:18Z |
| skill-improver | `~/.agents/skills/skill-improver` | unversioned | Audit/upgrade skills | Frontmatter valid; not invoked | structural scan | 2026-12-08T01:18Z |
| skillopt-sleep | `~/.agents/skills/skillopt-sleep` | unversioned | Offline self-improvement from sessions | Frontmatter valid; not invoked | structural scan | 2026-12-08T01:18Z |
| graphify (skill) | `~/.pi/agent/skills/graphify` | unversioned | Build/query code knowledge graph | Frontmatter valid; CLI 0.9.103; not invoked | structural scan | 2026-12-08T01:18Z |
| anything-suite | `~/.pi/agent/skills/anything-suite` | unversioned | Select an installed Anything CLI tool | Frontmatter valid; not invoked | structural scan | 2026-12-08T01:18Z |
| container-test-matrix | `~/.pi/agent/skills/container-test-matrix` | unversioned | Verify changes across container platforms | Frontmatter valid; not invoked | structural scan | 2026-12-08T01:18Z |
| issue-ops | `~/.pi/agent/skills/issue-ops` | unversioned | Author/triage GitHub/GitLab issues/PRs | Frontmatter valid; not invoked | structural scan | 2026-12-08T01:18Z |
| learning-opportunities | `~/.pi/agent/skills/learning-opportunities` | unversioned | Deliberate skill development exercises | Frontmatter valid; not invoked | structural scan | 2026-12-08T01:18Z |
| orient | `~/.pi/agent/skills/orient` | unversioned | Generate repo `orientation.md` | Frontmatter valid; not invoked | structural scan | 2026-12-08T01:18Z |
| tigerstyle | `~/.pi/agent/skills/tigerstyle` | unversioned | TigerStyle engineering discipline | Frontmatter valid; not invoked | structural scan | 2026-12-08T01:18Z |

Facts stated above are direct reads of the named files or probe outputs. All 8 MCP servers completed an MCP handshake and returned a tool catalog; none was exercised with a tool call. The 4 concrete missing skill references are `cloudflare/references/mcp.md`, `crowdsec-service-api/references/configure/allowlists.md`, `crowdsec-service-api/references/install/console.md`, and `hyperframes/assets/fonts`.

## Contradictory evidence

- Issue #33's supplied audit lists pi-extensible-workflows as installed `6.3.0`; fresh `pi list`/`package.json` shows `6.4.0`.
- Issue #33 reports MCP endpoints only as reachable (GET 405/406). Fresh probes show GET 405/406 **and** JSON-RPC `initialize` POST returning HTTP 200 for both URL servers, with `pi mcp list` enumerating 108 tools across all 8 servers.
- Issue #33 describes runtime `@piewf/pi-ext-roles@0.2.1`; fresh `pi list` shows a git checkout `darkrei08/pi-ext-roles` at `58b4031`, whose package version is also `0.2.1`. Same version, different source identity.
- `agent-beacon/package.json` has no `version`; its git tag is `v1.3.71-47` and the `beacon` binary reports `1.3.71`.
- pi-herdsman declares runtime compatibility `pi 1.4.0`; the actual Pi is `1.8.0` (herdr matches at `0.9.5`).
- `settings.json.extensionChangelogVersions` contains historical pi-herdr-orchestration entries (1.2.6 through 1.8.7) and a git pi-atelier commit, while current packages are `pi-herdr-orchestration@1.8.7` and npm `pi-atelier@0.22.0`. These are historical changelog records, not current versions.
- Several package versions are ahead of their nearest git tag (e.g. pi-notify package `1.5.0` vs tag `v1.3.0-11`, ponytail `5.3.3` vs `v5.3.3-4`), so tags alone are not reliable version evidence.

## Unknowns

- Whether any MCP **tool call** works: only handshake and tool listing were verified. Codegraph project queries are known to be unavailable in this worktree because `.codegraph/` is absent.
- Whether context7 resolves the cached 2.2.5 package without network access, and whether firecrawl ordinary search or Alexandria access works.
- Whether each extension actually loads and behaves as declared at runtime; only entrypoint presence and the running pi-herdsman fleet were verified.
- Whether each skill loads and executes correctly at runtime; only structural validity was checked. Skill name collision resolution among package skills and standalone copies is untested.
- Upstream freshness of every git checkout and the contents/intent of the 9 dirty worktrees.
- Effective enabled/disabled subset for filtered packages (gentle-pi, pi-extension-pack, pi-herdr-orchestration, pi-extensible-workflows, pi-cliproxyapi-provider).
- Whether the 5 crash records implicate any currently installed extension.

## Quantitative findings

- 29 installed Pi packages: 13 git checkouts and 16 npm/local-path packages.
- 8 configured MCP servers, all handshake-verified; 108 MCP tools listed in total (24 browseros-neo, 1 codegraph, 2 context7, 23 engram, 8 fast-anything, 29 firecrawl-local, 10 graphify, 11 beacon-local).
- 248 standalone `SKILL.md` files (240 in `~/.agents/skills`, 8 in `~/.pi/agent/skills`), 248 unique declared names, 0 invalid frontmatter.
- 5 package-declared skills; one (`pi-herdr-orchestrator`) is filtered off, and a standalone copy also exists.
- 4 concrete missing referenced skill files; 2 placeholder-style references (`assets/api_<service>…`, `assets/...`) were not counted as concrete.
- Versions: Pi 1.8.0, herdr 0.9.5, pi-herdsman 0.37.0, codegraph 1.6.2, engram 3.7.2, fast-anything 0.8.6, graphify 0.9.103, beacon 1.3.71, context7-mcp 2.2.5.

## Decision alternatives

- **A. Treat handshake + tool listing as "functional".** Fast, no side effects, but overstates capability: it does not prove a tool call succeeds.
- **B. Require one representative read-only tool call per MCP before claiming functional.** Stronger evidence, but needs a safe tool per server and may touch credentials or external services; not done here.
- **C. Inventory only `pi list` + `settings.json`.** Rejected: it says nothing about MCP or skills and cannot distinguish installed from functional.
- **D. One table row per skill (248+).** Rejected as unreadable; grouped collection rows plus individual rows for model/effort-relevant skills preserve the useful signal.
- **E. Chase upstream commits for every git package.** Rejected for this ticket: network-dependent and duplicative of #33's update checklist.

## Recommended decision

Record all 8 MCP services as **handshake-verified and catalog-verified, not call-verified**, and mark tool execution unknown. Treat the 248 skills as installed and structurally valid except the 4 missing references; only `pi-model-fit` directly targets model/effort intelligence, with `pi-skill-fit` for capability routing and `skillopt-sleep`/`project-memory` for learning and memory. Make no package, config or credential changes; leave update decisions to #33's checklist. Before a workflow relies on an MCP tool, run one bounded read-only call against that specific tool.

## Confidence

- High: installed package versions/commits, MCP handshake and tool counts, skill counts and structural validation, runtime binary versions.
- Medium: interpretation of filtered packages and skill collision behavior.
- Low: actual MCP tool execution, per-extension/per-skill runtime behavior, upstream freshness.

## Trade-offs

- Bounded probes preserve the no-change constraint but leave tool-call functionality unproven; deeper probes would raise confidence at the cost of possible side effects or credential use.
- Not running `npx` avoided an install/update, so context7's independence from the network cache remains unknown even though its handshake succeeded.
- Grouping the 240 global skills keeps the document readable but gives less per-skill evidence than an exhaustive table.
- Using only local evidence avoids network variance but cannot establish whether checkouts are behind upstream.

## Downstream implications

- Map #66 can cite this as the environment baseline; any later claim of "MCP works" must name the tool actually called.
- Model/effort decisions should route through `pi-model-fit`; capability routing through `pi-skill-fit`.
- The 4 skills with missing referenced files may fail when loaded and should be repaired or avoided.
- Codegraph queries in this worktree need a `.codegraph/` index before they can work.
- #33 remains the owner of update/sync actions; this inventory should be re-probed after any package change.

## Remaining blockers

- No safe, bounded per-tool MCP probe has been run, so tool-level functionality is unresolved.
- Upstream commit comparison requires network access and is out of scope here.
- Runtime skill/extension invocation requires model sessions beyond this read-only inventory.
- Dirty worktrees need owner review before any update or checkout.
