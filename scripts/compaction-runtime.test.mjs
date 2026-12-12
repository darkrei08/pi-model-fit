#!/usr/bin/env node
// CP-R02 (#212): synthetic runtime harness over the ACTUAL installed Pi
// runtime code — core compaction module + SettingsManager (dist imports),
// pi-vcc session_before_compact handler and CLIProxyAPI proactive-compaction
// controller (loaded from their installed TS sources via the pi install's
// jiti). No reimplementation of trigger/rewrite logic under test; only
// transport primitives are stubbed (pi-ai event stream for the controller's
// synthetic-error stream) and the SettingsManager instance injected into the
// controller is the real Pi one. Skips cleanly where no Pi install exists
// (CI): local PASS evidence is recorded on #212, CI proves hermeticity only.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import test from "node:test";

const HOME = homedir();

function resolvePiNm() {
  if (process.env.PI_RUNTIME_NM) return process.env.PI_RUNTIME_NM;
  const releases = join(HOME, ".pi/agent/install/releases");
  if (!existsSync(releases)) return null;
  const candidates = readdirSync(releases)
    .map((v) => join(releases, v, "node_modules"))
    .filter((nm) => existsSync(join(nm, "@earendil-works/pi-coding-agent/dist/core/compaction/compaction.js")))
    .sort();
  return candidates.at(-1) ?? null;
}

const PI_NM = resolvePiNm();
const NPM_ROOT = join(HOME, ".pi/agent/npm/node_modules");
const haveRuntime = PI_NM !== null && existsSync(join(NPM_ROOT, "@sting8k/pi-vcc/index.ts")) && existsSync(join(NPM_ROOT, "@router-for-me/pi-cliproxyapi-provider/extensions/auto-compact.ts"));

async function loadRuntime(t) {
  if (!haveRuntime) { t.skip("installed Pi runtime not found (set PI_RUNTIME_NM or run on the operator host)"); return null; }
  const comp = await import(`file://${PI_NM}/@earendil-works/pi-coding-agent/dist/core/compaction/compaction.js`);
  const { SettingsManager } = await import(`file://${PI_NM}/@earendil-works/pi-coding-agent/dist/core/settings-manager.js`);
  return { comp, SettingsManager };
}

function tempSettings(overrides = { "mockprov/bigwin": { reserveTokens: 128000 } }) {
  const agentDir = mkdtempSync(join(tmpdir(), "cpr02-agent-"));
  const cwd = mkdtempSync(join(tmpdir(), "cpr02-cwd-"));
  writeFileSync(join(agentDir, "settings.json"), JSON.stringify({ compaction: { enabled: true, reserveTokens: 16384, keepRecentTokens: 20000, modelOverrides: overrides } }));
  return { agentDir, cwd };
}

async function makeManager(SettingsManager, agentDir, cwd) {
  let mgr = SettingsManager.create(cwd, agentDir, { projectTrusted: false });
  if (mgr && typeof mgr.then === "function") mgr = await mgr;
  return mgr;
}

function branchEntries({ lastUsageInput = 500000, repeat = 4000 } = {}) {
  const entries = [];
  let parent = null;
  const push = (role, text, extra = {}) => {
    const e = { type: "message", id: `e${entries.length + 1}`, parentId: parent, timestamp: new Date().toISOString(), message: { role, content: role === "user" ? text : [{ type: "text", text }], timestamp: Date.now(), ...extra } };
    parent = e.id; entries.push(e);
  };
  for (let i = 0; i < 6; i++) {
    push("user", `question ${i} ` + "word ".repeat(repeat));
    push("assistant", `answer ${i} ` + "word ".repeat(repeat), {
      api: "openai-completions", provider: "mockprov", model: "bigwin",
      usage: { input: lastUsageInput, output: 100, cacheRead: 0, cacheWrite: 0, totalTokens: lastUsageInput + 100, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
      stopReason: "stop",
    });
  }
  return entries;
}

test("CP-R02 A: shouldCompact boundaries on actual Pi core compaction.js", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  const { comp } = rt;
  const s = { enabled: true, reserveTokens: 900 };
  assert.equal(comp.shouldCompact(99, 1000, s), false, "below threshold");
  assert.equal(comp.shouldCompact(100, 1000, s), false, "exactly at threshold: strict > semantics");
  assert.equal(comp.shouldCompact(101, 1000, s), true, "above threshold");
  assert.equal(comp.shouldCompact(10 ** 9, 1000, { enabled: false, reserveTokens: 900 }), false, "disabled never triggers");
  assert.equal(comp.shouldCompact(1, 1000, { enabled: true, reserveTokens: 1000 }), true, "reserve == window: trigger collapses to zero (every-turn semantics)");
  assert.equal(comp.shouldCompact(0, 1000, { enabled: true, reserveTokens: 1000 }), false);
});

