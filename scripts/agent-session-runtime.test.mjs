#!/usr/bin/env node
// CP-R05 (#223, Track A of #199): AgentSession LIFECYCLE harness over the
// ACTUAL installed Pi 1.10.0 runtime — real AgentSessionRuntime (resume /
// fork / dispose), real SessionManager (temp-dir JSONL files), real
// SettingsManager (temp settings.json), real extension loading via
// DefaultResourceLoader, and the official pi-ai faux provider registered as a
// native provider on a real ModelRuntime (public seam:
// ModelRuntime.registerNativeProvider). ZERO provider egress: the faux
// provider's stream functions are the only transport; its baseUrl is never
// fetched. No production settings are read or written: agentDir, cwd, auth
// and models paths all live in per-test temp dirs (runtime-discovery helpers
// own cleanup via t.after).
//
// What is NOT covered (see report on #223): live providers / WebSocket /
// Codex paths, the real pi-high-availability extension (hardcodes
// ~/.pi/agent/ha.json + auth.json — loading it would touch production state,
// so the HA row uses a LABELED test-double extension at the public
// session_before_compact / turn_end / model_select seams), and cliproxyapi
// provider dispatch (covered at controller level by CP-R02/CP-R04).
//
// Ordinary `npm test` skips cleanly where no Pi install exists;
// PI_MODEL_FIT_REQUIRE_RUNTIME=1 (mandatory CI runtime job) makes a missing
// runtime a FAILURE, via gateRuntime from CP-R04's shared discovery module.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  gateRuntime,
  isRuntimeRequired,
  makeTrackedTemp,
  preserveEnv,
  readPackageVersion,
  resolvePiRuntime,
} from "./lib/runtime-discovery.mjs";

const PI_INFO = resolvePiRuntime();
const PI_NM = PI_INFO.nm;
const NPM_ROOT = join(homedir(), ".pi/agent/npm/node_modules");
const VCC_INDEX = join(NPM_ROOT, "@sting8k/pi-vcc/index.ts");

const CORE_NEEDED = [
  "@earendil-works/pi-coding-agent/dist/core/sdk.js",
  "@earendil-works/pi-coding-agent/dist/core/agent-session-runtime.js",
  "@earendil-works/pi-coding-agent/dist/core/model-runtime.js",
  "@earendil-works/pi-coding-agent/dist/core/session-manager.js",
  "@earendil-works/pi-coding-agent/dist/core/compaction/compaction.js",
  "@earendil-works/pi-ai/dist/index.js",
];

// Model geometry (independent oracle numbers, not derived from the runtime):
// small-a: window 5000, global reserve 1000 -> threshold trigger 4000.
// small-b: window 1500, per-model override reserve 200 -> trigger 1300.
// keepRecentTokens 1000: the cut walk accumulates the last long user turn
// (~1250 est. tokens) alone past the budget, so earlier turns are the
// summarized range and the last turn is the kept tail.
const WINDOW_A = 5000;
const RESERVE_GLOBAL = 1000;
const TRIGGER_A = WINDOW_A - RESERVE_GLOBAL; // 4000
const WINDOW_B = 1500;
const RESERVE_B = 200;
const TRIGGER_B = WINDOW_B - RESERVE_B; // 1300
const LONG_WORDS = 1000; // ~1250 tokens of user text per long turn

const longTurn = (marker) => `${marker} ` + "word ".repeat(LONG_WORDS);

async function loadRuntime(t) {
  if (!gateRuntime(t, PI_INFO, { needed: CORE_NEEDED, label: "agent-session lifecycle harness" })) return null;
  // Version pin (mandatory mode only; ordinary mode is diagnostic-only,
  // gateRuntime already emits the resolved pi/pi-ai versions as TAP diag).
  // gateRuntime returns a boolean; the resolved info is PI_INFO here.
  if (isRuntimeRequired()) {
    assert.equal(PI_INFO.piVersion, "1.10.0", "mandatory mode pins the Pi runtime version (PI_INFO.piVersion)");
  } else {
    t.diagnostic?.(`Pi runtime version (ordinary mode diagnostic only, not pinned): ${PI_INFO.piVersion ?? "none"}`);
  }
  const sdkBase = `file://${PI_NM}/@earendil-works/pi-coding-agent/dist/core/`;
  const { createAgentSessionServices, createAgentSessionFromServices, createAgentSessionRuntime } =
    await import(sdkBase + "agent-session-runtime.js");
  const { ModelRuntime } = await import(sdkBase + "model-runtime.js");
  const { SessionManager } = await import(sdkBase + "session-manager.js");
  const ai = await import(`file://${PI_NM}/@earendil-works/pi-ai/dist/index.js`);
  return { createAgentSessionServices, createAgentSessionFromServices, createAgentSessionRuntime, ModelRuntime, SessionManager, ai };
}

