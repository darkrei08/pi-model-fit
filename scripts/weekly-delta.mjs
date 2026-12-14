#!/usr/bin/env node
// MI-R11 deterministic weekly evidence delta (shadow-only, #298).
// Compares two tolerant-reader snapshots and classifies per-id changes without
// ever treating absence of evidence as evidence of removal: a missing section,
// a partial snapshot or a failed refresh can only yield stale-observation or
// source-unavailable, never removed. `removed` comes exclusively from an
// explicit tombstone in next or from next.complete===true on an absent id.
// Pure function: never mutates inputs, never reads the wall clock (generatedAt
// and staleness derive from options.now or next.capturedAt only).
// Usage: weekly-delta.mjs PREV.json NEXT.json [--now ISO] [--max-age-days N] [--json]
import { readFileSync } from "node:fs";
import { isEntrypoint } from "./lib/entrypoint.mjs";

export const SECTIONS = ["allowances", "models", "providers", "sources"];
export const CLASSES = [
  "added",
  "removed",
  "confirmed-change",
  "announced-deprecation",
  "verified-retirement",
  "stale-observation",
  "source-unavailable",
  "new-conflict",
  "unchanged",
];

const RETIRED_STATUSES = new Set(["removed", "retired", "deprecated-retired"]);
const DEPRECATED_STATUSES = new Set(["announced-deprecated", "deprecated"]);
const UNAVAILABLE_STATUSES = new Set(["unavailable", "source-unavailable", "error", "failed", "missing"]);
const DAY_MS = 86_400_000;
const DEFAULT_MAX_AGE_DAYS = 7;

const isPlainObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const normStatus = (v) => (typeof v === "string" ? v.toLowerCase() : null);

function parseTime(v) {
  if (typeof v !== "string" && typeof v !== "number" && !(v instanceof Date)) return null;
  const t = new Date(v).getTime();
  return Number.isFinite(t) ? t : null;
}

function clone(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}

// Canonical comparable fields; aliases collapse onto price/context/output.
function fieldsOf(entry) {
  const e = isPlainObject(entry) ? entry : {};
  const efforts = Array.isArray(e.efforts) ? [...new Set(e.efforts.map(String))].sort() : [];
  return {
    status: normStatus(e.status),
    price: e.priceUsd ?? e.price ?? null,
    context: e.contextWindow ?? e.context ?? null,
    output: e.maxOutput ?? e.maxTokens ?? null,
    efforts,
  };
}

function scalarEqual(a, b) {
  if (a === b) return true;
  const na = typeof a === "number" || (typeof a === "string" && a.trim() !== "" && Number.isFinite(Number(a))) ? Number(a) : null;
  const nb = typeof b === "number" || (typeof b === "string" && b.trim() !== "" && Number.isFinite(Number(b))) ? Number(b) : null;
  // Prices/numeric fields compare numerically with exact equality.
  return na !== null && nb !== null ? na === nb : false;
}

function diffFields(prevEntry, nextEntry) {
  const a = fieldsOf(prevEntry);
  const b = fieldsOf(nextEntry);
  const fields = {};
  for (const key of ["status", "price", "context", "output"]) {
    const equal = key === "status" ? a[key] === b[key] : a[key] === null && b[key] === null ? true : scalarEqual(a[key], b[key]);
    if (!equal) fields[key] = { from: a[key], to: b[key] };
  }
  if (a.efforts.length !== b.efforts.length || a.efforts.some((v, i) => v !== b.efforts[i])) {
    fields.efforts = { from: a.efforts, to: b.efforts };
  }
  return fields;
}

const isRetired = (e) =>
  isPlainObject(e) && (RETIRED_STATUSES.has(normStatus(e.status)) || e.tombstone === true || e.retired === true || e.removed === true);
const isDeprecated = (e) => isPlainObject(e) && DEPRECATED_STATUSES.has(normStatus(e.status)) && !isRetired(e);
const marksUnavailable = (e) =>
  isPlainObject(e) && (UNAVAILABLE_STATUSES.has(normStatus(e.status)) || e.available === false || e.unavailable === true);
const conflictsOf = (e) => (isPlainObject(e) && Array.isArray(e.conflicts) && e.conflicts.length > 0 ? e.conflicts : null);

function sectionUnavailable(next, section) {
  if (Array.isArray(next?.unavailableSections) && next.unavailableSections.includes(section)) return true;
  if (isPlainObject(next?.sectionStatus) && normStatus(next.sectionStatus[section]) === "unavailable") return true;
  return false;
}

function entryTime(entry) {
  if (!isPlainObject(entry)) return null;
  return parseTime(entry.checkedAt ?? entry.capturedAt);
}