test("CP-R02 A/B: real SettingsManager reserve precedence override > global > default; invalid override throws", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  const { agentDir, cwd } = tempSettings();
  const mgr = await makeManager(rt.SettingsManager, agentDir, cwd);
  assert.deepEqual(mgr.getCompactionSettings({ provider: "mockprov", id: "bigwin" }), { enabled: true, reserveTokens: 128000, keepRecentTokens: 20000 });
  assert.equal(mgr.getCompactionSettings({ provider: "mockprov", id: "other" }).reserveTokens, 16384, "unlisted model uses global");
  assert.equal(mgr.getCompactionSettings().reserveTokens, 16384, "no model identity resolves global only (core always passes the model; the cliproxy controller does not)");

  const bad = tempSettings({ "mockprov/bigwin": { reserveTokens: -5 } });
  const badMgr = await makeManager(rt.SettingsManager, bad.agentDir, bad.cwd);
  assert.throws(() => badMgr.getCompactionSettings({ provider: "mockprov", id: "bigwin" }), /reserveTokens/, "invalid reserve surfaces as an error, not a silent clamp");
});

test("CP-R02 A: prepareCompaction tokensBefore follows last usage; missing usage falls back to projection estimate", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  const settings = { enabled: true, reserveTokens: 128000, keepRecentTokens: 20000 };
  const withUsage = rt.comp.prepareCompaction(branchEntries({ lastUsageInput: 500000 }), settings);
  assert.ok(withUsage, "preparation produced for usage-bearing branch");
  assert.equal(withUsage.tokensBefore, 500100);

  const noUsage = branchEntries({}).map((e) => ({ ...e, message: { ...e.message, usage: undefined } }));
  const estimated = rt.comp.prepareCompaction(noUsage, settings);
  assert.ok(estimated && estimated.tokensBefore > 0, `projection estimate used when usage missing (tokensBefore=${estimated?.tokensBefore})`);
});

function loadJiti() {
  const require = createRequire(import.meta.url);
  const { createJiti } = require(join(PI_NM, "jiti/lib/jiti.cjs"));
  return createJiti(import.meta.url);
}

function stubPackages() {
  const root = mkdtempSync(join(tmpdir(), "cpr02-stubs-"));
  const mk = (name, body) => {
    const dir = join(root, "@earendil-works", name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: `@earendil-works/${name}`, main: "./index.js" }));
    writeFileSync(join(dir, "index.js"), body);
    return dir;
  };
  const piAi = mk("pi-ai", `function createAssistantMessageEventStream(){const ev=[];let done=false;let res;const p=new Promise(r=>{res=r;});return{push(e){ev.push(e);},end(){if(!done){done=true;res();}},async result(){await p;return ev.at(-1);},[Symbol.asyncIterator](){let i=0;return{async next(){while(i>=ev.length&&!done)await p;return i<ev.length?{value:ev[i++],done:false}:{value:undefined,done:true};}};}};}\nmodule.exports={createAssistantMessageEventStream};`);
  const codingDir = join(root, "@earendil-works/pi-ai");
  const utils = join(PI_NM, "@earendil-works/pi-ai/dist/utils");
  if (existsSync(utils)) symlinkSync(utils, join(codingDir, "utils"), "dir");
  const piCoding = mk("pi-coding-agent", `class SettingsManager{static create(){throw new Error("stub: harness injects the real manager");}}\nmodule.exports={SettingsManager};`);
  return { piAi, piCoding };
}

test("CP-R02 C: pi-vcc handler rewrites deterministically via core preparation, no LLM seam touched", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  const vccConfig = join(mkdtempSync(join(tmpdir(), "cpr02-vcc-")), "pi-vcc-config.json");
  const writeVccConfig = (cfg) => writeFileSync(vccConfig, JSON.stringify({ overrideDefaultCompaction: true, smartKeepTail: true, summarizeBranches: true, debug: false, skipForProviders: [], skipCustomTypes: [], trackCommands: [], ...cfg }));
  writeVccConfig({});
  process.env.PI_VCC_CONFIG_PATH = vccConfig;
  const jiti = loadJiti();
  const handlers = {};
  const fakePi = { on: (ev, fn) => { (handlers[ev] ??= []).push(fn); }, registerCommand: () => {}, registerTool: () => {}, registerShortcut: () => {} };
  const vcc = jiti(join(NPM_ROOT, "@sting8k/pi-vcc/index.ts"));
  (vcc.default ?? vcc)(fakePi);
  const handler = handlers.session_before_compact[0];
  assert.ok(handler, "pi-vcc registered session_before_compact");

  const entries = branchEntries({});
  const prep = rt.comp.prepareCompaction(entries, { enabled: true, reserveTokens: 128000, keepRecentTokens: 20000 });
  // ctx.model deliberately lacks any stream/complete function: a rewrite that
  // needed an LLM call would throw here instead of returning a summary.
  const ctx = { model: { provider: "cliproxyapi", id: "gpt-x", contextWindow: 272000 }, cwd: "/tmp", sessionManager: { getSessionId: () => "sess-1" } };
  const event = { preparation: prep, branchEntries: entries, customInstructions: undefined, reason: "threshold", willRetry: false, signal: new AbortController().signal };
  const first = await handler(event, ctx);
  assert.ok(first?.compaction?.summary?.length > 0, "deterministic local summary produced");
  assert.ok(entries.some((e) => e.id === first.compaction.firstKeptEntryId), "firstKeptEntryId points into the branch");
  assert.equal(first.compaction.tokensBefore, prep.tokensBefore);
  assert.equal(first.compaction.details?.compactor, "pi-vcc");
  const second = await handler(event, ctx);
  assert.equal(second.compaction.summary, first.compaction.summary, "same input → same summary (deterministic)");
  assert.equal(second.compaction.firstKeptEntryId, first.compaction.firstKeptEntryId);

  writeVccConfig({ skipForProviders: ["cliproxyapi"] });
  const skipped = await handler(event, ctx);
  assert.equal(skipped, undefined, "skipForProviders defers the rewrite to the provider/core path");

  writeVccConfig({ overrideDefaultCompaction: false });
  const deferred = await handler(event, ctx);
  assert.equal(deferred, undefined, "overrideDefaultCompaction=false defers plain threshold compaction to core");
});

