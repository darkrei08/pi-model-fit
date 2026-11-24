import test from "node:test";
import assert from "node:assert/strict";
import { capabilityProbes, computeVerdict, layers, parseDockerPs, probeAgentReach, probeCapability, probeCrawl4aiMd, probeHttp, probeMcp, probePlaywrightScrape, probeScrape01Summary, runDoctor } from "./doctor.mjs";

test("parses container states from docker ps output", () => {
  assert.deepEqual(parseDockerPs([
    "data-research-stack-firecrawl-mcp-1\tUp 4 hours (healthy)",
    "data-research-stack-crawl4ai-1\tUp 4 hours",
    "data-research-stack-browseros-neo-1\tExited (1) 2 minutes ago",
  ].join("\n")), {
    "data-research-stack-firecrawl-mcp-1": "Up 4 hours (healthy)",
    "data-research-stack-crawl4ai-1": "Up 4 hours",
    "data-research-stack-browseros-neo-1": "Exited (1) 2 minutes ago",
  });
});

test("computes a full verdict when a crawl path, CDP, and browser are up", () => {
  const result = computeVerdict({ firecrawlApi: "up", crawl4ai: "down", cdp: "up", browser: "up" });
  assert.equal(result.status, "full");
  assert.match(result.line, /full research refresh is possible/i);
});

test("computes partial when a single crawl path is up but CDP and browser are not", () => {
  const result = computeVerdict({ firecrawlApi: "down", crawl4ai: "up", cdp: "down", browser: "down" });
  assert.equal(result.status, "partial");
  assert.match(result.line, /crawl4ai/i);
  assert.match(result.line, /interactive/i);
});

test("computes blocked only when every research path is down", () => {
  const result = computeVerdict({ firecrawlApi: "down", firecrawlMcp: "down", crawl4ai: "down", cdp: "down", browser: "down" });
  assert.equal(result.status, "blocked");
  assert.match(result.line, /blocked/i);
});

test("a surviving browser path keeps a crawl-less stack partial, not blocked", () => {
  const result = computeVerdict({ firecrawlApi: "down", crawl4ai: "down", cdp: "up", browser: "up" });
  assert.equal(result.status, "partial");
  assert.match(result.line, /interactive browser comparison is available/);
});

test("an inconclusive probe never turns into blocked", () => {
  const result = computeVerdict({ firecrawlApi: "unknown", crawl4ai: "unknown", cdp: "up", browser: "unknown" });
  assert.equal(result.status, "partial");
  assert.match(result.line, /inconclusive/);
  assert.doesNotMatch(result.line, /blocked/i);
});

test("firecrawl down with crawl4ai up remains partial, not blocked", () => {
  const result = computeVerdict({ firecrawlApi: "down", crawl4ai: "up", cdp: "down", browser: "down" });
  assert.equal(result.status, "partial");
  assert.notEqual(result.status, "blocked");
});

