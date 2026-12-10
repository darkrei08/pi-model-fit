#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { buildContextPreview, buildRoutingPreview, formatContextPreview, formatRoutingPreview } from "./lib/config-preview.mjs";
import { compareWithSettings, deriveContextPolicy } from "./context-policy.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const sha = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");

const policy = {
  hardCeilingTokens: 300000,
  targetTriggerTokens: 276000,
  preferredOperationalTokens: 256000,
  delegationThresholdTokens: 150000,
  reserveFloorTokens: 16384,
};

test("buildContextPreview reports drift, invalid and unchanged from the policy comparison", () => {
  const rows = deriveContextPolicy({
    policy,
    models: [
      { route: "x/match", context: 1000000, maxOut: 128000 },
      { route: "x/drift", context: 272000, maxOut: 16384 },
      { route: "x/invalid", context: 1000000, maxOut: 128000 },
    ],
  });
  const checked = compareWithSettings(rows, {
    compaction: {
      reserveTokens: 16384,
      modelOverrides: {
        "x/match": { reserveTokens: 724000 },
        "x/drift": { reserveTokens: 999 },
        "x/invalid": { reserveTokens: 5000000 },
      },
    },
  });
  const preview = buildContextPreview({ checked });
  assert.equal(preview.surface, "pi settings compaction (context-policy)");
  assert.deepEqual(preview.backup, { available: true, pattern: "timestamped settings backup before atomic write" });
  assert.equal(preview.rollback, "restore backup file / re-apply previous derived policy");
  assert.equal(preview.quotaImpact, "none — local reserve arithmetic only, no provider/quota change");
  assert.equal(preview.unchangedCount, 1);
  assert.equal(preview.invalidCount, 1);
  assert.deepEqual(preview.changes.map((c) => [c.route, c.current, c.proposed, c.evidence]), [
    ["x/drift", 999, 16384, "drift"],
    ["x/invalid", 5000000, 724000, "invalid"],
  ]);
  assert.ok(preview.changes.every((c) => c.field === "compaction.modelOverrides.reserveTokens" && c.reason.length > 0));
  // The ({rows, settings}) form takes the same comparison from context-policy:
  // with only the global reserve installed, every valid row still gains an
  // explicit override on --apply, so nothing is unchanged in the file diff.
  const fromRows = buildContextPreview({ rows, settings: { compaction: { reserveTokens: 16384 } } });
  assert.equal(fromRows.unchangedCount, 0);
  assert.match(fromRows.changes.find((c) => c.route === "x/drift").reason, /explicit per-model override/);
  // An invalid global reserve with no override is not removed by --apply.
  const tinyRows = deriveContextPolicy({ policy, models: [{ route: "x/tiny", context: 1000, maxOut: 100 }] });
  const tinySettings = { compaction: { reserveTokens: 5000000 } };
  const tinyChecked = compareWithSettings(tinyRows, tinySettings);
  assert.equal(tinyChecked[0].state, "invalid");
  const tinyPreview = buildContextPreview({ checked: tinyChecked, settings: tinySettings });
  assert.equal(tinyPreview.changes.length, 0, "apply writes nothing for an invalid global reserve");
  assert.equal(tinyPreview.warnings.length, 1);
  assert.equal(tinyPreview.warnings[0].route, "x/tiny");
  assert.equal(tinyPreview.warnings[0].current, 5000000);
  assert.match(tinyPreview.warnings[0].reason, /global reserve, which --apply does not change/);
  const text = formatContextPreview(preview);
  assert.match(text, /surface: pi settings compaction \(context-policy\)/);
  assert.match(text, /x\/drift compaction\.modelOverrides\.reserveTokens: 999 -> 16384 \(drift\)/);
  assert.match(text, /rollback: restore backup file/);
});

test("buildContextPreview proposes removal for an invalid override with no derived reserve", () => {
  const rows = deriveContextPolicy({ policy, models: [{ route: "x/tiny", context: 1000, maxOut: 100 }] });
  const checked = compareWithSettings(rows, { compaction: { modelOverrides: { "x/tiny": { reserveTokens: 2000 } } } });
  const preview = buildContextPreview({ checked });
  assert.equal(preview.invalidCount, 1);
  assert.equal(preview.changes[0].proposed, null);
  assert.match(preview.changes[0].reason, /removed/);
});

