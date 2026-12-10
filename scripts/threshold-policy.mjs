#!/usr/bin/env node
// Load and validate the single canonical threshold policy for pi-model-fit.
import { readFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isEntrypoint } from "./lib/entrypoint.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_PATH = join(ROOT, "references", "threshold-policy.json");

const REQUIRED_DEFAULTS = [
  "contextFloor", "compactContextFloor", "researchContextFloor", "outputFloor",
  "preferredOutput", "lightOutputFloor", "reserveFloor", "triggerTarget", "triggerFloor",
];

function isPositiveNumber(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function isProbability(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value < 1;
}

export function thresholdPolicyPath(argv = [], env = {}, root = ROOT) {
  const index = argv.indexOf("--threshold-policy");
  if (index >= 0 && argv[index + 1]) return resolve(String(argv[index + 1]));
  const configured = env.PI_MODEL_FIT_THRESHOLD_POLICY;
  if (configured) return isAbsolute(configured) ? configured : resolve(root, configured);
  return join(root, "references", "threshold-policy.json");
}

export function validateThresholdPolicy(policy) {
  const errors = [];
  if (policy?.schemaVersion !== 1) errors.push("schemaVersion must be 1");
  if (typeof policy?.source !== "string" || !policy.source) errors.push("source is required");
  if (!isPositiveNumber(policy?.capturedAt?.length) && typeof policy?.capturedAt !== "string") errors.push("capturedAt must be a date string");
  for (const key of REQUIRED_DEFAULTS) {
    const value = policy?.defaults?.[key];
    if (key.startsWith("trigger") ? !isProbability(value) : !isPositiveNumber(value)) errors.push(`defaults.${key} must be a positive number`);
  }
  if (!policy?.roles || typeof policy.roles !== "object" || Array.isArray(policy.roles)) {
    errors.push("roles must be an object");
  } else {
    for (const [role, rule] of Object.entries(policy.roles)) {
      if (!isPositiveNumber(rule?.context)) errors.push(`roles.${role}.context must be positive`);
      if (!isPositiveNumber(rule?.output)) errors.push(`roles.${role}.output must be positive`);
    }
  }
  if (!Array.isArray(policy?.floorRoles) || policy.floorRoles.some((role) => typeof role !== "string")) {
    errors.push("floorRoles must be an array of role names");
  }
  const orchestration = policy?.localOrchestration;
  for (const key of ["maxContextTokens", "targetTriggerTokens", "minimumTriggerTokens"]) {
    if (!isPositiveNumber(orchestration?.[key])) errors.push(`localOrchestration.${key} must be positive`);
  }
  if (orchestration?.status !== "LOCAL OPERATIONAL POLICY") errors.push("localOrchestration.status must be LOCAL OPERATIONAL POLICY");
  if (!Array.isArray(orchestration?.precedence) || orchestration.precedence.join(",") !== "reserveTokens,compactPercent,compactAtTokens") {
    errors.push("localOrchestration.precedence must reserveTokens,compactPercent,compactAtTokens");
  }
  if (policy?.reporting?.advisoryFormat !== "ADVISORY <parameter> <observed> <recommended> <source>") {
    errors.push("reporting.advisoryFormat is not the canonical format");
  }
  if (policy?.reporting?.thresholdFailure !== "ADVISORY") errors.push("reporting.thresholdFailure must be ADVISORY");
  if (!Array.isArray(policy?.sources) || policy.sources.length === 0) errors.push("sources must contain at least one source");
  return errors;
}

export function loadThresholdPolicy(path = thresholdPolicyPath()) {
  let policy;
  try {
    policy = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(`threshold policy cannot be read from ${path}: ${error instanceof Error ? error.message : String(error)}`);
  }
  const errors = validateThresholdPolicy(policy);
  if (errors.length > 0) throw new Error(`threshold policy invalid: ${errors.join("; ")}`);
  return policy;
}

export function roleRequirement(policy, role) {
  const override = policy?.roles?.[role] ?? {};
  return {
    role,
    context: isPositiveNumber(override.context) ? override.context : policy.defaults.contextFloor,
    output: isPositiveNumber(override.output) ? override.output : policy.defaults.outputFloor,
    effort: typeof override.effort === "string" ? override.effort : null,
    needsReasoning: override.needsReasoning === true,
  };
}

export function advisory(policy, role, parameter, observed, recommended) {
  const source = policy.source;
  return policy.reporting.advisoryFormat
    .replace("<parameter>", parameter)
    .replace("<observed>", String(observed))
    .replace("<recommended>", String(recommended))
    .replace("<source>", source);
}

export function tokenCount(value) {
  if (typeof value === "number") return isFinite(value) ? Math.round(value) : null;
  const match = /^([0-9]*\.?[0-9]+)\s*([KkMm])?$/.exec(String(value ?? "").trim());
  if (!match) return null;
  const multiplier = match[2]?.toUpperCase() === "M" ? 1024 * 1024 : match[2]?.toUpperCase() === "K" ? 1024 : 1;
  return Math.round(Number(match[1]) * multiplier);
}

export function thresholdAdvisories(policy, rows = []) {
  const lines = [];
  for (const row of rows) {
    const requirement = roleRequirement(policy, row.role);
    const context = tokenCount(row.context);
    const output = tokenCount(row.maxOut);
    if (context !== null && context < requirement.context) {
      lines.push(advisory(policy, row.role, "context", context, requirement.context));
    }
    if (output !== null && output < requirement.output) {
      lines.push(advisory(policy, row.role, "max-output", output, requirement.output));
    }
  }
  return lines;
}

if (isEntrypoint(import.meta.url)) {
  try {
    const path = thresholdPolicyPath(process.argv.slice(2), process.env);
    const policy = loadThresholdPolicy(path);
    console.log(`threshold policy valid: ${path} (${Object.keys(policy.roles).length} roles)`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
