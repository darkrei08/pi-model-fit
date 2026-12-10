// Deterministic fixture generator for the MF-14 native benchmark.
// Seeded LCG (same pattern as scripts/telemetry-fixture.test.mjs). Identical
// input files for every arm; regenerate with: node generate-fixtures.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
let seed = 0x2545f491;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; };
// High bits only: low-bit modulo of this LCG is badly correlated (would skew fixtures).
const ri = (n) => Math.floor((rnd() / 2147483648) * n);

const providers = ["anthropic", "openai", "google", "cliproxyapi", "xai"];
const modelsByProvider = {
  anthropic: ["claude-sonnet-5", "claude-opus-4-5", "claude-haiku-5-5"],
  openai: ["gpt-5-codex", "gpt-5.2", "o4-mini"],
  google: ["gemini-3-pro", "gemini-flash-2.5"],
  cliproxyapi: ["beam-contributor", "deepseek-v4-pro", "glm-5.1"],
  xai: ["grok-4.1-fast", "grok-code-1"],
};
const base = Date.parse("2026-12-10T00:00:00.000Z");

// session.jsonl: 10,000 lines. ~1 in 20 is a non-message entry (no usage).
const sessionLines = [];
for (let i = 0; i < 10000; i += 1) {
  const at = new Date(base + i * 1000).toISOString();
  if (i % 20 === 19) {
    sessionLines.push(JSON.stringify({ type: "session", timestamp: at, id: `sess-${i}` }));
    continue;
  }
  const provider = providers[ri(providers.length)];
  const models = modelsByProvider[provider];
  const model = models[ri(models.length)];
  sessionLines.push(JSON.stringify({
    type: "message",
    timestamp: at,
    message: {
      role: "assistant",
      provider,
      model,
      usage: {
        input: ri(20000),
        output: ri(4000),
        cacheRead: ri(5000),
        cacheWrite: ri(500),
        cost: { total: 0.001 },
      },
    },
  }));
}
writeFileSync(join(dir, "session.jsonl"), `${sessionLines.join("\n")}\n`);

// models.txt: --list-models style table, 128 rows, aligned columns.
const contexts = ["1M", "1.0M", "512K", "256K", "200K", "131K", "128K", "104K", "32K"];
const maxOuts = ["16.4K", "64K", "8K", "32K"];
const rows = [];
for (let i = 0; i < 128; i += 1) {
  const provider = providers[i % providers.length];
  const models = modelsByProvider[provider];
  const model = `${models[i % models.length]}-${Math.floor(i / providers.length)}`;
  rows.push([
    provider,
    model,
    contexts[ri(contexts.length)],
    maxOuts[ri(maxOuts.length)],
    ri(5) === 0 ? "no" : "yes",
    ri(4) === 0 ? "no" : "yes",
  ]);
}
const widths = [12, 30, 8, 8, 9, 6];
const fmt = (cells) => cells.map((c, j) => String(c).padEnd(widths[j])).join("  ").trimEnd();
const table = [fmt(["provider", "model", "context", "max-out", "thinking", "images"]), ...rows.map(fmt)];
writeFileSync(join(dir, "models.txt"), `${table.join("\n")}\n`);

// models-rows.jsonl: 10,000 synthetic model rows for the filter workload.
const rowContexts = [32000, 128000, 131072, 200000, 256000, 262144, 524288, 1048576];
const modelLines = [];
for (let i = 0; i < 10000; i += 1) {
  const provider = providers[ri(providers.length)];
  const models = modelsByProvider[provider];
  modelLines.push(JSON.stringify({
    provider,
    model: models[ri(models.length)],
    context: rowContexts[ri(rowContexts.length)],
  }));
}
writeFileSync(join(dir, "models-rows.jsonl"), `${modelLines.join("\n")}\n`);

console.log("fixtures written to", dir);
