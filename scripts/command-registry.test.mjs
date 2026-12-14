#!/usr/bin/env node
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  COMMANDS,
  SHELLS,
  completions,
  formatHelp,
  groupHint,
  positionals,
  resolveCommand,
  runCommand,
} from "./lib/command-registry.mjs";

const byName = (name) => COMMANDS.find((c) => c.name === name);
const collector = () => {
  const out = [];
  const err = [];
  return { out, err, deps: { writeOut: (t) => out.push(t), writeErr: (t) => err.push(t) } };
};
function fakeExec(status = 0) {
  const calls = [];
  const execImpl = (file, args) => {
    calls.push({ file, args });
    if (status !== 0) { const e = new Error("exit"); e.status = status; throw e; }
    return { status: 0 };
  };
  return { calls, execImpl };
}
const fakeSnapshot = async () => ({
  inventory: {
    loggedInProviders: ["openai-codex"],
    harnesses: { pi: true },
    roles: [{ role: "developer" }],
    aliases: { dev: {} },
    modelsMetadata: {
      "openai-codex/gpt-x": { provider: "openai-codex", model: "gpt-x", context: "1M", maxOut: "128K", thinking: true, images: true },
      "anthropic/gpt-x": { provider: "anthropic", model: "gpt-x", context: "200K", maxOut: "64K", thinking: true, images: true },
      "google/gemini-y": { provider: "google", model: "gemini-y", context: "2M", maxOut: "64K", thinking: false, images: false },
    },
  },
  preflight: {
    probe: { status: "ok", modelCount: 128 },
    generatedAt: "2026-12-10T00:00:00.000Z",
    matrix: { a: { state: "ready" }, b: { state: "unavailable" } },
    cache: { path: "/tmp/preflight.json", hit: true },
  },
});

test("registry covers the proposed tree with one canonical spelling each", () => {
  const expected = ["status", "doctor", "models list", "models inspect", "models compare", "fit", "fit explain", "fit select", "explain", "routes list", "routes check", "routes preview", "routes plan", "routes apply", "roles list", "roles recommend", "roles snapshot", "quota", "usage", "usage audit", "context check", "context plan", "context preview", "context apply", "context explain", "cache status", "cache audit", "research", "sources check", "bench", "report latest", "refresh", "restore", "completions"];
  assert.deepEqual(COMMANDS.map((c) => c.name), expected);
  assert.equal(new Set(COMMANDS.map((c) => c.name)).size, expected.length);
  for (const c of COMMANDS) assert.ok(c.description.length > 0 && Array.isArray(c.aliases), c.name);
  assert.deepEqual(COMMANDS.filter((c) => c.applyCapable).map((c) => c.name), ["fit select", "routes apply", "context apply"]);
});

test("resolveCommand prefers the longest (two-word) match", () => {
  assert.equal(resolveCommand(["models", "list", "--json"]).command.name, "models list");
  assert.equal(resolveCommand(["models", "list"]).consumed, 2);
  assert.equal(resolveCommand(["usage"]).command.name, "usage");
  assert.equal(resolveCommand(["usage", "audit"]).command.name, "usage audit");
  assert.equal(resolveCommand(["models"]), null);
  assert.equal(resolveCommand(["nope"]), null);
  assert.match(groupHint(["models"]), /models list/);
});

test("help lists every command in advanced mode and marks deferred ones; default shows six primaries only", () => {
  const help = formatHelp({ advanced: true });
  for (const c of COMMANDS) assert.ok(help.includes(c.name), c.name);
  assert.match(help, /restore.*\(deferred\)/);
  assert.match(help, /routes apply.*writes only with --apply/);
  const primaryOnly = formatHelp();
  assert.doesNotMatch(primaryOnly, /^  quota\s/m);
  assert.match(primaryOnly, /Primary commands:/);
});

test("completions for every shell are generated from the registry", () => {
  for (const shell of SHELLS) {
    const text = completions(shell);
    for (const c of COMMANDS) assert.ok(text.includes(c.name), `${shell} missing ${c.name}`);
  }
  assert.throws(() => completions("tcsh"), /unknown shell/);
  // Shape guards the name-presence checks above cannot see (GGA round 1).
  assert.ok(completions("bash").includes("COMPREPLY=("));
  assert.ok(!completions("bash").includes("COMPREply=("));
  assert.ok(!completions("zsh").includes(":(("));
});

