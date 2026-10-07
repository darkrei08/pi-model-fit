#!/usr/bin/env node
// Compare the models a local Pi models.json declares against pi.dev (price, context, thinking levels).
// Usage: drift.mjs <path/to/models.json>   Exit 1 when any declared model drifts or is unknown.
import { readFileSync } from "node:fs";

const file = process.argv[2];
if (!file) { console.error("usage: drift.mjs <models.json>"); process.exit(2); }
const providers = JSON.parse(readFileSync(file, "utf8")).providers ?? {};
let drift = 0;
for (const [provider, { models = [] }] of Object.entries(providers)) {
  if (!models.length) continue;
  const res = await fetch(`https://pi.dev/api/models/providers/${provider}`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) { console.log(`${provider}: pi.dev HTTP ${res.status}, skipped`); continue; }
  const official = await res.json();
  for (const m of models) {
    const o = official[m.id];
    if (!o) { console.log(`DRIFT ${provider}/${m.id}: not on pi.dev`); drift++; continue; }
    const diffs = [];
    for (const k of ["input", "output", "cacheRead", "cacheWrite"]) if (m.cost && m.cost[k] !== o.cost[k]) diffs.push(`cost.${k} ${m.cost[k]} -> ${o.cost[k]}`);
    if (!m.cost) diffs.push(`cost missing (official ${o.cost.input}/${o.cost.output})`);
    if (m.contextWindow !== o.contextWindow) diffs.push(`contextWindow ${m.contextWindow} -> ${o.contextWindow}`);
    const lv = (map) => Object.entries(map ?? {}).filter(([, v]) => v !== null).map(([k]) => k).sort().join(",");
    if (m.thinkingLevelMap && lv(m.thinkingLevelMap) !== lv(o.thinkingLevelMap)) diffs.push(`levels [${lv(m.thinkingLevelMap)}] -> [${lv(o.thinkingLevelMap)}]`);
    if (diffs.length) { console.log(`DRIFT ${provider}/${m.id}: ${diffs.join("; ")}`); drift++; }
  }
}
console.log(drift ? `${drift} model(s) drift from pi.dev` : "no drift from pi.dev");
process.exit(drift ? 1 : 0);
