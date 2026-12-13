// OI-15 repro characterization (no network, no inference): Session Recap
// fails HTTP 400 on opencode-go/muse-ember-1.1-free because pi-atelier
// sends tool_choice=none for api=openai-responses models, while the
// OpenCode Go gateway accepts only tool_choice=auto.
//
// Evidence chain (installed host, 2026-12-13):
//   pi-ai catalog: muse-ember-1.1-free -> api "openai-responses"
//     (~/.pi/agent/install/releases/*/node_modules/@earendil-works/pi-ai/
//      dist/providers/data/opencode.json)
//   pi-atelier 0.22.0 src/session-recap-runner.ts:124-129,259:
//     TOOLS_OFF_KEEPS_CACHE_APIS = {openai-responses, azure-openai-responses}
//     warm path sends toolChoice:"none" when model.api is in that set
//   pi-ai openai-responses provider: options.toolChoice -> params.tool_choice
//   OpenCode Go gateway: HTTP 400, only "auto" supported for tool_choice
//
// These tests characterize the incompatibility deterministically. They
// mirror the upstream constants above (cited, not imported: pi-atelier is
// not a dependency of this repo) and flip to a compatibility assertion
// when the upstream fix lands. Proposal:
// references/research/2026-12-13-oi15-session-recap-toolchoice.md
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

// Mirrors pi-atelier 0.22.0 session-recap-runner.ts:124-129 (verbatim set).
const TOOLS_OFF_KEEPS_CACHE_APIS = new Set(["openai-responses", "azure-openai-responses"]);
const atelierWarmToolChoice = (model) =>
  TOOLS_OFF_KEEPS_CACHE_APIS.has(model.api) ? "none" : undefined;

// Documented provider constraint from the observed gateway error:
// only "auto" is supported for tool_choice on OpenCode Go.
const OPENCODE_GO_SUPPORTED_TOOL_CHOICES = new Set(["auto"]);

// --- Actual installed sources (drift-checked reconstruction) -----------
// The tests above mirror upstream constants by hand. The tests below read
// the ACTUAL installed pi-atelier source and pi-ai provider source and
// extract the decision + serialization, so an upstream change fails here
// loudly instead of silently invalidating the repro. A full live
// streamSimple execution with injected transport is NOT RUN: it would
// need a constructed ModelRegistry harness; the request-params step
// (toolChoice -> tool_choice) is reproduced exactly as pi-ai does it.
function findInstalledFile(candidates) {
  for (const p of candidates) if (existsSync(p)) return p;
  return null;
}
function atelierSourcePath() {
  return findInstalledFile([
    "/root/.pi/agent/npm/node_modules/.ignored_pi-atelier/src/session-recap-runner.ts",
    "/root/.pi/agent/npm/node_modules/pi-atelier/src/session-recap-runner.ts",
  ]);
}
function piAiResponsesPath() {
  const p = findPiAiCatalog();
  return p ? p.replace(/providers\/data\/opencode\.json$/, "api/openai-responses.js") : null;
}
function findPiAiCatalog() {
  const releasesDir = "/root/.pi/agent/install/releases";
  if (!existsSync(releasesDir)) return null;
  for (const release of readdirSync(releasesDir)) {
    const p = join(releasesDir, release, "node_modules/@earendil-works/pi-ai/dist/providers/data/opencode.json");
    if (existsSync(p)) return p;
  }
  return null;
}

function catalogModelFor(id) {
  const p = findPiAiCatalog();
  if (!p) return null;
  const catalog = JSON.parse(readFileSync(p, "utf8"));
  // Entries may be nested (provider -> models); walk until an object with
  // matching id and an api field is found.
  const stack = [catalog];
  while (stack.length) {
    const cur = stack.pop();
    if (!cur || typeof cur !== "object") continue;
    if (cur.id === id && typeof cur.api === "string") return cur;
    for (const v of Object.values(cur)) stack.push(v);
  }
  return null;
}

