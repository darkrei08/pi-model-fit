#!/usr/bin/env node
// What this machine actually spent per model, read from the Beacon endpoint's runtime log.
//
// Published prices say what a route would cost; this says what it did cost. The log carries
// `model` and `gen_ai.usage` with `cost_usd`, so the numbers are observed, not derived.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const LOG_PATHS = [
  join(homedir(), ".beacon", "endpoint", "logs", "runtime.jsonl"),
  "/var/log/beacon-agent/runtime.jsonl",
];

export function readEvents(paths = LOG_PATHS) {
  const events = [];
  for (const path of paths) {
    if (!existsSync(path)) continue;
    for (const line of readFileSync(path, "utf8").split("\n")) {
      if (!line.trim()) continue;
      try {
        events.push(JSON.parse(line));
      } catch {
        // A truncated final line is normal for an append-only log.
      }
    }
  }
  return events;
}

// One row per model. A session is counted once even when it spans many events.
export function aggregate(events, since) {
  const byModel = new Map();
  for (const event of events) {
    const timestamp = Date.parse(event.timestamp ?? "");
    if (!Number.isFinite(timestamp) || timestamp < since) continue;
    const model = typeof event.model === "string" ? event.model : null;
    if (!model) continue;
    const usage = event.gen_ai?.usage;
    if (!usage) continue;
    const row = byModel.get(model) ?? {
      model,
      harnesses: new Set(),
      sessions: new Set(),
      events: 0,
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      costUsd: 0,
    };
    row.events += 1;
    row.inputTokens += usage.input_tokens ?? 0;
    row.outputTokens += usage.output_tokens ?? 0;
    row.cacheReadTokens += usage.cache_read?.input_tokens ?? 0;
    row.costUsd += usage.cost_usd ?? 0;
    if (event.harness?.name) row.harnesses.add(event.harness.name);
    if (event.session?.id) row.sessions.add(event.session.id);
    byModel.set(model, row);
  }
  return [...byModel.values()]
    .map((row) => ({
      ...row,
      harnesses: [...row.harnesses].sort(),
      sessions: row.sessions.size,
      costUsd: Math.round(row.costUsd * 1e6) / 1e6,
    }))
    .sort((a, b) => b.costUsd - a.costUsd || b.inputTokens - a.inputTokens || a.model.localeCompare(b.model));
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const days = Number(process.argv[process.argv.indexOf("--days") + 1]) || 7;
  const since = Date.now() - days * 24 * 60 * 60 * 1000;
  const rows = aggregate(readEvents(), since);
  const output = {
    generatedAt: new Date().toISOString(),
    windowDays: days,
    source: LOG_PATHS,
    note: "Observed local usage from the Beacon endpoint log. Covers this host only; a session that ran elsewhere is absent.",
    models: rows,
  };
  const target = join(ROOT, "references", "observed-usage", `${new Date().toISOString().slice(0, 10)}.json`);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, `${JSON.stringify(output, null, 2)}\n`);
  console.log(`observed usage: ${rows.length} models over ${days} days -> ${target}`);
  for (const row of rows.slice(0, 5)) {
    console.log(`  ${row.model.padEnd(28)} $${row.costUsd.toFixed(4)}  ${row.sessions} sessions  ${row.inputTokens} in / ${row.outputTokens} out`);
  }
}
