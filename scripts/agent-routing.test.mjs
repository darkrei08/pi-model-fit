#!/usr/bin/env node
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  buildRoutingReport,
  collectAgentRoutes,
  computeDesiredAssignments,
  effectiveGentleRoute,
  effectiveSavedRouting,
  mergeSaved,
  parseRoute,
  projectEntry,
  readProfilePins,
  readProfilesStore,
  renderTable,
  resolveAliasTarget,
  resolveProfileRouting,
  resolveRoleRoute,
} from "./agent-routing.mjs";

const aliases = {
  "reviewer-model": "cliproxyapi/gemini-4-hydrogen-xhigh",
  "developer-model": "opencode-go/deepseek-v4.1-flash:high",
  indirect: "developer-model",
};

test("parseRoute keeps a route without effort intact", () => {
  assert.deepEqual(parseRoute("cliproxyapi/gemini-4-hydrogen-xhigh"), { model: "cliproxyapi/gemini-4-hydrogen-xhigh", thinking: null });
  assert.deepEqual(parseRoute("opencode-go/deepseek-v4.1-flash:xhigh"), { model: "opencode-go/deepseek-v4.1-flash", thinking: "xhigh" });
});

test("resolveAliasTarget follows alias chains and keeps the outermost effort", () => {
  assert.deepEqual(resolveAliasTarget(aliases, "developer-model"), { model: "opencode-go/deepseek-v4.1-flash", thinking: "high" });
  assert.deepEqual(resolveAliasTarget(aliases, "indirect"), { model: "opencode-go/deepseek-v4.1-flash", thinking: "high" });
  assert.equal(resolveAliasTarget(aliases, "missing-model"), null);
  assert.equal(resolveAliasTarget({ "loop-model": "loop-model" }, "loop-model"), null);
});

test("resolveRoleRoute strips an explicit effort before the alias lookup, and that effort wins", () => {
  assert.deepEqual(resolveRoleRoute(aliases, "developer-model:low"), { model: "opencode-go/deepseek-v4.1-flash", thinking: "low" });
  assert.deepEqual(resolveRoleRoute(aliases, "developer-model"), { model: "opencode-go/deepseek-v4.1-flash", thinking: "high" });
  assert.deepEqual(resolveRoleRoute(aliases, "sre-model"), null);
  assert.deepEqual(resolveRoleRoute(aliases, "opencode-go/deepseek-v4-pro:high"), { model: "opencode-go/deepseek-v4-pro", thinking: "high" });
});

test("effectiveGentleRoute prefers the saved routing store, then profile, definition and default", () => {
  const config = {
    default_model: "cliproxyapi/gpt-5.6-luna",
    default_effort: "high",
    model_profiles: { "review-risk": { model: "cliproxyapi/gemini-3-flash", effort: "high" } },
  };
  const saved = { "review-risk": { model: "cliproxyapi/gemini-4-hydrogen-xhigh" } };
  assert.deepEqual(effectiveGentleRoute({ name: "review-risk", model: "ignored/model", thinking: "low" }, { ...config, saved }),
    { model: "cliproxyapi/gemini-4-hydrogen-xhigh", thinking: "high", source: "saved" });
  assert.deepEqual(effectiveGentleRoute({ name: "review-risk", model: "ignored/model", thinking: "low" }, config),
    { model: "cliproxyapi/gemini-3-flash", thinking: "high", source: "profile" });
  assert.deepEqual(effectiveGentleRoute({ name: "jd-judge-a", model: "cliproxyapi/gemini-3-flash", thinking: "low" }, config),
    { model: "cliproxyapi/gemini-3-flash", thinking: "low", source: "definition" });
  assert.deepEqual(effectiveGentleRoute({ name: "gentle-ai-worker" }, config),
    { model: "cliproxyapi/gpt-5.6-luna", thinking: "high", source: "default" });
});

test("a saved entry owns the agent: no stale effort leaks from frontmatter or model profiles", () => {
  const config = { default_effort: "medium", model_profiles: { "review-risk": { model: "old/model", effort: "low" } } };
  // saved names the agent without effort: gentle-pi strips the materialized effort and falls back to the default.
  assert.deepEqual(effectiveGentleRoute({ name: "review-risk", model: "front/model", thinking: "xhigh" }, { ...config, saved: { "review-risk": { model: "new/model" } }, savedSource: "pin:review" }),
    { model: "new/model", thinking: "medium", source: "pin:review" });
  // An explicit clear entry keeps the agent on inherit instead of resurrecting materialized routing.
  assert.deepEqual(effectiveGentleRoute({ name: "review-risk", model: "front/model", thinking: "xhigh" }, { ...config, saved: { "review-risk": {} } }),
    { model: null, thinking: "medium", source: "cleared" });
});

