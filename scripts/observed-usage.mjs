#!/usr/bin/env node
// What this machine actually spent per model, read from the Beacon endpoint's runtime log.
//
// Published prices say what a route would cost; this says what it did cost. The log carries
// `model` and `gen_ai.usage` with `cost_usd`, so the numbers are observed, not derived.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isEntrypoint } from "./lib/entrypoint.mjs";
import { collectSessionObservations } from "./usage.mjs";
import { OBSERVATIONS_CAP, defaultBeaconPresent, defaultPiSessionsPresent, fetchKeeperObservations, normalizeObservation, resolveTelemetrySources } from "./lib/telemetry-sources.mjs";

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

// MF-12 additive: normalized observations from the existing owners only.
// Beacon events come from readEvents() above; Pi entries come from the
// existing usage.mjs scanner (collectSessionObservations). Keeper rows, when
// fetched by the caller, are passed in as `keeper` normalized records.
// Bounded at OBSERVATIONS_CAP records with an explicit truncated flag.
export function buildObservations({ events = [], pi = null, keeper = null, since = null, limit = OBSERVATIONS_CAP } = {}) {
  const records = [];
  let total = 0;
  let truncated = false;
  let reason = null;
  const push = (observation) => {
    total += 1;
    if (records.length < limit) records.push(observation);
    else truncated = true;
  };
  for (const event of events) {
    const ts = Date.parse(event?.timestamp ?? "");
    if (since !== null && (!Number.isFinite(ts) || ts < since)) continue;
    if (!event?.model || !event?.gen_ai?.usage) continue;
    const observation = normalizeObservation(event, { source: "agent-beacon" });
    if (observation) push(observation);
  }
  const unavailableSources = [];
  if (pi?.missing || !pi) unavailableSources.push("pi-session-jsonl");
  else for (const entry of pi.observations ?? []) {
    const observation = normalizeObservation(entry, { source: "pi-session-jsonl" });
    if (observation) push(observation);
  }
  if (pi && !pi.missing && pi.truncated) truncated = true;
  if (pi && !pi.missing && typeof pi.entries === "number") total += Math.max(0, pi.entries - (pi.observations ?? []).length);
  let keeperSawBeforeSince = false;
  if (keeper) for (const observation of keeper.records ?? []) {
    // Same `since` window as the other sources: the Keeper range fetch is
    // coarser than --days (7d/30d), so out-of-window rows are dropped here.
    if (since !== null) {
      const ts = Date.parse(observation?.timestamp ?? "");
      if (Number.isFinite(ts) && ts < since) keeperSawBeforeSince = true;
      if (!Number.isFinite(ts) || ts < since) continue;
    }
    push(observation);
  }
  // #202: a Keeper sample stopped at its record/page bound arrives with
  // truncated=true and the upstream (range-wide) total. Without a window,
  // propagate both. With a window, the range remainder must not inflate
  // the window total: rows arrive newest-first, so if the fetched sample
  // already reaches before `since`, every in-window row was fetched and
  // the window is complete; otherwise unfetched rows may be in-window,
  // so flag truncation without inventing a window count.
  if (keeper?.truncated === true) {
    if (since === null) {
      truncated = true;
      reason = typeof keeper.reason === "string" && keeper.reason ? keeper.reason : null;
      if (Number.isFinite(keeper.total)) total += Math.max(0, keeper.total - (keeper.records?.length ?? 0));
    } else if (keeper.truncationKind === "incoherent") {
      // #244-6: an incoherent complete-walk total is never erased by
      // reaching before `since` (suppression is bound-stop only); the
      // range-wide total stays out of the window count per #202 above.
      truncated = true;
      reason = typeof keeper.reason === "string" && keeper.reason ? keeper.reason : null;
    } else if (!keeperSawBeforeSince) {
      truncated = true;
      reason = typeof keeper.reason === "string" && keeper.reason ? keeper.reason : null;
    }
  }
  if (!keeper) unavailableSources.push("cpa-usage-keeper");
  return { records, total, count: records.length, truncated, reason, limit, unavailableSources };
}

export function telemetrySourcesFor({ env = process.env, pi = null, keeperAvailability = null } = {}) {
  return resolveTelemetrySources({
    env,
    availability: {
      beacon: defaultBeaconPresent(LOG_PATHS) ? "present" : "absent",
      pi: pi ? (pi.missing ? "absent" : "present") : (defaultPiSessionsPresent() ? "present" : "absent"),
      ...(keeperAvailability ? { keeper: keeperAvailability } : {}),
    },
  });
}

if (isEntrypoint(import.meta.url)) {
  const days = Number(process.argv[process.argv.indexOf("--days") + 1]) || 7;
  const since = Date.now() - days * 24 * 60 * 60 * 1000;
  const events = readEvents();
  const rows = aggregate(events, since);
  const pi = collectSessionObservations({ days, now: Date.now(), limit: OBSERVATIONS_CAP });
  // Same Keeper call shape as the registry usage audit (#202), so this
  // standalone artifact surfaces pagination truncation identically.
  const keeper = await fetchKeeperObservations({ env: process.env, range: days <= 1 ? "today" : days <= 7 ? "7d" : "30d" });
  const output = {
    generatedAt: new Date().toISOString(),
    windowDays: days,
    source: LOG_PATHS,
    note: "Observed local usage from the Beacon endpoint log. Covers this host only; a session that ran elsewhere is absent.",
    models: rows,
    observations: buildObservations({ events, pi, keeper: keeper.availability === "present" ? keeper : null, since }),
    telemetrySources: telemetrySourcesFor({ pi, keeperAvailability: keeper.availability }),
  };
  const target = join(ROOT, "references", "observed-usage", `${new Date().toISOString().slice(0, 10)}.json`);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, `${JSON.stringify(output, null, 2)}\n`);
  console.log(`observed usage: ${rows.length} models over ${days} days -> ${target}`);
  for (const row of rows.slice(0, 5)) {
    console.log(`  ${row.model.padEnd(28)} $${row.costUsd.toFixed(4)}  ${row.sessions} sessions  ${row.inputTokens} in / ${row.outputTokens} out`);
  }
}
