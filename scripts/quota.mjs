#!/usr/bin/env node
// Attribute every role route to the plan that pays for it, and report the allowance
// ceiling that plan publishes. Vendor dollar allowances are statistics, never token quotas;
// a plan that publishes nothing stays UNKNOWN.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { detectOpenAIPlan } from "./plan-status.mjs";
import { detectPlans } from "./plan.mjs";
import { getInventorySnapshot } from "./lib/inventory-snapshot.mjs";
import { loadThresholdPolicy } from "./threshold-policy.mjs";

const here = dirname(new URL(import.meta.url).pathname);
const piDir = process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent");
const thresholdPolicy = loadThresholdPolicy();

export const FLOOR_ROLES = new Set(thresholdPolicy.floorRoles);
export const FLOOR_TOKENS = thresholdPolicy.defaults.outputFloor;

export function parseTokenCount(value) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const match = text.match(/^([0-9]*\.?[0-9]+)\s*([KkMm])?$/);
  if (!match) return null;
  const n = Number(match[1]);
  if (!Number.isFinite(n)) return null;
  const unit = match[2]?.toUpperCase();
  if (unit === "K") return Math.round(n * 1024);
  if (unit === "M") return Math.round(n * 1024 * 1024);
  return Math.round(n);
}

const DOMAIN_BY_PROVIDER = {
  "opencode-go": "opencode-go",
  "openai-codex": "openai-codex",
  anthropic: "anthropic",
  "google-antigravity": "google-antigravity",
  "command-code": "command-code",
  commandcode: "command-code",
};

// Gateway prefixes name the upstream account that actually pays for the request.
function gatewayDomain(model) {
  if (model.startsWith("go/")) return { domain: "opencode-go", basis: "gateway prefix go" };
  if (model.startsWith("goat/")) return { domain: "command-code", basis: "gateway prefix goat (Command Code GOAT)" };
  if (model.startsWith("gemini")) return { domain: "google-antigravity", basis: "gemini model behind the gateway; serving account UNVERIFIED" };
  if (model.startsWith("claude")) return { domain: "anthropic", basis: "claude model behind the gateway; serving account UNVERIFIED" };
  if (model.startsWith("gpt")) return { domain: "openai-codex", basis: "gpt model behind the gateway; serving account UNVERIFIED" };
  return { domain: "unknown", basis: "unrecognised gateway model" };
}

export function attributeDomain(route) {
  const raw = String(route ?? "");
  const split = raw.indexOf("/");
  if (split < 0) return { domain: "unknown", basis: "route is not provider/model" };
  const provider = raw.slice(0, split);
  const model = raw.slice(split + 1);
  if (provider === "cliproxyapi") return gatewayDomain(model);
  const domain = DOMAIN_BY_PROVIDER[provider];
  return domain ? { domain, basis: `native provider ${provider}` } : { domain: "unknown", basis: `unknown provider ${provider}` };
}

export function checkOutputFloor(role, maxOut) {
  const tokens = parseTokenCount(maxOut);
  const required = FLOOR_ROLES.has(role);
  // NOTE: a role outside the floor set has no minimum here; model-fit still forbids sub-32K
  // output for any role that emits code once it is added to FLOOR_ROLES.
  const unknown = required && tokens === null;
  return { ok: unknown ? null : !required || tokens >= FLOOR_TOKENS, unknown, required, tokens, min: FLOOR_TOKENS };
}