// Marker extension (labeled TEST DOUBLE loaded through the real extension
// loader). With haFallback it also mirrors the public HA failover shape:
// on a quota-ish turn_end error it switches model via pi.setModel. It is NOT
// pi-high-availability (see header).
function markerExtensionSource({ haFallback }) {
  const lines = [
    "export default function (pi) {",
    "  const m = (s) => globalThis.__cpr05.markers.push(s);",
    '  pi.on("session_start", async (e, ctx) => { globalThis.__cpr05.ctx = ctx; m("ext:session_start:" + e.reason + ":" + ctx.sessionManager.getSessionId()); });',
    '  pi.on("session_before_compact", async (e) => { m("ext:before_compact:" + e.reason + ":tokensBefore=" + e.preparation.tokensBefore + ":willRetry=" + e.willRetry); });',
    '  pi.on("session_compact", async (e) => { m("ext:session_compact:" + e.reason + ":fromExt=" + e.fromExtension); });',
    '  pi.on("session_compact_failed", async (e) => { m("ext:session_compact_failed:" + e.reason + ":" + (e.errorMessage ?? "")); });',
    '  pi.on("session_shutdown", async (e) => { m("ext:session_shutdown:" + e.reason); });',
    '  pi.on("model_select", async (e) => { m("ext:model_select:" + (e.model?.provider ?? "?") + "/" + (e.model?.id ?? "?") + ":source=" + (e.source ?? "?")); });',
    '  pi.on("turn_end", async (e, ctx) => {',
    '    m("ext:turn_end:" + e.message.role + ":" + (e.message.stopReason ?? ""));',
  ];
  if (haFallback) {
    lines.push(
      '    const msg = e.message;',
      '    if (msg.role === "assistant" && msg.stopReason === "error" && /quota/i.test(msg.errorMessage ?? "")) {',
      '      m("ext:ha-fallback-trigger");',
      '      let target, targetErr = "";',
      '      try { target = ctx.modelRegistry?.getModel?.("mockprov", "small-b") ?? ctx.modelRegistry?.find?.("mockprov", "small-b") ?? pi.getAllModels?.().find((mm) => mm.provider === "mockprov" && mm.id === "small-b"); } catch (err) { targetErr = String(err?.message ?? err); }',
      "      m(\"ext:ha-target:\" + (target ? target.id : \"undefined\") + \":err=\" + targetErr);",
      "      if (target) { const ok = await pi.setModel(target); m(\"ext:ha-switch-done:\" + target.id + \":\" + ok); }",
      "    }",
    );
  }
  lines.push("  });", "}");
  return lines.join("\n");
}