test("mergeSaved keeps the global entry over the project entry", () => {
  assert.deepEqual(mergeSaved({ a: { model: "project/a" }, b: { model: "project/b" } }, { a: { model: "global/a" } }),
    { a: { model: "global/a" }, b: { model: "project/b" } });
});

test("projectEntry clears a stale effort but keeps a service tier", () => {
  assert.deepEqual(projectEntry({ model: "old/model", thinking: "high", tier: "fast" }, { model: "new/model", thinking: null }),
    { model: "new/model", tier: "fast" });
  assert.deepEqual(projectEntry({ model: "old/model", effort: "low" }, { model: "new/model", thinking: "xhigh" }),
    { model: "new/model", thinking: "xhigh" });
});

test("buildRoutingReport separates match, mismatch, unrouted and no-route", () => {
  const rows = buildRoutingReport({
    mapping: { "review-risk": "reviewer", "review-reliability": "reviewer", "gentle-ai-worker": "developer", orphan: "no-such-role" },
    roles: { reviewer: "reviewer-model", developer: "developer-model" },
    aliases,
    agents: { "review-risk": { model: "cliproxyapi/gemini-4-hydrogen-xhigh", thinking: "high" }, "review-reliability": { model: "cliproxyapi/gemini-3-flash", thinking: "high" } },
    config: { default_model: "cliproxyapi/gpt-5.6-luna", default_effort: "high" },
    saved: {},
  });
  assert.deepEqual(rows.map((row) => row.status), ["match", "mismatch", "mismatch", "no-route"]);
  // An alias with no effort does not demand an effort match: gentle-pi keeps its own level.
  assert.equal(rows[0].projected.thinking, null);
  assert.equal(rows[2].gentle.model, "cliproxyapi/gpt-5.6-luna");
});

test("readProfilesStore ignores the orchestrator key and an active name no profile defines", () => {
  const configHome = mkdtempSync(join(tmpdir(), "agent-routing-"));
  writeFileSync(join(configHome, "profiles.json"), JSON.stringify({
    kind: "gentle-pi.agent_model_profiles", version: 1, active: "gone",
    profiles: { review: { "review-risk": { model: "cliproxyapi/gemini-3-flash", thinking: "high" }, orchestrator: { model: "x/y" } } },
  }));
  assert.deepEqual(readProfilesStore(configHome), { active: null, profiles: { review: { "review-risk": { model: "cliproxyapi/gemini-3-flash", thinking: "high" } } } });
  writeFileSync(join(configHome, "profiles.json"), JSON.stringify({ active: "review", profiles: { review: { "review-risk": { model: "m/n" } } } }));
  assert.equal(readProfilesStore(configHome).active, "review");
  assert.deepEqual(readProfilesStore(mkdtempSync(join(tmpdir(), "agent-routing-"))), { active: null, profiles: {} });
});

test("resolveProfileRouting takes the first usable layer and reports the others", () => {
  const store = { active: null, profiles: { review: { "review-risk": { model: "pin/model" } } } };
  const pins = [
    { source: "local", path: "/repo/.git/gentle-ai/profile-pin.json", profile: "gone" },
    { source: "repo", path: "/repo/.pi/gentle-ai/profile.json", profile: "review" },
  ];
  const result = resolveProfileRouting(pins, store);
  assert.equal(result.winner.profile, "review");
  assert.equal(result.winner.source, "repo");
  assert.deepEqual(result.winner.routing, { "review-risk": { model: "pin/model" } });
  assert.deepEqual(result.stale.map((item) => [item.source, item.state]), [["local", "stale"]]);
  assert.deepEqual(resolveProfileRouting([{ source: "local", path: "/p", profile: null }], store).stale.map((item) => item.state), ["invalid"]);
});

test("readProfilePins finds a local pin in a repository and the declaration outside Git", () => {
  const repo = mkdtempSync(join(tmpdir(), "agent-routing-"));
  execFileSync("git", ["-C", repo, "init", "-q"], { stdio: "ignore" });
  assert.deepEqual(readProfilePins(repo), []);
  const local = join(repo, ".git", "gentle-ai");
  mkdirSync(local, { recursive: true });
  writeFileSync(join(local, "profile-pin.json"), JSON.stringify({ kind: "gentle-pi.agent_model_profile_pin", version: 1, profile: "review" }));
  const declaration = join(repo, ".pi", "gentle-ai");
  mkdirSync(declaration, { recursive: true });
  writeFileSync(join(declaration, "profile.json"), JSON.stringify({ profile: "review" }));
  assert.deepEqual(readProfilePins(repo).map((pin) => [pin.source, pin.profile]), [["local", "review"], ["repo", "review"]]);
  // Outside a repository only the unversioned declaration can resolve.
  const bare = mkdtempSync(join(tmpdir(), "agent-routing-"));
  mkdirSync(join(bare, ".pi", "gentle-ai"), { recursive: true });
  writeFileSync(join(bare, ".pi", "gentle-ai", "profile.json"), "not json");
  assert.deepEqual(readProfilePins(bare).map((pin) => [pin.source, pin.profile]), [["repo", null]]);
});