test("OI-15 REPRO: catalog api for muse-ember-1.1-free triggers atelier tool_choice=none", (t) => {
  const model = catalogModelFor("muse-ember-1.1-free");
  if (!model) return t.skip("pi-ai catalog not installed on this host (CI): compatibility rule still encoded below");
  assert.equal(model.api, "openai-responses");
  assert.equal(atelierWarmToolChoice(model), "none");
});

test("OI-15 REPRO: OpenCode Go supported set rejects the warm-path tool_choice", () => {
  const model = { id: "muse-ember-1.1-free", api: "openai-responses", provider: "opencode-go" };
  const sent = atelierWarmToolChoice(model);
  assert.equal(sent, "none");
  assert.equal(OPENCODE_GO_SUPPORTED_TOOL_CHOICES.has(sent), false, "none must be incompatible: gateway accepts only auto (HTTP 400 observed)");
});

test("OI-15 ACTUAL SOURCE: installed pi-atelier decides toolChoice=none for openai-responses", (t) => {
  const p = atelierSourcePath();
  if (!p) return t.skip("pi-atelier not installed on this host");
  const src = readFileSync(p, "utf8");
  const setMatch = src.match(/TOOLS_OFF_KEEPS_CACHE_APIS[^;]*?new Set\(\[([^\]]+)\]\)/s);
  assert.ok(setMatch, "TOOLS_OFF_KEEPS_CACHE_APIS set found in actual atelier source");
  assert.ok(setMatch[1].includes('"openai-responses"'), "openai-responses is in the actual set");
  assert.ok(src.includes('toolChoice: "none"'), "warm path sends toolChoice none in actual source");
  // The extracted actual set must drive the same decision as mirrored above.
  const actualSet = new Set([...setMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]));
  assert.equal(actualSet.has("openai-responses"), true);
  assert.equal(atelierWarmToolChoice({ api: "openai-responses" }), "none");
});

test("OI-15 ACTUAL SOURCE: installed pi-ai serializes options.toolChoice to params.tool_choice", (t) => {
  const p = piAiResponsesPath();
  if (!p || !existsSync(p)) return t.skip("pi-ai openai-responses provider not found on this host");
  const src = readFileSync(p, "utf8");
  assert.ok(/params\.tool_choice\s*=\s*options\.toolChoice/.test(src), "pi-ai maps toolChoice -> tool_choice verbatim");
  // Transport-step reproduction: options as atelier sends them -> params.
  const options = { toolChoice: "none" };
  const params = {};
  if (options.toolChoice !== undefined) params.tool_choice = options.toolChoice;
  assert.equal(params.tool_choice, "none");
  assert.equal(OPENCODE_GO_SUPPORTED_TOOL_CHOICES.has(params.tool_choice), false, "gateway {auto}-only validation rejects");
});

test("OI-15 compatibility rule (desired upstream behavior): non-auto modes need capability support", () => {
  // Desired: a gateway that supports only "auto" must receive no explicit
  // tool_choice (or auto), never "none"/"required"/named functions.
  // Capability unknown -> cold path (no toolChoice) is the safe default.
  const supportedModesFor = (provider) =>
    provider === "opencode-go" ? OPENCODE_GO_SUPPORTED_TOOL_CHOICES : null; // null = unknown capability
  const desiredWarmToolChoice = (model, supported) => {
    const wanted = atelierWarmToolChoice(model);
    if (wanted === undefined) return undefined;
    if (supported === null) return undefined; // unknown capability: omit, use cold-safe default
    return supported.has(wanted) ? wanted : undefined;
  };
  const goModel = { api: "openai-responses", provider: "opencode-go" };
  assert.equal(desiredWarmToolChoice(goModel, supportedModesFor("opencode-go")), undefined);
  const firstParty = { api: "openai-responses", provider: "openai" };
  assert.equal(desiredWarmToolChoice(firstParty, new Set(["auto", "none", "required"])), "none");
  assert.equal(desiredWarmToolChoice(firstParty, null), undefined);
});
