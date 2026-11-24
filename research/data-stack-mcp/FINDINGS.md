# Data-search and MCP layers for pi-model-fit research

Ticket #43 (wayfinder:research, parent map #40). Probe date 2026-11-24 UTC. Host: the operator workstation that runs the data-research-stack containers. Branch: research/data-stack-mcp. Only this file is added; scripts/ and references/ are unchanged.

## Method

1. `node scripts/doctor.mjs --json` for the documented layered probe and its verdict.
2. One functional request per layer, because a listening port is not a usable research path: a layer that answers its health check can still refuse work.
3. The three in-repo routing documents plus the stack repository contract.
4. The Crawl4AI token was read from the container environment at request time and used in-process. No secret is reproduced here.

Functional probes used https://example.com, which carries no model data. They prove transport, extraction and authorization, not source coverage or benchmark truth.

## Verdict

| Layer | Target | Production-ready today | Runtime evidence (2026-11-24) |
|---|---|---|---|
| HTTP fetch (node fetch, curl) | public URLs | Yes, baseline | api.github.com/zen 200 in 178 ms; models.dev/api.json 200 in 444 ms; openai.com/news/rss.xml 200 in 229 ms |
| Firecrawl API | 127.0.0.1:3002 | Yes, v2 routes only | GET / 200; POST /v2/scrape 200 in 418 ms with markdown; POST /v1/scrape 200 in 500 ms; POST /v1/search 200 in 1739 ms; POST /v1/map 200 plus a warning that /v1/map is deprecated and /v2/map replaces it |
| Firecrawl MCP | 127.0.0.1:3010/mcp | Yes | MCP initialize answered; container ghcr.io/firecrawl/firecrawl-mcp-server:latest Up 2 days (healthy) |
| Crawl4AI 0.9.4 | 127.0.0.1:11235 | Yes, token-gated | /health 200 with status ok and version 0.9.4; unauthenticated /md and /openapi.json 401 Authentication required; authenticated POST /md 200 markdown in 2139 ms |
| Scrape01 1.0.0 | 127.0.0.1:8787 | Yes, durable CSV datasets only | GET / 200, 53344-byte dashboard; GET /api/summary 200 with the dataset list; /health, /datasets and /api/scrape all 404 |
| Lightpanda 1.0.2 | 127.0.0.1:9222 | Alive, usable rendering unproven | TCP connected; /json/version 200 with Protocol-Version 1.3 and Lightpanda-Version 1.0.2; /json/list 200 with an empty list |
| BrowserOS neo | 127.0.0.1:9010/mcp | Yes, interactive and explicitly authorized only | MCP initialize answered; a harness page read of https://example.com returned content |
| Playwright + Chromium | 127.0.0.1:3000 | Yes, one endpoint | /health 200 with browser chromium and playwright 1.63.0; POST /scrape 200 in 792 ms; /screenshot, /render and /openapi.json 404 |
| Bladebro | host binary | Installed, function untested | doctor found /root/.local/bin/bladebro |
| Agent Reach | host binary | Not usable as configured | doctor state missing, evidence that AGENT_REACH_ENABLED is not 1 (scripts/doctor.mjs:113-114); the binary was never looked for |
| Scrapling MCP 0.5.1 | 127.0.0.1:8000/mcp | Live, unprobed by doctor | GET 8000/mcp 406 with a JSON-RPC error that the client must accept text/event-stream; UI on 8001 200 |
| context7 | MCP | Yes, for library docs | resolve_library_id returned /unclecode/crawl4ai plus four alternatives |
| fast_anything 0.7.0 | host CLI and MCP | No, not a research layer | A profiler that runs a host command and returns hotspots, not stdout; every probe in this session ran through it |
| codegraph, graphify, engram | local stores | Yes for code and memory, never for web | .codegraph/codegraph.db present; /root/.graphify/global-graph.json 761757 bytes dated 2026-11-07; mem_search returned the pi-model-fit project |

## doctor.mjs --json today

The run returned 22 probed layers and this verdict line, quoted verbatim:

    Verdict: full research refresh is possible; fallback: Firecrawl API -> Firecrawl MCP -> Crawl4AI -> Lightpanda CDP -> BrowserOS/Playwright/Bladebro interactive browsing.

