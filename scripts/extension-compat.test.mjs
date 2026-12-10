#!/usr/bin/env node
// MF-11 (#134) compatibility matrix, proven deterministically: extension
// command contexts (tui/rpc/print/legacy-undefined), dashboard degrade and
// apply refusal outside interactive TUI, resize recomputation, spaced-path
// argv spawns, and a pnpm install smoke that skips cleanly without pnpm.
import assert from "node:assert/strict";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dashTheme = { fg: (_color, text) => text };
const dashKb = {
  matches: (data, action) => ({
    "tui.select.up": data === "\u001b[A",
    "tui.select.down": data === "\u001b[B",
    "tui.select.confirm": data === "\r" || data === "\n",
    "tui.select.cancel": data === "\u001b",
    "tui.select.pageUp": data === "\u001b[5~",
    "tui.select.pageDown": data === "\u001b[6~",
  }[action] ?? false),
};

async function loadExtension() {
  const mod = await import("../extensions/pi-model-fit.ts");
  return mod;
}

function registerExtension(piOverrides = {}) {
  const commands = {};
  return loadExtension().then((mod) => {
    mod.default({
      registerCommand: (name, cfg) => { commands[name] = cfg; },
      on: () => () => {},
      setModel: async () => true,
      setThinkingLevel: () => {},
      ...piOverrides,
    });
    return commands;
  });
}

function fakeCtx({ mode, hasUI }) {
  const calls = { notify: [], custom: 0, rendered: [] };
  const ctx = {
    mode,
    hasUI,
    model: { id: "previous" },
    thinkingLevel: "low",
    modelRegistry: { find: () => ({ id: "a" }) },
    ui: {
      notify: (message, level) => { calls.notify.push({ message: String(message), level }); },
      custom: async (factory) => {
        calls.custom += 1;
        const comp = factory({ terminal: { rows: 24 }, requestRender: () => {} }, dashTheme, dashKb, () => {});
        calls.rendered = comp.render(80);
      },
    },
  };
  return { ctx, calls };
}

const NON_INTERACTIVE = [
  { label: "rpc hasUI=false", mode: "rpc", hasUI: false },
  { label: "rpc hasUI=true (real RPC shape)", mode: "rpc", hasUI: true },
  { label: "print hasUI=false", mode: "print", hasUI: false },
  { label: "json hasUI=false", mode: "json", hasUI: false },
  { label: "legacy undefined mode/hasUI", mode: undefined, hasUI: undefined },
];

function stubCacheRead(dash, now) {
  const original = dash.dashboardDeps.readCache;
  dash.dashboardDeps.readCache = async () => ({
    path: "/tmp/preflight.json",
    missing: false,
    corrupt: false,
    snapshot: {
      generatedAt: new Date(now - 60_000).toISOString(),
      expiresAt: new Date(now + 14 * 60_000).toISOString(),
      source: { command: "pi --list-models", timeoutMs: 30_000 },
      probe: { status: "ok", modelCount: 3 },
      models: [],
    },
  });
  return original;
}

test("command surface: alias model-fit registered, no prompt-template collision", async () => {
  const commands = await registerExtension();
  assert.deepEqual(Object.keys(commands), ["pi-model-fit", "model-fit", "model-fit-apply"]);
  assert.equal(commands["model-fit"].handler, commands["pi-model-fit"].handler, "alias dispatches to the same handler");

  const promptNames = readdirSync(join(root, "prompts"))
    .filter((name) => name.endsWith(".md"))
    .map((name) => name.slice(0, -3));
  assert.deepEqual(promptNames.sort(), ["model-fit-plan", "model-fit-refresh", "model-fit-roles"]);
  for (const name of Object.keys(commands)) {
    assert.ok(!promptNames.includes(name), `${name} shadows prompt template`);
  }
  assert.ok(!promptNames.includes("model-fit"), "model-fit alias name is free");
});

test("dashboard degrades to a notify Overview summary outside interactive TUI (no custom call)", async () => {
  const mod = await loadExtension();
  const dash = mod.__dashboardInternals;
  const now = Date.now();
  const original = stubCacheRead(dash, now);
  try {
    const commands = await registerExtension();
    for (const variant of NON_INTERACTIVE) {
      for (const name of ["pi-model-fit", "model-fit"]) {
        const { ctx, calls } = fakeCtx(variant);
        await commands[name].handler("", ctx);
        assert.equal(calls.custom, 0, `${variant.label}/${name}: custom() must not run`);
        assert.equal(calls.notify.length, 1, `${variant.label}/${name}: one notify`);
        assert.match(calls.notify[0].message, /non-interactive summary/);
        assert.match(calls.notify[0].message, /cache: \/tmp\/preflight\.json/);
        assert.match(calls.notify[0].message, /freshness: fresh/);
        assert.match(calls.notify[0].message, /probe: ok models=3/);
      }
    }
  } finally {
    dash.dashboardDeps.readCache = original;
  }
});