test("buildRoutingPreview diffs desired assignments against the saved routes", () => {
  const desired = [
    { agent: "gentle-ai-worker", role: "developer", projected: { model: "p/new", thinking: "high" }, gentle: { model: "p/old", thinking: "low", source: "saved" }, status: "mismatch" },
    { agent: "jd-judge-a", role: "reviewer", projected: { model: "p/same", thinking: "high" }, gentle: { model: "p/same", thinking: "high", source: "definition" }, status: "match" },
    { agent: "orphan", role: "no-such-role", projected: null, gentle: { model: null }, status: "no-route" },
  ];
  const preview = buildRoutingPreview({
    current: {
      "gentle-ai-worker": { model: "p/old", thinking: "low" },
      "jd-judge-a": { model: "p/same", thinking: "high" },
    },
    desired,
  });
  assert.equal(preview.surface, "gentle-pi models.json role assignments");
  assert.deepEqual(preview.backup, { available: true, pattern: ".bak sibling created on apply" });
  assert.equal(preview.rollback, "restore .bak");
  assert.equal(preview.unchangedCount, 1);
  assert.equal(preview.changes.length, 1);
  const [change] = preview.changes;
  assert.equal(change.agent, "gentle-ai-worker");
  assert.equal(change.role, "developer");
  assert.equal(change.currentModel, "p/old:low");
  assert.equal(change.proposedModel, "p/new:high");
  // agent-routing computes no quota impact per assignment: never invent one.
  assert.equal(change.quotaImpact, "unknown — see quota command");
  assert.match(formatRoutingPreview(preview), /gentle-ai-worker \(developer\): p\/old:low -> p\/new:high/);
});

test("buildRoutingPreview flags effort normalization as a change even with the same route", () => {
  const preview = buildRoutingPreview({
    current: { a: { model: "p/same", effort: "high", stale: true } },
    desired: [{ agent: "a", role: "r", projected: { model: "p/same", thinking: null }, status: "match" }],
  });
  assert.equal(preview.changes.length, 1);
  assert.equal(preview.unchangedCount, 0);
  assert.match(preview.changes[0].reason, /rewrites the saved entry/);
});

test("buildRoutingPreview keeps a quota impact carried by the desired entry", () => {
  const preview = buildRoutingPreview({
    current: {},
    desired: [{ agent: "a", role: "r", proposedModel: "p/new", quotaImpact: "quota: plan X window" }],
  });
  assert.equal(preview.changes[0].currentModel, null);
  assert.equal(preview.changes[0].quotaImpact, "quota: plan X window");
});

// Hermetic pi --list-models stand-in (PI_BIN): preflight parseModelList
// reads this table; without it a CI host with no pi binary discovers no
// models and context-policy exits 2 (no-models), which is not what this
// zero-write test is about.
function fakePi(dir) {
  const bin = join(dir, "fake-pi.mjs");
  writeFileSync(bin, [
    "#!/usr/bin/env node",
    "if (!process.argv.includes('--list-models')) process.exit(2);",
    "console.log([",
    "  'provider model context max-out thinking images',",
    "  'cliproxyapi kimi-k3 1000000 16450 yes no',",
    "  'cliproxyapi gemini-3-flash 1050000 65550 yes no',",
    "].join('\\n'));",
    "",
  ].join("\n"));
  chmodSync(bin, 0o755);
  return bin;
}