States: crawl up, cdp up, browser up. Every entry was up except agent-reach, which is marked missing. Per-layer evidence worth keeping: firecrawl-mcp MCP HTTP 200 with handshake answered; firecrawl-api HTTP 200; crawl4ai HTTP 200; lightpanda-cdp TCP connected; browseros-neo MCP HTTP 200 with handshake answered; playwright-chromium HTTP 200; bladebro found at /root/.local/bin/bladebro; scrape01 HTTP 200; the eight data-research-stack and cliproxy containers all Up, seven of them healthy; chromium found at /usr/bin/chromium; node found at /root/.nvm/versions/node/v22.23.4/bin/node; docker and curl both found.

Read that as: every liveness path is open. Nothing in that output proves a research request succeeded.

## Preferred fallback order

This order follows references/source-index.json refreshPolicy.fallbackOrder (source-index.json:12-20: http, firecrawl-local, crawl4ai, scrape01, agent-reach, lightpanda, browseros-authorized) narrowed by what the probes above actually proved, plus the GitHub rule in docs/research/access-routing.md.

1. HTTP fetch. Every registry source declares http-json or http-html as primary access, and all three sampled endpoints answered in under 0.45 s. Always the first attempt.
2. gh, for GitHub issues, PRs, releases and file content. An anonymous 404 cannot distinguish a private repository from a missing one (access-routing.md, section Why Firecrawl is anonymous and neo is not).
3. Firecrawl API or its MCP bridge, for search, scrape, map, crawl and parse. Use /v2 routes; /v1 answers 200 but reports its own deprecation.
4. Crawl4AI, only for Crawl4AI-specific structured extraction, deep crawl or PDF work, and only when CRAWL4AI_API_TOKEN is supplied. Never run Firecrawl and Crawl4AI for the same request unless the research question needs an independent comparison (data-research-stack docs/provider-routing.md, Explicit non-overlap rules).
5. Playwright + Chromium POST /scrape, when Lightpanda cannot run the page or real Chromium behavior is required.
6. Lightpanda CDP, for cheap automated CDP work and as the browser behind Scrape01 monster profile. Never as layout or screenshot proof (references/research-toolchain.md:34).
7. Scrape01, when the deliverable is a durable, schema-locked, deduplicated CSV dataset with repair.
8. Agent Reach, public search only, and only after the gate question in Contradiction 2 is settled and the binary verified. Its read mode is refused by contract (docs/provider-routing.md).
9. Bladebro, only when a public page reported public_page_unavailable.
10. BrowserOS neo, for interactive or authenticated work after explicit authorization. Never as an unattended bulk scraper (research-toolchain.md:35).

Two guards on that list. A failed layer is recorded as unavailable and is not silently promoted into a claim (source-index.json:20). And the stack contract calls its own matrix a selection guide, not an escalation pipeline: a provider temporary unavailability is not permission to cross into a different interaction or data-governance boundary (data-research-stack docs/provider-routing.md, Agent decision order). The numbered list above is a default routing decision per need; it is not a licence to cascade through every row on one failing URL.

## Required health checks

Doctor answers a different question from the one research needs. Doctor kinds are declared in scripts/doctor.mjs:10-33 and probed at 67-125; the right column is what must pass before a report may cite the layer.

| Layer | Liveness probe (doctor kind) | Usability probe required before citing |
|---|---|---|
| HTTP fetch | command probe for node and curl | one GET of the exact source URL with status, timestamp and body length recorded |
| GitHub state | none | gh api or gh issue view returns the object |
| Firecrawl API | http probe of 127.0.0.1:3002 | POST /v2/scrape of a known page returns data.markdown |
| Firecrawl MCP | mcp initialize handshake on 3010/mcp | one MCP tool call through the bridge returns content |
| Crawl4AI | http probe of the port, answered by /health | authenticated POST /md returns markdown; an unauthenticated 401 is the expected state, not an outage |
| Scrape01 | http probe of 127.0.0.1:8787, answered by the dashboard HTML | GET /api/summary 200, and for dataset work the scrape01 doctor CLI |
| Lightpanda | tcp probe of 9222 | /json/version 200 plus one real page navigation |
| BrowserOS neo | mcp initialize on 9010/mcp | one page read the operator authorized |
| Playwright + Chromium | http probe of /health | POST /scrape 200 |
| Bladebro | command probe for the binary | one see extract auto run on a public page with a parsed JSON envelope |
| Agent Reach | gated CLI probe on AGENT_REACH_ENABLED=1 | agent-reach web search returns results, with the binary path recorded |
| Scrapling | absent from doctor | GET 8000/mcp returning its 406 MCP body plus one successful MCP tool call |
| context7 | absent from doctor | resolve_library_id returns the intended library and version |