test("dashboard opens via custom() in interactive TUI (hasUI true and legacy undefined)", async () => {
  const commands = await registerExtension();
  for (const variant of [
    { label: "tui hasUI=true", mode: "tui", hasUI: true },
    { label: "tui hasUI=undefined (existing fake parity)", mode: "tui", hasUI: undefined },
  ]) {
    for (const name of ["pi-model-fit", "model-fit"]) {
      const { ctx, calls } = fakeCtx(variant);
      await commands[name].handler("", ctx);
      assert.equal(calls.custom, 1, `${variant.label}/${name}`);
      assert.match(calls.rendered.join("\n"), /Model Fit Console/);
    }
  }
});

test("apply refuses outside interactive TUI: zero probe, zero setModel, ha.json byte-identical", async () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-model-fit-compat-apply-"));
  const haPath = join(dir, "ha.json");
  const haBytes = JSON.stringify({ defaultGroup: "main", groups: { main: { entries: [{ id: "p/a:high" }] } } });
  writeFileSync(haPath, haBytes);
  const marker = join(dir, "probe-ran");
  const fakePi = join(dir, "fake-pi");
  // If the gate ever regressed, the probe would create this marker and mutate.
  writeFileSync(fakePi, `#!/bin/sh\ntouch "${marker}"\nprintf 'p a 200K 16K yes no\\n'\n`);
  chmodSync(fakePi, 0o755);
  const envKeys = ["PI_BIN", "PI_MODEL_PREFLIGHT_CACHE", "PI_MODEL_PREFLIGHT_HA_CONFIG", "PI_CODING_AGENT_DIR"];
  const saved = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  process.env.PI_BIN = fakePi;
  process.env.PI_MODEL_PREFLIGHT_CACHE = join(dir, "preflight.json");
  process.env.PI_MODEL_PREFLIGHT_HA_CONFIG = haPath;
  process.env.PI_CODING_AGENT_DIR = dir;
  const setModelCalls = [];
  try {
    const commands = await registerExtension({
      setModel: async (model) => { setModelCalls.push(model.id); return true; },
      setThinkingLevel: () => { setModelCalls.push("effort"); },
    });
    for (const variant of NON_INTERACTIVE) {
      const { ctx, calls } = fakeCtx(variant);
      await commands["model-fit-apply"].handler("", ctx);
      assert.equal(calls.custom, 0, variant.label);
      assert.equal(calls.notify.length, 1, variant.label);
      assert.match(calls.notify[0].message, /refused in non-interactive mode/);
      assert.match(calls.notify[0].message, /model-fit routes apply --apply/);
    }
    assert.equal(existsSync(marker), false, "probe must not run");
    assert.deepEqual(setModelCalls, [], "setModel/setThinkingLevel must not run");
    assert.equal(readFileSync(haPath, "utf8"), haBytes, "ha.json untouched");
  } finally {
    for (const key of envKeys) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

test("apply proceeds in interactive TUI (fake PI_BIN probe, temp ha/cache)", { skip: process.platform === "win32" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-model-fit-compat-tui-apply-"));
  const haPath = join(dir, "ha.json");
  writeFileSync(haPath, JSON.stringify({ defaultGroup: "main", groups: { main: { entries: [{ id: "p/a:high" }] } } }));
  const fakePi = join(dir, "fake-pi");
  writeFileSync(fakePi, "#!/bin/sh\nprintf 'p a 200K 16K yes no\\n'\n");
  chmodSync(fakePi, 0o755);
  const envKeys = ["PI_BIN", "PI_MODEL_PREFLIGHT_CACHE", "PI_MODEL_PREFLIGHT_HA_CONFIG", "PI_CODING_AGENT_DIR"];
  const saved = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  process.env.PI_BIN = fakePi;
  process.env.PI_MODEL_PREFLIGHT_CACHE = join(dir, "preflight.json");
  process.env.PI_MODEL_PREFLIGHT_HA_CONFIG = haPath;
  process.env.PI_CODING_AGENT_DIR = dir;
  const calls = [];
  try {
    const commands = await registerExtension({
      setModel: async (model) => { calls.push(model.id); return true; },
      setThinkingLevel: (level) => { calls.push(`effort:${level}`); },
      getThinkingLevel: () => "medium",
    });
    const { ctx, calls: ctxCalls } = fakeCtx({ mode: "tui", hasUI: true });
    await commands["model-fit-apply"].handler("", ctx);
    assert.deepEqual(calls, ["a", "effort:high"]);
    assert.ok(ctxCalls.notify.some((n) => /model-fit applied: p\/a:high/.test(n.message)), JSON.stringify(ctxCalls.notify));
    const config = JSON.parse(readFileSync(haPath, "utf8"));
    assert.deepEqual(config.groups.main.entries, [{ id: "p/a:high" }]);
  } finally {
    for (const key of envKeys) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

test("resize: page size follows tui.terminal.rows per render, lines stay in width", async () => {
  const mod = await loadExtension();
  const dash = mod.__dashboardInternals;
  const deps = {
    loadScriptText: async () => "body",
    loadConfigPreview: async () => "preview",
    readCache: async () => ({ path: "/tmp/x", missing: true, corrupt: false, snapshot: null }),
    refreshInventory: async () => {},
    readResearchIndex: async () => [],
    readResearchDetail: async () => "",
    readLatestReport: async () => undefined,
    now: () => Date.now(),
  };
  const tui = { terminal: { rows: 24 }, requestRender: () => {} };
  const comp = dash.createDashboardComponent(deps, tui, dashTheme, dashKb, () => {});
  comp.render(80);
  // Shrink height and width: a cached construction-time height would keep
  // showing all 10 sections; per-render rows windows to pageSizeFromHeight(12)=8.
  tui.terminal.rows = 12;
  const narrow = comp.render(32);
  for (const line of narrow) assert.ok(Array.from(line).length <= 32, `line exceeds 32: ${line}`);
  assert.ok(narrow.length <= 12, `rows=12 must cap the frame at 12 lines, got ${narrow.length}`);
  assert.match(narrow.join("\n"), /rows 1-8 of 10/);
  // NOTE: at width 40 with the rows prefix the footer clips before "q quit";
  // the footer itself is asserted below at rows=40 where it fits.
  // Grow again: the wider/taller render recomputes instead of staying stale.
  tui.terminal.rows = 40;
  const wide = comp.render(80);
  for (const line of wide) assert.ok(Array.from(line).length <= 80, `line exceeds 80: ${line}`);
  assert.match(wide.join("\n"), /Settings/);
  assert.doesNotMatch(wide.join("\n"), /rows 1-8 of 10/);
  // Narrow 40-column width with tall terminal also stays clipped and footered.
  const at40 = comp.render(40);
  for (const line of at40) assert.ok(Array.from(line).length <= 40, `line exceeds 40: ${line}`);
  assert.match(at40.join("\n"), /q quit/);
});

test("spaces: registry delegate spawns argv arrays with the spaced script path intact", async () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-model-fit-spaced-"));
  const spacedRoot = join(dir, "root with spaces");
  const spacedScripts = join(spacedRoot, "scripts");
  try {
    cpSync(join(root, "scripts"), spacedScripts, { recursive: true });
    // Several scripts read references/*.json at import time.
    cpSync(join(root, "references"), join(spacedRoot, "references"), { recursive: true });
    const registry = await import(pathToFileURL(join(spacedScripts, "lib", "command-registry.mjs")).href);
    const doctor = registry.COMMANDS.find((c) => c.name === "doctor");
    const seen = [];
    const code = await registry.runCommand({
      command: doctor,
      args: ["--no-network", "--json"],
      deps: {
        writeOut: () => {},
        writeErr: () => {},
        execImpl: (file, args, opts) => { seen.push({ file, args, opts }); return { status: 0 }; },
      },
    });
    assert.equal(code, 0);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].file, process.execPath);
    assert.ok(Array.isArray(seen[0].args), "argv array, never a shell string");
    assert.equal(seen[0].args[0], join(spacedScripts, "doctor.mjs"));
    assert.ok(seen[0].args[0].includes("root with spaces"), "spaced path intact as one argv element");
    assert.deepEqual(seen[0].args.slice(1), ["--no-network", "--json"]);
    assert.equal(seen[0].opts?.shell, undefined, "no shell");

    const { cacheDir, reportsDir } = await import(pathToFileURL(join(spacedScripts, "lib", "state-paths.mjs")).href);
    const env = { XDG_CACHE_HOME: join(dir, "xdg with spaces") };
    assert.equal(cacheDir({ env, homeDir: dir }), join(dir, "xdg with spaces", "pi-model-fit"));
    assert.equal(reportsDir({ env, packageRoot: spacedRoot, homeDir: dir }), join(dir, "xdg with spaces", "pi-model-fit", "reports"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("pnpm install smoke: packed tarball installs and bin --help exits 0 (skips without pnpm)", (t) => {
  const probe = spawnSync("pnpm", ["--version"], { encoding: "utf8", timeout: 30_000 });
  if (probe.error || probe.status !== 0) {
    t.skip("pnpm not available");
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), "pi-model-fit-pnpm-"));
  try {
    const pack = spawnSync("npm", ["pack", "--pack-destination", dir], { cwd: root, encoding: "utf8", timeout: 120_000 });
    assert.equal(pack.status, 0, pack.stderr);
    const tarball = join(dir, readdirSync(dir).find((name) => name.endsWith(".tgz")));
    const project = join(dir, "project");
    mkdirSync(project, { recursive: true });
    writeFileSync(join(project, "package.json"), JSON.stringify({ name: "pnpm-smoke", version: "0.0.0", private: true }));
    const add = spawnSync("pnpm", ["add", "--ignore-scripts", "--no-frozen-lockfile", tarball], {
      cwd: project,
      encoding: "utf8",
      timeout: 180_000,
    });
    assert.equal(add.status, 0, `${add.stdout}\n${add.stderr}`);
    const binPath = join(project, "node_modules", ".bin", "model-fit");
    assert.ok(existsSync(binPath), "pnpm linked the model-fit bin");
    const help = spawnSync(binPath, ["--help"], { encoding: "utf8", timeout: 60_000 });
    assert.equal(help.status, 0, help.stderr);
    assert.match(help.stdout, /model-fit/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