test("context-policy --preview writes nothing: fixture bytes and mtime unchanged, no backup", (t) => {
  if (process.platform === "win32") { t.skip("POSIX fake-pi fixture"); return; }
  const dir = mkdtempSync(join(tmpdir(), "mf09-context-"));
  try {
    const settingsDir = join(dir, "settings");
    mkdirSync(settingsDir, { recursive: true });
    const piBin = fakePi(dir);
    const settings = join(settingsDir, "settings.json");
    writeFileSync(settings, `${JSON.stringify({ compaction: { reserveTokens: 16384 } }, null, 2)}\n`);
    const before = { sha: sha(settings), mtimeMs: statSync(settings).mtimeMs };
    const result = spawnSync(process.execPath, [join(ROOT, "scripts/context-policy.mjs"), "--preview", "--settings", settings], {
      cwd: ROOT,
      encoding: "utf8",
      timeout: 180_000,
      env: { ...process.env, PI_BIN: piBin, PI_MODEL_PREFLIGHT_CACHE: join(dir, "cache", "preflight.json") },
    });
    assert.ok(result.status === 0 || result.status === 1, `preview exit ${result.status}: ${result.stderr}`);
    assert.match(result.stdout, /surface: pi settings compaction \(context-policy\)/);
    assert.match(result.stdout, /backup: available/);
    assert.match(result.stdout, /rollback: restore backup file/);
    assert.equal(sha(settings), before.sha);
    assert.equal(statSync(settings).mtimeMs, before.mtimeMs);
    assert.deepEqual(readdirSync(settingsDir).sort(), ["settings.json"], "no backup file created");
    // --preview --json carries the structured preview and stays read-only.
    const jsonResult = spawnSync(process.execPath, [join(ROOT, "scripts/context-policy.mjs"), "--preview", "--json", "--settings", settings], {
      cwd: ROOT,
      encoding: "utf8",
      timeout: 180_000,
      env: { ...process.env, PI_BIN: piBin, PI_MODEL_PREFLIGHT_CACHE: join(dir, "cache", "preflight.json") },
    });
    assert.ok(jsonResult.status === 0 || jsonResult.status === 1, `preview --json exit ${jsonResult.status}`);
    const parsed = JSON.parse(jsonResult.stdout);
    assert.equal(parsed.preview.surface, "pi settings compaction (context-policy)");
    assert.equal(sha(settings), before.sha);
    assert.deepEqual(readdirSync(settingsDir).sort(), ["settings.json"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("context-policy --preview --apply exits 2 and writes nothing", () => {
  const dir = mkdtempSync(join(tmpdir(), "mf09-context-conflict-"));
  try {
    const settings = join(dir, "settings.json");
    writeFileSync(settings, '{"compaction":{"reserveTokens":16384}}\n');
    const before = sha(settings);
    const result = spawnSync(process.execPath, [join(ROOT, "scripts/context-policy.mjs"), "--preview", "--apply", "--settings", settings], { cwd: ROOT, encoding: "utf8", timeout: 60_000 });
    assert.equal(result.status, 2, result.stderr || result.stdout);
    assert.match(result.stderr, /--preview and --apply cannot be combined/);
    assert.equal(sha(settings), before);
    assert.deepEqual(readdirSync(dir), ["settings.json"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function routingFixture() {
  const dir = mkdtempSync(join(tmpdir(), "mf09-routing-"));
  const home = join(dir, "home");
  const piDir = join(dir, "pi");
  const configHome = join(dir, "gentle");
  const work = join(dir, "work");
  mkdirSync(join(piDir, "pi-ext-roles", "roles"), { recursive: true });
  mkdirSync(configHome, { recursive: true });
  mkdirSync(work, { recursive: true });
  writeFileSync(join(piDir, "pi-ext-roles", "settings.json"), JSON.stringify({ modelAliases: { "developer-model": "p/new:high" } }));
  writeFileSync(join(piDir, "pi-ext-roles", "roles", "developer.md"), "---\nmodel: developer-model\n---\n");
  const models = join(configHome, "models.json");
  writeFileSync(models, `${JSON.stringify({ "gentle-ai-worker": { model: "p/old", thinking: "low" } }, null, 2)}\n`);
  const env = { ...process.env, HOME: home, PI_CODING_AGENT_DIR: piDir, GENTLE_PI_CONFIG_HOME: configHome };
  delete env.PI_MODEL_PREFLIGHT_CACHE;
  return { dir, configHome, models, work, env };
}

test("agent-routing --preview writes nothing: models.json unchanged and no .bak created", () => {
  const fx = routingFixture();
  try {
    const before = { sha: sha(fx.models), mtimeMs: statSync(fx.models).mtimeMs };
    const result = spawnSync(process.execPath, [join(ROOT, "scripts/agent-routing.mjs"), "--preview"], { cwd: fx.work, encoding: "utf8", timeout: 60_000, env: fx.env });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /surface: gentle-pi models\.json role assignments/);
    assert.match(result.stdout, /gentle-ai-worker \(developer\): p\/old:low -> p\/new:high/);
    assert.match(result.stdout, /quotaImpact=unknown — see quota command/);
    assert.match(result.stdout, /backup: available — \.bak sibling created on apply/);
    assert.equal(sha(fx.models), before.sha);
    assert.equal(statSync(fx.models).mtimeMs, before.mtimeMs);
    assert.deepEqual(readdirSync(fx.configHome).sort(), ["models.json"], "no .bak sibling created");
    assert.ok(!readdirSync(fx.configHome).some((name) => name.includes(".bak")), result.stdout);

    const jsonResult = spawnSync(process.execPath, [join(ROOT, "scripts/agent-routing.mjs"), "--preview", "--json"], { cwd: fx.work, encoding: "utf8", timeout: 60_000, env: fx.env });
    assert.equal(jsonResult.status, 0, jsonResult.stderr);
    const parsed = JSON.parse(jsonResult.stdout);
    assert.equal(parsed.preview.surface, "gentle-pi models.json role assignments");
    // Both developer-mapped agents (gentle-ai-worker, jd-fix-agent) would change.
    assert.equal(parsed.preview.changes.length, 2);
    assert.deepEqual(parsed.preview.changes.map((c) => c.agent).sort(), ["gentle-ai-worker", "jd-fix-agent"]);
    assert.equal(parsed.desired["gentle-ai-worker"].model, "p/new");
    assert.equal(sha(fx.models), before.sha);
    assert.deepEqual(readdirSync(fx.configHome).sort(), ["models.json"]);
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test("agent-routing --preview --apply exits 2 and writes nothing", () => {
  const fx = routingFixture();
  try {
    const before = sha(fx.models);
    const result = spawnSync(process.execPath, [join(ROOT, "scripts/agent-routing.mjs"), "--preview", "--apply"], { cwd: fx.work, encoding: "utf8", timeout: 60_000, env: fx.env });
    assert.equal(result.status, 2, result.stderr || result.stdout);
    assert.match(result.stderr, /--preview and --apply cannot be combined/);
    assert.equal(sha(fx.models), before);
    assert.deepEqual(readdirSync(fx.configHome).sort(), ["models.json"]);
    assert.ok(existsSync(fx.models));
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});