async function makeHarness(t, rt, opts = {}) {
  const { markerExt = false, haFallback = false, piVcc = false, compactionEnabled = true } = opts;
  const agentDir = makeTrackedTemp(t, "cpr05-agent-");
  const cwd = makeTrackedTemp(t, "cpr05-cwd-");
  const settingsPath = join(agentDir, "settings.json");
  const writeSettings = (enabled) => writeFileSync(settingsPath, JSON.stringify({
    compaction: {
      enabled,
      reserveTokens: RESERVE_GLOBAL,
      keepRecentTokens: 1000,
      modelOverrides: { "mockprov/small-b": { reserveTokens: RESERVE_B } },
    },
    retry: { enabled: false, maxRetries: 0, baseDelayMs: 1, maxDelayMs: 1 },
    ...(piVcc ? { extensions: [VCC_INDEX] } : {}),
  }));
  writeSettings(compactionEnabled);
  if (markerExt || haFallback) {
    mkdirSync(join(agentDir, "extensions"), { recursive: true });
    writeFileSync(join(agentDir, "extensions", "cpr05-marker.ts"), markerExtensionSource({ haFallback }));
  }
  if (piVcc) {
    preserveEnv(t, "PI_VCC_CONFIG_PATH");
    const vccConfig = join(agentDir, "pi-vcc-config.json");
    writeFileSync(vccConfig, JSON.stringify({
      overrideDefaultCompaction: true, smartKeepTail: true, summarizeBranches: true,
      debug: false, skipForProviders: [], skipCustomTypes: [], trackCommands: [],
    }));
    process.env.PI_VCC_CONFIG_PATH = vccConfig;
  }
  globalThis.__cpr05 = { markers: [], ctx: undefined };
  const markers = globalThis.__cpr05.markers;

  const calls = [];
  const turnQueue = [];
  const summaryQueue = [];
  const faux = rt.ai.fauxProvider({
    provider: "mockprov",
    api: "mock-api",
    models: [
      { id: "small-a", contextWindow: WINDOW_A, maxTokens: 500 },
      { id: "small-b", contextWindow: WINDOW_B, maxTokens: 500 },
    ],
  });
  const record = (kind, context, model) => {
    const blob = JSON.stringify(context?.messages ?? []);
    const call = {
      seq: calls.length + 1,
      kind,
      model: model.id,
      roles: (context?.messages ?? []).map((m) => m.role),
      hasSummaryMarker: blob.includes("SUMMARY-MARKER"),
      hasToolResult: blob.includes("MARKER-TOOL-OUT"),
      hasT1: blob.includes("T1MARKER"),
      hasT2: blob.includes("T2MARKER"),
      blob,
    };
    calls.push(call);
    markers.push(`provider:#${call.seq}:${kind}:model=${model.id}`);
    return call;
  };
  const factoryStep = async (context, options, _state, model) => {
    const isSummary = JSON.stringify(context?.messages ?? []).includes("context summarization assistant");
    record(isSummary ? "summary" : "turn", context, model);
    if (isSummary) {
      const mode = summaryQueue.length ? summaryQueue.shift() : "ok";
      if (mode === "throw") throw new Error("summary boom injected (CP-R05)");
      if (mode === "empty") return rt.ai.fauxAssistantMessage("");
      if (mode && typeof mode === "object" && mode.delayMs) {
        // Signal-aware delay: resolve early on abort (shrinks the abort
        // window in S6c) and surface the aborted stopReason the faux
        // streamer itself produces for an aborted signal.
        const signal = options?.signal;
        await new Promise((resolve) => {
          if (signal?.aborted) { resolve(); return; }
          const timer = setTimeout(resolve, mode.delayMs);
          signal?.addEventListener?.("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
        });
        if (signal?.aborted) return rt.ai.fauxAssistantMessage("", { stopReason: "aborted", errorMessage: "Request was aborted" });
      }
      return rt.ai.fauxAssistantMessage("SUMMARY-MARKER checkpoint");
    }
    const b = turnQueue.length ? turnQueue.shift() : { text: "turn-reply" };
    if (b.tool) return rt.ai.fauxAssistantMessage([rt.ai.fauxToolCall("marker", { note: b.tool })]);
    if (b.error) return rt.ai.fauxAssistantMessage("", { stopReason: "error", errorMessage: b.error });
    return rt.ai.fauxAssistantMessage(b.text);
  };
  faux.setResponses(Array.from({ length: 80 }, () => factoryStep));

  const modelRuntime = await rt.ModelRuntime.create({
    authPath: join(agentDir, "auth.json"),
    modelsPath: join(agentDir, "models.json"),
    allowModelNetwork: false,
    refreshOnCreate: false,
  });
  modelRuntime.registerNativeProvider(faux.provider);
  // registerNativeProvider only provisionally marks auth from provider
  // config (absent for a bare faux provider), so the snapshot stays
  // unconfigured and extension pi.setModel() would return false. Seed the
  // TEMP credential store instead (auth.json under the temp agentDir).
  await modelRuntime.setRuntimeApiKey("mockprov", "cpr05-faux-key");
  assert.equal(modelRuntime.hasConfiguredAuth("mockprov"), true, "faux provider auth snapshot configured via temp credential store");
  const markerTool = {
    name: "marker",
    label: "Marker",
    description: "Records its own execution into the harness marker stream.",
    parameters: { type: "object", properties: { note: { type: "string" } }, required: ["note"] },
    execute: async (_id, params, _signal, _onUpdate, ctx) => {
      markers.push(`tool:marker:${params.note}:session=${ctx.sessionManager?.getSessionId?.() ?? "?"}`);
      return { content: [{ type: "text", text: `MARKER-TOOL-OUT ${params.note}` }], details: {} };
    },
  };
  let unsub = () => {};
  const attach = (session) => {
    unsub();
    unsub = session.subscribe((e) => {
      let s = "evt:" + e.type;
      if (e.reason) s += ":" + e.reason;
      if (e.type === "compaction_end") {
        s += `:aborted=${e.aborted}:willRetry=${e.willRetry}`;
        if (e.result) s += `:tokensBefore=${e.result.tokensBefore}:summary=${JSON.stringify(e.result.summary.slice(0, 40))}`;
        if (e.errorMessage) s += `:error=${JSON.stringify(e.errorMessage.slice(0, 90))}`;
      }
      if (e.type === "entry_appended" && e.entry?.type === "model_change") s += `:model=${e.entry.modelId}`;
      markers.push(s);
    });
  };
  const factory = async ({ cwd: c, agentDir: a, sessionManager, sessionStartEvent }) => {
    const services = await rt.createAgentSessionServices({ cwd: c, agentDir: a, modelRuntime });
    const isNew = sessionManager.getBranch().length === 0;
    const result = await rt.createAgentSessionFromServices({
      services,
      sessionManager,
      ...(isNew ? { model: faux.getModel("small-a"), thinkingLevel: "off" } : {}),
      customTools: [markerTool],
      tools: ["marker"],
      sessionStartEvent,
    });
    await result.session.bindExtensions({});
    attach(result.session);
    return { ...result, services, diagnostics: services.diagnostics };
  };
  const sessionManager = rt.SessionManager.create(cwd, join(agentDir, "sessions"));
  const runtime = await rt.createAgentSessionRuntime(factory, {
    cwd, agentDir, sessionManager, sessionStartEvent: { type: "session_start", reason: "startup" },
  });
  const h = {
    agentDir, cwd, settingsPath, writeSettings, markers, calls, faux, runtime, turnQueue, summaryQueue,
    session: () => runtime.session,
    sessionManager: () => runtime.session.sessionManager,
    prompt: async (text) => { await runtime.session.prompt(text); await runtime.session.waitForIdle(); },
    branch: () => runtime.session.sessionManager.getBranch(),
    compactions: () => h.branch().filter((e) => e.type === "compaction"),
    summaryCalls: () => calls.filter((c) => c.kind === "summary"),
    turnCalls: () => calls.filter((c) => c.kind === "turn"),
    idx: (prefix, from = 0) => markers.findIndex((m, i) => i >= from && m.startsWith(prefix)),
  };
  t.after(async () => {
    unsub();
    try { await runtime.dispose(); } catch { /* already disposed in disposal test */ }
  });
  return h;
}

function assertToolOrder(h, note, sessionId) {
  const toolIdx = h.idx(`tool:marker:${note}:`);
  assert.ok(toolIdx >= 0, `marker tool executed (markers=${JSON.stringify(h.markers.slice(-30))})`);
  assert.equal(h.markers[toolIdx], `tool:marker:${note}:session=${sessionId}`, "tool ctx carries the live session id");
  const execStart = h.markers.findIndex((m, i) => i < toolIdx && m === "evt:tool_execution_start");
  const execEnd = h.markers.findIndex((m, i) => i > toolIdx && m === "evt:tool_execution_end");
  assert.ok(execStart >= 0 && execEnd > toolIdx, "tool_execution_start/end bracket the marker execution");
  const cont = h.calls.find((c) => h.markers.findIndex((m) => m.startsWith(`provider:#${c.seq}:turn`)) > execEnd && c.hasToolResult);
  assert.ok(cont, `continuation provider call after tool end carries the tool result (markers=${JSON.stringify(h.markers.slice(-25))} calls=${JSON.stringify(h.calls.map((c) => [c.seq, c.kind, c.hasToolResult]))})`);
  return cont;
}

async function waitForMarker(h, prefix, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (h.idx(prefix) >= 0) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.fail(`timed out waiting for marker ${prefix}; markers=${JSON.stringify(h.markers.slice(-30))}`);
}

test("CP-R05 S1+S2: exactly one threshold compaction at the trigger, no repeat next turn, legit regrowth recompacts, marker-tool order", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  const h = await makeHarness(t, rt);
  const sessionId = h.session().sessionId;

  h.turnQueue.push({ text: "t1-reply" }, { text: "t2-reply" }, { text: "t3-reply" });
  await h.prompt(longTurn("T1MARKER"));
  t.diagnostic(`after T1 usage=${JSON.stringify(h.session().getContextUsage())} trigger=${TRIGGER_A}`);
  assert.equal(h.compactions().length, 0, "T1 alone stays below the trigger");
  await h.prompt(longTurn("T2MARKER"));
  assert.equal(h.compactions().length, 0, "T2 still below the trigger");
  await h.prompt(longTurn("T3MARKER"));
  t.diagnostic(`after T3 usage=${JSON.stringify(h.session().getContextUsage())} summaryCalls=${h.summaryCalls().length} markers=${JSON.stringify(h.markers.filter((m) => m.includes("compaction") || m.includes("provider:")))}`);
  assert.equal(h.compactions().length, 1, "crossing compacts exactly once (post-run) after T3");
  assert.equal(h.summaryCalls().length, 1, "exactly one summary generation call for the first compaction");
  const end1 = h.markers.find((m) => m.startsWith("evt:compaction_end:threshold"));
  assert.ok(end1, `compaction reason is threshold, not overflow (markers=${JSON.stringify(h.markers)})`);
  const tokensBefore1 = Number(/tokensBefore=(\d+)/.exec(end1)[1]);
  assert.ok(tokensBefore1 > TRIGGER_A && tokensBefore1 < WINDOW_A,
    `tokensBefore=${tokensBefore1} is past trigger ${TRIGGER_A} and below window ${WINDOW_A} (threshold, not overflow)`);

  h.turnQueue.push({ text: "short-reply" });
  await h.prompt("short follow-up");
  assert.equal(h.compactions().length, 1, "no repeat compaction on the following turn (loop guard evidence)");
  const afterTurn = h.turnCalls().at(-1);
  assert.ok(afterTurn.hasSummaryMarker, "next request carries the compacted summary");
  assert.ok(!afterTurn.hasT1 && !afterTurn.hasT2, "summarized-away T1/T2 text is absent from the next request");
  assert.ok(afterTurn.blob.includes("T3MARKER"), "kept tail (T3) is present in the next request");

  h.turnQueue.push({ tool: "s1-tool" }, { text: "after-tool" });
  await h.prompt("please run the marker tool");
  assertToolOrder(h, "s1-tool", sessionId);
  assert.equal(h.compactions().length, 1, "tool turn does not compact");

  h.turnQueue.push({ text: "t4-reply" }, { text: "t5-reply" });
  await h.prompt(longTurn("T4MARKER"));
  assert.equal(h.compactions().length, 1, "first regrowth turn alone does not recompact");
  await h.prompt(longTurn("T5MARKER"));
  assert.equal(h.compactions().length, 2, "legitimate regrowth past the trigger recompacts (growth, not loop)");
  assert.equal(h.summaryCalls().length, 2, "second compaction generated exactly one more summary");
});

