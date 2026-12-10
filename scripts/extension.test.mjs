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
  assert.deepEqual(commands, ["pi-model-fit", "model-fit", "model-fit-apply"]);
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

// MF-08 dashboard: pure navigation logic, then the component driven with a
// fake tui/theme/keybindings and stubbed deps (no real script spawns).
const flushDashboard = async () => { for (let i = 0; i < 40; i += 1) await new Promise((resolve) => setImmediate(resolve)); };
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
const dashTui = (rows = 24) => ({ terminal: { rows }, requestRender: () => {} });

async function dashboardInternals() {
  const mod = await import("../extensions/pi-model-fit.ts");
  assert.equal(typeof mod.__dashboardInternals?.createDashboardComponent, "function");
  return mod.__dashboardInternals;
}

function stubDeps(overrides = {}) {
  const calls = { scripts: [], cache: 0, refresh: 0, preview: 0 };
  const now = Date.now();
  const deps = {
    loadScriptText: async (sectionId) => { calls.scripts.push(sectionId); return sectionId === "health" ? "\u001b[31mdoctor: pass\u001b[0m\nfix: set FOO=bar" : `${sectionId} body`; },
    loadConfigPreview: async () => { calls.preview += 1; return "preview: pi settings compaction (context-policy)\nx/a compaction.modelOverrides.reserveTokens: 1 -> 2 (drift)\npreview: gentle-pi models.json role assignments\na (r): p/old -> p/new (status=mismatch)"; },
    readCache: async () => {
      calls.cache += 1;
      return {
        path: "/tmp/preflight.json",
        missing: false,
        corrupt: false,
        snapshot: {
          generatedAt: new Date(now - 60_000).toISOString(),
          expiresAt: new Date(now + 14 * 60_000).toISOString(),
          source: { command: "pi --list-models", timeoutMs: 30_000 },
          probe: { status: "ok", modelCount: 3 },
          models: [
            { provider: "p1", model: "alpha", id: "p1/alpha", context: "200K", maxOut: "16K", thinking: true, images: false },
            { provider: "p2", model: "deepseek-x", id: "p2/deepseek-x", context: "1M", maxOut: "16K", thinking: true, images: true },
            { provider: "p1", model: "beta", id: "p1/beta", context: "200K", maxOut: "16K", thinking: false, images: false },
          ],
        },
      };
    },
    refreshInventory: async () => { calls.refresh += 1; },
    readResearchIndex: async () => ["2026-12-10-a.md"],
    readResearchDetail: async () => "research body",
    readLatestReport: async () => undefined,
    now: () => now,
    ...overrides,
  };
  return { deps, calls };
}

test("dashboard pure helpers: sanitize, page size, router, generation, freshness, filter", async () => {
  const dash = await dashboardInternals();
  const dirty = "\u001b[31mred\u001b[0m \u001b]8;;http://example.invalid\u0007link\u001b]8;;\u0007 \u0001ctl\tkeep\nline";
  assert.equal(dash.sanitizeText(dirty), "red link ctl\tkeep\nline");
  assert.equal(dash.pageSizeFromHeight(undefined), 12);
  assert.equal(dash.pageSizeFromHeight(0), 12);
  assert.equal(dash.pageSizeFromHeight(5), 12);
  assert.equal(dash.pageSizeFromHeight(24), 20);
  assert.equal(dash.pageSizeFromHeight(10), 6);
  assert.equal(dash.pageSizeFromHeight(500), 48);
  const router = dash.createRouter();
  assert.equal(router.current(), "home");
  assert.equal(router.forward("models"), "models");
  assert.equal(router.forward("models"), "models");
  assert.deepEqual(router.stack, ["home", "models"]);
  assert.equal(router.back(), "home");
  assert.equal(router.back(), null);
  assert.equal(router.current(), "home");
  assert.deepEqual(dash.routerForward(["home"], "health"), ["home", "health"]);
  assert.equal(dash.routerBack(["home"]), null);
  const tracker = dash.createGenerationTracker();
  const first = tracker.begin();
  assert.equal(tracker.isCurrent(first), true);
  const second = tracker.begin();
  assert.equal(tracker.isCurrent(first), false);
  assert.equal(tracker.isCurrent(second), true);
  const now = Date.now();
  const fresh = dash.assessFreshnessInline({ generatedAt: new Date(now - 60_000).toISOString(), expiresAt: new Date(now + 60_000).toISOString(), now });
  assert.equal(fresh.state, "fresh");
  assert.equal(fresh.reusableForRouting, true);
  const stale = dash.assessFreshnessInline({ generatedAt: new Date(now - 3_600_000).toISOString(), expiresAt: new Date(now - 60_000).toISOString(), now });
  assert.equal(stale.state, "stale");
  assert.equal(stale.reusableForRouting, false);
  assert.equal(dash.assessFreshnessInline({ missing: true, now }).state, "missing");
  assert.deepEqual(dash.filterItems(["p1/alpha", "p2/deepseek-x"], "DEEP"), ["p2/deepseek-x"]);
  // A corrupt cache (snapshot null) is reported as corrupt, not missing.
  const corruptCache = { path: "/tmp/preflight.json", missing: false, corrupt: true, snapshot: null };
  assert.match(dash.buildModelsItems(corruptCache).join(" "), /corrupt\/unreadable/);
  assert.match(dash.buildOverviewLines(corruptCache, now).join(" "), /corrupt\/unreadable/);
  assert.match(dash.buildModelsItems({ path: "/tmp/x", missing: true, corrupt: false, snapshot: null }).join(" "), /no cached inventory/);
  assert.equal(dash.moveCursor(0, -1, 3), 0);
  assert.equal(dash.moveCursor(2, 5, 3), 2);
});

