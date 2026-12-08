# Data-search stack actually available for model and effort research

Wayfinder research ticket #69, map #66 (`darkrei08/pi-model-fit`). Probes run 2026-12-08T01:20Z-01:27Z UTC on the operator workstation. Read-only inspection; no repository file changed except this findings file.

## Research question

Which components of the operator's data-search stack are actually deployed and usable for model and effort research, and under which limits (endpoint, auth, rate, cost), so later research tickets use the real stack rather than an assumed one?

## Sources consulted

- `/root/.agents/skills/research/SKILL.md` (research method: primary sources, single findings file).
- `/root/.agents/skills/pi-data-search/SKILL.md` and `references/providers.md`.
- `docs/research/access-routing.md` from `pi-dotenv` at commit `7e0b370` (read via `git show`; the file is not present in the current `ca5a3d8` checkout).
- `references/research-toolchain.md`, `references/source-index.md` and `scripts/doctor.mjs` in this worktree.
- GitHub issue #43 resolution comment (prior stack audit, 2026-11-24) and issue #69 body.
- `data-research-stack` docs: `docs/provider-routing.md`, `docs/research-providers.md`, `docs/reusable-data-search.md`, `docs/architecture/data-search-stack/cost-analysis.md`, `benchmarks.md`.
- `docker ps`, `docker inspect`, `ss -ltnp`, endpoint probes with `curl`, MCP `initialize`/`tools/list`/`tools/call`, and direct HTTP reads of the six official source hosts.

## Repositories, versions and commits

| Repository / component | Version or commit | Notes |
|---|---|---|
| `pi-model-fit` worktree | `510aa5f` on `evolution` | This worktree; `references/research/` was created for this file. |
| `data-research-stack` | `b6c9744` on `dev` | Compose owner for the running services. |
| `pi-data-search` skill | `dcef6e3` on `feat/standalone-data-search`; skill metadata version 1.0 | Provider contract used by the skill. |
| `pi-dotenv` | `ca5a3d8` on `docs/dev-process-directives` | `access-routing.md` only recovered from `7e0b370`. |
| Firecrawl MCP | `ghcr.io/firecrawl/firecrawl-mcp-server:latest` digest `sha256:e2cf0467…` | 29 tools listed. |
| Firecrawl API | `ghcr.io/firecrawl/firecrawl:latest` digest `sha256:3736b758…` | Paired RabbitMQ, Redis, Postgres, Playwright containers. |
| Crawl4AI | `unclecode/crawl4ai:0.9.6` | `/health` reports version `0.9.6`. |
| BrowserOS neo | `ghcr.io/browseros-ai/neo:latest`; MCP `serverInfo.version` `0.0.93` | Persistent operator profile. |
| Scrape01 | `data-research-stack/scrape01:1.0.0` | `/api/ping` reports `1.0.0`. |
| Firecrawl Playwright service | `ghcr.io/firecrawl/playwright-service:latest` | Running internally for Firecrawl; not published on host port 3000. |
| Lightpanda | unavailable | No container and no CDP listener; stack docs record its retirement. |

## Files and symbols

- `references/research-toolchain.md` - declared hierarchy and tool roles (Firecrawl, Crawl4AI, Scrape01, Lightpanda, BrowserOS, Playwright, Bladebro).
- `scripts/doctor.mjs` - `layers` array (component ids, targets, functional probes) and `computeVerdict`.
- `references/source-index.md` - prior evidence that Firecrawl/BrowserOS were used to open vendor pages.
- `pi-data-search` `references/providers.md` - verified provider routes and credential names.
- `access-routing.md` - decision table: `gh` for GitHub, BrowserOS neo for logged-in pages, Firecrawl for public pages, `exa`/`web_search` for discovery.
- `data-research-stack` `docs/provider-routing.md` - canonical provider-selection contract; `docs/architecture/data-search-stack/cost-analysis.md` - measured RAM/CPU/cost.

## Confirmed facts

One row per requested component. "Verified working call" is what actually succeeded; reachability and capability are kept separate. Auth sources are names only.

