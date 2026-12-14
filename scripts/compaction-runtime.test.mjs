#!/usr/bin/env node
// CP-R02 (#212) + CP-R04 (#222): synthetic runtime harness over the ACTUAL
// installed Pi runtime code — core compaction module + SettingsManager (dist
// imports), pi-vcc session_before_compact handler and CLIProxyAPI
// proactive-compaction controller (loaded from their installed TS sources via
// the pi install's jiti). No reimplementation of trigger/rewrite logic under
// test; only transport primitives are stubbed (pi-ai event stream for the
// controller's synthetic-error stream) and the SettingsManager instance
// injected into the controller is the real Pi one.
//
// Egress boundary (honest statement): the guarantee comes from the exercised
// paths only — in the pi-vcc test the model ctx carries no stream/complete
// function, so an LLM-dependent rewrite would throw; in the controller tests
// the wrapped stream throws if the real stream is called while pending. There
// is NO general network block: code paths never exercised here (live provider
// WebSocket, real summarizer calls) are NOT covered by this harness. Local
// PASS evidence is recorded on #212/#222; ordinary `npm test` skips cleanly
// where no Pi install exists, while PI_MODEL_FIT_REQUIRE_RUNTIME=1 makes a
// missing runtime a FAILURE (dedicated CI job in .github/workflows/ci.yml).
//
// Taxonomy note (#293): cliproxyapi 1.5.2 is behavior-identical to 1.5.1
// for this defect - installed extensions/auto-compact.ts is byte-identical
// (empty diff), upstream router-for-me/pi-cliproxyapi-provider#62 is still
// open, and the 1.5.2 npm bump changed only lib.ts apply_patch mapping.
// CP-R02 B/D + H1 proves identical behavior on 1.5.2 (nothing at 200k,
// threshold 255616 at 260k). The defect is therefore classified
// BEHAVIORALLY (pending === undefined at 200k), not by a version pin:
// bumping DEFECT_PINNED_VERSION to 1.5.2 would re-break on every
// behavior-identical release.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import test from "node:test";
import {
  compareSemver,
  gateRuntime,
  makeTrackedTemp,
  parseSemver,
  preserveEnv,
  readPackageVersion,
  resolvePiRuntime,
} from "./lib/runtime-discovery.mjs";

const PI_INFO = resolvePiRuntime();
const PI_NM = PI_INFO.nm;
const NPM_ROOT = join(homedir(), ".pi/agent/npm/node_modules");
const CLIPROXY_VERSION = readPackageVersion(join(NPM_ROOT, "@router-for-me/pi-cliproxyapi-provider"));
// Upstream defect pinned at cliproxyapi provider 1.5.1:
// router-for-me/pi-cliproxyapi-provider#62 (resolves compaction settings
// WITHOUT the model, so per-model reserve overrides are ignored).
const DEFECT_PINNED_VERSION = "1.5.1";
const VCC_INDEX = join(NPM_ROOT, "@sting8k/pi-vcc/index.ts");
const CLIPROXY_INDEX = join(NPM_ROOT, "@router-for-me/pi-cliproxyapi-provider/extensions/auto-compact.ts");
// Fail-closed: an unknown/unreadable cliproxyapi version must never be
// compared as <= the defect pin (compareSemver sorts unparseable below
// parseable, which would silently satisfy the pin). Both DEFECT-REPRO and
// CONTRACT assert the version is known before any pin comparison.
function assertKnownCliproxyVersion() {
  if (!CLIPROXY_VERSION || parseSemver(CLIPROXY_VERSION) === null) {
    assert.fail(`cliproxyapi provider version unknown/unreadable (readPackageVersion=${CLIPROXY_VERSION ?? "null"}); fail-closed: unknown is never compared against the <= ${DEFECT_PINNED_VERSION} defect pin (upstream #62)`);
  }
}

const CORE_NEEDED = [
  "@earendil-works/pi-coding-agent/dist/core/compaction/compaction.js",
  "@earendil-works/pi-coding-agent/dist/core/settings-manager.js",
];

async function loadRuntime(t) {
  if (!gateRuntime(t, PI_INFO, { needed: CORE_NEEDED, label: "compaction-runtime harness" })) return null;
  const comp = await import(`file://${PI_NM}/@earendil-works/pi-coding-agent/dist/core/compaction/compaction.js`);
  const { SettingsManager } = await import(`file://${PI_NM}/@earendil-works/pi-coding-agent/dist/core/settings-manager.js`);
  return { comp, SettingsManager };
}

function extrasMissing(...paths) {
  return paths.filter((p) => !existsSync(p));
}