test("dashboard component: open spawns nothing, Models search filters, Health sanitizes, q quits", async () => {
  const dash = await dashboardInternals();
  const { deps, calls } = stubDeps();
  let doneCalled = false;
  const comp = dash.createDashboardComponent(deps, dashTui(24), dashTheme, dashKb, () => { doneCalled = true; });
  const homeLines = comp.render(80).join("\n");
  assert.match(homeLines, /Model Fit Console/);
  assert.match(homeLines, /Overview/);
  assert.match(homeLines, /Settings/);
  assert.deepEqual(calls.scripts, [], "no script spawn on open");
  assert.equal(calls.cache, 0, "no cache read needed for Home");
  assert.equal(calls.refresh, 0);
  comp.handleInput("j"); // Models
  comp.handleInput("\r");
  await flushDashboard();
  const modelsText = comp.render(80).join("\n");
  assert.match(modelsText, /p1\/alpha/);
  assert.deepEqual(calls.scripts, [], "Models comes from the cached snapshot, not a spawn");
  comp.handleInput("/");
  for (const ch of "deepseek") comp.handleInput(ch);
  const filtered = comp.render(80).join("\n");
  assert.match(filtered, /deepseek-x/);
  assert.doesNotMatch(filtered, /p1\/alpha/);
  comp.handleInput("\u001b"); // clear search, stay in Models
  assert.match(comp.render(80).join("\n"), /p1\/alpha/);
  comp.handleInput("\u001b"); // back Home (cursor still on Models)
  assert.match(comp.render(80).join("\n"), /Overview/);
  for (let i = 0; i < 5; i += 1) comp.handleInput("j"); // Models -> Health
  comp.handleInput("\r");
  await flushDashboard();
  const healthText = comp.render(80).join("\n");
  assert.match(healthText, /doctor: pass/);
  assert.match(healthText, /fix: set FOO=bar/);
  assert.doesNotMatch(healthText, /\u001b/);
  assert.deepEqual(calls.scripts, ["health"]);
  comp.handleInput("q");
  assert.equal(doneCalled, true);
});

test("dashboard generation counter discards a stale section load", async () => {
  const dash = await dashboardInternals();
  const resolvers = {};
  const { deps } = stubDeps({
    loadScriptText: (sectionId) => new Promise((resolve) => { resolvers[sectionId] = resolve; }),
  });
  const comp = dash.createDashboardComponent(deps, dashTui(24), dashTheme, dashKb, () => {});
  comp.render(80);
  comp.handleInput("j"); comp.handleInput("j"); comp.handleInput("\r"); // Routing (pending)
  comp.render(80);
  comp.handleInput("\u001b"); // back, invalidates the Routing load
  comp.handleInput("j"); comp.handleInput("\r"); // Quota
  comp.render(80);
  resolvers.quota("quota fresh body");
  await flushDashboard();
  assert.match(comp.render(80).join("\n"), /quota fresh body/);
  resolvers.routing("routing stale body");
  await flushDashboard();
  const text = comp.render(80).join("\n");
  assert.match(text, /quota fresh body/);
  assert.doesNotMatch(text, /routing stale body/);
});

test("dashboard narrow widths keep every line in width and the footer visible; height caps the page", async () => {
  const dash = await dashboardInternals();
  const { deps } = stubDeps();
  const comp = dash.createDashboardComponent(deps, dashTui(24), dashTheme, dashKb, () => {});
  for (const width of [40, 32, 20]) {
    const lines = comp.render(width);
    for (const line of lines) assert.ok(Array.from(line).length <= width, `line exceeds ${width}: ${line}`);
  }
  assert.match(comp.render(40).join("\n"), /q quit/);
  const short = dash.createDashboardComponent(deps, dashTui(12), dashTheme, dashKb, () => {});
  const shortLines = short.render(80);
  // rows=12 -> page 8 body lines + 4 frame lines; the 10-section list is windowed.
  assert.ok(shortLines.length <= 12, `expected <=12 lines, got ${shortLines.length}`);
  assert.match(shortLines.join("\n"), /q quit/);
});

