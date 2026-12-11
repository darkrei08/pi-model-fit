#!/usr/bin/env node
import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { COMMANDS, SHELLS } from "./lib/command-registry.mjs";

const bin = join(import.meta.dirname, "model-fit.mjs");
const run = (args) => spawnSync(process.execPath, [bin, ...args], { encoding: "utf8", timeout: 60_000 });

test("--help lists the six primary commands; --help advanced lists the whole tree", () => {
  const r = run(["--help"]);
  assert.equal(r.status, 0);
  for (const name of ["status", "refresh", "fit", "doctor", "bench", "report"]) assert.ok(r.stdout.includes(name), name);
  assert.match(r.stdout, /Primary commands:/);
  assert.doesNotMatch(r.stdout, /^  quota\s/m);
  const all = run(["--help", "advanced"]);
  assert.equal(all.status, 0);
  for (const c of COMMANDS) assert.ok(all.stdout.includes(c.name), c.name);
});

test("--version reads the version from package.json", () => {
  const pkg = JSON.parse(readFileSync(join(import.meta.dirname, "..", "package.json"), "utf8"));
  const r = run(["--version"]);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), `model-fit ${pkg.version}`);
  assert.equal(pkg.bin?.["model-fit"], "./scripts/model-fit.mjs");
});

test("unknown command and bare group exit 2 with usage on stderr only", () => {
  const r = run(["nosuchcommand"]);
  assert.equal(r.status, 2);
  assert.equal(r.stdout, "");
  assert.match(r.stderr, /Usage: model-fit/);

  const g = run(["models"]);
  assert.equal(g.status, 2);
  assert.match(g.stderr, /choose one of models list, models inspect, models compare/);
});

test("per-command --help exits 0 without running the delegate", () => {
  const r = run(["doctor", "--help"]);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /doctor\.mjs/);
});

test("completions for all four shells exit 0 and contain every command", () => {
  for (const shell of SHELLS) {
    const r = run(["completions", shell]);
    assert.equal(r.status, 0, shell);
    for (const c of COMMANDS) assert.ok(r.stdout.includes(c.name), `${shell} missing ${c.name}`);
  }
  assert.equal(run(["completions", "tcsh"]).status, 2);
});

test("deferred restore exits 2 and stays machine-readable with --json", () => {
  const r = run(["restore"]);
  assert.equal(r.status, 2);
  assert.equal(r.stdout, "");
  assert.match(r.stderr, /not yet implemented/);

  const j = run(["restore", "--json"]);
  assert.equal(j.status, 2);
  assert.equal(JSON.parse(j.stdout).error, "not-implemented");
});

test("--apply on a read-only command exits 2", () => {
  const r = run(["doctor", "--apply"]);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--apply is only valid on apply commands/);
});

test("doctor --no-network delegates for real and emits parseable JSON", () => {
  const r = run(["doctor", "--no-network", "--json"]);
  assert.equal(r.status, 0);
  const parsed = JSON.parse(r.stdout);
  assert.ok(Array.isArray(parsed.results));
  assert.ok(parsed.verdict);
});

test("report tails: bare/latest succeed, bogus and --diff exit 2 (PR #191 review #1)", () => {
  for (const args of [["report"], ["report", "latest"]]) {
    const r = run(args);
    assert.equal(r.status, 0, args.join(" "));
  }
  const bogus = run(["report", "bogus"]);
  assert.equal(bogus.status, 2);
  assert.equal(bogus.stdout, "");
  assert.match(bogus.stderr, /unknown subcommand bogus/);
  const diff = run(["report", "--diff", "models"]);
  assert.equal(diff.status, 2);
  assert.equal(diff.stdout, "");
  assert.match(diff.stderr, /unsupported flag --diff/);
});

test("status --view value validation at the entrypoint (PR #191 review #2)", () => {
  for (const args of [["status", "--view"], ["status", "--view="], ["status", "--view", "nope"]]) {
    const r = run(args);
    assert.equal(r.status, 2, args.join(" "));
    assert.equal(r.stdout, "");
    assert.match(r.stderr, /--view/);
  }
  const ok = run(["status", "--view", "quota", "--json"]);
  assert.equal(ok.status, 0);
  assert.equal(JSON.parse(ok.stdout).capturedAt !== undefined, true);
});