function tempSettings(t, overrides = { "mockprov/bigwin": { reserveTokens: 128000 } }) {
  const agentDir = makeTrackedTemp(t, "cpr02-agent-");
  const cwd = makeTrackedTemp(t, "cpr02-cwd-");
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
  const { agentDir, cwd } = tempSettings(t);
  const mgr = await makeManager(rt.SettingsManager, agentDir, cwd);
  assert.deepEqual(mgr.getCompactionSettings({ provider: "mockprov", id: "bigwin" }), { enabled: true, reserveTokens: 128000, keepRecentTokens: 20000 });
  assert.equal(mgr.getCompactionSettings({ provider: "mockprov", id: "other" }).reserveTokens, 16384, "unlisted model uses global");
  assert.equal(mgr.getCompactionSettings().reserveTokens, 16384, "no model identity resolves global only (core always passes the model; the cliproxy controller does not)");

  const bad = tempSettings(t, { "mockprov/bigwin": { reserveTokens: -5 } });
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

function loadJiti(alias) {
  const require = createRequire(import.meta.url);
  const { createJiti } = require(join(PI_NM, "jiti/lib/jiti.cjs"));
  return alias ? createJiti(import.meta.url, { alias }) : createJiti(import.meta.url);
}

function stubPackages(t) {
  const root = makeTrackedTemp(t, "cpr02-stubs-");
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
  if (!gateRuntime(t, PI_INFO, { needed: CORE_NEEDED, extraMissing: extrasMissing(VCC_INDEX), label: "pi-vcc harness" })) return;
  preserveEnv(t, "PI_VCC_CONFIG_PATH");
  const vccConfig = join(makeTrackedTemp(t, "cpr02-vcc-"), "pi-vcc-config.json");
  const writeVccConfig = (cfg) => writeFileSync(vccConfig, JSON.stringify({ overrideDefaultCompaction: true, smartKeepTail: true, summarizeBranches: true, debug: false, skipForProviders: [], skipCustomTypes: [], trackCommands: [], ...cfg }));
  writeVccConfig({});
  process.env.PI_VCC_CONFIG_PATH = vccConfig;
  // pi-vcc (settings.ts) runtime-imports getAgentDir from the bare
  // specifier "@earendil-works/pi-coding-agent". Under real Pi the
  // extension loader resolves that alias natively; plain jiti from this
  // harness does not (the package is not under the agent npm root), so
  // alias it to the real installed package in the resolved Pi runtime.
  // Negative control (#267): dropping this alias reproduces
  // MODULE_NOT_FOUND from @sting8k/pi-vcc/src/core/settings.ts.
  const jiti = loadJiti({ "@earendil-works/pi-coding-agent": join(PI_NM, "@earendil-works/pi-coding-agent") });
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

// --- CLIProxyAPI controller harness (CP-R04 H1/H2) --------------------------

const CONTROLLER_MODEL = { provider: "mockprov", id: "bigwin", contextWindow: 272000 };
// Independent oracle values for the temp settings above: global reserve 16384
// (trigger 272000-16384=255616); per-model override 128000 (trigger 144000).
const GLOBAL_TRIGGER = 255616;
const OVERRIDE_TRIGGER = 144000;

async function makeController(t, rt, { withCallback = true } = {}) {
  const { agentDir, cwd } = tempSettings(t);
  const mgr = await makeManager(rt.SettingsManager, agentDir, cwd);
  const stubs = stubPackages(t);
  const aliased = createRequire(import.meta.url)(join(PI_NM, "jiti/lib/jiti.cjs")).createJiti(import.meta.url, {
    alias: { "@earendil-works/pi-ai": stubs.piAi, "@earendil-works/pi-coding-agent": stubs.piCoding },
  });
  const ac = aliased(CLIPROXY_INDEX);
  // Independent per-event recording: every callback invocation is appended.
  const closedCalls = [];
  const callback = withCallback ? (sid) => { closedCalls.push(sid); } : undefined;
  const controller = new ac.ProactiveCompactionController(agentDir, "mockprov", callback);
  controller.settingsManager = mgr; // real Pi SettingsManager over temp settings
  const handlers = {};
  controller.register({ on: (ev, fn) => { (handlers[ev] ??= []).push(fn); } });
  const mkCtx = (tokens, sessionId = "sess-42") => ({ model: CONTROLLER_MODEL, cwd, sessionManager: { getSessionId: () => sessionId }, isProjectTrusted: () => false, getContextUsage: () => ({ tokens }) });
  const mkEvent = () => ({ message: { role: "assistant", provider: "mockprov", model: "bigwin", stopReason: "toolUse", content: [{ type: "toolCall", name: "bash" }] } });
  return { ac, controller, handlers, closedCalls, mkCtx, mkEvent, mgr };
}

async function requireController(t, rt) {
  if (!gateRuntime(t, PI_INFO, { needed: CORE_NEEDED, extraMissing: extrasMissing(CLIPROXY_INDEX), label: "cliproxyapi-controller harness" })) return null;
  return makeController(t, rt);
}

test("CP-R04 DEFECT-REPRO (upstream #62, behavioral): controller resolves reserve WITHOUT model -> nothing scheduled at 200k", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  const h = await requireController(t, rt); if (!h) return;
  const version = CLIPROXY_VERSION ?? "unknown";
  t.diagnostic(`cliproxyapi provider version: ${version}`);
  assertKnownCliproxyVersion();

  // Core (with-model) trigger for this model: 272000 - 128000 = 144000, so
  // 200k is past the desired trigger regardless of the controller defect.
  assert.equal(rt.comp.shouldCompact(200000, 272000, h.mgr.getCompactionSettings(CONTROLLER_MODEL)), true, "core: 200k is past the override trigger");

  await h.handlers.turn_end[0](h.mkEvent(), h.mkCtx(200000));
  const conforms = h.controller.pending?.threshold === OVERRIDE_TRIGGER && h.controller.pending?.contextTokens === 200000;
  if (conforms) {
    // Upstream fix detected (behavior conforms): invert, do not fail, and
    // never keep encoding the buggy outcome as the expectation.
    t.diagnostic(`FIXED-DETECTED: cliproxyapi@${version} resolves compaction settings WITH the model (pending at 200k, threshold ${OVERRIDE_TRIGGER}); defect-reproduction pin retired in favour of the CONTRACT test below`);
    assert.deepEqual(h.controller.pending, { modelKey: "mockprov/bigwin", contextTokens: 200000, threshold: OVERRIDE_TRIGGER });
    return;
  }
  // Behavioral classification (#293): the defect evidence is
  // pending === undefined at 200k, at ANY known version. The pin
  // comparison below is diagnostic only, never a pass/fail gate:
  // 1.5.2 is behavior-identical to the pinned 1.5.1 (see header).
  // A defined-but-wrong pending still fails this assert (negative control).
  const pinRelation = compareSemver(version, DEFECT_PINNED_VERSION) <= 0
    ? `<= pinned ${DEFECT_PINNED_VERSION}`
    : `> pinned ${DEFECT_PINNED_VERSION} (later, behavior-identical per #293 proof)`;
  assert.equal(h.controller.pending, undefined, `DEFECT-REPRODUCED (cliproxyapi@${version}, ${pinRelation}, upstream #62): no-model resolution uses global 16384 (trigger ${GLOBAL_TRIGGER}), so nothing is scheduled at 200k`);
});

test("CP-R04 CONTRACT: compaction settings resolved WITH the model -> trigger at the effective (override) reserve", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  const h = await requireController(t, rt); if (!h) return;
  const version = CLIPROXY_VERSION ?? "unknown";
  t.diagnostic(`cliproxyapi provider version: ${version}`);
  assertKnownCliproxyVersion();

  // Desired contract at the core/manager level (independent expected values):
  // override reserve 128000 -> trigger 144000 on a 272000 window.
  const coreSettings = h.mgr.getCompactionSettings(CONTROLLER_MODEL);
  assert.equal(coreSettings.reserveTokens, 128000, "per-model override resolves when the model is supplied");
  assert.equal(272000 - coreSettings.reserveTokens, OVERRIDE_TRIGGER);
  assert.equal(rt.comp.shouldCompact(200000, 272000, coreSettings), true, "200k is past the contract trigger");

  await h.handlers.turn_end[0](h.mkEvent(), h.mkCtx(200000));
  const conforms = h.controller.pending?.threshold === OVERRIDE_TRIGGER && h.controller.pending?.contextTokens === 200000;
  if (conforms) {
    t.diagnostic(`CONTRACT-CONFORMING: cliproxyapi@${version} schedules at the override trigger`);
    assert.deepEqual(h.controller.pending, { modelKey: "mockprov/bigwin", contextTokens: 200000, threshold: OVERRIDE_TRIGGER });
    return;
  }
  if (h.controller.pending === undefined) {
    // Behavioral classification (#293): pending === undefined at 200k is
    // the upstream #62 defect shape at ANY known version (the version is
    // already fail-closed via assertKnownCliproxyVersion above), not only
    // at <= the 1.5.1 pin: 1.5.2 is behavior-identical (see header). The
    // contract is blocked upstream (#62), not redefined here and never a
    // plain pass. t.skip makes the block explicit and counted in TAP in
    // BOTH ordinary and mandatory modes (mandatory CI stays green via
    // DEFECT-REPRO while the defect shape holds).
    t.diagnostic(`CONTRACT-BLOCKED: cliproxyapi@${version} still resolves without the model (upstream #62 open); controller-level contract cannot pass until the fix lands - see DEFECT-REPRO test`);
    t.skip(`CONTRACT-BLOCKED upstream #62 (open): cliproxyapi@${version} resolves compaction settings without the model; controller-level CONTRACT cannot pass until the upstream fix lands`);
    return;
  }
  // Negative control retained: every other non-conforming shape (e.g.
  // pending defined with a wrong threshold) still fails here.
  assert.fail(`controller neither conforms (threshold ${OVERRIDE_TRIGGER} at 200k) nor matches the #62 defect shape (pending === undefined); pending=${JSON.stringify(h.controller.pending)} version=${version}`);
});