| Component | Endpoint or command | Auth source (name only) | Verified working call with timestamp | Rate or cost limit | Failure mode |
|---|---|---|---|---|---|
| Firecrawl MCP (`firecrawl-local`) | `http://127.0.0.1:3010/mcp` | None configured for the local MCP (`FIRECRAWL_API_KEY` unset); loopback-only | `initialize` HTTP 200 in 1.7 ms and `tools/list` returned 29 tools, 2026-12-08T01:20:45Z | Self-hosted, no per-call fee observed; local Docker resources. No documented request rate limit. | `firecrawl_scrape` did not complete: 60 s timeout at 01:22:28Z, 45 s timeout at 01:23:44Z; `firecrawl_credit_usage` timed out after 20 s at 01:23:44Z. Reachable and tool-complete, extraction unproven. |
| Firecrawl API | `http://127.0.0.1:3002` | None observed on loopback | `GET /` HTTP 200, 76 B, 1.1 ms, 2026-12-08T01:21:25Z | Same self-hosted stack; idle Firecrawl API measured at 917 MiB RAM in stack docs. | `POST /v2/scrape` for `https://example.com` timed out after 35 s with 0 bytes, 2026-12-08T01:24:38Z. |
| BrowserOS neo | `http://127.0.0.1:9010/mcp` (viewer `http://127.0.0.1:7080/`) | BrowserOS persistent operator profile; MCP has no token | `initialize` HTTP 200 in 1.9 ms, `tools/list` 24 tools, and `browser_profiles {action:list}` returned the loaded operator profile, 2026-12-08T01:26:45Z | Local only; no per-call fee. Measured idle 1,741 MiB RAM (about 51% of the stack). Interactive concurrency bounded by the one operator browser profile. | Not an unattended fallback: requires explicit authorization for logged-in work. Profile/session state can be lost after a container restart until pages are reopened. |
| `exa` tool | Not exposed in this agent's toolset | `EXA_API_KEY` (unset in this environment) | Unavailable, checked 2026-12-08T01:20Z | Unknown / not applicable | Tool not registered here; no call possible. |
| `web_search` tool | Not exposed in this agent's toolset | Pi search-provider configuration (not inspected) | Unavailable, checked 2026-12-08T01:20Z | Unknown / not applicable | Tool not registered here; discovery must use a configured provider in another session or `firecrawl_search` once extraction is healthy. |
| Lightpanda | CDP `http://127.0.0.1:9222/json/version` | None (CDP) | Unavailable: connection refused, 2026-12-08T01:21:25Z | Local, no fee | No container and no listener. Stack docs record Lightpanda as retired; `research-toolchain.md` still lists it as a layer. |
| Crawl4AI | `http://127.0.0.1:11235` (`/health`, `POST /md`) | `CRAWL4AI_API_TOKEN` (unset in this environment) | `GET /health` HTTP 200, 64 B, 1.6 ms, version `0.9.6`, 2026-12-08T01:21:25Z | Local; no per-call fee. No documented rate limit. | `POST /md` unauthenticated returned HTTP 401 `{"detail":"Authentication required"}` in 1.5 ms, 2026-12-08T01:22:28Z. Reachable, capability gated by the missing token. |
| Playwright | `http://127.0.0.1:3000/health` | `PLAYWRIGHT_URL` / `RESEARCH_ENABLE_PLAYWRIGHT` (both unset) | Unavailable: connection refused, 2026-12-08T01:21:25Z | Local, no fee | No host listener and no host container. A Firecrawl-internal `playwright-service` container is running but is not exposed as this endpoint. |
| Scrape01 | `http://127.0.0.1:8787` (`/api/ping`, `/api/summary`) | None observed | `GET /api/ping` HTTP 200 `{"ok":true,"version":"1.0.0"}` at 01:22:28Z; `GET /api/summary` HTTP 200, 4,069 B, 4.1 ms, 2026-12-08T01:21:25Z | Local; no per-call fee | Not a general page scraper: it serves durable datasets. Prior audit found `/health` and `/scrape` 404. |

Official model sources through the stack, direct HTTP layer (all at 2026-12-08T01:22:08Z):

