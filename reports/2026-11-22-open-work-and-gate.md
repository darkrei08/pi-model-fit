# Open work closure and data-search gate - 2026-11-22

## 1. Closed tasks

| id | source path:line | written state | closure evidence | commit |
|---|---|---|---|---|
| A1 | `scripts/doctor.mjs:14,113,154,170` | open | Agent Reach is an opt-in doctor layer; `AGENT_REACH_ENABLED=1 doctor --layer agent-reach --json` reports `state: up` with CLI evidence; tests cover disabled/enabled/missing binary | `7655350` |
| A4 | `scripts/doctor.mjs:17` | open | Playwright probe uses `/health`; curl and doctor report HTTP 200; test pins the endpoint | `66231f7` |
| A2/A3 | `references/research-toolchain.md:19-22,31-32,37`; `docs/adr/periodic-model-fit-playbook.md:24-25,30`; `references/source-index.json:11` | open | Agent Reach, Scrape01 and Bladebro documented consistently; new `scripts/stack-docs.test.mjs` pins registry/doc/doctor alignment | `370a10f` |
| A5/A7 | `odd/tasks/periodic-model-fit-recommendation-20261121.md:22-24`; `odd/tasks/sol-model-effort-benchmark-20261121.md:21-25`; `odd/tasks/fit-runtime-audit-20261121.md:36-41` | pending/in_progress | rows now point to superseding commits; Heeler T4 explicitly BLOCKED outside this repo | `2719d31` |
| A8 | `references/source-index.md:44-58` | partly superseded/contradictory | D1-D6 recorded as RESOLVED or PARTIALLY RESOLVED; Arena no longer described as unopened; X, Reddit and one llmbenchmark column remain explicitly UNKNOWN/BLOCKED | `b708d6b` |
| Gate probe | `scripts/doctor.mjs:18` | missing check | Bladebro is now a browser layer probed by doctor; currently `missing` because the binary is not installed | `f03bc46` |

## 2. Superseded tasks and proof

| task | source | written state | proof it is superseded |
|---|---|---|---|
| periodic T3-T5 | `odd/tasks/periodic-model-fit-recommendation-20261121.md:22-24` | in_progress/pending | L5-L7 record script execution, determinism, patch dry-run and two GGA rounds; commit `6b1e913` |
| sol benchmark T2-T6 | `odd/tasks/sol-model-effort-benchmark-20261121.md:21-25` | in_progress/pending | L4-L8 record 636 runs, mapping, three GGA rounds and source-index update; commits `0978d1b`, `4817417`, `bd08cae` |
| model-fit refresh T3-T5 | `odd/tasks/model-fit-refresh-20261119/tasks:6-8` | pending | `odd/tasks/model-fit-refresh-20261119.md:30` records canon/report updates and 70/70 checks |
| cliproxy-provider-model-refresh "Commit: pending" | `odd/tasks/cliproxy-provider-model-refresh-20261121.md:30-34` | pending | sibling `odd/cliproxy-provider-model-refresh-20261121/tasks:1-5` marks all done |
| provider-diversification "Commit: pending" | `odd/tasks/provider-diversification-20261026.md:14-17` | pending | same file line 26 records verification PASS; no push was a decision, not a missing implementation |
| model-route-refresh | `odd/tasks/model-route-refresh-20261121.md:26-30` | done | L7-L9: 21/21 alias probes, 85/85 pi-model-fit tests, 91/91 dotenv tests |

Not reopened: historical ledgers whose work is already covered by later commits.

## 3. Data-search gate

| Check | Result | Evidence |
|---|---|---|
| Agent Reach installed and callable | PASS | `/root/.local/bin/agent-reach`; `AGENT_REACH_ENABLED=1 node scripts/doctor.mjs --layer agent-reach --json` → `state: up`, `Agent Reach CLI answered: agent-reach — internet access for AI agents` |
| Agent Reach probed in pi-model-fit | PASS | `scripts/doctor.mjs:14,113,154,170` |
| Agent Reach session pushed | FAIL | worktree `data-research-stack-agent-reach` branch `feat/agent-reach-bridge` is `ahead 5`; `ls-remote origin feat/agent-reach-bridge` is empty |
| Bladebro installed | FAIL | `command -v bladebro` empty; `doctor --layer browser` reports `bladebro missing` |
| Bladebro adapter committed | FAIL | main `data-research-stack` checkout has staged/untracked adapter files on `feat/lz4-scrapling`; no bladebro branch |
| Bladebro pushed | FAIL | `ls-remote origin feat/agent-search-bladebro-integration` is empty |
| pi-model-fit local work pushed | PASS | `main` equals `origin/main` at `f03bc46` |

