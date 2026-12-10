#!/usr/bin/env node
// Produce deterministic, credentials-free model-fit benchmark evidence.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { compareHistory, loadHistory } from "./history.mjs";
import { normalizeRoleRoutes } from "./role-routes.mjs";
import { fitTable, terminalWidth, wrapBlock } from "./lib/table.mjs";
import { loadThresholdPolicy, roleRequirement } from "./threshold-policy.mjs";
import { isEntrypoint } from "./lib/entrypoint.mjs";

export function parseTokenCount(value) {
  const match = String(value ?? "").trim().match(/^(\d+(?:\.\d+)?)\s*([KkMm])?$/);
  if (!match) return null;
  const multiplier = match[2]?.toUpperCase() === "M" ? 1_000_000 : match[2]?.toUpperCase() === "K" ? 1_000 : 1;
  return Math.round(Number(match[1]) * multiplier);
}

const thresholdPolicy = loadThresholdPolicy();
const defaultRequirements = { context: thresholdPolicy.defaults.contextFloor, output: thresholdPolicy.defaults.outputFloor };

function budget(meta, requirements = defaultRequirements) {
  const context = parseTokenCount(meta?.context);
  const maxOut = parseTokenCount(meta?.maxOut);
  if (!context || !maxOut) return { status: "UNKNOWN", context, maxOut, reserve: null, trigger: null };
  const reserve = Math.max(maxOut, thresholdPolicy.defaults.reserveFloor);
  return { status: context >= requirements.context && maxOut >= requirements.output ? "PASS" : thresholdPolicy.reporting.thresholdFailure, context, maxOut, reserve, trigger: context - reserve };
}

function routeFromModel(model, effort) {
  return model ? `${model}${effort ? `:${effort}` : ""}` : null;
}

function routeRows(inventory, preflight) {
  const listed = new Set((preflight?.models ?? []).map((row) => row.id));
  const aliases = Object.entries(inventory.aliases ?? {}).map(([alias, value]) => ({ source: `alias:${alias}`, model: value.model, effort: value.effort }));
  const roles = normalizeRoleRoutes(inventory.roles ?? []).map((role) => ({ source: `role:${role.role}`, model: role.model, effort: role.effort ?? null }));
  const all = [...aliases, ...roles].filter((row) => row.model);
  const unique = new Map();
  for (const row of all) {
    const route = routeFromModel(row.model, row.effort);
    unique.set(route, { ...row, route, listed: listed.has(row.model) });
  }
  return [...unique.values()];
}

export function buildBenchmarkSnapshot({ inventory, preflight, history, now = new Date().toISOString(), reportsDir } = {}) {
  const routes = routeRows(inventory, preflight).map((row) => {
    const meta = inventory.modelsMetadata?.[row.model];
    const requirements = row.source.startsWith("role:")
      ? roleRequirement(thresholdPolicy, row.source.slice("role:".length))
      : undefined;
    const context = budget(meta, requirements);
    return {
      route: row.route,
      source: row.source,
      provider: meta?.provider ?? row.model.split("/")[0] ?? null,
      model: row.model,
      effort: row.effort,
      context,
      evidence: {
        catalogListed: "UNKNOWN",
        piListed: row.listed ? "PASS" : "FAIL",
        entitled: "UNKNOWN",
        inference: "NOT RUN",
        quota: "UNKNOWN",
      },
    };
  });
  const staticChecks = routes.length > 0 && routes.every((row) => row.route && row.model && row.context.status !== "FAIL");
  const correctnessStatus = routes.length === 0 ? "UNKNOWN" : staticChecks ? "PASS" : "FAIL";
  const current = { date: now.slice(0, 10), roles: Object.fromEntries(normalizeRoleRoutes(inventory.roles ?? []).filter((role) => role.model).map((role) => [role.role, role.model])) };
  const historical = history ?? (reportsDir ? loadHistory({ reportsDir, currentDate: current.date }) : { files: [], missingVersions: 2 });
  return {
    schemaVersion: 1,
    generatedAt: now,
    methodology: "Static route and context checks only; inference, latency, quota, and token consumption are not probed.",
    routes,
    benchmarks: {
      correctness: { status: correctnessStatus, method: "exact route shape, provider identity, and role-specific context/output policy" },
      contextSafety: { status: routes.length && routes.every((row) => row.context.status === "PASS") ? "PASS" : "UNKNOWN", method: `role-specific context/output requirements, reserve >= max(maxOut, ${thresholdPolicy.defaults.reserveFloor})` },
      efficiency: { status: "NOT RUN", reason: "requires an authorized inference workload" },
      latency: { status: "NOT RUN", reason: "requires an authorized inference workload" },
      inference: { status: "NOT RUN", reason: "no inference request was authorized" },
      consumption: { status: "UNKNOWN", reason: "provider quota and billing boundaries are not exposed" },
    },
    history: compareHistory({ current, history: historical }),
  };
}

