import test from "node:test";
import assert from "node:assert/strict";
import { computeVerdict, parseDockerPs, runDoctor } from "./doctor.mjs";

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

test("computes a full verdict when all required capabilities are up", () => {
  const result = computeVerdict({ firecrawl: "up", crawl: "up", cdp: "up", browser: "up" });
  assert.equal(result.status, "full");
  assert.match(result.line, /full research refresh is possible/i);
});

test("computes partial when at least one research path remains", () => {
  const result = computeVerdict({ firecrawl: "down", crawl: "up", cdp: "up", browser: "down" });
  assert.equal(result.status, "partial");
  assert.match(result.line, /crawl4ai/i);
  assert.match(result.line, /interactive/i);
});

test("computes blocked when no research path remains", () => {
  const result = computeVerdict({ firecrawl: "down", crawl: "down", cdp: "up", browser: "up" });
  assert.equal(result.status, "blocked");
  assert.match(result.line, /blocked/i);
});

test("firecrawl down with crawl4ai up remains partial, not blocked", () => {
  const result = computeVerdict({ firecrawl: "down", crawl: "up", cdp: "down", browser: "down" });
  assert.equal(result.status, "partial");
  assert.notEqual(result.status, "blocked");
});

test("--no-network reports configuration only without probing", async () => {
  const { results, verdict } = await runDoctor({ noNetwork: true });
  assert.equal(verdict.status, "configuration");
  assert.ok(results.every(({ state, evidence }) => state === "missing" && evidence.includes("not probed")));
});
