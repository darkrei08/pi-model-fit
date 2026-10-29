# Research and scraping toolchain

This is a routing design for future pi-model-fit reports. It is not an installation instruction and does not grant credentials, browser logins, proxy access, or permission to scrape a site.

## Hierarchy

```text
Pi Model Fit Research
        |
        v
   Source Router
        |
   +----+-----+
   |          |
 HTTP      Crawler       Browser
   |          |             |
 fetch/curl  Crawl4AI     BrowserOS (logged-in workflows)
              Firecrawl   Lightpanda (CDP/headless)
                              |
                    fallback: Chromium + Playwright/Puppeteer

HTTP failure -> crawler -> browser automation -> full Chromium/Playwright
```

Use HTTP first for APIs, RSS, JSON, and static pages; escalate one layer only when the cheaper layer cannot return the claim. Respect robots, rate limits, terms, authentication boundaries, and side-effect controls at every layer.

## Tool roles

| Layer | Preferred tool | Use | Boundary |
|---|---|---|---|
| HTTP | `curl`, Node `fetch` | APIs, RSS, JSON, static HTML, known pages | Cheapest and most reproducible; no JS/session handling |
| Crawler | Crawl4AI | Markdown, structured extraction, deep crawl, PDFs, cache | Self-hosted Python/Docker; respect robots, rate limits, and site terms |
| Crawler/API | Firecrawl | Search, scrape, map, crawl, parse, batch, MCP | Hosted or self-hosted; self-hosting needs auth, persistence, TLS, and resource controls |
| Headless browser | Lightpanda | Lightweight JS rendering, CDP, deterministic browser scripts | Compatibility is narrower than Chromium; use as a fast fallback, not universal proof |
| Logged-in browser | BrowserOS | Human-account sessions, interactive social sites, visible/replayable automation | Never use as an unattended bulk scraper by default; credentials and side effects require explicit authorization |
| Full browser | Chromium + Playwright/Puppeteer | Sites requiring broad browser compatibility, complex interaction, screenshots | Heavier and slower; last resort for extraction and verification |

`awesome-lightpanda` is a catalog of integrations, not an executable runtime. `firecrawler` is treated as Firecrawl unless a different project is explicitly identified.

## Judgment-Day-style research loop

The existing `judgment-day` skill is an adversarial two-judge code-review workflow, not a news scraper. Reuse its separation of independent views for research:

1. **Discover**: official docs, model catalogs, benchmark pages, Reddit, X, YouTube, RSS and community posts.
2. **Extract**: URL, source type, author, publication date, exact claim, model/effort, task, setup, and limitations.
3. **Normalize**: exact `provider/model:effort`, plan/billing boundary, gateway, upstream provider, and source timestamp.
4. **Deduplicate**: cluster repeated claims and prefer the earliest primary source.
5. **Verify**: independent verifier checks primary evidence; skeptic searches contradictions and outdated claims.
6. **Score**: capability, context/output, effort support, cost proxy, speed, reliability, independence, plan evidence, and quota state.
7. **Report**: consensus, disagreement, confidence, unresolved claims, and whether a route is merely investigated or approved for automatic failover.

Community posts and videos can prioritize a hypothesis. They cannot prove entitlement, quota, route health, or model superiority.

## Bounded candidate research loop

Research only providers that are logged in or explicitly requested. For each candidate (all `NEW` models plus every model currently used by an alias or role):

1. Check the vendor's model/release page, system card, safety or evaluation report, pricing page, and documented model-list endpoint. Analyze how the release frames the model: headline capability claims, chosen baselines, showcased examples, benchmark selection, disclosed caveats, and safety evidence. Describe observable framing without guessing the vendor's intent. Record claims separately from measured results; capture benchmark task, setup, date, limitations, and whether the result is vendor-reported.
2. Search for independent benchmark methodology and informed discussion (for example Reddit) about the same specific claims. Treat forum posts as leads or anecdotal evidence, not verified facts. Open the original sources before citing them; distinguish primary, independent, and anecdotal evidence.
3. Make at most two targeted search/read passes per unresolved claim. Stop when evidence is sufficient or mark it UNVERIFIED; do not run open-ended search or scrape loops. Cite source URL and access date for each material claim and number.
4. Cross-check price, context, limits, and reasoning-effort claims against the catalog and API docs. Check plan access/quota on the vendor's plan/help page. Never infer plan limits from API prices.

## Model-family comparison rule

Do not rank a newer generation above an older one by version number alone. Compare same-family candidates using task-matched benchmarks, official limits, measured latency/usage, effort support, context/output headroom, and independent community evidence. A newer model with weaker evidence remains provisional.

## Setup placement proposal

- `pi-model-fit`: source policy, normalization, evidence ledger, comparison and report generation.
- `dotenv`: optional host setup documentation and future declarative tool manifest; do not place browser binaries or credentials in `pi-packages.txt`.
- Host runtime: Crawl4AI/Firecrawl services, Lightpanda binary/container, BrowserOS desktop, and Chromium/Playwright fallback.
- Secrets: environment/ignored runtime files only; never reports, fixtures, Git, or prompts.

Installation remains a separate work unit because Crawl4AI, Firecrawl, Lightpanda, and BrowserOS have different runtimes, resource needs, licenses, and credential boundaries.

## Primary sources

- [Crawl4AI](https://github.com/unclecode/crawl4ai): self-hosted crawler, Markdown/structured extraction, browser control, Docker and MCP options.
- [Lightpanda browser](https://github.com/lightpanda-io/browser): lightweight Zig headless browser, CDP, CLI dumps and agent mode.
- [awesome-lightpanda](https://github.com/lightpanda-io/awesome-lightpanda): integration catalog.
- [BrowserOS](https://github.com/browseros-ai/BrowserOS): local logged-in agent browser with MCP and replay.
- [Firecrawl](https://github.com/firecrawl/firecrawl): search/scrape/crawl/map/parse/interact and hosted/self-hosted options.
- [Firecrawl MCP](https://github.com/firecrawl/firecrawl-mcp-server): MCP mapping and self-hosted `FIRECRAWL_API_URL` configuration.
- [Judgment Day skill](../.agents/skills/judgment-day/SKILL.md): bounded dual-review logic; path may not exist in installed skill clones.