**Gate: FAIL.** Criteria to resume research: both external session branches committed and present on origin; Bladebro binary/MCP installed so doctor reports it `up` or a separately approved decision records it as permanently excluded; Agent Reach remains `up` with `AGENT_REACH_ENABLED=1`; then rerun full doctor and tests.

Four checks were performed: before the closure commits, after the final push, and twice after the user reported the stack enabled. The external state did not change: Agent Reach CLI is up, but its branch is unpushed; Bladebro is still missing on PATH and has no remote branch. A further check is required when the data-search session reports completion with executable and pushed evidence.

## 4. Budget chosen and consumed

| Budget item | Chosen | Consumed |
|---|---:|---:|
| Inference probes per route | max 1 | 0 |
| Web search passes per official source | max 1 | 0 |
| Equivalent spend cap | $0.05 | $0 |
| Retries on 429 | 0 | 0 |

No model/price research was started because the gate failed. Earlier benchmark data in this report is existing repository evidence, not a new probe.

## 5. Capacity comparison from existing evidence

| Modello | Route | Asse | Valore misurato / fonte |
|---|---|---|---|
| `gpt-6-sol` | `cliproxyapi/gpt-6-sol` | route context / output | 272K / 128K, `pi --list-models` 2026-11-21; vendor API 1.05M / 128K, OpenAI docs |
| `gpt-6-sol` | `cliproxyapi/gpt-6-sol` | effort | low-medium-high-xhigh-max-ultra in gateway catalog; `ultra` rejected by CLI, `NOT RUN` as real effort |
| `gpt-6-sol` | `cliproxyapi/gpt-6-sol` | local latency / tasks | max 4/4, median 2.38 s, cost 0.004048; `references/benchmarks/2026-11-21/summary.json` |
| `gpt-6-sol` | `cliproxyapi/gpt-6-sol` | TTFT | 8.98 s high, 100.86 s max; Artificial Analysis default view, recorded in `comparison-canon.md:49` |
| `gpt-6-sol` | `cliproxyapi/gpt-6-sol` | task benchmark | Terminal-Bench 4 44%; `comparison-canon.md:49,114` |
| `gpt-6-sol` | `cliproxyapi/gpt-6-sol` | entitlement / quota | UNVERIFIED |
| `gpt-6-sol` | `cliproxyapi/gpt-6-sol` | 429 behaviour | UNVERIFIED; no dedicated 429 probe in this turn |
| `gpt-6.2-sol` | `cliproxyapi/gpt-6.2-sol` | route context / output | 500K / 128K, gateway/Pi route metadata; vendor 1.05M / 128K |
| `gpt-6.2-sol` | `cliproxyapi/gpt-6.2-sol` | local latency / tasks | medium 4/4, median 2.75 s, cost 0.004108; xhigh 4/4, 2.79 s; `summary.json` |
| `gpt-6.2-sol` | `cliproxyapi/gpt-6.2-sol` | task benchmark | llmbenchmark 2026-11-21 overall 79.9, coding 83.1; `references/source-index.md` |
| `gpt-6.2-sol` | `cliproxyapi/gpt-6.2-sol` | TTFT | UNKNOWN; no TTFT measurement read |
| `gpt-6.2-sol` | `cliproxyapi/gpt-6.2-sol` | 429 behaviour | historical `429 model_cooldown · usage_limit_reached`; `odd/tasks/reviewer-provider-separation-20261121.md:28` |
| `gpt-6.2-sol` | `cliproxyapi/gpt-6.2-sol` | entitlement / quota | UNVERIFIED |
| `gpt-6.1-terra` | `cliproxyapi/gpt-6.1-terra` | local latency / tasks | high 4/4, median 2.41 s, cost 0.002024; `summary.json` |
| `gpt-6.1-terra` | `cliproxyapi/gpt-6.1-terra` | independence | family `terra`, different from writer family `luna`; periodic recommendation proposal |