test("CP-R02 B/D: cliproxyapi controller resolves reserve WITHOUT model (divergence reproduced); synthetic overflow + WS reset at its own threshold", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  const { agentDir, cwd } = tempSettings();
  const mgr = await makeManager(rt.SettingsManager, agentDir, cwd);
  const stubs = stubPackages();
  const jiti = loadJiti();
  const aliased = createRequire(import.meta.url)(join(PI_NM, "jiti/lib/jiti.cjs")).createJiti(import.meta.url, {
    alias: { "@earendil-works/pi-ai": stubs.piAi, "@earendil-works/pi-coding-agent": stubs.piCoding },
  });
  void jiti;
  const ac = aliased(join(NPM_ROOT, "@router-for-me/pi-cliproxyapi-provider/extensions/auto-compact.ts"));
  let closedFor = null;
  const controller = new ac.ProactiveCompactionController(agentDir, "mockprov", (sid) => { closedFor = sid; });
  controller.settingsManager = mgr; // real Pi SettingsManager over temp settings
  const handlers = {};
  controller.register({ on: (ev, fn) => { (handlers[ev] ??= []).push(fn); } });
  const model = { provider: "mockprov", id: "bigwin", contextWindow: 272000 };
  const mkCtx = (tokens) => ({ model, cwd, sessionManager: { getSessionId: () => "sess-42" }, isProjectTrusted: () => false, getContextUsage: () => ({ tokens }) });
  const mkEvent = () => ({ message: { role: "assistant", provider: "mockprov", model: "bigwin", stopReason: "toolUse", content: [{ type: "toolCall", name: "bash" }] } });

  // Core trigger for this model: 272000 − 128000 (override) = 144000.
  const coreSettings = mgr.getCompactionSettings(model);
  assert.equal(rt.comp.shouldCompact(200000, 272000, coreSettings), true, "core: 200k is past the override trigger");
  await handlers.turn_end[0](mkEvent(), mkCtx(200000));
  assert.equal(controller.pending, undefined, "cliproxy: nothing scheduled at 200k — its no-model resolution uses global 16384 (trigger 255616)");

  await handlers.turn_end[0](mkEvent(), mkCtx(260000));
  assert.deepEqual(controller.pending, { modelKey: "mockprov/bigwin", contextTokens: 260000, threshold: 255616 });
  const wrapped = controller.wrapStreamSimple(async () => { throw new Error("real stream must not be called while pending"); });
  const stream = wrapped(model, [], { sessionId: "sess-42" });
  const events = [];
  for await (const e of stream) events.push(e);
  assert.equal(events.at(-1)?.error?.errorMessage, `${ac.PROACTIVE_COMPACTION_ERROR_PREFIX} (260000 > 255616)`);
  assert.equal(closedFor, "sess-42", "WebSocket session closed when the synthetic overflow is emitted");

  await handlers.session_compact[0]({}, mkCtx(0));
  assert.equal(closedFor, "sess-42", "session_compact handler also resets the Codex WebSocket session");
});

test("CP-R02 mutation: removing the per-model override flips the resolved trigger (harness detects reserve-source mutations)", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  const model = { provider: "mockprov", id: "bigwin" };
  const withOverride = tempSettings();
  const mutated = tempSettings({});
  const a = await makeManager(rt.SettingsManager, withOverride.agentDir, withOverride.cwd);
  const b = await makeManager(rt.SettingsManager, mutated.agentDir, mutated.cwd);
  assert.equal(a.getCompactionSettings(model).reserveTokens, 128000);
  assert.equal(b.getCompactionSettings(model).reserveTokens, 16384, "mutation (override removed) is detected at the same 200k probe point");
  assert.equal(rt.comp.shouldCompact(200000, 272000, a.getCompactionSettings(model)), true);
  assert.equal(rt.comp.shouldCompact(200000, 272000, b.getCompactionSettings(model)), false);
});
