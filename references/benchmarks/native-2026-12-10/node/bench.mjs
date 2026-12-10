// MF-14 Node arm: minimal stdlib-only implementation of W1-W6.
// Contract: `node bench.mjs <Wn>` prints one JSON line (plus trailing rssKiB field).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const fixtures = join(dirname(fileURLToPath(import.meta.url)), "..", "fixtures");
const read = (name) => readFileSync(join(fixtures, name), "utf8");
const lines = (name) => read(name).split("\n").filter((l) => l.trim() !== "");

function sessionEntries() {
  const out = [];
  for (const line of lines("session.jsonl")) {
    const e = JSON.parse(line);
    if (e.type === "message" && e.message?.usage) out.push(e.message);
  }
  return out;
}

function modelsTable() {
  return lines("models.txt").slice(1).map((l) => {
    const [provider, model, context, maxOut, thinking, images] = l.trim().split(/\s+/);
    return { provider, model, context, maxOut, thinking, images };
  });
}

const pad = (v, w) => String(v).padEnd(w);
function render(records) {
  const widths = [16, 30, 10, 10, 9, 8];
  const row = (cells) => `| ${cells.map((c, j) => pad(c, widths[j])).join(" | ")} |`.slice(0, 80);
  const out = [
    row(["provider", "model", "context", "max-out", "thinking", "images"]),
    row(widths.map((w) => "-".repeat(w))),
    ...records.map((r) => row([r.provider, r.model, r.context, r.maxOut, r.thinking, r.images])),
  ];
  return out;
}

function fnv1a(text) {
  let h = 14695981039346656037n;
  for (const b of Buffer.from(text, "utf8")) {
    h ^= BigInt(b);
    h = (h * 1099511628211n) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, "0");
}

const workload = process.argv[2];
let result;
if (workload === "W1") {
  result = { workload: "W1", name: "pi-model-fit-bench", version: "0.5.0", usage: "bench <W1|W2|W3|W4|W5|W6>" };
} else if (workload === "W2") {
  const entries = sessionEntries();
  result = {
    workload: "W2",
    entries: entries.length,
    totalInput: entries.reduce((s, m) => s + m.usage.input, 0),
    totalOutput: entries.reduce((s, m) => s + m.usage.output, 0),
  };
} else if (workload === "W3") {
  const groups = new Map();
  for (const m of sessionEntries()) {
    const key = `${m.provider}/${m.model}`;
    const g = groups.get(key) ?? { group: key, count: 0, input: 0, output: 0 };
    g.count += 1; g.input += m.usage.input; g.output += m.usage.output;
    groups.set(key, g);
  }
  result = { workload: "W3", groups: [...groups.values()].sort((a, b) => (a.group < b.group ? -1 : 1)) };
} else if (workload === "W4") {
  const records = modelsTable();
  const route = (r) => `${r.provider}/${r.model}`;
  result = { workload: "W4", count: records.length, first: route(records[0]), last: route(records.at(-1)) };
} else if (workload === "W5") {
  let count = 0; let first = null;
  for (const line of lines("models-rows.jsonl")) {
    const r = JSON.parse(line);
    if (r.provider === "anthropic" && r.context >= 256000) {
      count += 1;
      if (first === null) first = `${r.provider}/${r.model}`;
    }
  }
  result = { workload: "W5", count, first };
} else if (workload === "W6") {
  const rendered = render(modelsTable());
  result = { workload: "W6", lines: rendered.length, checksum: fnv1a(rendered.join("\n")) };
} else {
  process.stderr.write(`unknown workload ${workload}\n`);
  process.exit(2);
}

const json = JSON.stringify(result);
const rssKiB = Math.round(process.memoryUsage().rss / 1024);
process.stdout.write(`${json.slice(0, -1)},"rssKiB":${rssKiB}}\n`);
