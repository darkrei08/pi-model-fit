#!/usr/bin/env node
// Observed token draw per route and per plan window, read from the local Pi session logs.
// This is the only local measurement of what a route actually spends; effort is not recorded
// in those logs, so it is never inferred from the model name.
import { closeSync, openSync, readdirSync, readFileSync, readSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { attributeDomain } from "./quota.mjs";
import { detectOpenAIPlan } from "./plan-status.mjs";
import { fitTable, terminalWidth, wrapWords } from "./lib/table.mjs";
import { isEntrypoint } from "./lib/entrypoint.mjs";

const HOUR = 3_600_000;
const windows = [["5h", 5 * HOUR], ["day", 24 * HOUR], ["week", 7 * 24 * HOUR], ["month", 30 * 24 * HOUR]];
const MAX_FILES = 2_000;

const empty = () => ({ requests: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, tokens: 0, cost: 0 });

function windowCells() {
  return Object.fromEntries(windows.map(([name]) => [name, empty()]));
}

function add(target, usage) {
  merge(target, {
    requests: 1,
    input: usage.input,
    output: usage.output,
    cacheRead: usage.cacheRead,
    cacheWrite: usage.cacheWrite,
    tokens: usage.totalTokens ?? (usage.input ?? 0) + (usage.output ?? 0) + (usage.cacheRead ?? 0) + (usage.cacheWrite ?? 0),
    cost: usage.cost?.total ?? 0,
  });
}

function merge(target, source) {
  target.requests += source.requests ?? 0;
  target.input += source.input ?? 0;
  target.output += source.output ?? 0;
  target.cacheRead += source.cacheRead ?? 0;
  target.cacheWrite += source.cacheWrite ?? 0;
  target.tokens += source.tokens ?? 0;
  target.cost += source.cost ?? 0;
}

const recordTotals = (record) => ({
  requests: record.requests, input: record.input, output: record.output, cacheRead: record.cacheRead,
  cacheWrite: record.cacheWrite, tokens: record.tokens, cost: record.cost,
});

function* readLines(path) {
  const fd = openSync(path, "r");
  const buffer = Buffer.alloc(1 << 20);
  let rest = "";
  let lines = 0;
  try {
    for (;;) {
      const read = readSync(fd, buffer, 0, buffer.length, null);
      if (read <= 0) break;
      const chunk = rest + buffer.toString("utf8", 0, read);
      const parts = chunk.split("\n");
      rest = parts.pop() ?? "";
      for (const line of parts) {
        if (line.trim()) yield line;
        if (++lines > 40_000) return;
      }
    }
    if (rest.trim()) yield rest;
  } finally {
    closeSync(fd);
  }
}

function* sessionFiles(root) {
  const pending = [root];
  while (pending.length > 0) {
    const current = pending.pop();
    let entries;
    try {
      entries = readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    } catch {
      continue;
    }
    for (const entry of entries) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) pending.push(path);
      else if (entry.isFile() && entry.name.endsWith(".jsonl")) yield path;
    }
  }
}