test("CP-R05 S3a: resume with compaction pending (disabled at capture, enabled on resume) compacts before the next provider turn", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  const h = await makeHarness(t, rt, { compactionEnabled: false });
  const file = h.session().sessionFile;
  const sid = h.session().sessionId;
  h.turnQueue.push({ text: "t1-reply" }, { text: "t2-reply" }, { text: "t3-reply" });
  await h.prompt(longTurn("T1MARKER"));
  await h.prompt(longTurn("T2MARKER"));
  await h.prompt(longTurn("T3MARKER"));
  assert.equal(h.compactions().length, 0, "disabled compaction captured an over-trigger session");
  const usageAtCapture = h.session().getContextUsage();
  t.diagnostic(`pending state at capture: usage=${JSON.stringify(usageAtCapture)} trigger=${TRIGGER_A}`);
  assert.ok(usageAtCapture && usageAtCapture.tokens > TRIGGER_A, "context usage is past the trigger while uncompacted (pending)");

  h.writeSettings(true);
  const before = h.markers.length;
  const resumption = await h.runtime.switchSession(file);
  assert.equal(resumption.cancelled, false);
  assert.equal(h.session().sessionId, sid, "resume reopens the same session id");
  assert.equal(h.session().model.id, "small-a", "resume restores the recorded model (no factory override)");
  h.turnQueue.push({ text: "resumed-reply" });
  const callsBeforeResumePrompt = h.calls.length;
  await h.prompt("after resume");
  assert.equal(h.compactions().length, 1, "pending compaction executed on first prompt after resume");
  const cStart = h.markers.findIndex((m, i) => i >= before && m.startsWith("evt:compaction_start:threshold"));
  const cEnd = h.markers.findIndex((m, i) => i >= before && m.startsWith("evt:compaction_end:threshold"));
  const turnAfter = h.calls.slice(callsBeforeResumePrompt).find((c) => c.kind === "turn");
  assert.ok(turnAfter, `first turn call after the resume prompt exists (callsBeforeResumePrompt=${callsBeforeResumePrompt}, calls=${JSON.stringify(h.calls.map((c) => [c.seq, c.kind]))})`);
  const turnMarkerIdx = h.markers.indexOf(`provider:#${turnAfter.seq}:turn:model=small-a`);
  assert.ok(cStart >= 0 && cEnd > cStart && turnMarkerIdx > cEnd,
    `order: compaction_start < compaction_end < next turn provider call (start=${cStart} end=${cEnd} turn=${turnMarkerIdx}; markers=${JSON.stringify(h.markers.slice(before))})`);
  assert.ok(turnAfter.hasSummaryMarker, "resumed turn carries the compacted projection");
});