test("dashboard Settings preview: spawns --preview scripts via fake deps, shows both diffs, backing out writes nothing", async () => {
  const dash = await dashboardInternals();
  assert.deepEqual(dash.CONFIG_PREVIEW_SCRIPTS.map((s) => [s.script, ...s.args]), [
    ["context-policy", "--preview"],
    ["agent-routing", "--preview"],
  ]);
  assert.equal(dash.CONFIG_PREVIEW_NOTE, "/model-fit-apply persists ha.json at apply time; preview it via routes plan");
  const { deps, calls } = stubDeps();
  const comp = dash.createDashboardComponent(deps, dashTui(24), dashTheme, dashKb, () => {});
  comp.render(80);
  for (let i = 0; i < 9; i += 1) comp.handleInput("j"); // Home -> Settings
  comp.handleInput("\r");
  await flushDashboard();
  assert.match(comp.render(80).join("\n"), /Preview pending changes/);
  assert.equal(calls.preview, 0, "preview not spawned until the item is activated");
  comp.handleInput("\r"); // Preview pending changes (first item)
  await flushDashboard();
  const text = comp.render(80).join("\n");
  assert.equal(calls.preview, 1);
  assert.match(text, /model-fit-apply persists ha\.json at apply time; preview it via routes plan/);
  assert.match(text, /pi settings compaction \(context-policy\)/);
  assert.match(text, /gentle-pi models\.json role assignments/);
  assert.equal(calls.refresh, 0);
  comp.handleInput("\u001b"); // back out: zero writes
  await flushDashboard();
  assert.match(comp.render(80).join("\n"), /Preview pending changes/);
  assert.equal(calls.refresh, 0);
});

test("register-driven dashboard: open -> Models search -> back -> Health -> quit, zero spawns until Health", async () => {
  const { mkdtempSync, rmSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const dash = await dashboardInternals();
  const dir = mkdtempSync(join(tmpdir(), "pi-model-fit-dash-"));
  const now = Date.now();
  const cache = join(dir, "preflight.json");
  writeFileSync(cache, JSON.stringify({
    generatedAt: new Date(now - 60_000).toISOString(),
    expiresAt: new Date(now + 14 * 60_000).toISOString(),
    source: { command: "pi --list-models", timeoutMs: 30_000 },
    probe: { status: "ok", modelCount: 2 },
    models: [
      { provider: "p1", model: "alpha", id: "p1/alpha", context: "200K", maxOut: "16K", thinking: true, images: false },
      { provider: "p2", model: "deepseek-x", id: "p2/deepseek-x", context: "1M", maxOut: "16K", thinking: true, images: true },
    ],
  }));
  const originalLoad = dash.dashboardDeps.loadScriptText;
  const originalRefresh = dash.dashboardDeps.refreshInventory;
  const scriptCalls = [];
  let refreshCalls = 0;
  dash.dashboardDeps.loadScriptText = async (sectionId) => { scriptCalls.push(sectionId); return "stub health body"; };
  dash.dashboardDeps.refreshInventory = async () => { refreshCalls += 1; };
  process.env.PI_MODEL_PREFLIGHT_CACHE = cache;
  try {
    const { default: register } = await import("../extensions/pi-model-fit.ts");
    const commands = {};
    register({ registerCommand: (name, cfg) => { commands[name] = cfg; }, on: () => () => {} });
    let comp;
    let resolveCustom;
    const customDone = new Promise((resolve) => { resolveCustom = resolve; });
    const ctx = {
      mode: "tui",
      ui: {
        notify: () => {},
        custom: async (factory) => { comp = factory(dashTui(24), dashTheme, dashKb, () => resolveCustom()); await customDone; },
      },
    };
    const run = commands["pi-model-fit"].handler("", ctx);
    await flushDashboard();
    assert.ok(comp, "dashboard component created");
    assert.match(comp.render(80).join("\n"), /Overview/);
    assert.deepEqual(scriptCalls, [], "zero script spawns on open");
    assert.equal(refreshCalls, 0);
    comp.handleInput("j"); comp.handleInput("\r"); // Models
    // The cache read is real file IO; under load a fixed 40-tick flush can
    // elapse before it completes (pre-existing flake, also on baseline).
    let modelsText = "";
    for (let attempt = 0; attempt < 200 && !/p1\/alpha/.test(modelsText); attempt += 1) {
      await flushDashboard();
      modelsText = comp.render(80).join("\n");
    }
    assert.match(modelsText, /p1\/alpha/);
    assert.deepEqual(scriptCalls, [], "Models served from cache file, still zero spawns");
    comp.handleInput("/");
    for (const ch of "deepseek") comp.handleInput(ch);
    const filtered = comp.render(80).join("\n");
    assert.match(filtered, /deepseek-x/);
    assert.doesNotMatch(filtered, /p1\/alpha/);
    comp.handleInput("\u001b"); comp.handleInput("\u001b"); // clear search, back Home
    for (let i = 0; i < 5; i += 1) comp.handleInput("j");
    comp.handleInput("\r"); // Health
    await flushDashboard();
    assert.match(comp.render(80).join("\n"), /stub health body/);
    assert.deepEqual(scriptCalls, ["health"]);
    assert.equal(refreshCalls, 0);
    comp.handleInput("q");
    await run;
  } finally {
    dash.dashboardDeps.loadScriptText = originalLoad;
    dash.dashboardDeps.refreshInventory = originalRefresh;
    delete process.env.PI_MODEL_PREFLIGHT_CACHE;
    rmSync(dir, { recursive: true, force: true });
  }
});