Specific gap in the current probe: probeHttp treats any status below 400 as up and a 4xx as unknown (scripts/doctor.mjs:67-78), so Crawl4AI /health 200 reads up while /md 401 means the layer cannot actually fetch anything without a token. Playwright /health 200 reads up while /screenshot 404 would make any screenshot claim false.

## What each layer can prove

- HTTP fetch: that a URL returned a body, a status and a timestamp. Enough for catalog numbers, prices, limits and RSS items. Not enough for JavaScript-rendered DOM, gated content, entitlement or quota.
- Firecrawl: that a public page or site produced search results, markdown, links or a crawl. It is anonymous by construction, so it cannot prove that a private or logged-in resource exists, was archived or was deleted; a 404 through Firecrawl proves nothing.
- Crawl4AI: structured extraction and deep crawl output, with its own content filter. Same anonymity boundary as Firecrawl.
- Playwright /scrape: Chromium-rendered title and text for one URL. It cannot post, click, hold cookies or screenshot through this service; the stack documentation states the API accepts only http and https URLs.
- Lightpanda: CDP-level DOM and JavaScript availability. Not screenshot or layout fidelity.
- Scrape01: a durable dataset, its columns and its history. Not a one-off page read.
- Agent Reach: public search hit lists only.
- Bladebro: one read-only structured extraction from one public page.
- BrowserOS neo: what the operator own session sees, including authenticated pages. Evidence about a session, not about a public catalog.
- doctor.mjs --json: reachability and protocol handshake per layer, plus a full, partial or blocked verdict (computeVerdict, scripts/doctor.mjs:42-64). Never proof that research output exists.
- context7: library documentation and code snippets for a named library version. Not the runtime behavior of the installed service.
- codegraph, graphify, engram, fast_anything: repository structure, cross-repo graph, memory and profiling. No web research claims.

## Contradictions and version caveats

1. Four fallback orders disagree. references/research-toolchain.md:22 says HTTP failure, then crawler, then Agent Reach fallback, then browser automation, then full Chromium/Playwright. source-index.json:12-20 orders http, firecrawl-local, crawl4ai, scrape01, agent-reach, lightpanda, browseros-authorized. scripts/doctor.mjs:54 prints Firecrawl API then Firecrawl MCP then Crawl4AI then Lightpanda CDP then BrowserOS/Playwright/Bladebro. data-research-stack docs/provider-routing.md rejects the pipeline idea outright. This file adopts the source-index order and says so, so a reader can see which one was used.
2. Agent Reach gate drift. pi-model-fit requires AGENT_REACH_ENABLED=1 (scripts/doctor.mjs:113-114, and references/research-toolchain.md:32 says opt-in), while the stack repository now enables both host adapters by default and states that the legacy AGENT_REACH_ENABLED and BLADEBRO_ENABLED values are ignored (data-research-stack README, Host-side research adapters). Today the doctor reports missing without ever looking for the binary, so its verdict says nothing about whether Agent Reach is installed.
3. Doctor up is liveness only. Crawl4AI answers /health 200 without a token and 401 on /md; doctor reports up. Playwright answers /health 200 and 404 on /screenshot; a report that claims a Chromium screenshot fallback from doctor output alone would be unfounded.
4. Version drift. The Crawl4AI image unclecode/crawl4ai:0.9.4 reports version 0.9.4 while context7 indexes only v0.9.5 and v0.8.9, so library answers may describe a version that is not installed. The Playwright image is data-research-stack/playwright-chromium:1.64.1 built on mcr.microsoft.com/playwright:v1.64.1-noble, but /health reports playwright 1.63.0. Firecrawl runs the unpinned tag :latest, so the v1 to v2 change arrived with no repository diff; the live API already deprecates /v1/map.
5. Unprobed layers. scripts/doctor.mjs:10-33 has no entry for Scrapling (container up, 8000/mcp live), context7, codegraph, graphify, engram or fast_anything, and no layer has a functional probe. docker ps also shows docling-serve, open-webui and ytptube, none of them part of pi-model-fit routing.
6. Stale documentation. references/research-toolchain.md:37 says doctor reports Bladebro missing until it is installed; the binary is present at /root/.local/bin/bladebro today. research-toolchain.md:31 points Scrape01 health at doctor --layer scrape01, while the stack contract points at GET /api/summary and the scrape01 doctor CLI.
7. BrowserOS cannot be health-checked by navigation. From inside the neo container, 127.0.0.1:3002, :3010, :11235, :8787, :3000 and even :9010 all refused. A page that fails to load in neo is therefore not evidence that a stack service is down; use the host probe instead.

