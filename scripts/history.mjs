#!/usr/bin/env node
// Read dated local reports and compare the current role routes with two prior versions.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const DATE_FILE = /^(\d{4}-\d{2}-\d{2})(?:-[^.]*)?\.md$/;
const DATE_HEADING = /Model Evaluation & Role Fit Report \((\d{4}-\d{2}-\d{2})\)/;
const ROLE_ROW = /^\|\s*\*\*([^*]+)\*\*\s*\|\s*`([^`]+)`/gm;

export function parseHistorySnapshot(content, file = "report.md") {
  const name = file.split("/").pop();
  const date = name.match(DATE_FILE)?.[1] ?? content.match(DATE_HEADING)?.[1] ?? null;
  const roles = {};
  for (const match of content.matchAll(ROLE_ROW)) roles[match[1].trim()] ??= match[2].trim();
  return { date, file, roles };
}

export function loadHistory({ reportsDir, currentDate, limit = 2 }) {
  if (!existsSync(reportsDir)) return { files: [], missingVersions: limit };
  const files = readdirSync(reportsDir)
    .map((name) => ({ name, date: name.match(DATE_FILE)?.[1] }))
    .filter((row) => row.date && row.date < currentDate)
    .sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name))
    .filter((row, index, rows) => index === rows.findIndex((candidate) => candidate.date === row.date))
    .slice(0, limit)
    .map(({ name }) => parseHistorySnapshot(readFileSync(join(reportsDir, name), "utf8"), join(reportsDir, name)));
  return { files, missingVersions: Math.max(0, limit - files.length) };
}

export function compareHistory({ current, history, limit = 2 }) {
  const previous = history.files.slice(0, limit);
  const roles = Object.keys(current.roles ?? {}).sort();
  const changes = previous.map((snapshot) => ({
    date: snapshot.date,
    changes: roles
      .filter((role) => snapshot.roles[role] !== current.roles[role])
      .map((role) => ({ role, from: snapshot.roles[role] ?? "UNKNOWN", to: current.roles[role] })),
  })).flatMap((row) => row.changes.map((change) => ({ ...change, date: row.date })));
  return { current: current.date, previous, changes, missingVersions: Math.max(0, limit - previous.length) };
}