test("CP-R05 S3b: resume + fork preserve the compacted projection; parent file bytes unchanged by fork", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  const h = await makeHarness(t, rt);
  h.turnQueue.push({ text: "t1-reply" }, { text: "t2-reply" }, { text: "t3-reply" });
  await h.prompt(longTurn("T1MARKER"));
  await h.prompt(longTurn("T2MARKER"));
  await h.prompt(longTurn("T3MARKER"));
  assert.equal(h.compactions().length, 1, "setup compaction done");
  const parentFile = h.session().sessionFile;
  const parentSid = h.session().sessionId;

  const resumed = await h.runtime.switchSession(parentFile);
  assert.equal(resumed.cancelled, false);
  assert.equal(h.session().sessionId, parentSid, "resume keeps session id");
  assert.equal(h.compactions().length, 1, "resume preserves the compaction entry");
  const summaryMsg = h.session().messages.find((m) => m.role === "compactionSummary");
  assert.ok(summaryMsg && JSON.stringify(summaryMsg).includes("SUMMARY-MARKER"), "resumed projection starts with the compaction summary");

  h.turnQueue.push({ tool: "resume-tool" }, { text: "resumed-tool-reply" });
  await h.prompt("FORKPOINTMARKER please run the marker tool");
  assertToolOrder(h, "resume-tool", parentSid);

  // Capture the PARENT compaction summary (and the parent file bytes)
  // BEFORE fork(), so the child asserts below compare against values
  // fixed independently of the child branch (no tautology).
  const parentCompactionSummary = h.compactions()[0]?.summary;
  assert.ok(typeof parentCompactionSummary === "string" && parentCompactionSummary.length > 0, "captured parent compaction summary before fork()");
  const parentFileBytesBeforeFork = readFileSync(parentFile);
  const parentBranchLen = h.branch().length;
  const forkEntry = h.branch().filter((e) => e.type === "message" && e.message.role === "user").at(-1);
  assert.ok(forkEntry, "found user entry to fork at");
  const forkRes = await h.runtime.fork(forkEntry.id, { position: "before" });
  assert.equal(forkRes.cancelled, false);
  assert.notEqual(h.session().sessionId, parentSid, "fork creates a child session id");
  assert.notEqual(h.session().sessionFile, parentFile, "fork creates a new session file");
  assert.equal(h.compactions().length, 1, "child inherits the compaction entry");
  assert.equal(h.compactions()[0].summary, parentCompactionSummary, "child compaction summary exactly equals the parent summary captured before fork()");
  assert.ok(readFileSync(parentFile).equals(parentFileBytesBeforeFork), "parent file bytes exactly unchanged by fork (byte-for-byte)");
  assert.ok(JSON.stringify(h.session().messages).includes("SUMMARY-MARKER"), "child projection carries the summary");
  assert.ok(h.branch().some((e) => e.type === "message" && JSON.stringify(e.message).includes("T1MARKER")),
    "child branch keeps the raw pre-compaction history entries (file-level), projection excludes summarized text");
  const parentBranchAfter = rt.SessionManager.open(parentFile, undefined, h.cwd).getBranch();
  assert.equal(parentBranchAfter.length, parentBranchLen, "parent session file is unchanged by the fork (no entries appended)");
  assert.equal(parentBranchAfter.filter((e) => e.type === "compaction").length, 1, "parent file retains exactly its one compaction");
});