// NOTE: class precedence per id (present in next): retired tombstone >
// announced deprecation > unavailable source > conflicts (both present) >
// added (next-only) > confirmed-change/unchanged. Absent in next: failed
// refresh > partial/missing section > section marked unavailable >
// complete-asserted removal > default source-unavailable.
export function compareSnapshots(previous, next, options = {}) {
  const opts = isPlainObject(options) ? options : {};
  const maxAgeDays = Number.isFinite(opts.maxAgeDays) ? opts.maxAgeDays : DEFAULT_MAX_AGE_DAYS;
  const failedRefresh = !isPlainObject(next);
  const nowMs = parseTime(opts.now);
  const generatedAt = nowMs !== null
    ? new Date(nowMs).toISOString()
    : opts.now != null
      ? String(opts.now)
      : (isPlainObject(next) && typeof next.capturedAt === "string" ? next.capturedAt : null);
  const referenceMs = nowMs ?? (isPlainObject(next) ? parseTime(next.capturedAt) : null);
  const partial = isPlainObject(next) && (next.partial === true || opts.partial === true);
  const complete = isPlainObject(next) && (next.complete === true || opts.complete === true);

  const prevSnap = isPlainObject(previous) ? previous : {};
  const summary = Object.fromEntries(CLASSES.map((c) => [c, 0]));
  const changes = [];

  for (const section of SECTIONS) {
    const prevSection = isPlainObject(prevSnap[section]) ? prevSnap[section] : {};
    const rawNextSection = failedRefresh ? undefined : next[section];
    const nextSectionPresent = isPlainObject(rawNextSection);
    const nextSection = nextSectionPresent ? rawNextSection : {};
    const ids = new Set([...Object.keys(prevSection), ...Object.keys(nextSection)]);

    for (const id of ids) {
      const hasPrev = Object.prototype.hasOwnProperty.call(prevSection, id);
      const hasNext = Object.prototype.hasOwnProperty.call(nextSection, id);
      const prevEntry = hasPrev ? prevSection[id] : undefined;
      const nextEntry = hasNext ? nextSection[id] : undefined;
      let cls;
      let fields;
      let conflicts;

      if (failedRefresh) {
        cls = "source-unavailable";
      } else if (hasNext) {
        if (isRetired(nextEntry)) {
          cls = hasPrev ? "verified-retirement" : "removed";
        } else if (isDeprecated(nextEntry)) {
          cls = "announced-deprecation";
        } else if (marksUnavailable(nextEntry)) {
          cls = "source-unavailable";
        } else if (conflictsOf(nextEntry) && hasPrev) {
          cls = "new-conflict";
          conflicts = clone(conflictsOf(nextEntry));
        } else if (!hasPrev) {
          cls = "added";
          if (conflictsOf(nextEntry)) conflicts = clone(conflictsOf(nextEntry));
        } else {
          const diffs = diffFields(prevEntry, nextEntry);
          if (Object.keys(diffs).length > 0) {
            cls = "confirmed-change";
            fields = diffs;
          } else {
            cls = "unchanged";
          }
        }
      } else if (!nextSectionPresent || partial) {
        cls = "stale-observation";
      } else if (sectionUnavailable(next, section)) {
        cls = "source-unavailable";
      } else if (complete) {
        cls = "removed";
      } else {
        cls = "source-unavailable";
      }

      const change = { section, id, class: cls };
      if (fields) change.fields = fields;
      if (conflicts) change.conflicts = conflicts;
      const t = entryTime(nextEntry) ?? entryTime(prevEntry);
      if (!failedRefresh && referenceMs !== null && t !== null && referenceMs - t > maxAgeDays * DAY_MS) {
        change.stale = true;
      }
      summary[cls] += 1;
      changes.push(change);
    }
  }

  changes.sort((a, b) => (a.section < b.section ? -1 : a.section > b.section ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  return {
    tool: "weekly-delta",
    shadowOnly: true,
    failedRefresh,
    generatedAt,
    changes,
    summary,
  };
}

function parseArgs(argv) {
  const positional = [];
  let now;
  let maxAgeDays;
  let json = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--json") json = true;
    else if (arg === "--now") { now = argv[++i]; if (now === undefined) throw new Error("--now requires an ISO value"); }
    else if (arg === "--max-age-days") {
      const v = argv[++i];
      if (v === undefined || !Number.isFinite(Number(v))) throw new Error("--max-age-days requires a number");
      maxAgeDays = Number(v);
    } else if (arg.startsWith("--now=")) now = arg.slice("--now=".length);
    else if (arg.startsWith("--max-age-days=")) {
      const v = arg.slice("--max-age-days=".length);
      if (!Number.isFinite(Number(v)) || v === "") throw new Error("--max-age-days requires a number");
      maxAgeDays = Number(v);
    } else if (arg.startsWith("--")) throw new Error(`unknown option ${arg}`);
    else positional.push(arg);
  }
  if (positional.length !== 2) throw new Error("usage: weekly-delta.mjs PREV.json NEXT.json [--now ISO] [--max-age-days N] [--json]");
  return { prevPath: positional[0], nextPath: positional[1], now, maxAgeDays, json };
}

function readSnapshot(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function main() {
  if (process.argv.includes("--help") || process.argv.includes("-h")) {
    process.stdout.write("usage: weekly-delta.mjs PREV.json NEXT.json [--now ISO] [--max-age-days N] [--json]\n");
    return;
  }
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(err.message);
    process.exitCode = 2;
    return;
  }
  let previous;
  let next;
  try {
    previous = readSnapshot(args.prevPath);
    next = readSnapshot(args.nextPath);
  } catch (err) {
    console.error(`weekly-delta: ${err.message}`);
    process.exitCode = 1;
    return;
  }
  const result = compareSnapshots(previous, next, { now: args.now, maxAgeDays: args.maxAgeDays });
  if (args.json) {
    process.stdout.write(`${JSON.stringify(result, null, 1)}\n`);
    return;
  }
  const lines = result.changes.map((c) => `${c.section}/${c.id} ${c.class}${c.stale ? " stale" : ""}`);
  const counts = CLASSES.filter((c) => result.summary[c] > 0).map((c) => `${c}=${result.summary[c]}`).join(" ");
  lines.push(`summary:${counts ? ` ${counts}` : ""} shadowOnly=${result.shadowOnly} failedRefresh=${result.failedRefresh}`);
  process.stdout.write(`${lines.join("\n")}\n`);
}

if (isEntrypoint(import.meta.url)) main();
