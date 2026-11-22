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
              Scrape01                  |
              Agent Reach   fallback: Chromium + Playwright/Puppeteer

HTTP failure -> crawler -> Agent Reach fallback -> browser automation -> full Chromium/Playwright
```

## Tool roles

| Layer | Preferred tool | Use | Boundary |
|---|---|---|---|
| HTTP | `curl`, Node `fetch` | APIs, RSS, JSON, static HTML, known pages | Cheapest and most reproducible; no JS/session handling |
| Crawler | Crawl4AI | Markdown, structured extraction, deep crawl, PDFs, cache | Self-hosted Python/Docker; respect robots, rate limits, and site terms |
| Crawler | Scrape01 | Self-hosted scraping fallback with persisted history | Probe with `doctor --layer scrape01`; respect robots, rate limits, and site terms |
| Fallback reader | Agent Reach | Missing-body or unsupported-platform fallback from the recurring source registry | Opt-in with `AGENT_REACH_ENABLED=1` and profile `public-read`; never assume it ran |
| Crawler/API | Firecrawl | Search, scrape, map, crawl, parse, batch, MCP | Hosted or self-hosted; self-hosting needs auth, persistence, TLS, and resource controls |
| Headless browser | Lightpanda | Lightweight JS rendering, CDP, deterministic browser scripts | Compatibility is narrower than Chromium; use as a fast fallback, not universal proof |
| Logged-in browser | BrowserOS | Human-account sessions, interactive social sites, visible/replayable automation | Never use as an unattended bulk scraper by default; credentials and side effects require explicit authorization |
| Full browser | Chromium + Playwright/Puppeteer | Sites requiring broad browser compatibility, complex interaction, screenshots | Probe the `/health` endpoint; heavier and slower, last resort for extraction and verification |
| Host browser adapter | Bladebro | Optional host-side Chromium fallback when its binary/MCP is installed and its session branch is pushed | `doctor --layer browser` reports it missing until installed; do not treat adapter source as runtime capability |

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