test("CP-R05 S4: model switch to a smaller window recomputes the trigger with the new model's reserve before the next turn", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  const h = await makeHarness(t, rt);
  h.turnQueue.push({ text: "t1-reply" }, { text: "t2-reply" });
  await h.prompt(longTurn("T1MARKER"));
  await h.prompt(longTurn("T2MARKER"));
  assert.equal(h.compactions().length, 0, "two long turns stay below the small-a trigger but above small-b's");
  const settingsA = h.session().settingsManager.getCompactionSettings({ provider: "mockprov", id: "small-a" });
  const settingsB = h.session().settingsManager.getCompactionSettings({ provider: "mockprov", id: "small-b" });
  assert.equal(settingsA.reserveTokens, RESERVE_GLOBAL, "small-a resolves the global reserve");
  assert.equal(settingsB.reserveTokens, RESERVE_B, "small-b resolves its per-model override reserve (re-read per model)");

  await h.session().setModel(h.faux.getModel("small-b"));
  assert.equal(h.session().model.id, "small-b");
  assert.ok(h.branch().some((e) => e.type === "model_change" && e.modelId === "small-b"), "model_change entry persisted");

  h.turnQueue.push({ text: "after-switch-reply" });
  await h.prompt("short prompt after switch");
  assert.equal(h.compactions().length, 1, "switch to the smaller window compacts on the next prompt at the NEW trigger");
  const end = h.markers.find((m) => m.startsWith("evt:compaction_end:threshold"));
  assert.ok(end, `reason threshold (markers=${JSON.stringify(h.markers.filter((m) => m.includes("compaction")))})`);
  const tokensBefore = Number(/tokensBefore=(\d+)/.exec(end)[1]);
  t.diagnostic(`model-switch compaction tokensBefore=${tokensBefore} small-b trigger=${TRIGGER_B} small-a trigger=${TRIGGER_A}`);
  assert.ok(tokensBefore > TRIGGER_B && tokensBefore <= TRIGGER_A,
    `tokensBefore=${tokensBefore} crosses small-b trigger ${TRIGGER_B} but not small-a trigger ${TRIGGER_A}: recompute proven`);
  assert.equal(h.summaryCalls().at(-1).model, "small-b", "summary generation resolved through the NEW model/provider");
  assert.ok(h.turnCalls().at(-1).model === "small-b", "turn after switch dispatched to small-b (provider resolution re-read)");
});

test("CP-R05 S5a: HA-style hook on/off differential (labeled double at public seams) — switch on quota error vs no switch", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  // Hook ON (double): quota error turn -> double switches model -> next turn on small-b.
  const on = await makeHarness(t, rt, { markerExt: true, haFallback: true });
  on.turnQueue.push({ error: "429 quota exhausted (CP-R05 double)" }, { text: "after-fallback" });
  await on.prompt("first");
  await on.prompt("second");
  const iErr = on.markers.findIndex((m) => m === "provider:#1:turn:model=small-a");
  const iHa = on.idx("ext:ha-fallback-trigger");
  const iSel = on.idx("ext:model_select:mockprov/small-b");
  const iNext = on.idx("provider:#2:turn:model=small-b");
  t.diagnostic(`HA-on markers=${JSON.stringify(on.markers)}`);
  assert.ok(iErr >= 0 && iHa > iErr && iSel > iHa && iNext > iSel,
    `order proven: error turn (${iErr}) < fallback trigger (${iHa}) < model_select (${iSel}) < small-b turn (${iNext})`);
  assert.ok(on.branch().some((e) => e.type === "model_change" && e.modelId === "small-b"), "fallback switch persisted as model_change");

  // Hook OFF: same script, no extension -> error surfaces, model unchanged.
  const off = await makeHarness(t, rt, {});
  off.turnQueue.push({ error: "429 quota exhausted (CP-R05 double)" }, { text: "after-fallback" });
  await off.prompt("first");
  await off.prompt("second");
  t.diagnostic(`HA-off markers=${JSON.stringify(off.markers)}`);
  assert.equal(off.turnCalls().at(-1).model, "small-a", "no hook: session stays on small-a after the quota error");
  assert.ok(!off.branch().some((e) => e.type === "model_change" && e.modelId === "small-b"), "no hook: no model_change to small-b");
});