test("positionals skip flags and their values", () => {
  assert.deepEqual(positionals(["--width", "80", "abc", "--days", "7", "gpt-x", "--json", "--session=/tmp/s.jsonl"]), ["abc", "gpt-x"]);
});

test("doctor delegation passes flags through untouched and preserves exit codes", async () => {
  const { calls, execImpl } = fakeExec(0);
  const c = collector();
  const code = await runCommand({ command: byName("doctor"), args: ["--no-network", "--json"], deps: { ...c.deps, execImpl } });
  assert.equal(code, 0);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].args[0].endsWith("doctor.mjs"));
  assert.deepEqual(calls[0].args.slice(1), ["--no-network", "--json"]);

  const failing = fakeExec(1);
  const code1 = await runCommand({ command: byName("doctor"), args: [], deps: { ...collector().deps, execImpl: failing.execImpl } });
  assert.equal(code1, 1);
});

test("routes apply writes nothing without --apply and passes it through with it", async () => {
  const noApply = fakeExec(0);
  const c1 = collector();
  assert.equal(await runCommand({ command: byName("routes apply"), args: ["--table"], apply: false, deps: { ...c1.deps, execImpl: noApply.execImpl } }), 0);
  assert.deepEqual(noApply.calls[0].args.slice(1), ["--table"]);
  assert.match(c1.err.join(""), /no writes were made/);

  const withApply = fakeExec(0);
  const c2 = collector();
  assert.equal(await runCommand({ command: byName("routes apply"), args: [], apply: true, deps: { ...c2.deps, execImpl: withApply.execImpl } }), 0);
  assert.deepEqual(withApply.calls[0].args.slice(1), ["--apply"]);
  assert.equal(c2.err.join(""), "");
});

test("context apply without --apply delegates --check and never --apply", async () => {
  const { calls, execImpl } = fakeExec(0);
  const c = collector();
  assert.equal(await runCommand({ command: byName("context apply"), args: [], apply: false, deps: { ...c.deps, execImpl } }), 0);
  assert.deepEqual(calls[0].args.slice(1), ["--check"]);
  assert.match(c.err.join(""), /no writes were made/);
});

test("context/routing preview delegate --preview read-only and reject --apply", async () => {
  for (const name of ["context preview", "routes preview"]) {
    const cmd = byName(name);
    assert.equal(cmd.readOnly, true, name);
    assert.notEqual(cmd.applyCapable, true, name);
    const a = fakeExec(0);
    const c1 = collector();
    assert.equal(await runCommand({ command: cmd, args: [], deps: { ...c1.deps, execImpl: a.execImpl } }), 0);
    assert.deepEqual(a.calls[0].args.slice(1), ["--preview"], name);
    const b = fakeExec(0);
    const c2 = collector();
    assert.equal(await runCommand({ command: cmd, args: ["--json"], deps: { ...c2.deps, execImpl: b.execImpl } }), 0);
    assert.deepEqual(b.calls[0].args.slice(1), ["--json", "--preview"], name);
    const d = fakeExec(0);
    const c3 = collector();
    assert.equal(await runCommand({ command: cmd, args: [], apply: true, deps: { ...c3.deps, execImpl: d.execImpl } }), 2);
    assert.equal(d.calls.length, 0, name);
  }
});

test("--apply on a non-apply command fails with 2 and never delegates", async () => {
  const { calls, execImpl } = fakeExec(0);
  const c = collector();
  assert.equal(await runCommand({ command: byName("doctor"), args: [], apply: true, deps: { ...c.deps, execImpl } }), 2);
  assert.equal(calls.length, 0);
});