export function collectUsage({ sessionsDir, days = 30, now = Date.now() } = {}) {
  const dir = sessionsDir ?? join(process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent"), "sessions");
  const cutoff = now - days * 24 * HOUR;
  const routes = {};
  let files = 0;
  let entries = 0;
  try {
    if (!statSync(dir).isDirectory()) return { dir, days, files: 0, entries: 0, routes: [], domains: {}, missing: true };
  } catch {
    return { dir, days, files: 0, entries: 0, routes: [], domains: {}, missing: true };
  }
  for (const path of sessionFiles(dir)) {
    if (files >= MAX_FILES) break;
    try {
      if (statSync(path).mtimeMs < cutoff) continue;
    } catch {
      continue;
    }
    files += 1;
    for (const line of readLines(path)) {
      let entry;
      try {
        entry = JSON.parse(line);
      } catch {
        continue;
      }
      const message = entry?.message;
      if (message?.role !== "assistant" || !message.usage || !message.model) continue;
      const timestamp = Date.parse(entry.timestamp ?? message.timestamp ?? "");
      if (!Number.isFinite(timestamp) || timestamp < cutoff) continue;
      entries += 1;
      const route = `${message.provider ?? "unknown"}/${message.model}`;
      const record = (routes[route] ??= { route, ...empty(), windows: windowCells() });
      add(record, message.usage);
      for (const [name, span] of windows) {
        if (timestamp >= now - span) add(record.windows[name], message.usage);
      }
    }
  }

  const domains = {};
  for (const record of Object.values(routes)) {
    const { domain } = attributeDomain(record.route);
    const bucket = (domains[domain] ??= { domain, ...empty(), windows: windowCells(), perModel: {} });
    merge(bucket, recordTotals(record));
    // The dollar window is published per model, so the domain has to keep the model split.
    const modelId = record.route.split("/").at(-1);
    const model = (bucket.perModel[modelId] ??= { ...empty(), windows: windowCells() });
    merge(model, recordTotals(record));
    for (const [name] of windows) {
      merge(bucket.windows[name], recordTotals(record.windows[name]));
      merge(model.windows[name], recordTotals(record.windows[name]));
    }
  }
  return { dir, days, files, entries, routes: Object.values(routes).sort((a, b) => b.tokens - a.tokens), domains, missing: false };
}

// MF-12 additive export: raw assistant entries through the SAME scanner
// (sessionFiles/readLines) collectUsage uses, for telemetry normalization.
// No new parser: callers normalize with lib/telemetry-sources.mjs. Bounded:
// at most `limit` raw entries are retained, total counts every match.
export function collectSessionObservations({ sessionsDir, days = 30, now = Date.now(), limit = 5000 } = {}) {
  const dir = sessionsDir ?? join(process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent"), "sessions");
  const cutoff = now - days * 24 * HOUR;
  try {
    if (!statSync(dir).isDirectory()) return { dir, days, files: 0, entries: 0, observations: [], truncated: false, missing: true };
  } catch {
    return { dir, days, files: 0, entries: 0, observations: [], truncated: false, missing: true };
  }
  let files = 0;
  let entries = 0;
  const observations = [];
  for (const path of sessionFiles(dir)) {
    if (files >= MAX_FILES) break;
    try {
      if (statSync(path).mtimeMs < cutoff) continue;
    } catch {
      continue;
    }
    files += 1;
    for (const line of readLines(path)) {
      let entry;
      try {
        entry = JSON.parse(line);
      } catch {
        continue;
      }
      const message = entry?.message;
      if (message?.role !== "assistant" || !message.usage || !message.model) continue;
      const timestamp = Date.parse(entry.timestamp ?? message.timestamp ?? "");
      if (!Number.isFinite(timestamp) || timestamp < cutoff) continue;
      entries += 1;
      if (observations.length < limit) observations.push(entry);
    }
  }
  return { dir, days, files, entries, observations, truncated: entries > observations.length, missing: false };
}

const millions = (tokens) => (tokens >= 1_000_000 ? `${(tokens / 1_000_000).toFixed(2)}M` : `${Math.round(tokens / 1_000)}K`);
const dollars = (value) => `$${(value ?? 0).toFixed(2)}`;

export function planFit(usage, allowances, plans = {}) {
  const rows = [];
  for (const [name, domain] of Object.entries(usage.domains)) {
    const published = allowances?.domains?.[name];
    if (!published) {
      rows.push({ domain: name, plan: "UNKNOWN", kind: "unknown", cell5h: "UNKNOWN", cellWeek: "UNKNOWN", cellMonth: "UNKNOWN" });
      continue;
    }
    const plan = plans[name] ?? "UNKNOWN";
    const cells = {};
    for (const [windowName, cellName] of [["5h", "cell5h"], ["week", "cellWeek"], ["month", "cellMonth"]]) {
      const observed = domain.windows[windowName];
      if (published.kind === "dollar-metered") {
        const fraction = published.windows?.[windowName] ?? 0;
        let used = 0;
        let allowance = 0;
        let unpublished = false;
        for (const [modelId, model] of Object.entries(domain.perModel ?? {})) {
          used += model.windows[windowName].cost;
          const monthly = published.models?.[modelId]?.monthlyUsd;
          if (monthly == null) unpublished = true;
          else allowance += monthly * fraction;
        }
        cells[cellName] = allowance > 0
          ? `${dollars(used)}/${dollars(allowance)}${unpublished ? "+?" : ""}`
          : `${dollars(used)}/UNVERIFIED`;
      } else {
        cells[cellName] = `${millions(observed.tokens)} tok / opaque`;
      }
    }
    rows.push({ domain: name, plan: published.kind === "dollar-metered" ? plan : plan, kind: published.kind, ...cells });
  }
  return rows;
}

const columns = [
  { header: "Route", max: 30 },
  { header: "Req", max: 5, priority: 4 },
  { header: "Out", max: 7, priority: 2 },
  { header: "Cache%", max: 7, priority: 3 },
  { header: "Cost", max: 8, priority: 1 },
  { header: "5h", max: 8, priority: 5 },
  { header: "Day", max: 8, priority: 6 },
  { header: "Week", max: 8, priority: 7 },
  { header: "Month", max: 8, priority: 8 },
];

const fitColumns = [
  { header: "Domain", max: 20 },
  { header: "Plan", max: 9, priority: 3 },
  { header: "5h", max: 22, priority: 1 },
  { header: "Week", max: 22, priority: 2 },
  { header: "Month", max: 22, priority: 4 },
];

export function renderUsage(usage, allowances, width = terminalWidth(), plans = {}) {
  if (usage.missing) return wrapWords(`No session logs found at ${usage.dir}.`, width).join("\n");
  const lines = wrapWords(`Observed usage: last ${usage.days} days, ${usage.files} session files, ${usage.entries} assistant messages (${usage.dir}).`, width);
  const cache = (record) => {
    const total = record.input + record.cacheRead;
    return total > 0 ? `${Math.round((record.cacheRead / total) * 100)}%` : "—";
  };
  lines.push(...fitTable(columns, usage.routes.map((record) => [
    record.route,
    String(record.requests),
    millions(record.output),
    cache(record),
    dollars(record.cost),
    millions(record.windows["5h"].tokens),
    millions(record.windows.day.tokens),
    millions(record.windows.week.tokens),
    millions(record.windows.month.tokens),
  ]), width));
  lines.push("", ...fitTable(fitColumns, planFit(usage, allowances, plans).map((row) => [
    row.domain, row.plan, row.cell5h, row.cellWeek, row.cellMonth,
  ]), width));
  lines.push("", ...wrapWords(
    "Dollar cells are observed cost over the vendor-published window. An opaque plan publishes no token window, so its fraction stays UNKNOWN. Effort is not recorded in session logs.",
    width,
  ));
  return lines.join("\n");
}

function parseArgs(argv) {
  const at = argv.indexOf("--days");
  const days = at >= 0 ? Number(argv[at + 1]) : 30;
  return {
    json: argv.includes("--json"),
    days: Number.isFinite(days) && days > 0 ? days : 30,
    width: terminalWidth(argv),
  };
}

if (isEntrypoint(import.meta.url)) {
  const options = parseArgs(process.argv.slice(2));
  const usage = collectUsage({ days: options.days });
  const allowances = JSON.parse(readFileSync(new URL("../references/plan-allowances.json", import.meta.url), "utf8"));
  const plans = {};
  try {
    plans["openai-codex"] = detectOpenAIPlan(process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent"));
  } catch {
    plans["openai-codex"] = "UNKNOWN";
  }
  if (options.json) process.stdout.write(`${JSON.stringify({ ...usage, planFit: planFit(usage, allowances, plans) }, null, 2)}\n`);
  else process.stdout.write(`${renderUsage(usage, allowances, options.width, plans)}\n`);
}