export function allowanceFor(domain, model, allowances, plan) {
  const data = allowances?.domains?.[domain];
  if (!data) return { kind: "unknown", monthlyUsd: null, windows: [], note: "no allowance evidence for this domain" };
  if (data.kind !== "dollar-metered") {
    const planData = data.plans?.[plan] ?? null;
    return {
      kind: data.kind,
      monthlyUsd: null,
      windows: planData?.windows ?? [],
      publishedTokens: planData?.publishedTokens ?? null,
      chokepoint: data.chokepoint === true,
      accounts: data.localAccountCount ?? null,
      note: limitNote(data, planData),
    };
  }
  const entry = data.models?.[model] ?? null;
  if (!entry) return { kind: "dollar-metered", monthlyUsd: null, windows: [], note: `model ${model} is not published for this domain` };
  const monthly = entry.monthlyUsd ?? null;
  const windows = data.windows ?? {};
  return {
    kind: "dollar-metered",
    monthlyUsd: monthly,
    window5hUsd: monthly === null ? null : round2(monthly * (windows["5h"] ?? 0)),
    weekUsd: monthly === null ? null : round2(monthly * (windows.week ?? 0)),
    estRequestsPerMonth: entry.estRequests?.month ?? null,
    price: entry.price ?? null,
    peakPrice: entry.peakPrice ?? null,
    peakWindowUtc: entry.peakWindowUtc ?? null,
    accounts: data.localAccountCount ?? null,
    windows: Object.keys(windows),
    note: entry.restriction ?? null,
  };
}

function limitNote(data, planData) {
  if (data.source === "openai-codex") return "no published token quota; a single account here absorbs every gpt route";
  if (data.localAccountCount) return `${data.localAccountCount} local accounts share one allowance`;
  return planData?.note ?? data.note ?? "no published quota";
}

const round2 = (n) => Math.round(n * 100) / 100;

export function buildQuotaSnapshot({ allowances, plan = {}, ha = {}, inventory = {} }) {
  const planByDomain = {
    "openai-codex": plan.openai ?? "unknown",
    anthropic: plan.anthropic ?? "unknown",
    "opencode-go": plan.opencodeGo ?? "unknown",
    "google-antigravity": plan.antigravity ?? "unknown",
  };
  const domains = {};
  for (const [name, data] of Object.entries(allowances?.domains ?? {})) {
    domains[name] = {
      kind: data.kind,
      plan: planByDomain[name] ?? "unknown",
      accounts: data.localAccountCount ?? null,
      chokepoint: data.chokepoint === true,
      localState: data.localState ?? null,
      billingBoundary: data.billingBoundary ?? null,
      source: data.source ?? null,
    };
  }
  for (const name of Object.keys(ha?.credentials ?? {})) {
    const domain = DOMAIN_BY_PROVIDER[name] ?? name;
    domains[domain] ??= { kind: "unknown", plan: planByDomain[domain] ?? "unknown", accounts: null, chokepoint: false };
    domains[domain].configuredCredentials = ha.credentials[name].length ?? 1;
  }
  const roles = (inventory.roles ?? []).map((r) => {
    const { domain, basis } = attributeDomain(r.model);
    // A gateway route carries an extra prefix (cliproxyapi/go/<model>); the allowance table is
    // keyed by the bare model id, so strip every prefix segment, not just the provider.
    const modelId = String(r.model).split("/").at(-1);
    const allowance = allowanceFor(domain, modelId, allowances, domains[domain]?.plan);
    return {
      role: r.role,
      model: r.model,
      effort: r.effort ?? null,
      maxOut: r.maxOut ?? null,
      domain,
      basis,
      allowance,
      floor: checkOutputFloor(r.role, r.maxOut),
      chokepoint: allowance.chokepoint === true,
    };
  });
  return { capturedAt: allowances?.capturedAt ?? null, plan, activeGroup: ha?.activeGroup ?? null, groups: ha?.groups ?? {}, domains, roles };
}

import { fitTable, terminalWidth, wrapWords } from "./lib/table.mjs";
import { isEntrypoint } from "./lib/entrypoint.mjs";

const cell = (v) => String(v ?? "—").replace(/\|/g, "/");

function allowanceCell(a) {
  if (a.kind === "dollar-metered") {
    if (a.monthlyUsd === null) return "UNVERIFIED";
    return `$${a.monthlyUsd}/mo 5h$${a.window5hUsd} wk$${a.weekUsd}`;
  }
  if (a.kind === "opaque") return `opaque (${a.windows.join("+") || "UNKNOWN"})`;
  return "UNKNOWN";
}