## UNKNOWN, and what would settle it

- Lightpanda rendering quality. No page was navigated; only /json/version and an empty /json/list. Settle with one CDP navigation to a JavaScript-rendered model page and a DOM dump.
- Bladebro behavior. Binary found, no extraction run. Settle with one see extract auto against a public page and a parsed envelope.
- Agent Reach presence, version and search behavior. Settle by running command -v agent-reach and one web search, after deciding the gate question in Contradiction 2.
- Crawl4AI inside pi-model-fit. Authenticated fetch was proven once by hand, but no repository file stores or loads the token, so every refresh depends on the operator supplying it. Settle by deciding token ownership: host environment, ignored file, or a wrapper.
- Firecrawl MCP tool parity. The handshake answered and the container is healthy, but no tool call through the 3010 bridge was verified here; only the 3002 HTTP API was.
- Scrapling. Endpoint live, but its tool surface, extraction quality and licence boundary are unverified.
- Scrape01 dataset freshness and repair behavior. /api/summary lists datasets; no run was triggered.
- Rate limits, robots policy and site terms for every layer. Not tested for any source.
- Whether a vendor page differs between plain HTTP, Firecrawl and Chromium renders for the same URL. Not measured.
- fast_anything as an executor. It ran node here, but it exposes no stdout channel and no fetch, so it is not a substitute for a shell tool and must not be used to carry research payloads.

## Consequences for the recurring refresh

- A refresh may claim full research capability on this host today: the verdict is full and every primary path answered.
- A refresh must record, per source, the layer that actually produced the evidence, and must not upgrade liveness into a capability claim.
- Fixing the doctor is a separate work unit: add Scrapling, make Crawl4AI probe /md with the token, make Playwright probe POST /scrape, add Scrape01 /api/summary, and drop the navigation-based browser check.

## Sources

Repository files, all in this clone unless stated:

- references/source-index.json (refreshPolicy 5-21, access vocabulary 40-47)
- references/research-toolchain.md (hierarchy 5-23, tool roles 29-37)
- scripts/doctor.mjs (layers 10-33, verdict 42-64, probes 67-125, runDoctor 135, parseArgs 180)
- scripts/doctor.test.mjs (verdict tests 5-27)
- README.md 11, 39, 76 (doctor contract and menu entry)
- /root/git/personale/dotenv/docs/research/access-routing.md (decision table, Why Firecrawl is anonymous, neo usage rules)
- /root/git/personale/data-research-stack/README.md (Services and Compose files, Playwright + Chromium service, Scrape_01, Host-side research adapters, Safety and boundaries)
- /root/git/personale/data-research-stack/docs/provider-routing.md (Selection contract, Agent decision order, Explicit non-overlap rules)

Upstream:

- https://docs.firecrawl.dev/migrate-to-v2 (the migration the live /v1/map warning points at)
- https://github.com/unclecode/crawl4ai, https://github.com/firecrawl/firecrawl, https://github.com/lightpanda-io/browser, https://github.com/browseros-ai/BrowserOS, https://playwright.dev/docs/docker, https://github.com/him300/Scrape_01 (the stack official-source list)

No secret, token or credential value appears in this file.