test("CP-R05 S5b: real pi-vcc hook on/off differential — deterministic local summary (0 summary calls) vs core faux summary (1 call)", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  if (!gateRuntime(t, PI_INFO, { needed: CORE_NEEDED, extraMissing: existsSync(VCC_INDEX) ? [] : [VCC_INDEX], label: "pi-vcc lifecycle harness" })) return;
  // Version pin (mandatory mode only, mirroring compaction-runtime's
  // readPackageVersion pattern; ordinary mode diagnostic-only).
  const vccVersion = readPackageVersion(join(NPM_ROOT, "@sting8k/pi-vcc"));
  if (isRuntimeRequired()) {
    assert.equal(vccVersion, "0.13.1", "mandatory mode pins the pi-vcc version read from its package.json");
  } else {
    t.diagnostic?.(`pi-vcc version (ordinary mode diagnostic only, not pinned): ${vccVersion ?? "none"}`);
  }
  const on = await makeHarness(t, rt, { piVcc: true });
  on.turnQueue.push({ text: "t1-reply" }, { text: "t2-reply" }, { text: "t3-reply" });
  await on.prompt(longTurn("T1MARKER"));
  await on.prompt(longTurn("T2MARKER"));
  await on.prompt(longTurn("T3MARKER"));
  assert.equal(on.compactions().length, 1, "pi-vcc hook produced the compaction");
  assert.equal(on.summaryCalls().length, 0, "pi-vcc summary is local/deterministic: zero provider summary calls");
  assert.equal(on.compactions()[0].fromHook, true, "compaction entry marked fromHook (appendCompaction fromExtension flag)");
  assert.equal(on.compactions()[0].details?.compactor, "pi-vcc", "compaction details.compactor = pi-vcc");
  t.diagnostic(`pi-vcc summary prefix=${JSON.stringify(on.compactions()[0].summary.slice(0, 80))}`);

  const off = await makeHarness(t, rt, {});
  off.turnQueue.push({ text: "t1-reply" }, { text: "t2-reply" }, { text: "t3-reply" });
  await off.prompt(longTurn("T1MARKER"));
  await off.prompt(longTurn("T2MARKER"));
  await off.prompt(longTurn("T3MARKER"));
  assert.equal(off.compactions().length, 1, "core produced the compaction without the hook");
  assert.equal(off.summaryCalls().length, 1, "without pi-vcc the core summary calls the (faux) provider exactly once");
  assert.equal(off.compactions()[0].fromHook, false, "core compaction not fromHook");
  assert.ok(off.compactions()[0].summary.includes("SUMMARY-MARKER"), "core summary text is the faux summary");
});

test("CP-R05 S6a: summary-generation failure (provider throws) surfaces, no compaction entry, retry-after-failure compacts exactly once", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  const h = await makeHarness(t, rt);
  h.summaryQueue.push("throw");
  h.turnQueue.push({ text: "t1-reply" }, { text: "t2-reply" }, { text: "t3-reply" });
  await h.prompt(longTurn("T1MARKER"));
  await h.prompt(longTurn("T2MARKER"));
  await h.prompt(longTurn("T3MARKER"));
  t.diagnostic(`after failed compaction markers=${JSON.stringify(h.markers.filter((m) => m.includes("compaction")))}`);
  const failed = h.markers.find((m) => m.startsWith("evt:compaction_end:threshold:aborted=false") && m.includes("error="));
  assert.ok(failed, `failure surfaced on compaction_end (markers=${JSON.stringify(h.markers)})`);
  assert.ok(failed.includes("summary boom injected"), "injected provider error text reaches the compaction_end errorMessage");
  assert.equal(h.compactions().length, 0, "failed summary appended no compaction entry (state consistent)");
  assert.equal(h.session().isIdle, true, "session is idle/usable after the failure");
  assert.equal(h.summaryCalls().length, 1, "exactly one (failed) summary attempt so far");

  h.turnQueue.push({ text: "retry-reply" });
  await h.prompt("retry prompt");
  assert.equal(h.compactions().length, 1, "retry-after-failure compacts exactly once");
  assert.equal(h.summaryCalls().length, 2, "one failed attempt + one successful retry summary call (no duplicate success)");
  assert.ok(h.compactions()[0].summary.includes("SUMMARY-MARKER"), "retry summary is the successful faux summary");
});

test("CP-R05 S6b OBSERVED: empty summary text is accepted silently (no compaction_end error, entry appended)", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  const h = await makeHarness(t, rt);
  h.summaryQueue.push("empty");
  h.turnQueue.push({ text: "t1-reply" }, { text: "t2-reply" }, { text: "t3-reply" });
  await h.prompt(longTurn("T1MARKER"));
  await h.prompt(longTurn("T2MARKER"));
  await h.prompt(longTurn("T3MARKER"));
  t.diagnostic(`empty-summary markers=${JSON.stringify(h.markers.filter((m) => m.includes("compaction")))} entries=${JSON.stringify(h.compactions())}`);
  // OBSERVED pin (not a contract): core generateSummaryWithUsage does not
  // treat empty text as failure; the empty checkpoint replaces history.
  assert.equal(h.compactions().length, 1, "empty summary still appends exactly one compaction entry (observed)");
  assert.equal(h.compactions()[0].summary.trim(), "", "appended summary is empty (observed defect pin)");
  assert.ok(!h.markers.some((m) => m.startsWith("evt:compaction_end") && m.includes("error=")),
    "no error surfaced for the empty summary (observed)");
});

test("CP-R05 S6c: cancellation mid-compaction (abortCompaction during delayed summary) leaves no entry; next prompt retries exactly once", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  const h = await makeHarness(t, rt, { markerExt: true });
  h.summaryQueue.push({ delayMs: 600 });
  h.turnQueue.push({ text: "t1-reply" }, { text: "t2-reply" }, { text: "t3-reply" });
  await h.prompt(longTurn("T1MARKER"));
  await h.prompt(longTurn("T2MARKER"));
  const pending = h.prompt(longTurn("T3MARKER")); // do not await: compaction starts post-run
  await waitForMarker(h, "ext:before_compact:threshold");
  h.session().abortCompaction();
  await pending;
  const abortedEnd = h.markers.find((m) => m.startsWith("evt:compaction_end:threshold:aborted=true"));
  t.diagnostic(`abort markers=${JSON.stringify(h.markers.filter((m) => m.includes("compaction")))}`);
  assert.ok(abortedEnd, "compaction_end reports aborted=true");
  assert.equal(h.compactions().length, 0, "aborted compaction appended no entry");
  assert.equal(h.session().isIdle, true, "session usable after mid-compaction abort");

  h.turnQueue.push({ text: "after-abort-reply" });
  await h.prompt("retry after abort");
  assert.equal(h.compactions().length, 1, "next prompt retries the compaction exactly once");
  assert.ok(h.turnCalls().at(-1).hasSummaryMarker, "post-retry turn carries the compacted projection");
});

