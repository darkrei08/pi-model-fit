#!/usr/bin/env node
// List current models per provider from pi.dev and flag the ones not seen before.
// Usage: catalog.mjs [--json] [--update]   (--update records the current list as seen)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { openCodePromotion } from "./opencode-go-fit.mjs";

const PROVIDERS = ["openai-codex", "anthropic", "google", "opencode-go", "opencode-zen"];
const seenPath = join(process.env.XDG_CACHE_HOME ?? join(homedir(), ".cache"), "pi-model-fit", "seen.json");
const seen = (() => { try { return JSON.parse(readFileSync(seenPath, "utf8")); } catch { return null; } })();

const rows = [];
for (const provider of PROVIDERS) {
  const res = await fetch(`https://pi.dev/api/models/providers/${provider}`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) {
    // pi.dev does not publish every OpenCode route; Zen is not listed today.
    if (provider === "opencode-zen" && res.status === 404) { console.error("opencode-zen: not published by pi.dev, skipped"); continue; }
    throw new Error(`${provider}: HTTP ${res.status}`);
  }
  for (const m of Object.values(await res.json())) {
    if (m.type && m.type !== "chat") continue;
    const promotion = openCodePromotion({ provider, id: m.id, cost: m.cost, free: m.free });
    rows.push({
      provider, id: m.id, reasoning: m.reasoning, ctx: m.contextWindow, maxOut: m.maxTokens,
      in: m.cost.input, out: m.cost.output, cacheRead: m.cost.cacheRead,
      // levels Pi maps for this model; a null/absent level is not selectable
      levels: Object.entries(m.thinkingLevelMap ?? {}).filter(([, v]) => v !== null).map(([k]) => k),
      promotion,
      stableDefault: promotion === null,
      isNew: seen ? !seen.includes(`${provider}/${m.id}`) : false,
    });
  }
}

if (process.argv.includes("--update")) {
  mkdirSync(dirname(seenPath), { recursive: true });
  writeFileSync(seenPath, JSON.stringify(rows.map((r) => `${r.provider}/${r.id}`)));
}
if (process.argv.includes("--json")) console.log(JSON.stringify(rows, null, 1));
else for (const r of rows) console.log(`${r.promotion ? "PROMO " : r.isNew ? "NEW " : "    "}${r.provider}/${r.id}  $${r.in}/$${r.out} per 1M  ctx ${r.ctx}${r.reasoning ? "  reasoning" : ""}${r.promotion ? "  time-limited promotion, not a stable default" : ""}`);
if (!seen) console.error("No baseline yet: run with --update to record these as seen.");
