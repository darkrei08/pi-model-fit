import test from "node:test";
import assert from "node:assert/strict";
import { computeVerdict, parseDockerPs, probeHttp, probeMcp, runDoctor } from "./doctor.mjs";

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
