import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Pi loads the extension through a symlink in ~/.pi/agent/extensions, so the extension cannot
// import scripts/lib and has its own copy of frame/layoutText. This proves the copies agree.
const probe = `
const ext = await import("./extensions/pi-model-fit.ts");
const lib = await import("./scripts/lib/table.mjs");
const cases = [];
for (const width of [80, 60, 40, 24, 20, 16, 12]) {
  const body = ["| a | b |", "prose that has to wrap inside the panel", "😀 emoji tail", "x".repeat(90)];
  cases.push([width, "frame", ext.frame("titolo 😀", ext.layoutText(body.join("\\n"), Math.max(width - 4, 8)), "page 1/1 · Enter back", width),
    lib.frame("titolo 😀", lib.layoutText(body.join("\\n"), Math.max(width - 4, 8)), "page 1/1 · Enter back", width)]);
  cases.push([width, "layoutText", ext.layoutText(body.join("\\n"), width), lib.layoutText(body.join("\\n"), width)]);
}
for (const [width, name, mine, reference] of cases) {
  if (JSON.stringify(mine) !== JSON.stringify(reference)) {
    console.error(name + " differs at width " + width + "\\n extension: " + JSON.stringify(mine) + "\\n lib:      " + JSON.stringify(reference));
    process.exit(1);
  }
}
console.log("identical");
`;

test("the extension's frame and layoutText agree with scripts/lib/table.mjs", () => {
  const output = execFileSync("node", ["--experimental-strip-types", "--input-type=module", "-e", probe], {
    cwd: root,
    encoding: "utf8",
    timeout: 60_000,
  });
  assert.match(output, /identical/);
});

test("the extension loads without importing anything from outside its own directory", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(resolve(root, "extensions/pi-model-fit.ts"), "utf8");
  // A symlink-loaded extension cannot resolve a relative path that escapes its own directory.
  assert.doesNotMatch(source, /from\s+"\.\.\//, "relative import outside the extension directory");
});

test("the extension registers the pi-model-fit command", async () => {
  const { default: register } = await import("../extensions/pi-model-fit.ts");
  const commands = [];
  const events = [];
  register({ registerCommand: (name) => { commands.push(name); }, on: (name) => { events.push(name); return () => {}; } });
  assert.deepEqual(commands, ["pi-model-fit", "model-fit-refresh"]);
  assert.deepEqual(events, ["session_start"]);
});
