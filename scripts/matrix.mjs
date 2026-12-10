#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { detectOpenAIPlan } from "./plan-status.mjs";
import { allowanceFor, attributeDomain, checkOutputFloor, parseTokenCount } from "./quota.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const allowanceData = JSON.parse(readFileSync(join(root, "../references/plan-allowances.json"), "utf8"));
const observationData = JSON.parse(readFileSync(join(root, "../references/model-observations.json"), "utf8"));
const piDir = process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent");

function money(value) {
  return value === null || value === undefined ? "—" : `$${Number(value).toFixed(2)}`;
}

function priceCell(price) {
  if (price?.input == null || price?.output == null) return "—";
  return `$${Number(price.input).toFixed(2)}/$${Number(price.output).toFixed(2)}`;
}

function effortValue(map, effort) {
  if (!map) return "—";
  const exact = map[effort];
  if (exact != null) return exact;
  const measured = Object.entries(map).filter(([, value]) => value != null);
  // One measured level is still evidence; show it with its level so it cannot be read as the
  // requested effort.
  return measured.length === 1 ? `${measured[0][1]} (${measured[0][0]})` : "—";
}

function observationFor(model, effort, observations) {
  const entry = observations?.models?.[model];
  if (!entry || !effort) return null;
  const measured = (map) => map != null && Object.values(map).some((value) => value != null);
  // Evidence for a different effort still counts as evidence; effortValue labels it.
  const hasEvidence = measured(entry.decodeTps) || measured(entry.ttftAnswerSeconds) || entry.codingIndex != null || entry.benchmarks?.terminalBench4 != null;
  return hasEvidence ? entry : null;
}

export function buildMatrixRows({ inventory, allowances = allowanceData, observations = observationData, plans = {}, includeAliases = false }) {
  const assignments = [
    ...(inventory.roles ?? []),
    ...(includeAliases ? Object.entries(inventory.aliases ?? {}).map(([alias, resolved]) => ({ ...resolved, role: `alias:${alias}`, alias: true })) : []),
  ];
  return assignments.map((role) => {
    const route = role.model ?? "—";
    const { domain } = attributeDomain(route);
    const separator = route.lastIndexOf("/");
    let model = separator < 0 ? route : route.slice(separator + 1);
    if (route.startsWith("cliproxyapi/")) model = model.split("/").at(-1);
    const plan = plans[domain] ?? "unknown";
    const allowance = allowanceFor(domain, model, allowances, plan);
    const windows = allowance.windows ?? [];
    const floor = checkOutputFloor(role.role, role.maxOut);
    const observation = observationFor(model, role.effort, observations);
    const expired = /expired/i.test(String(allowances.domains?.[domain]?.localState ?? ""));
    const flags = [
      allowance.chokepoint === true ? "chokepoint" : null,
      floor.ok === false ? "floor" : null,
      expired ? "dead account" : null,
      !observation ? "no speed evidence" : null,
      role.alias && !role.available ? "not listed" : null,
    ].filter(Boolean).join(", ");
    const opaqueWindowLabel = windows.join("+") || "—";
    return {
      role: role.role ?? "—",
      route,
      effort: role.effort ?? "—",
      domain,
      plan: plan === "unknown" ? "UNKNOWN" : plan,
      window5h: allowance.kind === "dollar-metered" ? money(allowance.window5hUsd) : opaqueWindowLabel,
      week: allowance.kind === "dollar-metered" ? money(allowance.weekUsd) : plan === "unknown" ? "UNKNOWN" : "not published",
      month: allowance.kind === "dollar-metered" ? money(allowance.monthlyUsd) : plan === "unknown" ? "UNKNOWN" : "not published",
      price: priceCell(allowance.price),
      tps: effortValue(observation?.decodeTps, role.effort),
      ttft: effortValue(observation?.ttftAnswerSeconds, role.effort),
      coding: observation?.codingIndex ?? "—",
      tb4: observation?.benchmarks?.terminalBench4 != null ? `${observation.benchmarks.terminalBench4}%` : "—",
      floor: !floor.required
        ? "n/a"
        : floor.unknown
          ? "UNKNOWN"
          : floor.ok ? `${role.maxOut} ok` : `${role.maxOut} FAIL`,
      flags,
    };
  });
}

