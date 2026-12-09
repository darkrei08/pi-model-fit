import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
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
  assert.deepEqual(commands, ["pi-model-fit", "model-fit-apply"]);
  assert.deepEqual(events, ["session_start"]);
});

test("session_start applies a fresh cached snapshot without probing", async () => {
  const { mkdtempSync, readFileSync, rmSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const dir = mkdtempSync(join(tmpdir(), "pi-model-fit-ext-"));
  const cache = join(dir, "preflight.json");
  const ha = join(dir, "ha.json");
  const now = Date.now();
  const { buildSnapshot } = await import("../scripts/preflight.mjs");
  const snapshot = buildSnapshot({
    catalog: { status: "ok", rows: [{ provider: "p", model: "a", id: "p/a", context: "200K", maxOut: "16K", thinking: true, images: false }], warnings: [] },
    piDir: dir,
    haConfig: { defaultGroup: "main", groups: { main: { entries: [{ id: "p/a:high" }] } } },
    generatedAt: new Date(now).toISOString(),
    ttlMs: 3600_000,
  });
  writeFileSync(cache, JSON.stringify(snapshot));
  writeFileSync(ha, JSON.stringify({ defaultGroup: "main", groups: { main: { entries: [{ id: "old" }] }, other: { entries: [{ id: "keep" }] } } }));
  process.env.PI_MODEL_PREFLIGHT_CACHE = cache;
  process.env.PI_MODEL_PREFLIGHT_HA_CONFIG = ha;
  try {
    const { default: register } = await import("../extensions/pi-model-fit.ts");
    const handlers = {};
    const calls = [];
    register({
      registerCommand: () => {},
      on: (name, fn) => { handlers[name] = fn; return () => {}; },
      setModel: async (model) => { calls.push(model.id); return true; },
      setThinkingLevel: (level) => calls.push(`effort:${level}`),
    });
    await handlers.session_start({ reason: "startup" }, { modelRegistry: { find: () => ({ id: "a" }) }, ui: { notify: () => {} } });
    assert.deepEqual(calls, ["a", "effort:high"]);
    // A resumed session keeps the user's selection: the hook must not reapply the default.
    calls.length = 0;
    await handlers.session_start({ reason: "resume" }, { modelRegistry: { find: () => ({ id: "a" }) }, ui: { notify: () => {} } });
    assert.deepEqual(calls, []);
    const config = JSON.parse(readFileSync(ha, "utf8"));
    assert.deepEqual(config.groups.main.entries, [{ id: snapshot.runtime.selection.route }]);
    assert.deepEqual(config.groups.other.entries, [{ id: "keep" }]);
  } finally {
    delete process.env.PI_MODEL_PREFLIGHT_CACHE;
    delete process.env.PI_MODEL_PREFLIGHT_HA_CONFIG;
    rmSync(dir, { recursive: true, force: true });
  }
});
