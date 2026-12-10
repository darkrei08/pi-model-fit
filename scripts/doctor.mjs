#!/usr/bin/env node
import { execFile } from "node:child_process";
import net from "node:net";
import { promisify } from "node:util";
import { truncate, wrapWords, terminalWidth } from "./lib/table.mjs";
import { isEntrypoint } from "./lib/entrypoint.mjs";

const exec = promisify(execFile);
const timeoutMs = 2_000;
// A functional probe renders a real page, so it gets a wider budget than a liveness check.
const capabilityTimeoutMs = 8_000;
// The probe page carries no model data: it proves transport, extraction and authorization only.
const capabilityProbeUrl = "https://example.com";

export const layers = [
  { id: "firecrawl-mcp", layer: "http", kind: "mcp", target: "http://127.0.0.1:3010/mcp", purpose: "Firecrawl MCP", absence: "Firecrawl MCP research is unavailable." },
  { id: "firecrawl-api", layer: "http", kind: "http", target: "http://127.0.0.1:3002", purpose: "Firecrawl API", absence: "Firecrawl API crawling is unavailable." },
  { id: "crawl4ai", layer: "crawl", kind: "http", target: "http://127.0.0.1:11235/health", functional: "crawl4ai-md", purpose: "Crawl4AI crawler", absence: "Crawl4AI crawling is unavailable." },
  { id: "agent-reach", layer: "crawl", kind: "agent-reach", target: process.env.AGENT_REACH_BIN ?? "agent-reach", purpose: "Agent Reach fallback", absence: "Agent Reach fallback research is unavailable." },
  { id: "lightpanda-cdp", layer: "cdp", kind: "tcp", target: "127.0.0.1:9222", purpose: "Lightpanda CDP", absence: "CDP-based browser control is unavailable." },
  { id: "browseros-neo", layer: "browser", kind: "mcp", target: "http://127.0.0.1:9010/mcp", purpose: "BrowserOS Neo MCP", absence: "BrowserOS interactive browser research is unavailable." },
  { id: "playwright-chromium", layer: "browser", kind: "http", target: "http://127.0.0.1:3000/health", functional: "playwright-scrape", purpose: "Playwright Chromium", absence: "The Playwright browser fallback is not proven available." },
  { id: "bladebro", layer: "browser", kind: "command", target: "bladebro", purpose: "Bladebro host browser adapter", absence: "Bladebro host browser fallback is unavailable." },
  { id: "scrape01", layer: "crawl", kind: "http", target: "http://127.0.0.1:8787", functional: "scrape01-summary", purpose: "Scrape01 service", absence: "Scrape01 crawling is unavailable." },
  { id: "cpa-usage-keeper", layer: "billing", kind: "http", target: "http://127.0.0.1:8080", purpose: "CPA Usage Keeper", absence: "CPA Usage Keeper billing data is unavailable." },
  { id: "container-firecrawl-mcp", layer: "http", kind: "docker-container", target: "data-research-stack-firecrawl-mcp-1", purpose: "Firecrawl MCP container", absence: "The Firecrawl MCP container is not running." },
  { id: "container-firecrawl-api", layer: "http", kind: "docker-container", target: "data-research-stack-firecrawl-api-1", purpose: "Firecrawl API container", absence: "The Firecrawl API container is not running." },
  { id: "container-crawl4ai", layer: "crawl", kind: "docker-container", target: "data-research-stack-crawl4ai-1", purpose: "Crawl4AI container", absence: "The Crawl4AI container is not running." },
  { id: "container-lightpanda", layer: "cdp", kind: "docker-container", target: "data-research-stack-lightpanda-1", purpose: "Lightpanda container", absence: "The Lightpanda container is not running." },
  { id: "container-browseros-neo", layer: "browser", kind: "docker-container", target: "data-research-stack-browseros-neo-1", purpose: "BrowserOS Neo container", absence: "The BrowserOS Neo container is not running." },
  { id: "container-playwright-chromium", layer: "browser", kind: "docker-container", target: "data-research-stack-playwright-chromium-1", purpose: "Playwright Chromium container", absence: "The Playwright Chromium container is not running." },
  { id: "container-scrape01", layer: "crawl", kind: "docker-container", target: "data-research-stack-scrape01-1", purpose: "Scrape01 container", absence: "The Scrape01 container is not running." },
  { id: "container-cpa-usage-keeper", layer: "billing", kind: "docker-container", target: "cliproxy-stack-cpa-usage-keeper-1", purpose: "CPA Usage Keeper container", absence: "The CPA Usage Keeper container is not running." },
  { id: "chromium", layer: "browser", kind: "command", target: "chromium", purpose: "Host Chromium binary", absence: "Host-installed Chromium is unavailable." },
  { id: "node", layer: "http", kind: "command", target: "node", purpose: "Node.js runtime", absence: "Node.js scripts cannot run on this host." },
  { id: "docker", layer: "http", kind: "command", target: "docker", purpose: "Docker CLI", absence: "Docker container state cannot be checked." },
  { id: "curl", layer: "http", kind: "command", target: "curl", purpose: "curl utility", absence: "Host-side HTTP diagnostics are unavailable." },
];