test("HTTP 4xx is unknown rather than up", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ status: 404 });
  try {
    assert.deepEqual(await probeHttp("http://localhost/"), { state: "unknown", evidence: "HTTP 404 (reachable, protocol unproven)" });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("MCP 200 without a JSON-RPC body is unknown", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ status: 200, text: async () => "not JSON-RPC" });
  try {
    assert.deepEqual(await probeMcp("http://localhost/mcp"), { state: "unknown", evidence: "MCP HTTP 200, no JSON-RPC body" });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("--no-network reports configuration only without probing", async () => {
  const { results, verdict } = await runDoctor({ noNetwork: true });
  assert.equal(verdict.status, "configuration");
  assert.ok(results.every(({ state, evidence }) => state === "missing" && evidence.includes("not probed")));
});

test("a live Firecrawl MCP path keeps the verdict out of blocked", () => {
  const result = computeVerdict({ firecrawlApi: "down", firecrawlMcp: "up", crawl4ai: "down", cdp: "down", browser: "down" });
  assert.equal(result.status, "partial");
  assert.match(result.line, /Firecrawl MCP/);
});

test("Agent Reach is opt-in and reports disabled without invoking the CLI", async () => {
  let called = false;
  const result = await probeAgentReach({ enabled: "0", execImpl: async () => { called = true; return { stdout: "" }; } });
  assert.deepEqual(result, { state: "missing", evidence: "AGENT_REACH_ENABLED is not 1 (opt-in disabled)" });
  assert.equal(called, false);
});

test("enabled Agent Reach CLI is probed and included in the fallback verdict", async () => {
  const result = await probeAgentReach({ enabled: "1", target: "agent-reach", execImpl: async () => ({ stdout: "agent-reach 1.6.1\nusage" }) });
  assert.equal(result.state, "up");
  assert.match(result.evidence, /agent-reach 1\.6\.1/);
  const verdict = computeVerdict({ firecrawlApi: "down", firecrawlMcp: "down", crawl4ai: "down", agentReach: "up", cdp: "down", browser: "down" });
  assert.match(verdict.fallback, /Agent Reach/);
});

test("Playwright probe uses the service health endpoint, not the bare root", () => {
  const playwright = layers.find((entry) => entry.id === "playwright-chromium");
  assert.equal(playwright.target, "http://127.0.0.1:3000/health");
});

test("missing Agent Reach binary is reported as missing, not up", async () => {
  const error = Object.assign(new Error("spawn agent-reach ENOENT"), { code: "ENOENT" });
  const result = await probeAgentReach({ enabled: "1", execImpl: async () => { throw error; } });
  assert.deepEqual(result, { state: "missing", evidence: "Agent Reach binary not found on PATH" });
});

function withFetch(stub, run) {
  const original = globalThis.fetch;
  globalThis.fetch = stub;
  return run().finally(() => { globalThis.fetch = original; });
}

test("only Crawl4AI, Playwright and Scrape01 declare a capability probe", () => {
  const functional = Object.fromEntries(layers.filter((entry) => entry.functional).map((entry) => [entry.id, entry.functional]));
  assert.deepEqual(functional, { crawl4ai: "crawl4ai-md", "playwright-chromium": "playwright-scrape", scrape01: "scrape01-summary" });
  assert.equal(layers.find((entry) => entry.id === "crawl4ai").target, "http://127.0.0.1:11235/health");
});

test("Crawl4AI capability stays unproven without a token and sends no request", async () => {
  let calls = 0;
  const result = await withFetch(async () => { calls += 1; return { status: 200, text: async () => "# ok" }; }, () => probeCrawl4aiMd("http://127.0.0.1:11235", { token: "" }));
  assert.equal(result.capability, "unproven");
  assert.match(result.evidence, /CRAWL4AI_API_TOKEN/);
  assert.equal(calls, 0);
});

test("authenticated Crawl4AI POST /md proves the layer usable without printing the token", async () => {
  const seen = [];
  const result = await withFetch(async (url, init) => {
    seen.push({ url, init });
    return { status: 200, text: async () => "# Example Domain\n\nillustrative content" };
  }, () => probeCrawl4aiMd("http://127.0.0.1:11235", { token: "t0ken-value" }));
  assert.equal(result.capability, "usable");
  assert.equal(seen[0].url, "http://127.0.0.1:11235/md");
  assert.equal(seen[0].init.method, "POST");
  assert.equal(seen[0].init.headers.authorization, "Bearer t0ken-value");
  assert.equal(JSON.parse(seen[0].init.body).url, "https://example.com");
  assert.doesNotMatch(result.evidence, /t0ken-value/);
});

test("a rejected Crawl4AI token is unproven, not usable", async () => {
  const result = await withFetch(async () => ({ status: 401, text: async () => "Authentication required" }), () => probeCrawl4aiMd("http://127.0.0.1:11235", { token: "t0ken-value" }));
  assert.equal(result.capability, "unproven");
  assert.match(result.evidence, /HTTP 401/);
});

test("a probe failure message never leaks the token", async () => {
  const result = await withFetch(async () => { throw new Error("connect failed for Bearer t0ken-value"); }, () => probeCrawl4aiMd("http://127.0.0.1:11235", { token: "t0ken-value" }));
  assert.equal(result.capability, "unproven");
  assert.doesNotMatch(result.evidence, /t0ken-value/);
});

test("Playwright capability comes from POST /scrape, not from /health", async () => {
  const seen = [];
  const result = await withFetch(async (url, init) => {
    seen.push({ url, init });
    return { status: 200, text: async () => JSON.stringify({ title: "Example Domain", content: "<h1>Example</h1>" }) };
  }, () => probePlaywrightScrape("http://127.0.0.1:3000"));
  assert.equal(result.capability, "usable");
  assert.equal(seen[0].url, "http://127.0.0.1:3000/scrape");
  assert.equal(seen[0].init.method, "POST");
  assert.equal(JSON.parse(seen[0].init.body).url, "https://example.com");
});

test("a Playwright /scrape endpoint that does not exist is unproven", async () => {
  const result = await withFetch(async () => ({ status: 404, text: async () => "not found" }), () => probePlaywrightScrape("http://127.0.0.1:3000"));
  assert.equal(result.capability, "unproven");
  assert.match(result.evidence, /HTTP 404/);
});

test("Scrape01 capability comes from GET /api/summary", async () => {
  const seen = [];
  const result = await withFetch(async (url, init) => {
    seen.push({ url, init });
    return { status: 200, text: async () => JSON.stringify({ datasets: [] }) };
  }, () => probeScrape01Summary("http://127.0.0.1:8787"));
  assert.equal(result.capability, "usable");
  assert.equal(seen[0].url, "http://127.0.0.1:8787/api/summary");
  assert.equal(seen[0].init.method, "GET");
});

test("a Scrape01 summary response that is not JSON is unproven", async () => {
  const result = await withFetch(async () => ({ status: 200, text: async () => "<html>dashboard</html>" }), () => probeScrape01Summary("http://127.0.0.1:8787"));
  assert.equal(result.capability, "unproven");
  assert.match(result.evidence, /not JSON/);
});

test("a layer whose liveness is down is never reported usable", async () => {
  let calls = 0;
  const result = await withFetch(async () => { calls += 1; return { status: 200, text: async () => "{}" }; }, () => probeCapability({ functional: "scrape01-summary", target: "http://127.0.0.1:8787" }, { liveness: "down" }));
  assert.equal(result.capability, "unavailable");
  assert.match(result.evidence, /liveness/i);
  assert.equal(calls, 0);
});

test("a layer without a functional probe reports no capability claim", async () => {
  const result = await probeCapability({ target: "http://127.0.0.1:3002" }, { liveness: "up" });
  assert.equal(result.capability, "not-checked");
  assert.match(result.evidence, /no functional probe/);
  assert.deepEqual(Object.keys(capabilityProbes).sort(), ["crawl4ai-md", "playwright-scrape", "scrape01-summary"]);
});

test("--no-network separates liveness from capability and still probes nothing", async () => {
  const { results } = await runDoctor({ noNetwork: true });
  for (const id of ["crawl4ai", "playwright-chromium", "scrape01"]) {
    const row = results.find((entry) => entry.id === id);
    assert.equal(row.state, "missing");
    assert.equal(row.capability, "unproven");
    assert.match(row.capabilityEvidence, /not probed/);
  }
});