| Source | URL probed | Result |
|---|---|---|
| models.dev | `https://models.dev/api.json` | HTTP 200, `application/json`, 6,845,867 B, 0.433 s |
| OpenRouter | `https://openrouter.ai/api/v1/models` | HTTP 200, `application/json`, 933,424 B, 0.280 s |
| Hugging Face | `https://huggingface.co/api/models?limit=1` | HTTP 200, `application/json`, 409 B, 0.245 s |
| arXiv | `https://export.arxiv.org/api/query?search_query=all:reasoning&max_results=1` | HTTP 206 partial, `application/atom+xml`, 2,048 B, 0.386 s |
| Epoch AI | `https://epoch.ai/benchmarks` | HTTP 200, `text/html`, 146,296 B, 0.220 s |
| METR | `https://metr.org/` | HTTP 206 partial, `text/html`, 2,048 B, 0.172 s |

All six hosts are fetchable through the stack's direct HTTP layer. Only direct HTTP was proven for all six; Firecrawl extraction was not proven for any of them in this pass because the scrape calls timed out.

Additional confirmed facts:

- `node scripts/doctor.mjs --json` reports 22 layers, verdict `partial` with `cdp` down; Firecrawl MCP/API, Crawl4AI, BrowserOS neo, Scrape01, CPA usage keeper and their containers are up; Agent Reach, Lightpanda CDP and Playwright Chromium are down/missing.
- Firecrawl MCP exposes 29 tools including `firecrawl_search`, `firecrawl_scrape`, `firecrawl_crawl`, `firecrawl_map`, `firecrawl_parse`, research-paper tools and Alexandria library tools.
- BrowserOS neo exposes 24 tools including `tabs`, `navigate`, `snapshot`, `read`, `act`, `evaluate_in_page`, `screenshot`, `pdf`, `credentials` and `payment_cards`.

## Contradictory evidence

- `references/research-toolchain.md` and `access-routing.md` describe Firecrawl as the preferred public-page reader; in this pass Firecrawl MCP handshakes but its scrape and credit-usage calls time out (35-60 s). Prior issue #43 (2026-11-24) measured a `/v2/scrape` 200 in 418 ms, so the current timeout is a regression or a cold/upstream condition, not a permanent property.
- `references/research-toolchain.md` lists Lightpanda and Playwright as available layers; the actual host has no Lightpanda container/CDP listener and no Playwright listener on port 3000. Stack documentation itself records Lightpanda as retired.
- `data-research-stack` `docs/provider-routing.md` names Lightpanda the default CDP browser, while `benchmarks.md` and the running host show it retired. The docs are internally inconsistent.
- `pi-data-search/references/providers.md` documents an authenticated Crawl4AI route; `CRAWL4AI_API_TOKEN` is unset in this environment, so only `/health` could be verified.
- `access-routing.md` routes discovery to `exa` or `web_search`; neither tool is registered in this subagent's toolset, and `EXA_API_KEY` is unset.
- The doctor verdict treats `browser` as up because BrowserOS answers, even though Playwright is down; it does not test Firecrawl extraction, so its "up" states overstate usable capability.

## Unknowns

- Whether Firecrawl extraction would recover after warm-up; the root cause of the timeout was not diagnosed (no container logs were inspected).
- Whether `CRAWL4AI_API_TOKEN` exists in the operator's ignored `.env` or interactive shell even though it is unset here; with a token, `/md` may still work.
- Whether `exa`/`web_search` are available in other Pi sessions; they are not in this one.
- Measured throughput, P99 latency and concurrency limits for every local service; no load generator was run.
- Scrape01 dataset freshness and whether its datasets cover model/effort research.
- Which BrowserOS profile logins exist and which of them are authorized for research.
- Lightpanda rendering quality (cannot be tested while absent).
- Whether the Firecrawl-internal Playwright service could be exposed deliberately; that would be a configuration change and is out of scope.

## Quantitative findings