test("CP-R02 B/D + CP-R04 H1: synthetic overflow + WS reset, with independent per-event callback counts", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  const h = await requireController(t, rt); if (!h) return;

  // Classify behavior at 200k first (defect vs conforming), then drive past
  // BOTH candidate thresholds (260k > 255616 > 144000).
  await h.handlers.turn_end[0](h.mkEvent(), h.mkCtx(200000));
  const defectAt200k = h.controller.pending === undefined;

  await h.handlers.turn_end[0](h.mkEvent(), h.mkCtx(260000));
  const expectedThreshold = defectAt200k ? GLOBAL_TRIGGER : OVERRIDE_TRIGGER;
  assert.deepEqual(h.controller.pending, { modelKey: "mockprov/bigwin", contextTokens: 260000, threshold: expectedThreshold });

  const wrapped = h.controller.wrapStreamSimple(async () => { throw new Error("real stream must not be called while pending"); });
  const stream = wrapped(CONTROLLER_MODEL, [], { sessionId: "sess-42" });
  const events = [];
  for await (const e of stream) events.push(e);
  assert.equal(events.at(-1)?.error?.errorMessage, `${h.ac.PROACTIVE_COMPACTION_ERROR_PREFIX} (260000 > ${expectedThreshold})`);
  assert.deepEqual(h.closedCalls, ["sess-42"], "overflow path closed the WS session exactly once, for sess-42");

  // H1 fix: reset recorded state before the second event and use a distinct
  // session id, so a missing second callback cannot pass on stale state.
  h.closedCalls.length = 0;
  await h.handlers.session_compact[0]({}, h.mkCtx(0, "sess-99"));
  assert.deepEqual(h.closedCalls, ["sess-99"], "session_compact handler closed the WS session exactly once, for sess-99 (state was reset before this event)");
});