export function parseDockerPs(output) {
  return Object.fromEntries(output.split(/\r?\n/).filter(Boolean).map((line) => {
    const [name, ...status] = line.split("\t");
    return [name, status.join("\t")];
  }));
}

export function computeVerdict(capabilities) {
  const crawlStates = [capabilities.firecrawlApi, capabilities.firecrawlMcp, capabilities.crawl4ai, capabilities.agentReach].filter((state) => state !== undefined);
  const crawl = crawlStates.includes("up") ? "up" : crawlStates.every((state) => state === "down") ? "down" : "unknown";
  const states = { crawl, cdp: capabilities.cdp ?? "down", browser: capabilities.browser ?? "down" };
  const values = Object.values(states);
  // An inconclusive probe is not a missing capability: only a capability whose every path is down
  // counts against the verdict, so unknown never turns into 'blocked'.
  const status = values.every((state) => state === "up")
    ? "full"
    : values.every((state) => state === "down")
      ? "blocked"
      : "partial";
  const fallback = [capabilities.firecrawlApi === "up" && "Firecrawl API", capabilities.firecrawlMcp === "up" && "Firecrawl MCP", capabilities.crawl4ai === "up" && "Crawl4AI", capabilities.agentReach === "up" && "Agent Reach", capabilities.cdp === "up" && "Lightpanda CDP", capabilities.browser === "up" && "BrowserOS/Playwright/Bladebro interactive browsing"].filter(Boolean).join(" -> ") || "no research path proven";
  const inconclusive = Object.entries(states).filter(([, state]) => state === "unknown").map(([name]) => name);
  const down = Object.entries(states).filter(([, state]) => state === "down").map(([name]) => name);
  const cause = [inconclusive.length ? `inconclusive: ${inconclusive.join(", ")}` : null, down.length ? `down: ${down.join(", ")}` : null].filter(Boolean).join("; ");
  const interactive = capabilities.browser === "up" ? "interactive browser comparison is available" : capabilities.browser === "unknown" ? "interactive browser comparison is unproven" : "interactive comparison is unavailable";
  const line = status === "full"
    ? `Verdict: full research refresh is possible; fallback: ${fallback}.`
    : status === "partial"
      ? `Verdict: partial research is possible (${cause}); fallback: ${fallback}; ${interactive}.`
      : `Verdict: blocked; every research path is down; ${interactive}.`;
  return { status, line, fallback, states };
}

export async function probeHttp(target) {
  try {
    const response = await fetch(target, { signal: AbortSignal.timeout(timeoutMs) });
    if (response.status >= 500) return { state: "down", evidence: `HTTP ${response.status}` };
    if (response.status >= 400) return { state: "unknown", evidence: `HTTP ${response.status} (reachable, protocol unproven)` };
    return { state: "up", evidence: `HTTP ${response.status}` };
  } catch (error) {
    return { state: "down", evidence: error.name === "TimeoutError" || error.name === "AbortError" ? "timeout after 2s" : error.cause?.code ?? error.message };
  }
}

// An MCP endpoint rejects a bare GET by design, so the probe performs the real JSON-RPC handshake
// (initialize). It carries no credential and no session state of its own.
export async function probeMcp(target) {
  try {
    const response = await fetch(target, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "pi-model-fit-doctor", version: "1" } } }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = await response.text();
    if (response.status >= 500) return { state: "down", evidence: `MCP HTTP ${response.status}` };
    const speaksProtocol = /"jsonrpc"\s*:\s*"2\.0"/.test(body);
    return speaksProtocol
      ? { state: "up", evidence: `MCP HTTP ${response.status}, handshake answered` }
      : { state: "unknown", evidence: `MCP HTTP ${response.status}, no JSON-RPC body` };
  } catch (error) {
    return { state: "down", evidence: error.name === "TimeoutError" || error.name === "AbortError" ? "timeout after 2s" : error.cause?.code ?? error.message };
  }
}

