#!/usr/bin/env node
// Build the Pi models.json price overlay from the official OpenCode catalog snapshot.
// No network: the derived snapshot is the only input, so every emitted number traces to a
// `cost` row in references/opencode-api/<date>-catalog.derived.json. The raw vendor
// payload (<date>-catalog.json) stays local and gitignored (#62); the derived file
// carries its sha256 in derivedFrom.

import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isEntrypoint } from "./lib/entrypoint.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
// The newest official derived snapshot is the input, so a weekly refresh only has to drop a new
// <date>-catalog.derived.json into the directory. The overlay keeps the same date.
const SNAPSHOT_DIR = "references/opencode-api";
const snapshotDate = readdirSync(join(root, SNAPSHOT_DIR))
  .filter((name) => /^\d{4}-\d{2}-\d{2}-catalog\.derived\.json$/.test(name))
  .sort()
  .at(-1)
  .replace("-catalog.derived.json", "");
const SNAPSHOT = `${SNAPSHOT_DIR}/${snapshotDate}-catalog.derived.json`;
const OVERLAY = `${SNAPSHOT_DIR}/${snapshotDate}-models-overlay.json`;

const read = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));

// The official catalog can price cache writes per TTL (for example 30m and 12h).
// Pi stores one scalar, so the shortest TTL (the cheapest one) is used as the value
// and the whole map is preserved in cacheWriteTiers without being reinterpreted.
function cacheWriteOf(cost) {
  const raw = cost?.cacheWrite ?? null;
  if (raw === null || typeof raw === "number") return { value: raw, tiers: null };
  const ttl = Object.keys(raw).sort((a, b) => duration(a) - duration(b))[0];
  return { value: raw[ttl] ?? null, tiers: raw };
}

function duration(ttl) {
  const match = /^(\d+)([mh])$/.exec(ttl);
  if (!match) return Number.MAX_SAFE_INTEGER;
  return Number(match[1]) * (match[2] === "h" ? 60 : 1);
}

function entry(providerModelId, model) {
  const limit = model.limit ?? {};
  const cost = model.cost ?? {};
  const cacheWrite = cacheWriteOf(cost);
  return {
    id: providerModelId,
    name: providerModelId,
    contextWindow: limit.context ?? null,
    maxTokens: limit.output ?? null,
    cost: {
      input: cost.input ?? null,
      output: cost.output ?? null,
      cacheRead: cost.cacheRead ?? null,
      cacheWrite: cacheWrite.value,
      ...(cacheWrite.tiers ? { cacheWriteTiers: cacheWrite.tiers } : {}),
    },
  };
}

export function buildOverlay(snapshot) {
  const go = snapshot.providers?.["opencode-go"]?.models ?? {};
  const consoleModels = snapshot.providers?.opencode?.models ?? {};
  return {
    schemaVersion: 1,
    generatedFrom: SNAPSHOT,
    source: snapshot.source,
    accessedAt: snapshot.accessedAt,
    note: "Proposal only. Pi's live models.json is not written by this repository; applying it is a gateway-stack change with a dated backup.",
    providers: {
      "opencode-go": { models: Object.entries(go).map(([id, model]) => entry(id, model)) },
      cliproxyapi: { models: Object.entries(go).map(([id, model]) => entry(`go/${id}`, model)) },
      opencode: { models: Object.entries(consoleModels).map(([id, model]) => entry(id, model)) },
    },
  };
}

// Every emitted number must equal the snapshot value for the same provider and model.
export function checkOverlay(overlay, snapshot) {
  const problems = [];
  const routes = { "opencode-go": "opencode-go", cliproxyapi: "opencode-go", opencode: "opencode" };
  for (const [provider, block] of Object.entries(overlay.providers ?? {})) {
    const expected = snapshot.providers?.[routes[provider]]?.models ?? {};
    for (const model of block.models ?? []) {
      const sourceId = provider === "cliproxyapi" ? model.id.replace(/^go\//, "") : model.id;
      const row = expected[sourceId];
      if (!row) {
        problems.push(`${provider}/${model.id}: not in snapshot`);
        continue;
      }
      const want = {
        contextWindow: row.limit?.context ?? null,
        maxTokens: row.limit?.output ?? null,
        input: row.cost?.input ?? null,
        output: row.cost?.output ?? null,
        cacheRead: row.cost?.cacheRead ?? null,
        cacheWrite: cacheWriteOf(row.cost ?? {}).value,
      };
      const got = {
        contextWindow: model.contextWindow,
        maxTokens: model.maxTokens,
        input: model.cost?.input ?? null,
        output: model.cost?.output ?? null,
        cacheRead: model.cost?.cacheRead ?? null,
        cacheWrite: model.cost?.cacheWrite ?? null,
      };
      for (const key of Object.keys(want)) {
        if (want[key] !== got[key]) problems.push(`${provider}/${model.id}: ${key} ${got[key]} != snapshot ${want[key]}`);
      }
    }
    // Forward-only tracing would let an overlay that dropped snapshot models pass.
    const present = new Set((block.models ?? []).map((model) => model.id));
    for (const sourceId of Object.keys(expected)) {
      const overlayId = provider === "cliproxyapi" ? `go/${sourceId}` : sourceId;
      if (!present.has(overlayId)) problems.push(`${provider}/${overlayId}: in snapshot but missing from overlay`);
    }
  }
  // A provider block absent from the overlay must fail the same way an empty
  // one does: every snapshot model of that provider is missing from it.
  for (const [provider, snapId] of Object.entries(routes)) {
    if (overlay.providers?.[provider]) continue;
    for (const sourceId of Object.keys(snapshot.providers?.[snapId]?.models ?? {})) {
      const overlayId = provider === "cliproxyapi" ? `go/${sourceId}` : sourceId;
      problems.push(`${provider}/${overlayId}: in snapshot but missing from overlay`);
    }
  }
  return problems;
}

if (isEntrypoint(import.meta.url)) {
  const snapshot = read(SNAPSHOT);
  if (process.argv.includes("--check")) {
    const overlay = read(OVERLAY);
    const problems = checkOverlay(overlay, snapshot);
    for (const problem of problems) console.error(problem);
    console.log(problems.length === 0
      ? `overlay traces to the snapshot: ${Object.values(overlay.providers).reduce((n, p) => n + p.models.length, 0)} entries`
      : `${problems.length} untraceable entries`);
    process.exit(problems.length === 0 ? 0 : 1);
  }
  const overlay = buildOverlay(snapshot);
  writeFileSync(join(root, OVERLAY), `${JSON.stringify(overlay, null, 2)}\n`);
  const counts = Object.fromEntries(Object.entries(overlay.providers).map(([k, v]) => [k, v.models.length]));
  console.log(`wrote ${OVERLAY}: ${JSON.stringify(counts)}`);
}