- Stack idle footprint from `data-research-stack` measured docs (2026-12-07): 13 containers, 3.4 GiB RAM of 31.75 GiB, 0.34 core; BrowserOS neo 1,741 MiB (51%), Firecrawl API 917 MiB (27%).
- Recurring cash cost: no external provider; estimated electricity only, 1.8-2.7 EUR/month (22-33 EUR/year) under the documented assumptions. Maintenance attention is estimated at 400-1,000 EUR/year, an order of magnitude larger.
- Firecrawl MCP: 29 tools; BrowserOS neo: 24 tools.
- Local HTTP control-plane latency: Firecrawl MCP initialize 1.7 ms; BrowserOS initialize 1.9 ms; Crawl4AI health 1.6 ms; Scrape01 summary 4.1 ms.
- Official-source payloads: models.dev 6.85 MB in 0.433 s; OpenRouter 933 KB in 0.280 s; Hugging Face 409 B in 0.245 s; arXiv 2 KB partial in 0.386 s; Epoch AI 146 KB in 0.220 s; METR 2 KB partial in 0.172 s.
- Firecrawl failures: 60 s, 45 s and 35 s timeouts (MCP scrape, MCP scrape, REST scrape), plus a 20 s credit-usage timeout.

## Decision alternatives

- A. Use only what is proven now: direct HTTP for public sources, BrowserOS neo for explicitly authorized interactive pages, Scrape01 for durable datasets. Treat Firecrawl as discovery-only until a scrape succeeds, Crawl4AI as token-gated, and Lightpanda/Playwright/exa/web_search as unavailable.
- B. Pause research tickets until Firecrawl extraction and Crawl4AI auth are repaired and re-probed.
- C. Route all extraction through BrowserOS neo; it works but is heavy (1.7 GiB idle), interactive, and requires authorization.
- D. Use an external hosted search provider (Exa or the Pi `web_search` provider) instead of local Firecrawl; currently unconfigured in this environment.

## Recommended decision

Choose A. For later model/effort research tickets: fetch known public URLs with direct HTTP first; use `gh` for GitHub; reserve BrowserOS neo for interactive or authenticated pages with explicit authorization; use Scrape01 only for dataset work. Do not cite Firecrawl as a retrieval provider until a bounded scrape and a credit-usage call succeed, and do not use Crawl4AI without `CRAWL4AI_API_TOKEN`. Record the provider, URL, timestamp and status per source. Option B is the fallback if a ticket strictly requires Firecrawl search or Crawl4AI extraction rather than plain HTTP.

## Confidence

- High: reachability/down states of every component, direct HTTP fetchability of the six official sources, BrowserOS and Firecrawl MCP handshakes, Scrape01 dataset-only role, absence of `exa`/`web_search` from this toolset.
- Medium: Firecrawl extraction being currently unusable rather than merely slow/cold; the exact timeout cause is undiagnosed.
- Medium: rate-limit and cost statements, which come from stack documentation and measured idle resources rather than a load test.
- High: Crawl4AI capability is gated in this environment because the token is unset; whether a token exists elsewhere is unknown.

## Trade-offs

- Direct HTTP is fast, free and reproducible but has no JavaScript rendering and cannot read logged-in pages.
- BrowserOS neo covers interactive/authenticated pages but is the heaviest service, single-profile, and requires human authorization.
- Firecrawl would be the best general crawler if extraction worked; right now its control plane works and its data plane does not, so relying on it would silently turn a timeout into missing evidence.
- Crawl4AI is fast and Chromium-capable but unusable without its token; extracting or inventing a token is not allowed.
- Keeping Lightpanda/Playwright in the documented hierarchy costs attention and produces false capability claims; recording them as unavailable is cheaper and more honest.

## Downstream implications

- Later research tickets can proceed against models.dev, OpenRouter, Hugging Face, arXiv, Epoch AI and METR through direct HTTP now.
- Any ticket that needs discovery/search should either get `exa`/`web_search` configured or wait for Firecrawl search to be proven; `firecrawl_search` was not tested separately because the scrape data plane already timed out.
- Evidence records should separate "endpoint reachable" from "extraction worked"; the doctor's liveness verdict alone is not sufficient.
- The stack documentation should be reconciled (Lightpanda retired, Playwright host endpoint absent, Firecrawl extraction status) before it is used as a routing authority again.

## Remaining blockers

- Firecrawl scrape/search data plane unresponsive (timeouts), root cause unknown.
- `CRAWL4AI_API_TOKEN` not available in this environment.
- `exa` and `web_search` not exposed to this agent; `EXA_API_KEY` unset.
- Lightpanda and host Playwright unavailable.
- No load/concurrency measurements, so rate limits remain undocumented.