test("injected delegate flags apply only when the user did not choose a format", async () => {
  const a = fakeExec(0);
  await runCommand({ command: byName("roles list"), args: [], deps: { ...collector().deps, execImpl: a.execImpl } });
  assert.deepEqual(a.calls[0].args.slice(1), ["--table"]);

  const b = fakeExec(0);
  await runCommand({ command: byName("roles list"), args: ["--json"], deps: { ...collector().deps, execImpl: b.execImpl } });
  assert.deepEqual(b.calls[0].args.slice(1), ["--json"]);

  const d = fakeExec(0);
  await runCommand({ command: byName("refresh"), args: ["--json"], deps: { ...collector().deps, execImpl: d.execImpl } });
  assert.deepEqual(d.calls[0].args.slice(1), ["--json", "--refresh"]);
});

test("deferred commands never delegate, exit 2, and stay machine-readable with --json", async () => {
  const { calls, execImpl } = fakeExec(0);
  const c1 = collector();
  assert.equal(await runCommand({ command: byName("restore"), args: [], deps: { ...c1.deps, execImpl } }), 2);
  assert.match(c1.err.join(""), /not yet implemented/);
  assert.equal(c1.out.join(""), "");

  const c2 = collector();
  assert.equal(await runCommand({ command: byName("restore"), args: [], json: true, deps: { ...c2.deps, execImpl } }), 2);
  const parsed = JSON.parse(c2.out.join(""));
  assert.equal(parsed.error, "not-implemented");
  assert.equal(parsed.command, "restore");
  assert.equal(calls.length, 0);
});

test("models inspect resolves a unique suffix and refuses ambiguity", async () => {
  const c1 = collector();
  assert.equal(await runCommand({ command: byName("models inspect"), args: ["gemini-y"], json: true, deps: { ...c1.deps, getSnapshot: fakeSnapshot } }), 0);
  assert.equal(JSON.parse(c1.out.join("")).id, "google/gemini-y");

  const c2 = collector();
  assert.equal(await runCommand({ command: byName("models inspect"), args: ["gpt-x"], deps: { ...c2.deps, getSnapshot: fakeSnapshot } }), 1);
  assert.match(c2.err.join(""), /ambiguous/);

  const c3 = collector();
  assert.equal(await runCommand({ command: byName("models inspect"), args: [], deps: { ...c3.deps, getSnapshot: fakeSnapshot } }), 2);
});

test("models compare returns both rows as one JSON document", async () => {
  const c = collector();
  assert.equal(await runCommand({ command: byName("models compare"), args: ["openai-codex/gpt-x", "google/gemini-y"], json: true, deps: { ...c.deps, getSnapshot: fakeSnapshot } }), 0);
  const parsed = JSON.parse(c.out.join(""));
  assert.equal(parsed.a.context, "1M");
  assert.equal(parsed.b.context, "2M");
});