export function renderBenchmarkMarkdown(snapshot, width = terminalWidth()) {
  const routeRows = snapshot.routes.map((row) => [
    `\`${row.route}\``, row.evidence.piListed, row.evidence.entitled, row.evidence.inference, row.evidence.quota, row.context.status,
  ]);
  const routes = fitTable([
    { header: "Route", max: 34 },
    { header: "Pi-listed", max: 11, priority: 3 },
    { header: "Entitled", max: 11, priority: 4 },
    { header: "Inference", max: 11, priority: 2 },
    { header: "Quota", max: 11, priority: 1 },
    { header: "Context safety", max: 14, priority: 5 },
  ], routeRows, width).join("\n");
  const checks = fitTable([
    { header: "Dimension", max: 26 },
    { header: "Status", max: 12, priority: 1 },
    { header: "Method or reason", max: 60, priority: 2 },
  ], Object.entries(snapshot.benchmarks).map(([name, value]) => [name, value.status, value.method ?? value.reason]), width).join("\n");
  const history = snapshot.history.previous.map((item) => `- ${item.date}`).join("\n") || "- None available";
  const document = `# Pi Model Fit Benchmark Snapshot (${snapshot.generatedAt.slice(0, 10)})\n\nGenerated: \`${snapshot.generatedAt}\`\n\n${snapshot.methodology}\n\n## Route evidence\n\n${routes || "| None |"}\n\n## Benchmark dimensions\n\n${checks}\n\n## Historical comparison\n\nPrevious local versions:\n${history}\n\nMissing prior versions: ${snapshot.history.missingVersions}\n`;
  return wrapBlock(document, width);
}

function cli() {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const outIndex = args.indexOf("--out");
  const out = outIndex >= 0 ? resolve(args[outIndex + 1]) : null;
  const inventoryPath = args.includes("--inventory") ? resolve(args[args.indexOf("--inventory") + 1]) : null;
  const preflightPath = args.includes("--preflight") ? resolve(args[args.indexOf("--preflight") + 1]) : null;
  const inventory = inventoryPath ? JSON.parse(readFileSync(inventoryPath, "utf8")) : JSON.parse(execFileSync("node", [join(import.meta.dirname, "inventory.mjs")], { encoding: "utf8" }));
  const preflight = preflightPath ? JSON.parse(readFileSync(preflightPath, "utf8")) : JSON.parse(execFileSync("node", [join(import.meta.dirname, "preflight.mjs"), "--json", "--refresh"], { encoding: "utf8" }));
  const reportsDir = join(dirname(import.meta.dirname), "reports");
  const snapshot = buildBenchmarkSnapshot({ inventory, preflight, reportsDir });
  const result = json ? JSON.stringify(snapshot, null, 1) : renderBenchmarkMarkdown(snapshot, terminalWidth(args));
  if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, `${result}\n`); }
  else process.stdout.write(`${result}\n`);
}

if (isEntrypoint(import.meta.url)) cli();
