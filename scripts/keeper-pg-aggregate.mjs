#!/usr/bin/env node
// Sanitized historical aggregates from a deployed Keeper PostgreSQL, written in
// the observed-usage shape the capacity estimator already reads.
//
// Acquisition is deployment-specific and lives only here: the reusable
// normalization is in lib/keeper-pg-aggregate.mjs, which never touches docker.
// Every query runs in a read-only transaction with a statement timeout against
// one pinned snapshot (id <= max(id) taken first).
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { isEntrypoint } from "./lib/entrypoint.mjs";
import { buildAggregate, USAGE_COLUMNS } from "./lib/keeper-pg-aggregate.mjs";

const STATEMENT_TIMEOUT_MS = 30000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const NAME_PATTERN = /^[A-Za-z0-9._:-]+$/;

export const USAGE = `keeper-pg-aggregate - sanitized historical aggregates from Keeper PostgreSQL

Usage: keeper-pg-aggregate --out <path> --exec <command template with {sql}> [options]

Options:
  --out <path>        Output JSON path (required)
  --exec <template>   Command that runs SQL, with a {sql} placeholder, e.g.
                      "docker exec cliproxy-stack-postgres-1 psql -U keeper -d keeper -AtF'|' -c {sql}"
  --since <date>      Observation window start (ISO date)
  --until <date>      Observation window end (ISO date)
  --provider <name>   Restrict to one provider (repeatable)
  --help, --version   Print and exit without acquiring anything

The query is read-only (begin read only; statement_timeout) and pinned to one
snapshot. Output carries no per-event rows, prompts, request ids or credentials.`;

const fail = (message) => {
  process.stderr.write(`keeper-pg-aggregate: ${message}\n`);
  return 2;
};

export function parseArgs(argv = []) {
  const args = { providers: [], out: null, exec: null, since: null, until: null, help: false, version: false };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (flag === "--help" || flag === "-h") args.help = true;
    else if (flag === "--version" || flag === "-V") args.version = true;
    else if (["--out", "--exec", "--since", "--until", "--provider"].includes(flag)) {
      if (value === undefined) return { error: `${flag} requires a value` };
      if (flag === "--provider") args.providers.push(value);
      else args[flag.slice(2)] = value;
      index += 1;
    } else return { error: `unknown argument ${flag}` };
  }
  if (args.help || args.version) return { args };
  if (!args.out) return { error: "--out is required" };
  if (!args.exec) return { error: "--exec is required (no implicit database access)" };
  if (!args.exec.includes("{sql}")) return { error: "--exec must contain a {sql} placeholder" };
  for (const [flag, value] of [["--since", args.since], ["--until", args.until]]) {
    if (value !== null && !DATE_PATTERN.test(value)) return { error: `${flag} must be an ISO date` };
  }
  for (const provider of args.providers) {
    if (!NAME_PATTERN.test(provider)) return { error: `--provider ${provider} is not a valid provider name` };
  }
  return { args };
}

// The SQL is built only from validated values, but it still travels through a
// shell, so every literal is single-quoted with embedded quotes doubled.
const shellQuote = (value) => `'${String(value).replaceAll("'", "'\\''")}'`;

export function buildSql({ since = null, until = null, providers = [] } = {}) {
  const filters = [];
  if (since) filters.push(`timestamp >= '${since}'::timestamptz`);
  if (until) filters.push(`timestamp <= '${until}'::timestamptz`);
  if (providers.length) filters.push(`provider in (${providers.map((name) => `'${name}'`).join(", ")})`);
  const where = filters.length ? ` where ${filters.join(" and ")}` : "";
  return [
    // REPEATABLE READ pins one MVCC snapshot, so the max(id) bound and the rows
    // it bounds cannot disagree when Keeper commits between the two statements.
    "begin transaction isolation level repeatable read read only;",
    `set local statement_timeout = ${STATEMENT_TIMEOUT_MS};`,
    `select coalesce(max(id), 0) from usage_events${where};`,
    `select ${USAGE_COLUMNS.join(", ")} from usage_events${where} order by id;`,
    "commit;",
  ].join("\n");
}

// Runs the template and returns the raw pipe-separated rows. The first result
// line is the pinned snapshot id; the rest are usage rows.
export function acquireRows({ exec, sql, run = execFileSync }) {
  const command = exec.replace("{sql}", shellQuote(sql));
  let stdout;
  try {
    stdout = run("sh", ["-c", command], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    const detail = String(error?.stderr ?? error?.message ?? error).split("\n")[0];
    throw new Error(`acquisition failed: ${detail}`);
  }
  const lines = String(stdout).split("\n").filter((line) => line.trim() && !/^(BEGIN|SET|COMMIT)$/.test(line.trim()));
  const maxId = Number(lines.shift());
  if (!Number.isFinite(maxId)) throw new Error("acquisition failed: no snapshot id returned");
  const rows = lines.map((line) => {
    const values = line.split("|");
    const row = {};
    USAGE_COLUMNS.forEach((column, index) => {
      const value = values[index];
      row[column] = value === undefined || value === "" ? null : value;
    });
    if (row.failed !== null) row.failed = row.failed === "t" || row.failed === "true";
    if (row.cost_available !== null) row.cost_available = row.cost_available === "t" || row.cost_available === "true";
    return row;
  });
  return { maxId, rows, takenAt: new Date().toISOString() };
}

export function main(argv = process.argv.slice(2), deps = {}) {
  const parsed = parseArgs(argv);
  if (parsed.error) return fail(parsed.error);
  const { args } = parsed;
  if (args.help) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  if (args.version) {
    process.stdout.write("keeper-pg-aggregate 0.1.0\n");
    return 0;
  }
  const acquire = deps.acquireRows ?? acquireRows;
  const written = deps.writeFile ?? writeFileSync;
  let acquired;
  try {
    acquired = acquire({ exec: args.exec, sql: buildSql({ since: args.since, until: args.until, providers: args.providers }) });
  } catch (error) {
    return fail(error.message);
  }
  const aggregate = buildAggregate({
    rows: acquired.rows,
    maxId: acquired.maxId,
    takenAt: acquired.takenAt,
    since: args.since,
    until: args.until,
    source: ["keeper-postgres:usage_events (read-only, pinned snapshot)"],
  });
  written(resolve(args.out), `${JSON.stringify(aggregate, null, 2)}\n`);
  process.stdout.write(`keeper-pg-aggregate: wrote ${args.out} (${aggregate.models.length} models, ${aggregate.coverage.requests} requests, snapshot ${acquired.maxId})\n`);
  return 0;
}

if (isEntrypoint(import.meta.url)) process.exitCode = main();