test("effectiveSavedRouting prefers a pin, then an active profile without models.json, then models.json", () => {
  const store = { active: "review", profiles: { review: { "review-risk": { model: "pin/model" } } } };
  const winner = { profile: "review", routing: store.profiles.review };
  assert.deepEqual(effectiveSavedRouting({ winner, store, modelsExists: true, project: { a: { model: "p/a" } }, global: { b: { model: "g/b" } } }),
    { saved: { "review-risk": { model: "pin/model" } }, savedSource: "pin:review", mode: "pin" });
  assert.deepEqual(effectiveSavedRouting({ winner: undefined, store, modelsExists: false, project: { a: { model: "p/a" } }, global: {} }),
    { saved: { "review-risk": { model: "pin/model" } }, savedSource: "profile:review", mode: "profile" });
  // A profile snapshot is complete: the legacy project file must not be merged into it.
  assert.deepEqual(effectiveSavedRouting({ winner: undefined, store, modelsExists: true, project: { a: { model: "p/a" } }, global: { b: { model: "g/b" } } }),
    { saved: { b: { model: "g/b" } }, savedSource: "saved", mode: "models" });
  assert.deepEqual(effectiveSavedRouting({ winner: undefined, store: { active: null, profiles: {} }, modelsExists: false, project: { a: { model: "p/a" } }, global: {} }),
    { saved: { a: { model: "p/a" } }, savedSource: "saved", mode: "project" });
});

test("collectAgentRoutes walks nested roots, honours name frontmatter and skips chains and skills", () => {
  const root = mkdtempSync(join(tmpdir(), "agent-routing-"));
  const nested = join(root, "pkg", "agents");
  mkdirSync(nested, { recursive: true });
  writeFileSync(join(nested, "file-name.md"), "---\nname: named\nmodel: a/b\nthinking: high\n---\nbody\n");
  writeFileSync(join(nested, "pkg-owned.md"), "---\npackage: pkg\nname: owned\nmodel: c/d\n---\nbody\n");
  writeFileSync(join(nested, "flow.chain.md"), "---\nname: chained\n---\n");
  mkdirSync(join(root, "skills", "deep"), { recursive: true });
  writeFileSync(join(root, "skills", "deep", "skill.md"), "---\nname: skill\nmodel: e/f\n---\n");
  writeFileSync(join(nested, "plain.md"), "---\nmodel: g/h:low\n---\n");
  assert.deepEqual(collectAgentRoutes([root]), {
    named: { model: "a/b", thinking: "high" },
    "pkg.owned": { model: "c/d", thinking: null },
    plain: { model: "g/h:low", thinking: null },
  });
});

test("computeDesiredAssignments is the exact --apply projection and does not mutate the saved map", () => {
  const rows = [
    { agent: "a", projected: { model: "p/new", thinking: "high" } },
    { agent: "b", projected: null },
    { agent: "c", projected: { model: "p/c", thinking: null } },
  ];
  const saved = { a: { model: "p/old", thinking: "low", tier: "fast" }, keep: { model: "p/keep" } };
  const { next, written } = computeDesiredAssignments(rows, saved);
  assert.equal(written, 2);
  assert.deepEqual(next, {
    a: { model: "p/new", thinking: "high", tier: "fast" },
    keep: { model: "p/keep" },
    c: { model: "p/c" },
  });
  assert.deepEqual(saved, { a: { model: "p/old", thinking: "low", tier: "fast" }, keep: { model: "p/keep" } });
  assert.deepEqual(computeDesiredAssignments(rows, null).next, { a: { model: "p/new", thinking: "high" }, c: { model: "p/c" } });
});

test("renderTable fits the requested width", () => {
  const rows = buildRoutingReport({
    mapping: { "review-readability": "reviewer" },
    roles: { reviewer: "reviewer-model" },
    aliases,
    agents: { "review-readability": { model: "cliproxyapi/gemini-4-hydrogen-xhigh", thinking: "high" } },
    saved: {},
  });
  for (const width of [120, 80, 60, 30]) {
    for (const line of renderTable(rows, width).split("\n")) {
      assert.ok(Array.from(line).length <= width, `${width}: ${line}`);
    }
  }
});