const roleColumns = [
  { header: "Role", max: 20 },
  { header: "Route", max: 26 },
  { header: "Effort", max: 6, priority: 3 },
  { header: "Allowance", max: 24, priority: 1 },
  { header: "Floor", max: 8, priority: 2 },
  { header: "Max out", max: 8, priority: 4 },
  { header: "Flag", max: 22, priority: 5 },
  { header: "Domain", max: 18, priority: 6 },
];

const domainColumns = [
  { header: "Domain", max: 18 },
  { header: "Plan", max: 9, priority: 2 },
  { header: "Kind", max: 14, priority: 3 },
  { header: "Accounts", max: 8, priority: 1 },
  { header: "Evidence", max: 28, priority: 4 },
  { header: "Note", max: 40, priority: 5 },
];

export function renderQuotaTable(snapshot, width = terminalWidth()) {
  const roleRows = snapshot.roles.map((r) => [
    cell(r.role),
    cell(r.model),
    cell(r.effort),
    cell(allowanceCell(r.allowance)),
    r.floor.required ? (r.floor.unknown ? "UNKNOWN" : r.floor.ok ? "ok" : "FAIL") : "n/a",
    cell(r.maxOut),
    cell([r.chokepoint ? "single-account chokepoint" : null, r.floor.ok === false ? `output < ${FLOOR_TOKENS}` : null].filter(Boolean).join(", ") || "—"),
    cell(r.domain),
  ]);
  const domainRows = Object.entries(snapshot.domains).map(([name, d]) => [
    cell(name),
    cell(d.plan === "unknown" ? "UNKNOWN" : d.plan),
    cell(d.kind),
    cell(d.accounts ?? d.configuredCredentials ?? "—"),
    cell(d.kind === "dollar-metered" ? "published monthly USD per model" : d.kind === "opaque" ? "no published token quota" : "UNKNOWN"),
    cell(d.localState ?? (d.chokepoint ? "single account: every route on this domain competes" : d.billingBoundary ?? d.source ?? "—")),
  ]);
  const lines = [...fitTable(roleColumns, roleRows, width), "", ...fitTable(domainColumns, domainRows, width)];
  if (snapshot.capturedAt) {
    lines.push("", ...wrapWords(`Allowance evidence captured ${snapshot.capturedAt}. Dollar figures are vendor-published spending allowances, not token quotas.`, width));
  }
  return lines.join("\n");
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

if (isEntrypoint(import.meta.url)) {
  const allowances = readJson(join(here, "..", "references", "plan-allowances.json"));
  if (!allowances) {
    console.error("quota: references/plan-allowances.json is missing");
    process.exit(1);
  }
  let inventory = {};
  try {
    inventory = (await getInventorySnapshot()).inventory;
  } catch (error) {
    console.error(`quota: inventory failed: ${String(error.message).split("\n")[0]}`);
  }
  const plan = { openai: detectOpenAIPlan(piDir), anthropic: "unknown" };
  // Full plan detection is the documented behaviour; --no-plan keeps the command offline.
  if (!process.argv.includes("--no-plan")) {
    try {
      Object.assign(plan, await detectPlans({ dir: piDir }));
    } catch {
      // detection is best effort: unknown stays unknown
    }
  }
  const haPath = join(piDir, "ha.json");
  const ha = existsSync(haPath) ? redact(readJson(haPath)) : {};
  const snapshot = buildQuotaSnapshot({ allowances, plan, ha: shapeHa(ha), inventory });
  if (process.argv.includes("--json")) console.log(JSON.stringify(snapshot, null, 1));
  else console.log(renderQuotaTable(snapshot, terminalWidth(process.argv.slice(2))));
}

// ha.json carries OAuth refresh tokens and API keys; keep only shape and identifiers.
export function redact(ha) {
  if (!ha) return {};
  return {
    activeGroup: ha.activeGroup,
    groups: Object.fromEntries(Object.entries(ha.groups ?? {}).map(([name, group]) => [name, { name, entryIds: (group.entries ?? []).map(({ id }) => id) }])),
    credentials: Object.fromEntries(Object.entries(ha.credentials ?? {}).map(([k, v]) => [k, Object.keys(v ?? {})])),
  };
}

function shapeHa(ha) {
  return ha;
}