test("bare report resolves to report latest (CMIAR-13 primary six)", async () => {
  assert.equal(resolveCommand(["report"]).command.name, "report latest");
  assert.equal(resolveCommand(["report"]).consumed, 1);
  assert.equal(resolveCommand(["report", "latest"]).command.name, "report latest");
  assert.equal(resolveCommand(["report", "latest"]).consumed, 2);
  // Resolver still maps the bare alias; the handler rejects unknown tails (exit 2 below).
  assert.equal(resolveCommand(["report", "bogus"]).command.name, "report latest");
  assert.match(groupHint(["report"]), /report latest/);
  const dir = mkdtempSync(join(tmpdir(), "mf-report-tail-"));
  try {
    writeFileSync(join(dir, "2026-01-01.md"), "ok\n");
    for (const [args, needle] of [[["bogus"], /unknown subcommand bogus/], [["--diff", "models"], /unsupported flag --diff/], [["--diff=models"], /unsupported flag --diff/]]) {
      const c = collector();
      assert.equal(await runCommand({ command: byName("report latest"), args, deps: { ...c.deps, reportsDir: dir } }), 2, args.join(" "));
      assert.match(c.err.join(""), needle);
      assert.equal(c.out.join(""), "");
    }
    const ok = collector();
    assert.equal(await runCommand({ command: byName("report latest"), args: [], deps: { ...ok.deps, reportsDir: dir } }), 0);
    assert.equal(ok.out.join(""), "ok\n");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("status --view quota/routes/candidates/usage compose over existing delegates; unknown view exits 2", async () => {
  const docs = {
    "quota.mjs": { capturedAt: "2026-12-11", domains: { "openai-codex": { plan: "plus", kind: "opaque", accounts: 2, chokepoint: false } }, roles: [{ role: "developer", domain: "openai-codex", model: "gpt-x", allowance: { kind: "opaque", monthlyUsd: null } }] },
    "agent-routing.mjs": { routingMode: "saved", unmapped: [], rows: [{ agent: "a1", role: "developer", status: "match", projected: { model: "gpt-x:high" }, gentle: { model: "gpt-x:high" } }] },
    "matrix.mjs": { capturedAt: "2026-12-11", speedCapturedAt: null, evidence: "e", rows: [{ role: "developer", route: "cliproxyapi/gpt-x", effort: "high", domain: "openai-codex", plan: "plus" }] },
    "usage.mjs": { days: 30, entries: 42, routes: [{}], domains: { "openai-codex": {} }, planFit: [{ domain: "openai-codex", plan: "plus", kind: "opaque", cell5h: "1M tok / opaque", cellWeek: "2M tok / opaque" }] },
  };
  const execImpl = (_file, argv) => {
    const script = argv.find((a) => docs[a.split("/").at(-1)] !== undefined)?.split("/").at(-1);
    assert.ok(script, `unexpected delegate ${argv.join(" ")}`);
    return { stdout: JSON.stringify(docs[script]) };
  };
  for (const view of ["quota", "routes", "candidates", "usage"]) {
    const c = collector();
    assert.equal(await runCommand({ command: byName("status"), args: ["--view", view], json: true, deps: { ...c.deps, execImpl } }), 0, view);
    const doc = JSON.parse(c.out.join(""));
    if (view === "quota") assert.equal(doc.capturedAt, "2026-12-11");
    if (view === "candidates") assert.equal(doc.rows[0].route, "cliproxyapi/gpt-x");
    if (view === "usage") assert.equal(doc.entries, 42);
  }
  const bad = collector();
  assert.equal(await runCommand({ command: byName("status"), args: ["--view", "nope"], deps: { ...bad.deps, execImpl } }), 2);
  assert.match(bad.err.join(""), /unknown --view nope/);
  for (const args of [["--view"], ["--view="], ["--view", "--json"]]) {
    const c = collector();
    assert.equal(await runCommand({ command: byName("status"), args, deps: { ...c.deps, execImpl } }), 2, args.join(" "));
    assert.match(c.err.join(""), /--view requires a value/);
    assert.equal(c.out.join(""), "");
  }
  // Text mode renders the view header; delegate failure propagates its exit code.
  const txt = collector();
  assert.equal(await runCommand({ command: byName("status"), args: ["--view", "quota"], deps: { ...txt.deps, execImpl } }), 0);
  assert.match(txt.out.join(""), /status quota: capturedAt=2026-12-11/);
  const failing = (f, a) => { const e = new Error("boom"); e.status = 3; throw e; };
  const dc = collector();
  assert.equal(await runCommand({ command: byName("status"), args: ["--view", "quota"], deps: { ...dc.deps, execImpl: failing } }), 3);
  assert.match(dc.err.join(""), /delegate quota\.mjs failed/);
  const noSnapshot = collector();
  assert.equal(await runCommand({ command: byName("status"), args: [], json: true, deps: { ...noSnapshot.deps, getSnapshot: fakeSnapshot } }), 0);
});

test("status --view matrix delegates to matrix.mjs --views (JSON passthrough, text unchanged, failure propagates)", async () => {
  const matrixDoc = {
    evidence: "e",
    capturedAt: "2026-12-11",
    speedCapturedAt: null,
    rows: [{ role: "developer", route: "cliproxyapi/gpt-x" }],
    views: {
      taskClass: "Standard",
      intent: "routine",
      actual: [{ role: "developer", route: "cliproxyapi/gpt-x", view: "actual" }],
      proposal: [{ role: "developer", selectedRoute: "cliproxyapi/gpt-x" }],
      eligible: [{ role: "developer", route: "cliproxyapi/gpt-x", capacity: { category: "NOT_ESTIMABLE" } }],
    },
  };
  const matrixText = "Actual (task class: Standard, intent: routine)\n  developer cliproxyapi/gpt-x\nProposal\n  developer cliproxyapi/gpt-x\nEligible\n  developer cliproxyapi/gpt-x\n";
  const calls = [];
  const execImpl = (_file, argv) => {
    calls.push([...argv]);
    assert.equal(argv[0].split("/").at(-1), "matrix.mjs");
    return { stdout: argv.includes("--json") ? JSON.stringify(matrixDoc) : matrixText };
  };
  // JSON: spawn args carry --views --json and the document passes through untouched (additive top-level views).
  const jc = collector();
  assert.equal(await runCommand({ command: byName("status"), args: ["--view", "matrix"], json: true, deps: { ...jc.deps, execImpl } }), 0);
  assert.deepEqual(calls.at(-1).slice(1), ["--views", "--json"]);
  assert.deepEqual(JSON.parse(jc.out.join("")), matrixDoc);
  assert.equal(JSON.parse(jc.out.join("")).views.actual.length, 1);
  // Text: spawn args carry --views only and delegated text (three sections) is written unchanged.
  const tc = collector();
  assert.equal(await runCommand({ command: byName("status"), args: ["--view", "matrix"], deps: { ...tc.deps, execImpl } }), 0);
  assert.deepEqual(calls.at(-1).slice(1), ["--views"]);
  assert.equal(tc.out.join(""), matrixText);
  // Delegate failure propagates its exit code with the sibling error shape.
  const failing = () => { const e = new Error("boom"); e.status = 3; throw e; };
  const dc = collector();
  assert.equal(await runCommand({ command: byName("status"), args: ["--view", "matrix"], json: true, deps: { ...dc.deps, execImpl: failing } }), 3);
  assert.match(dc.err.join(""), /model-fit status: --view matrix delegate matrix\.mjs failed \(boom\)/);
  assert.equal(dc.out.join(""), "");
  const dt = collector();
  assert.equal(await runCommand({ command: byName("status"), args: ["--view", "matrix"], deps: { ...dt.deps, execImpl: failing } }), 3);
  assert.match(dt.err.join(""), /delegate matrix\.mjs failed/);
});

test("status composes inventory counts and the preflight summary", async () => {
  const c = collector();
  assert.equal(await runCommand({ command: byName("status"), args: [], json: true, deps: { ...c.deps, getSnapshot: fakeSnapshot } }), 0);
  const s = JSON.parse(c.out.join(""));
  assert.equal(s.probe, "ok");
  assert.equal(s.readyGroups, 1);
  assert.equal(s.roles, 1);
});

test("cache status reads the cache file without refreshing it", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-cache-"));
  try {
    const path = join(dir, "preflight.json");
    const now = Date.parse("2026-12-10T00:05:00.000Z");
    writeFileSync(path, JSON.stringify({ generatedAt: "2026-12-10T00:00:00.000Z", probe: { status: "ok", modelCount: 3 } }));
    const c1 = collector();
    assert.equal(await runCommand({ command: byName("cache status"), args: [], json: true, deps: { ...c1.deps, cachePath: path, now } }), 0);
    assert.equal(JSON.parse(c1.out.join("")).modelCount, 3);

    const c2 = collector();
    assert.equal(await runCommand({ command: byName("cache status"), args: [], deps: { ...c2.deps, cachePath: join(dir, "missing.json") } }), 1);
    assert.match(c2.out.join(""), /missing/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("report latest reads the newest dated report and ignores other files", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-reports-"));
  try {
    writeFileSync(join(dir, "2026-01-01.md"), "old\n");
    writeFileSync(join(dir, "2026-02-02.md"), "newest\n");
    writeFileSync(join(dir, "README.md"), "ignore me\n");
    const c = collector();
    assert.equal(await runCommand({ command: byName("report latest"), args: [], deps: { ...c.deps, reportsDir: dir } }), 0);
    assert.equal(c.out.join(""), "newest\n");

    // Clean no-report state (MF-06): dirs missing/empty is exit 0, not an error.
    const empty = collector();
    assert.equal(await runCommand({ command: byName("report latest"), args: [], deps: { ...empty.deps, reportsDir: join(dir, "none"), legacyReportsDir: join(dir, "none-legacy") } }), 0);
    assert.match(empty.err.join(""), /no report yet/);
    const emptyJson = collector();
    assert.equal(await runCommand({ command: byName("report latest"), args: [], json: true, deps: { ...emptyJson.deps, reportsDir: join(dir, "none"), legacyReportsDir: join(dir, "none-legacy") } }), 0);
    assert.equal(JSON.parse(emptyJson.out.join("")).state, "no-report");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("report latest falls back to legacy package reports and redacts path errors", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-reports-legacy-"));
  try {
    const legacy = join(dir, "legacy");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(legacy, { recursive: true });
    writeFileSync(join(legacy, "2026-03-03.md"), "legacy report\n");
    const c = collector();
    assert.equal(await runCommand({ command: byName("report latest"), args: [], deps: { ...c.deps, reportsDir: join(dir, "no-user"), legacyReportsDir: legacy } }), 0);
    assert.equal(c.out.join(""), "legacy report\n");

    // A reports path that is a file, not a dir: bounded error with path + code only.
    const notDir = join(dir, "a-file");
    writeFileSync(notDir, "x");
    const bad = collector();
    assert.equal(await runCommand({ command: byName("report latest"), args: [], deps: { ...bad.deps, reportsDir: notDir, legacyReportsDir: join(dir, "none") } }), 1);
    const errText = bad.err.join("");
    assert.match(errText, /ENOTDIR/);
    assert.match(errText, /a-file/);
    assert.doesNotMatch(errText, /PI_MODEL_FIT|TOKEN|SECRET/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("usage audit aggregates Beacon events in-process without writing", async () => {
  const now = Date.parse("2026-12-10T00:00:00.000Z");
  const events = [{
    timestamp: "2026-12-09T00:00:00.000Z", model: "gpt-x",
    harness: { name: "pi" }, session: { id: "s1" },
    gen_ai: { usage: { input_tokens: 100, output_tokens: 10, cache_read: { input_tokens: 5 }, cache_write: { input_tokens: 0 }, cost_usd: 0.25 } },
  }];
  const c = collector();
  assert.equal(await runCommand({ command: byName("usage audit"), args: ["--days", "7"], json: true, deps: { ...c.deps, readEvents: () => events, now } }), 0);
  const parsed = JSON.parse(c.out.join(""));
  assert.equal(parsed.models.length, 1);
  assert.equal(parsed.models[0].model, "gpt-x");
  assert.equal(parsed.models[0].costUsd, 0.25);
});

test("#232 fit explain forwards deps.quotaReservations like fit select (opaque admission gates unknown)", async () => {
  // Sentinel: opaque+admitted entry passes with NO reservations (pinned
  // #226 behavior) but must gate UNKNOWN when reservations arrive via
  // deps, and PASS with reservation evidence when they grant. If the
  // handler drops deps.quotaReservations, all three legs read pass with
  // no reservation evidence and the unknown/reservation assertions fail.
  const row = { role: "developer", route: "cliproxyapi/go/deepseek-v4.1-flash", effort: "high", domain: "opencode-go", plan: "Go", price: "-", tps: 182.1, coding: 56.6, floor: "n/a" };
  const execImpl = () => ({ stdout: JSON.stringify({ capturedAt: "2026-12-12T00:00:00.000Z", evidence: null, rows: [row] }) });
  const opaque = { kind: "opaque", entitlementVerified: true, acquiredInThisOperation: true, windows: [{ key: "5h", remainingPercent: 60 }] };
  const quotaGate = async (deps) => {
    const c = collector();
    const code = await runCommand({ command: byName("fit explain"), args: ["--intent", "fast-routine", "--role", "developer"], json: true, deps: { ...c.deps, execImpl, pins: {}, contextWindows: {}, quotaEvidenceByDomain: { "opencode-go": opaque }, ...deps } });
    assert.equal(code, 0);
    const doc = JSON.parse(c.out.join(""));
    return doc.candidates[0].gates.find((g) => g.gate === "quota-evidence");
  };
  const noReservations = await quotaGate({});
  assert.equal(noReservations.status, "pass", noReservations.evidence);
  for (const quotaReservations of [null, {}, "held:5"]) {
    const gate = await quotaGate({ quotaReservations });
    assert.equal(gate.status, "unknown", `${JSON.stringify(quotaReservations)}: ${gate.evidence}`);
  }
  const granted = await quotaGate({ quotaReservations: { heldPct: 5, activeAgents: 1 } });
  assert.equal(granted.status, "pass", granted.evidence);
  assert.match(granted.evidence, /reservation/);
});

test("#244-4 fit explain handler: deps-injected unmarked evidence defaults quotaFreshThisOperation false", async () => {
  const row = { role: "developer", route: "cliproxyapi/go/deepseek-v4.1-flash", effort: "high", domain: "opencode-go", plan: "Go", price: "-", tps: 182.1, coding: 56.6, floor: "n/a" };
  const execImpl = () => ({ stdout: JSON.stringify({ capturedAt: "2026-12-12T00:00:00.000Z", evidence: null, rows: [row] }) });
  const quotaGate = async (deps) => {
    const c = collector();
    const code = await runCommand({ command: byName("fit explain"), args: ["--intent", "fast-routine", "--role", "developer"], json: true, deps: { ...c.deps, execImpl, pins: {}, contextWindows: {}, quotaEvidenceByDomain: { "opencode-go": { remaining: 40, billingPool: "pool-a", billingPoolId: "pool-a", identityVerified: true } }, ...deps } });
    assert.equal(code, 0);
    return JSON.parse(c.out.join("")).candidates[0].gates.find((g) => g.gate === "quota-evidence");
  };
  assert.equal((await quotaGate({})).status, "unknown", "unmarked injected evidence is not same-operation fresh by default");
  assert.equal((await quotaGate({ quotaFreshThisOperation: true })).status, "pass", "explicit flag still honored");
});

test("#244-2 fit explain handler: supplied reservations without evidence map gate unknown (legacy pass kept)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-244-2-"));
  try {
    const row = { role: "developer", route: "cliproxyapi/go/deepseek-v4.1-flash", effort: "high", domain: "opencode-go", plan: "Go", price: "-", tps: 182.1, coding: 56.6, floor: "n/a" };
    const execImpl = () => ({ stdout: JSON.stringify({ capturedAt: "2026-12-12T00:00:00.000Z", evidence: null, rows: [row] }) });
    const quotaGate = async (deps) => {
      const c = collector();
      const code = await runCommand({ command: byName("fit explain"), args: ["--intent", "fast-routine", "--role", "developer"], json: true, deps: { ...c.deps, execImpl, pins: {}, contextWindows: {}, env: {}, snapshotPath: join(dir, "q.json"), provenanceFreshness: { reusableForRouting: true, state: "fresh", reason: "acquired-in-this-operation" }, ...deps } });
      assert.equal(code, 0);
      return JSON.parse(c.out.join("")).candidates[0].gates.find((g) => g.gate === "quota-evidence");
    };
    assert.equal((await quotaGate({})).status, "pass", "legacy no-reservations freshness pass preserved");
    for (const quotaReservations of [null, "held:5", { heldPct: 5, activeAgents: 1 }]) {
      const gate = await quotaGate({ quotaReservations });
      assert.equal(gate.status, "unknown", `${JSON.stringify(quotaReservations)}: ${gate.evidence}`);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("MI-R03 fit select --json exposes billingBoundariesByDomain projected from the spawned quota doc", async () => {
  const quotaDoc = {
    capturedAt: "2026-12-12",
    domains: {
      "opencode-go": { billingBoundary: "shared OpenCode Go key pool", kind: "opaque" },
      "openai-codex": { billingBoundary: "per-account Codex pool" },
      "no-boundary": { plan: "plus" },
      "non-string": { billingBoundary: 42 },
    },
    roles: [],
  };
  const row = { role: "developer", route: "cliproxyapi/go/deepseek-v4.1-flash", effort: "high", domain: "opencode-go", plan: "Go", price: "-", tps: 182.1, coding: 56.6, floor: "n/a" };
  const execImpl = (_file, argv) => {
    const script = String(argv[0]);
    const doc = script.endsWith("quota.mjs") ? quotaDoc : { capturedAt: "2026-12-12T00:00:00.000Z", evidence: null, rows: [row] };
    return { status: 0, stdout: JSON.stringify(doc) };
  };
  const c = collector();
  const code = await runCommand({
    command: byName("fit select"), args: ["--intent", "balanced-development"], json: true,
    deps: { ...c.deps, execImpl, pins: {}, provenance: { reusableForRouting: true, state: "fresh" }, contextWindows: {}, capabilitiesByRoute: {}, quotaEvidenceByDomain: {} },
  });
  assert.equal(code, 0);
  const parsed = JSON.parse(c.out.join(""));
  // String billingBoundary values only; missing/non-string domains omitted.
  assert.deepEqual(parsed.billingBoundariesByDomain, {
    "opencode-go": "shared OpenCode Go key pool",
    "openai-codex": "per-account Codex pool",
  });
});

test("MI-R03 fit explain --json exposes billingBoundariesByDomain from a best-effort quota spawn", async () => {
  const quotaDoc = {
    capturedAt: "2026-12-12",
    domains: {
      "opencode-go": { billingBoundary: "shared OpenCode Go key pool", kind: "opaque" },
      "no-boundary": { plan: "plus" },
    },
    roles: [],
  };
  const row = { role: "developer", route: "cliproxyapi/go/deepseek-v4.1-flash", effort: "high", domain: "opencode-go", plan: "Go", price: "-", tps: 182.1, coding: 56.6, floor: "n/a" };
  const matrixDoc = { capturedAt: "2026-12-12T00:00:00.000Z", evidence: null, rows: [row] };
  const execImpl = (_file, argv) => {
    const script = String(argv[0]);
    return { status: 0, stdout: JSON.stringify(script.endsWith("quota.mjs") ? quotaDoc : matrixDoc) };
  };
  const c = collector();
  const code = await runCommand({
    command: byName("fit explain"), args: ["--intent", "balanced-development"], json: true,
    deps: { ...c.deps, execImpl, pins: {}, contextWindows: {}, quotaEvidenceByDomain: {} },
  });
  assert.equal(code, 0);
  assert.deepEqual(JSON.parse(c.out.join("")).billingBoundariesByDomain, { "opencode-go": "shared OpenCode Go key pool" });

  // Quota spawn failure never fails explain: field is {} and output succeeds.
  const failingQuota = (_file, argv) => {
    if (String(argv[0]).endsWith("quota.mjs")) { const e = new Error("quota boom"); e.status = 1; throw e; }
    return { status: 0, stdout: JSON.stringify(matrixDoc) };
  };
  const c2 = collector();
  const code2 = await runCommand({
    command: byName("fit explain"), args: ["--intent", "balanced-development"], json: true,
    deps: { ...c2.deps, execImpl: failingQuota, pins: {}, contextWindows: {}, quotaEvidenceByDomain: {} },
  });
  assert.equal(code2, 0);
  assert.deepEqual(JSON.parse(c2.out.join("")).billingBoundariesByDomain, {});
});

test("sources check reports catalog statuses and fails when none is ok", async () => {
  const ok = async () => ({
    modelsDev: { name: "models.dev", status: "ok", records: 3 },
    litellm: { name: "LiteLLM", status: "unavailable", records: 0, error: "boom" },
    piDev: { name: "Pi.dev", status: "ok", records: 2 },
  });
  const c1 = collector();
  assert.equal(await runCommand({ command: byName("sources check"), args: [], json: true, deps: { ...c1.deps, loadCatalogs: ok } }), 0);
  assert.equal(JSON.parse(c1.out.join("")).length, 3);

  const down = async () => ({
    modelsDev: { status: "unavailable", records: 0 }, litellm: { status: "unavailable", records: 0 }, piDev: { status: "unavailable", records: 0 },
  });
  const c2 = collector();
  assert.equal(await runCommand({ command: byName("sources check"), args: [], deps: { ...c2.deps, loadCatalogs: down } }), 1);
});