test("CP-R05 S7 disposal order (contract) + post-dispose prompt (OBSERVED pin): session_shutdown -> host invalidate, stale ctx per surface, prompt-after-dispose still dispatches", async (t) => {
  const rt = await loadRuntime(t); if (!rt) return;
  const h = await makeHarness(t, rt, { markerExt: true });
  h.turnQueue.push({ text: "only-reply" });
  await h.prompt("hello");
  const file = h.session().sessionFile;
  const sid = h.session().sessionId;
  const callsBefore = h.calls.length;
  assert.ok(h.idx("ext:session_start:startup:") >= 0, "extension session_start observed, ctx captured by the double");

  h.runtime.setBeforeSessionInvalidate(() => h.markers.push("host:before-invalidate"));
  const markAt = h.markers.length;
  await h.runtime.dispose();
  const tail = h.markers.slice(markAt);
  const iShutdown = tail.indexOf("ext:session_shutdown:quit");
  const iInvalidate = tail.indexOf("host:before-invalidate");
  t.diagnostic(`dispose tail=${JSON.stringify(tail)}`);
  assert.ok(iShutdown >= 0 && iInvalidate > iShutdown,
    `teardown order: extension session_shutdown (${iShutdown}) before host beforeSessionInvalidate (${iInvalidate}); then AgentSession.dispose() runs inside the runtime (source order: abort -> shutdown handlers -> invalidate callback -> session.dispose -> settleCredentialWrites)`);
  assert.equal(h.session().isIdle, true, "session reports idle after dispose");

  const capturedCtx = globalThis.__cpr05.ctx;
  // OBSERVED pin, asserted PER SURFACE: probed on Pi 1.10.0, every surface
  // below THREW the stale-context error after dispose (none returned a
  // value). Each surface gets its own assert so a surface that stops
  // throwing fails by name instead of hiding behind another surface.
  for (const [name, fn] of [
    ["ctx.sessionManager.getSessionId", () => capturedCtx.sessionManager.getSessionId()],
    ["ctx.getSystemPrompt", () => capturedCtx.getSystemPrompt?.()],
    ["ctx.ui.notify", () => capturedCtx.ui.notify("probe", "info")],
    ["ctx.getContextUsage", () => capturedCtx.getContextUsage?.()],
  ]) {
    let outcome;
    try { outcome = `returned ${JSON.stringify(fn())?.slice(0, 60)}`; }
    catch (e) { outcome = `THREW ${String(e?.message ?? e).slice(0, 160)}`; }
    t.diagnostic(`post-dispose captured-ctx probe ${name} => ${outcome}`);
    assert.match(outcome, /^THREW .*stale/i,
      `OBSERVED pin: ${name} throws the stale-context error after dispose (observed outcome: ${outcome})`);
  }

  assert.ok(existsSync(file), "session file persists after dispose (by design, not leaked temp state)");
  const reopened = rt.SessionManager.open(file, undefined, h.cwd);
  assert.equal(reopened.getSessionId(), sid, "session file reopens cleanly after dispose (no held lock/handle wedge)");
  assert.ok(reopened.getBranch().length > 0, "reopened branch has entries");
  const sessionDirFiles = readdirSync(join(h.agentDir, "sessions"));
  assert.ok(!sessionDirFiles.some((f) => /lock|tmp/i.test(f)), `no lock/tmp leftovers in sessions dir: ${JSON.stringify(sessionDirFiles)}`);

  let promptOutcome = "resolved";
  const promptP = h.session().prompt("after dispose");
  promptP.catch(() => {}); // guard the timeout branch below; awaited in the success branch
  const promptDeadline = Date.now() + 8000;
  while (h.calls.length < callsBefore + 1 && Date.now() < promptDeadline) {
    await new Promise((r) => setTimeout(r, 10));
  }
  try {
    if (h.calls.length === callsBefore + 1) { await promptP; promptOutcome = "resolved"; }
    else promptOutcome = "timeout-waiting-for-provider-call";
  } catch (e) { promptOutcome = `threw:${String(e?.message ?? e).slice(0, 80)}`; }
  t.diagnostic(`prompt-after-dispose outcome=${promptOutcome} callsBefore=${callsBefore} callsAfter=${h.calls.length}`);
  // OBSERVED pin: dispose() invalidates extension ctxs and clears listeners
  // but AgentSession.prompt() on the disposed session still dispatches to
  // the provider (flagged in the #223 report as a use-after-dispose seam).
  assert.equal(h.calls.length, callsBefore + 1, "OBSERVED: prompt after dispose still reaches the provider exactly once");
});
