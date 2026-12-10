#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { allowanceFor, attributeDomain } from "./quota.mjs";
import { loadCatalogs, matchCatalogs } from "./sources.mjs";
import { fitTable, terminalWidth, wrapWords } from "./lib/table.mjs";
import { isEntrypoint } from "./lib/entrypoint.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const allowanceData = JSON.parse(readFileSync(join(root, "../references/plan-allowances.json"), "utf8"));
const piDir = process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent");
const routeModel = (route) => {
  const { domain } = attributeDomain(route);
  const model = String(route).split("/").at(-1);
  const provider = domain === "unknown" ? String(route).split("/")[0] : domain;
  return { domain, model, key: `${provider}/${model}`, provider };
};
const sourceStatus = (catalogs, provider) => ({
  modelsDev: catalogs.modelsDev.status,
  litellm: catalogs.litellm.status,
  piDev: catalogs.piDev.providers.find((source) => source.name === `Pi.dev/${provider}`)?.status ?? "unavailable",
});

const normalizedPrice = (value) => Number(Number(value).toPrecision(10));

export function comparePrices(local, matches, statuses, peak = null) {
  if (Object.values(statuses).some((status) => status !== "ok")) return "UNKNOWN";
  const present = Object.values(matches).filter(Boolean);
  if (!present.length) return "local-only";
  if (local?.input == null || local?.output == null) return "UNKNOWN";
  if (present.some((match) => match.inputPerMillion == null || match.outputPerMillion == null)) return "UNKNOWN";
  const equals = (variant) => (match) => normalizedPrice(match.inputPerMillion) === normalizedPrice(variant.input) && normalizedPrice(match.outputPerMillion) === normalizedPrice(variant.output);
  const variants = [local, peak].filter((variant) => variant?.input != null && variant?.output != null);
  // A catalog may quote the peak price while the local table quotes the off-peak one, and two
  // catalogs may disagree on which window they publish. Both are the same route, reported as such.
  if (!present.every((match) => variants.some((variant) => equals(variant)(match)))) return "DIFF";
  if (present.every(equals(local))) return present.length === 3 ? "match" : "local-only";
  return "match (catalog lists peak)";
}

const dollars = (input, output) => input == null || output == null ? "—" : `$${Number(input).toFixed(2)}/$${Number(output).toFixed(2)}`;
const columns = ["Model", "Local $ in/out", "models.dev", "LiteLLM", "pi.dev", "Verdict"];
const cell = (value) => String(value ?? "—").replace(/\|/g, "\\|");

export function findRoleSource(piDirectory) {
  for (const source of ["pi-ext-roles", "pi-extensible-workflows"]) {
    if (existsSync(join(piDirectory, source, "roles"))) return source;
  }
  return null;
}

export function buildPriceRows({ inventory, allowances = allowanceData, catalogs }) {
  const uniqueModels = new Map();
  for (const role of inventory.roles ?? []) {
    if (!role.model) continue;
    const model = routeModel(role.model);
    uniqueModels.set(model.key, { ...model, route: role.model });
  }
  return [...uniqueModels.values()].map((model) => {
    const allowance = allowanceFor(model.domain, model.model, allowances, "unknown");
    const local = allowance.price;
    const matches = matchCatalogs(catalogs, model.key);
    const statuses = sourceStatus(catalogs, model.provider);
    return {
      model: model.route,
      local: dollars(local?.input, local?.output),
      modelsDev: matches.modelsDev ? dollars(matches.modelsDev.inputPerMillion, matches.modelsDev.outputPerMillion) : "—",
      litellm: matches.litellm ? dollars(matches.litellm.inputPerMillion, matches.litellm.outputPerMillion) : "—",
      piDev: matches.piDev ? dollars(matches.piDev.inputPerMillion, matches.piDev.outputPerMillion) : "—",
      verdict: comparePrices(local, matches, statuses, allowance.peakPrice),
    };
  });
}

export function renderPrices(rows, width = terminalWidth()) {
  const blocked = rows.some((row) => /DIFF/.test(row.verdict));
  const render = (useVerdict) => fitTable(
    [
      { header: "Model", max: 34 },
      { header: "Local $ in/out", max: 18 },
      { header: "models.dev", max: 18, priority: 1 },
      { header: "pi.dev", max: 18, priority: 2 },
      { header: "LiteLLM", max: 18, priority: 3 },
      ...(useVerdict ? [{ header: "Verdict", max: 26, priority: 4 }] : []),
    ],
    rows.map((row) => [cell(row.model), cell(row.local), cell(row.modelsDev), cell(row.piDev), cell(row.litellm), ...(useVerdict ? [cell(row.verdict)] : [])]),
    width,
  );
  const lines = render(true);
  // A blocked verdict is the reason to read this table; if fitting dropped it, say so.
  if (blocked && !lines[0].includes("Verdict")) lines.push(...wrapWords("Verdict column dropped by width; run with --json for the per-route verdict.", width));
  return lines.join("\n");
}

if (isEntrypoint(import.meta.url)) {
  try {
    const safePiDir = mkdtempSync(join(tmpdir(), "pi-model-fit-inventory-"));
    let inventory;
    try {
      const source = findRoleSource(piDir);
      if (source) symlinkSync(join(piDir, source), join(safePiDir, source), "dir");
      inventory = JSON.parse(execFileSync("node", [join(root, "inventory.mjs")], {
        cwd: dirname(root), encoding: "utf8", env: { ...process.env, PI_CODING_AGENT_DIR: safePiDir }, stdio: ["ignore", "pipe", "pipe"],
      }));
    } finally {
      rmSync(safePiDir, { recursive: true, force: true });
    }
    const providers = [...new Set((inventory.roles ?? []).filter((role) => role.model).map((role) => routeModel(role.model).provider))];
    const catalogs = await loadCatalogs(providers);
    const rows = buildPriceRows({ inventory, catalogs });
    const sources = [catalogs.modelsDev, catalogs.litellm, ...catalogs.piDev.providers].map(({ name, status, error }) => ({ name, status: status === "ok" ? "ok" : "skipped", ...(error ? { error } : {}) }));
    if (process.argv.includes("--json")) process.stdout.write(`${JSON.stringify({ accessedAt: catalogs.accessedAt, sources, rows }, null, 2)}\n`);
    else {
      const width = terminalWidth(process.argv.slice(2));
      const status = wrapWords(`Catalog status: ${sources.map(({ name, status }) => `${name}=${status}`).join(", ")}`, width).join("\n");
      process.stdout.write(`${status}\n${renderPrices(rows, width)}\n`);
    }
  } catch (error) {
    console.error(`prices: ${String(error.message).split("\n", 1)[0]}`);
    process.exitCode = 1;
  }
}