// A credential must never reach a terminal, a report or a JSON dump.
export function redactSecrets(text, secrets = []) {
  let safe = String(text);
  for (const secret of secrets) if (secret) safe = safe.split(secret).join("[redacted]");
  return safe.replace(/(bearer|token|api[_-]?key|secret|password)\s*[:=]?\s*[^\s,;]+/gi, "$1 [redacted]");
}

// Liveness is reachability; capability is one real request of the work the layer exists to do.
async function probeWork(url, { method = "GET", headers = {}, body, secrets = [], accept } = {}) {
  try {
    const response = await fetch(url, { method, headers, body, signal: AbortSignal.timeout(capabilityTimeoutMs) });
    const text = await response.text();
    if (response.status === 401 || response.status === 403) return { capability: "unproven", evidence: redactSecrets(`HTTP ${response.status} (authorization refused)`, secrets) };
    if (response.status >= 400) return { capability: "unproven", evidence: redactSecrets(`HTTP ${response.status} (endpoint not usable)`, secrets) };
    return accept(text);
  } catch (error) {
    const detail = error.name === "TimeoutError" || error.name === "AbortError" ? `timeout after ${capabilityTimeoutMs / 1000}s` : error.cause?.code ?? error.message;
    return { capability: "unproven", evidence: redactSecrets(detail, secrets) };
  }
}

export async function probeCrawl4aiMd(target, { token = process.env.CRAWL4AI_API_TOKEN, url = capabilityProbeUrl } = {}) {
  if (!token) return { capability: "unproven", evidence: "CRAWL4AI_API_TOKEN is not set, so POST /md would answer 401" };
  return probeWork(new URL("/md", target).toString(), {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ url }),
    secrets: [token],
    accept: (text) => text.trim()
      ? { capability: "usable", evidence: `POST /md returned ${text.length} bytes of markdown` }
      : { capability: "unproven", evidence: "POST /md returned an empty body" },
  });
}

export async function probePlaywrightScrape(target, { url = capabilityProbeUrl } = {}) {
  return probeWork(new URL("/scrape", target).toString(), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url }),
    accept: (text) => isJson(text)
      ? { capability: "usable", evidence: `POST /scrape rendered ${text.length} bytes` }
      : { capability: "unproven", evidence: "POST /scrape returned a body that is not JSON" },
  });
}

export async function probeScrape01Summary(target) {
  return probeWork(new URL("/api/summary", target).toString(), {
    accept: (text) => isJson(text)
      ? { capability: "usable", evidence: `GET /api/summary returned ${text.length} bytes of JSON` }
      : { capability: "unproven", evidence: "GET /api/summary returned a body that is not JSON" },
  });
}