No canonical matrix value was changed from this table. The comparison is a gate-blocked input for the next research cycle.

## 6. Files modified and checks

Created or modified in `pi-model-fit`:

- `scripts/doctor.mjs`
- `scripts/doctor.test.mjs`
- `scripts/stack-docs.test.mjs`
- `references/research-toolchain.md`
- `references/source-index.md`
- `references/source-index.json`
- `docs/adr/periodic-model-fit-playbook.md`
- `odd/tasks/close-open-work-data-search-gate-20261122.md`
- `odd/tasks/periodic-model-fit-recommendation-20261121.md`
- `odd/tasks/sol-model-effort-benchmark-20261121.md`
- `odd/tasks/fit-runtime-audit-20261121.md`
- this report

Commands and results:

| Command | Result |
|---|---|
| `node --test scripts/*.test.mjs` | PASS, 93/93 |
| `node scripts/doctor.mjs --layer agent-reach --json` with `AGENT_REACH_ENABLED=1` | PASS, `state: up` |
| `node scripts/doctor.mjs --layer playwright-chromium --json` | PASS, HTTP 200 |
| `node scripts/doctor.mjs --layer browser --json` | BrowserOS/Playwright up; Bladebro missing |
| `git diff --check` | PASS |
| `git -C ... status --short --branch` | clean, `main...origin/main` |
| `patch --dry-run -p1 < reports/2026-11-21-periodic-recommendation.diff` | PASS from earlier verification, not rerun after these docs-only commits |

## 7. Commits, push and PR

| Commit | Subject |
|---|---|
| `765535015d6326b839fe10c1879e07c075c51957` | fix(model-fit): probe Agent Reach in doctor |
| `66231f7f4555413a423d7e73d9d24ac547a1ee70` | fix(model-fit): probe Playwright health endpoint |
| `370a10f1ba9a7e229cf6ee18651fbfb6097aba0f` | docs(model-fit): align documented research stack |
| `2719d317fe0e1b939e948eea77a5b755193b39bf` | docs(model-fit): close superseded work ledger |
| `b708d6b7b72d9cf916fb9ea8809fb56cc099fa91` | docs(model-fit): reconcile source index open items |
| `f03bc4623627b4e95f84816431bcb1a868d565be` | fix(model-fit): probe Bladebro in doctor |

Push: `958a68d..b708d6b main -> main`, then `b708d6b..f03bc46 main -> main`. `origin/main` equals local `f03bc46`.

PR: `gh pr list --repo darkrei08/pi-model-fit --state open` shows eight older open PRs (38, 37, 36, 35, 34, 32, 31, 30). None represents this push; no new PR was requested or created.

## 8. Not verified

| Item | State | Cause |
|---|---|---|
| Model/price web research | NOT RUN | gate FAIL |
| New CLIProxyAPI inference and quota probes | NOT RUN | gate FAIL; budget unconsumed |
| Gemini 4 family availability | BLOCKED | gateway does not register models; needs external CPA image upgrade |
| iOS Heeler vertical-scroll audit | BLOCKED | target repository outside pi-model-fit |
| Manual `/pi-model-fit` keypress pager verification | BLOCKED | requires interactive TUI session |
| Bladebro runtime | BLOCKED | binary absent, session uncommitted/unpushed |
| Agent Reach branch on origin | BLOCKED | branch ahead 5 locally, remote ref absent |
| Reddit comment bodies | BLOCKED | JS challenge |
| Official X posts | UNCONFIRMED | no post opened |
| One llmbenchmark column | UNKNOWN | board header uses icons, not labelled text |

## Re-check after user reported stack enabled

- Repo: `a29761c`, clean, equal to `origin/main`.
- `AGENT_REACH_ENABLED=1 node scripts/doctor.mjs --json`: verdict `full`, Agent Reach `up`, BrowserOS `up`, Playwright `up`, Chromium `up`, Bladebro `missing`.
- `git -C data-research-stack-agent-reach status`: `feat/agent-reach-bridge...origin/main [ahead 5]`.
- `git ls-remote origin feat/agent-reach-bridge`: empty.
- `git -C data-research-stack status`: adapter files still modified/uncommitted on `feat/lz4-scrapling`.
- `git ls-remote origin feat/agent-search-bladebro-integration`: empty.
- Decision: research and price reanalysis remain NOT RUN.