import { fitTable, terminalWidth, wrapWords } from "./lib/table.mjs";
import { isEntrypoint } from "./lib/entrypoint.mjs";

const columns = [
  { key: "role", header: "Role", max: 20 },
  { key: "route", header: "Route", max: 26 },
  { key: "effort", header: "Effort", max: 6, priority: 1 },
  { key: "plan", header: "Plan", max: 8, priority: 2 },
  { key: "window5h", header: "5h", max: 10, priority: 5 },
  { key: "tb4", header: "TB4", max: 5, priority: 3 },
  { key: "floor", header: "Floor", max: 9, priority: 4 },
  { key: "domain", header: "Domain", max: 18, priority: 6 },
  { key: "price", header: "$/1M", max: 12, priority: 7 },
  { key: "tps", header: "t/s", max: 6, priority: 9 },
  { key: "ttft", header: "TTFT (s)", max: 9, priority: 10 },
  { key: "coding", header: "Coding", max: 7, priority: 11 },
  { key: "flags", header: "Flags", max: 24, priority: 12 },
  { key: "week", header: "Week", max: 8, priority: 13 },
  { key: "month", header: "Month", max: 8, priority: 14 },
];
const clean = (value) => String(value ?? "—").replace(/\|/g, "/");

export function renderMatrix(rows, { allowances = allowanceData, observations = observationData, width = terminalWidth() } = {}) {
  const header = wrapWords(`Allowance evidence: ${allowances.capturedAt ?? "UNKNOWN"}; speed evidence: ${observations.capturedAt ?? "UNKNOWN"}`, width).join("\n");
  const table = fitTable(columns, rows.map((row) => columns.map((column) => clean(row[column.key]))), width);
  return `${header}\n${table.join("\n")}`;
}

function parseArgs(argv) {
  const options = { json: argv.includes("--json"), table: argv.includes("--table"), aliases: argv.includes("--aliases"), role: null, width: terminalWidth(argv) };
  const roleIndex = argv.indexOf("--role");
  if (roleIndex >= 0) options.role = argv[roleIndex + 1] ?? "";
  return options;
}

if (isEntrypoint(import.meta.url)) {
  try {
    const safePiDir = process.env.PI_CODING_AGENT_DIR ?? piDir;
    const inventory = JSON.parse(execFileSync("node", [join(root, "inventory.mjs")], {
      cwd: dirname(root), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
    }));
    // inventory.mjs prints provider names and model metadata only; it never emits tokens, so the
    // live Pi directory stays usable and the plan/metadata facts stay real.
    const plans = Object.fromEntries(Object.keys(allowanceData.domains).map((domain) => [domain, "unknown"]));
    plans["openai-codex"] = detectOpenAIPlan(safePiDir);
    const options = parseArgs(process.argv.slice(2));
    let rows = buildMatrixRows({ inventory, plans, includeAliases: options.aliases });
    if (options.role) rows = rows.filter((row) => row.role === options.role || row.role === `alias:${options.role}`);
    if (options.json) process.stdout.write(`${JSON.stringify({ evidence: `Allowance evidence: ${allowanceData.capturedAt ?? "UNKNOWN"}; speed evidence: ${observationData.capturedAt ?? "UNKNOWN"}`, capturedAt: allowanceData.capturedAt, speedCapturedAt: observationData.capturedAt, rows }, null, 2)}\n`);
    else process.stdout.write(`${renderMatrix(rows, { width: options.width })}\n`);
  } catch (error) {
    console.error(`matrix: ${String(error.message).split("\n", 1)[0]}`);
    process.exitCode = 1;
  }
}