test("CP-R04 H1 negative control (real handler path): session_compact with absent/wrong session id records exactly the observed ids", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  const h = await requireController(t, rt); if (!h) return;
  const sessionCompact = h.handlers.session_compact[0];
  assert.ok(sessionCompact, "cliproxyapi controller registered session_compact");
  // Real handler-path probe (no orphan recorder, no unwired callback): the
  // installed handler resolves the id from ctx (sessionManager.getSessionId,
  // then ctx.sessionId) and calls the close callback only when one resolves.
  // Sensitivity anchor: the wrong-id expectation below is the non-empty
  // ["sess-wrong"] actually observed through the handler, so if the handler
  // stopped calling resetWebSocketSession the recorder stays [] and the
  // deepEqual fails — a missing callback cannot pass. The absent-id probe
  // alone ([] == []) would be insensitive, hence it is paired with wrong-id.
  h.closedCalls.length = 0;
  await sessionCompact({}, {});
  t.diagnostic(`probe absent-id ctx: closedCalls=${JSON.stringify(h.closedCalls)}`);
  assert.deepEqual(h.closedCalls, [], "absent resolvable session id: real handler invokes no close callback (observed)");

  h.closedCalls.length = 0;
  await sessionCompact({}, h.mkCtx(0, "sess-wrong"));
  t.diagnostic(`probe wrong-id ctx: closedCalls=${JSON.stringify(h.closedCalls)}`);
  assert.deepEqual(h.closedCalls, ["sess-wrong"], "wrong session id: real handler closes exactly the ctx-derived id (observed)");
  assert.notDeepEqual(h.closedCalls, ["sess-99"], "wrong-id control does not satisfy the H1 positive expectation (sess-99)");
});

test("CP-R02 mutation: removing the per-model override flips the resolved trigger (harness detects reserve-source mutations)", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  const model = { provider: "mockprov", id: "bigwin" };
  const withOverride = tempSettings(t);
  const mutated = tempSettings(t, {});
  const a = await makeManager(rt.SettingsManager, withOverride.agentDir, withOverride.cwd);
  const b = await makeManager(rt.SettingsManager, mutated.agentDir, mutated.cwd);
  assert.equal(a.getCompactionSettings(model).reserveTokens, 128000);
  assert.equal(b.getCompactionSettings(model).reserveTokens, 16384, "mutation (override removed) is detected at the same 200k probe point");
  assert.equal(rt.comp.shouldCompact(200000, 272000, a.getCompactionSettings(model)), true);
  assert.equal(rt.comp.shouldCompact(200000, 272000, b.getCompactionSettings(model)), false);
});