function isJson(text) {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

export const capabilityProbes = {
  "crawl4ai-md": probeCrawl4aiMd,
  "playwright-scrape": probePlaywrightScrape,
  "scrape01-summary": probeScrape01Summary,
};

// A layer that is not reachable cannot be capable, and a layer with no functional probe makes no claim.
export async function probeCapability(entry, { liveness = "up", probed = true } = {}) {
  const probe = entry.functional ? capabilityProbes[entry.functional] : null;
  if (!probe) return { capability: "not-checked", evidence: "no functional probe defined for this layer" };
  if (!probed) return { capability: "unproven", evidence: "not probed (--no-network)" };
  if (liveness !== "up") return { capability: "unavailable", evidence: `not probed: liveness is ${liveness}` };
  return probe(entry.target);
}

function probeTcp(target) {
  return new Promise((resolve) => {
    const split = target.lastIndexOf(":");
    const socket = net.connect({ host: target.slice(0, split), port: Number(target.slice(split + 1)) });
    const finish = (state, evidence) => {
      socket.destroy();
      resolve({ state, evidence });
    };
    socket.setTimeout(timeoutMs, () => finish("down", "timeout after 2s"));
    socket.once("connect", () => finish("up", "TCP connected"));
    socket.once("error", (error) => finish("down", error.code ?? error.message));
  });
}

export async function probeAgentReach({ enabled = process.env.AGENT_REACH_ENABLED, target = process.env.AGENT_REACH_BIN ?? "agent-reach", execImpl = exec } = {}) {
  if (enabled !== "1") return { state: "missing", evidence: "AGENT_REACH_ENABLED is not 1 (opt-in disabled)" };
  try {
    const { stdout } = await execImpl(target, ["--help"], { encoding: "utf8", timeout: timeoutMs });
    const firstLine = stdout.trim().split("\n")[0]?.slice(0, 80) ?? "CLI answered";
    return { state: "up", evidence: `Agent Reach CLI answered: ${firstLine}` };
  } catch (error) {
    if (error.code === "ETIMEDOUT") return { state: "down", evidence: "Agent Reach CLI timed out" };
    if (error.code === "ENOENT") return { state: "missing", evidence: "Agent Reach binary not found on PATH" };
    return { state: "down", evidence: error.code ?? error.message };
  }
}

async function probeCommand(target) {
  try {
    const { stdout } = await exec("sh", ["-c", "command -v -- \"$1\"", "doctor", target], { encoding: "utf8", timeout: timeoutMs });
    return { state: "up", evidence: `found at ${stdout.trim()}` };
  } catch (error) {
    return { state: "missing", evidence: error.code === "ETIMEDOUT" ? "command lookup timed out" : "not found on PATH" };
  }
}

export async function runDoctor({ noNetwork = false } = {}) {
  let containers = {};
  let dockerFailure;
  if (!noNetwork) {
    try {
      const { stdout } = await exec("docker", ["ps", "--format", "{{.Names}}\\t{{.Status}}"], { encoding: "utf8", timeout: timeoutMs });
      containers = parseDockerPs(stdout);
    } catch (error) {
      dockerFailure = error.code ?? error.message;
    }
  }

  const results = await Promise.all(layers.map(async (entry) => {
    let result;
    if (noNetwork) result = { state: "missing", evidence: "not probed (--no-network)" };
    else if (entry.kind === "http") result = await probeHttp(entry.target);
    else if (entry.kind === "mcp") result = await probeMcp(entry.target);
    else if (entry.kind === "tcp") result = await probeTcp(entry.target);
    else if (entry.kind === "command") result = await probeCommand(entry.target);
    else if (entry.kind === "agent-reach") result = await probeAgentReach({ target: entry.target });
    else {
      const state = containers[entry.target];
      result = state
        ? { state: /^Up\b/.test(state) ? "up" : "down", evidence: state }
        : { state: "down", evidence: dockerFailure ? `docker ps failed: ${dockerFailure}` : "not present in docker ps" };
    }
    const capability = await probeCapability(entry, { liveness: result.state, probed: !noNetwork });
    return { ...entry, ...result, capability: capability.capability, capabilityEvidence: capability.evidence, consequence: result.state === "up" ? "No capability lost." : entry.absence };
  }));

  const byId = Object.fromEntries(results.map((entry) => [entry.id, entry.state]));
  const groupedState = (...states) => states.includes("up") ? "up" : states.includes("unknown") ? "unknown" : "down";
  const capabilities = {
    firecrawlApi: byId["firecrawl-api"],
    firecrawlMcp: byId["firecrawl-mcp"],
    crawl4ai: byId.crawl4ai,
    agentReach: byId["agent-reach"],
    cdp: byId["lightpanda-cdp"],
    browser: groupedState(byId["browseros-neo"], byId["playwright-chromium"], byId.bladebro),
  };
  const verdict = noNetwork
    ? { status: "configuration", line: "Verdict: configuration only; probes skipped (--no-network).", fallback: "not evaluated" }
    : computeVerdict(capabilities);
  return { results, verdict };
}

function parseArgs(args) {
  const options = { json: false, noNetwork: false, layer: undefined, width: terminalWidth(args) };
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === "--json") options.json = true;
    else if (args[index] === "--no-network") options.noNetwork = true;
    else if (args[index] === "--width") index += 1;
    else if (args[index] === "--layer") options.layer = args[++index];
    else throw new Error(`Unknown argument: ${args[index]}`);
  }
  if (options.layer && !layers.some((entry) => entry.id === options.layer || entry.layer === options.layer)) throw new Error(`Unknown layer: ${options.layer}`);
  return options;
}

if (isEntrypoint(import.meta.url)) {
  try {
    const options = parseArgs(process.argv.slice(2));
    const { results, verdict } = await runDoctor(options);
    const selected = options.layer ? results.filter((entry) => entry.id === options.layer || entry.layer === options.layer) : results;
    if (options.json) process.stdout.write(`${JSON.stringify({ results: selected, verdict }, null, 2)}\n`);
    else {
      const width = options.width;
      for (const { id, layer, state, target, evidence, consequence, capability, capabilityEvidence } of selected) {
        const proven = capability && capability !== "not-checked" ? ` Capability ${capability}: ${capabilityEvidence}.` : "";
        // One probe, one physical line: a wrapped detail is what makes a narrow pane unreadable.
        process.stdout.write(`${truncate(`${state.toUpperCase().padEnd(7)} ${id} [${layer}] ${target}: ${evidence}.${proven} ${consequence}`, width)}\n`);
      }
      for (const line of wrapWords(verdict.line, width)) process.stdout.write(`${line}\n`);
    }
    process.exitCode = verdict.status === "blocked" ? 1 : 0;
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
