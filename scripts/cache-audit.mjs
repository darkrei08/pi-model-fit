#!/usr/bin/env node
// Inspect persisted Pi session telemetry and local prompt-prefix invalidation boundaries.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { isEntrypoint } from "./lib/entrypoint.mjs";
import { assessFreshness } from "./lib/cache-policy.mjs";

const SCHEMA_VERSION = 1;

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stableValue(value[key])]));
}

export function stablePrefixFingerprint({ cwd, provider, model, thinkingLevel, sections, tools }) {
  const payload = stableValue({ cwd: cwd ?? null, provider: provider ?? null, model: model ?? null, thinkingLevel: thinkingLevel ?? null, sections: sections ?? {}, tools: tools ?? {} });
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function applySystemMessage(state, message) {
  for (const [name, value] of Object.entries(message.sections ?? {})) {
    if (value === null) delete state.sections[name];
    else state.sections[name] = value;
  }
  for (const tool of message.toolsAdded ?? []) {
    if (tool?.name) state.tools[tool.name] = stableValue(tool);
  }
  for (const tool of message.toolsRemoved ?? []) {
    if (tool?.name) delete state.tools[tool.name];
  }
}

function addUsage(total, usage) {
  for (const key of ["input", "output", "cacheRead", "cacheWrite", "totalTokens"]) {
    if (Number.isFinite(usage?.[key])) total[key] += usage[key];
  }
  if (Number.isFinite(usage?.cost?.total)) total.cost += usage.cost.total;
}

function eventReason(entry) {
  switch (entry.type) {
    case "compaction": return "context_compacted";
    case "model_change": return "model_changed";
    case "thinking_level_change": return "reasoning_effort_changed";
    case "context_edit": return "input_changed";
    case "custom_message":
    case "branch_summary": return "input_changed";
    default: return null;
  }
}

export function analyzeSessionEntries(entries, { now } = {}) {
  const header = entries.find((entry) => entry.type === "session") ?? {};
  // Freshness reference for per-request annotations: explicit `now` wins,
  // otherwise the newest entry timestamp in this session (deterministic for
  // a recorded session; no wall clock is read for recorded audits).
  const entryTime = (entry) => {
    const ms = Date.parse(entry?.timestamp ?? entry?.message?.timestamp ?? "");
    return Number.isFinite(ms) ? ms : null;
  };
  const referenceNow = now ?? entries.reduce((max, entry) => { const ms = entryTime(entry); return ms !== null && (max === null || ms > max) ? ms : max; }, null);
  const state = { cwd: header.cwd ?? null, provider: null, model: null, thinkingLevel: null, sections: {}, tools: {} };
  const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: 0 };
  const requests = [];
  const invalidations = [];
  let lastFingerprint;
  let pendingReasons = [];

  for (const [index, entry] of entries.entries()) {
    const reason = eventReason(entry);
    if (reason) {
      invalidations.push({ index, type: entry.type, reason });
      pendingReasons.push(reason);
    }
    if (entry.type === "message" && entry.message?.role === "system") {
      const before = stablePrefixFingerprint(state);
      applySystemMessage(state, entry.message);
      const after = stablePrefixFingerprint(state);
      if (before !== after) {
        const changedTools = (entry.message.toolsAdded?.length ?? 0) > 0 || (entry.message.toolsRemoved?.length ?? 0) > 0;
        const reason = changedTools ? "tools_changed" : "system_prompt_changed";
        invalidations.push({ index, type: "message", reason });
        pendingReasons.push(reason);
      }
      continue;
    }
    if (entry.type === "model_change") {
      state.provider = entry.provider ?? null;
      state.model = entry.modelId ?? null;
      continue;
    }
    if (entry.type === "thinking_level_change") {
      state.thinkingLevel = entry.thinkingLevel ?? null;
      continue;
    }
    if (entry.type === "usage") {
      addUsage(usage, entry.usage);
      continue;
    }
    if (entry.type !== "message" || entry.message?.role !== "assistant") continue;

    const message = entry.message;
    state.provider = message.provider ?? state.provider;
    state.model = message.responseModel ?? message.model ?? state.model;
    state.thinkingLevel = message.thinkingLevel ?? state.thinkingLevel;
    const fingerprint = stablePrefixFingerprint(state);
    const reasons = [...new Set(pendingReasons)];
    if (lastFingerprint && fingerprint !== lastFingerprint && reasons.length === 0) reasons.push("prefix_changed");
    addUsage(usage, message.usage);
    // Session prefix telemetry is observed research metadata, never routing
    // evidence (see lib/cache-policy.mjs audit). A request whose prefix was
    // invalidated by a preceding boundary is reported as such.
    const freshness = assessFreshness({
      generatedAt: entry.timestamp ?? message.timestamp ?? null,
      now: referenceNow ?? 0,
      class: "session-prefix",
      invalidated: reasons.length > 0,
    });
    requests.push({
      index,
      route: state.provider && state.model ? `${state.provider}/${state.model}` : null,
      thinkingLevel: state.thinkingLevel,
      prefixFingerprint: fingerprint,
      prefixChanged: lastFingerprint !== undefined && fingerprint !== lastFingerprint,
      invalidationReasons: reasons,
      input: Number.isFinite(message.usage?.input) ? message.usage.input : null,
      output: Number.isFinite(message.usage?.output) ? message.usage.output : null,
      cacheRead: Number.isFinite(message.usage?.cacheRead) ? message.usage.cacheRead : null,
      cacheWrite: Number.isFinite(message.usage?.cacheWrite) ? message.usage.cacheWrite : null,
      cost: Number.isFinite(message.usage?.cost?.total) ? message.usage.cost.total : null,
      class: freshness.class,
      ageMs: freshness.ageMs,
      state: freshness.state,
      reusableForRouting: freshness.reusableForRouting,
      invalidationReason: freshness.invalidationReason,
    });
    lastFingerprint = fingerprint;
    pendingReasons = [];
  }

  const observedInput = usage.input + usage.cacheRead;
  return {
    schemaVersion: SCHEMA_VERSION,
    session: { id: header.id ?? null, cwd: header.cwd ?? null, version: header.version ?? null },
    requests,
    invalidations,
    usage,
    cache: {
      telemetry: requests.some((request) => request.cacheRead !== null || request.cacheWrite !== null) ? "OBSERVED" : "UNAVAILABLE",
      cacheReadTokens: usage.cacheRead,
      cacheWriteTokens: usage.cacheWrite,
      cachedInputShare: observedInput > 0 ? usage.cacheRead / observedInput : null,
      reportedHitRequests: requests.filter((request) => (request.cacheRead ?? 0) > 0).length,
      reportedZeroReadRequests: requests.filter((request) => request.cacheRead === 0).length,
    },
    isolation: { scope: "single-session", sharedState: false },
  };
}

export function readSession(path, options = {}) {
  const entries = readFileSync(path, "utf8").split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
  return analyzeSessionEntries(entries, options);
}

function main() {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const pathIndex = args.indexOf("--session");
  const path = pathIndex >= 0 ? args[pathIndex + 1] : args.find((arg) => !arg.startsWith("--"));
  if (!path) throw new Error("usage: cache-audit.mjs --session <session.jsonl> [--json]");
  const result = readSession(resolve(path));
  if (json) process.stdout.write(`${JSON.stringify(result, null, 1)}\n`);
  else process.stdout.write(`cache audit: requests=${result.requests.length}; telemetry=${result.cache.telemetry}; cacheRead=${result.cache.cacheReadTokens}; cacheWrite=${result.cache.cacheWriteTokens}; invalidations=${result.invalidations.length}\n`);
}

if (isEntrypoint(import.meta.url)) {
  try { main(); } catch (error) { process.stderr.write(`cache audit failed: ${error instanceof Error ? error.message : "unknown error"}\n`); process.exitCode = 1; }
}
