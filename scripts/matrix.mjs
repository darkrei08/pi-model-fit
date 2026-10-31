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

function observationFor(model, effort, observations) {
  const entry = observations?.models?.[model];
  if (!entry || !effort) return null;
  const hasEvidence = entry.decodeTps?.[effort] != null || entry.ttftAnswerSeconds?.[effort] != null || entry.codingIndex != null;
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
      tps: observation?.decodeTps?.[role.effort] ?? "—",
      ttft: observation?.ttftAnswerSeconds?.[role.effort] ?? "—",
      coding: observation?.codingIndex ?? "—",
      floor: !floor.required
        ? "n/a"
        : floor.unknown
          ? "UNKNOWN"
          : floor.ok ? `${role.maxOut} ok` : `${role.maxOut} FAIL`,
      flags,
    };
  });
}

const columns = [
  ["role", "Role"], ["route", "Route"], ["effort", "Effort"], ["domain", "Domain"],
  ["plan", "Plan"], ["window5h", "5h"], ["week", "Week"], ["month", "Month"],
  ["price", "$/1M in-out"], ["tps", "t/s"], ["ttft", "TTFT answer (s)"], ["coding", "Coding"],
  ["floor", "Floor"], ["flags", "Flags"],
];
const cell = (value) => String(value ?? "—").replace(/\|/g, "\\|");

export function renderMatrix(rows, { allowances = allowanceData, observations = observationData } = {}) {
  const header = `Allowance evidence: ${allowances.capturedAt ?? "UNKNOWN"}; speed evidence: ${observations.capturedAt ?? "UNKNOWN"}`;
  const table = [
    `| ${columns.map(([, title]) => title).join(" | ")} |`,
    `| ${columns.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${columns.map(([key]) => cell(row[key])).join(" | ")} |`),
  ];
  return `${header}\n${table.join("\n")}`;
}

function parseArgs(argv) {
  const options = { json: argv.includes("--json"), table: argv.includes("--table"), aliases: argv.includes("--aliases"), role: null };
  const roleIndex = argv.indexOf("--role");
  if (roleIndex >= 0) options.role = argv[roleIndex + 1] ?? "";
  return options;
}

if (import.meta.url === `file://${process.argv[1]}`) {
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
    else process.stdout.write(`${renderMatrix(rows)}\n`);
  } catch (error) {
    console.error(`matrix: ${String(error.message).split("\n", 1)[0]}`);
    process.exitCode = 1;
  }
}
