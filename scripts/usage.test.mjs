import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { collectUsage, planFit, renderUsage } from "./usage.mjs";

const NOW = Date.parse("2026-11-06T12:00:00.000Z");

function fixture(entries) {
  const root = mkdtempSync(join(tmpdir(), "model-fit-usage-"));
  const project = join(root, "project");
  mkdirSync(project);
  writeFileSync(join(project, "session.jsonl"), entries.map((entry) => JSON.stringify(entry)).join("\n"));
  return root;
}

const assistant = (timestamp, model, usage) => ({
  timestamp,
  message: { role: "assistant", provider: "opencode-go", model, usage },
});

test("collectUsage sums assistant messages per route and per window", () => {
  const dir = fixture([
    assistant("2026-11-06T11:00:00.000Z", "deepseek-v4.1-flash", { input: 1000, output: 500, cacheRead: 9000, totalTokens: 10_500, cost: { total: 1 } }),
    assistant("2026-10-20T11:00:00.000Z", "deepseek-v4.1-flash", { input: 1000, output: 500, cacheRead: 0, totalTokens: 1500, cost: { total: 2 } }),
    assistant("2026-11-06T11:30:00.000Z", "deepseek-v4.1-flash", { input: 0, output: 0, cacheRead: 0, totalTokens: 0, cost: { total: 0 } }),
    { timestamp: "2026-11-06T11:30:00.000Z", message: { role: "user", content: "ignored" } },
    { timestamp: "2026-11-06T11:30:00.000Z", message: { role: "assistant", provider: "opencode-go", model: "m", usage: null } },
  ]);
  const usage = collectUsage({ sessionsDir: dir, days: 30, now: NOW });
  assert.equal(usage.entries, 3);
  const [route] = usage.routes;
  assert.equal(route.route, "opencode-go/deepseek-v4.1-flash");
  assert.equal(route.cost, 3);
  assert.equal(route.windows.week.tokens, 10_500);
  assert.equal(route.windows.month.tokens, 12_000);
  assert.equal(usage.domains["opencode-go"].windows.week.cost, 1);
});

test("collectUsage scans nested session directories", () => {
  const root = mkdtempSync(join(tmpdir(), "model-fit-usage-nested-"));
  mkdirSync(join(root, "project", "nested"), { recursive: true });
  writeFileSync(join(root, "project", "nested", "session.jsonl"), JSON.stringify(assistant("2026-11-06T11:00:00.000Z", "nested-model", { input: 1, output: 2, totalTokens: 3 })));
  const usage = collectUsage({ sessionsDir: root, days: 30, now: NOW });
  assert.equal(usage.files, 1);
  assert.equal(usage.entries, 1);
  assert.equal(usage.routes[0].route, "opencode-go/nested-model");
});

test("collectUsage treats a non-directory source as missing", () => {
  const file = join(mkdtempSync(join(tmpdir(), "model-fit-usage-file-")), "sessions.jsonl");
  writeFileSync(file, "");
  assert.equal(collectUsage({ sessionsDir: file, days: 30, now: NOW }).missing, true);
});

test("a multi-model domain sums the published allowance only for published models", () => {
  const dir = fixture([
    assistant("2026-11-06T11:00:00.000Z", "deepseek-v4.1-flash", { input: 1, output: 1, totalTokens: 2, cost: { total: 1 } }),
    { timestamp: "2026-11-06T11:10:00.000Z", message: { role: "assistant", provider: "opencode-go", model: "unlisted-model", usage: { input: 1, output: 1, totalTokens: 2, cost: { total: 2 } } } },
  ]);
  const usage = collectUsage({ sessionsDir: dir, days: 30, now: NOW });
  assert.equal(usage.domains["opencode-go"].requests, 2);
  const allowances = { domains: { "opencode-go": { kind: "dollar-metered", windows: { "5h": 0.2 }, models: { "deepseek-v4.1-flash": { monthlyUsd: 100 } } } } };
  const [row] = planFit(usage, allowances, {});
  assert.equal(row.cell5h, "$3.00/$20.00+?");
});

test("planFit compares dollars against the published window and leaves opaque plans opaque", () => {
  const dir = fixture([assistant("2026-11-06T11:00:00.000Z", "deepseek-v4.1-flash", { input: 1, output: 1, totalTokens: 2, cost: { total: 5 } })]);
  const usage = collectUsage({ sessionsDir: dir, days: 30, now: NOW });
  const allowances = {
    domains: {
      "opencode-go": { kind: "dollar-metered", windows: { "5h": 0.2, week: 0.5, month: 1 }, models: { "deepseek-v4.1-flash": { monthlyUsd: 100 } } },
      "openai-codex": { kind: "opaque", windows: { "5h": null, week: null } },
    },
  };
  const [row] = planFit(usage, allowances, { "opencode-go": "go" });
  assert.equal(row.plan, "go");
  assert.equal(row.cell5h, "$5.00/$20.00");
  assert.equal(row.cellWeek, "$5.00/$50.00");

  const opaque = planFit({ dir: "d", days: 30, files: 1, entries: 1, missing: false, routes: [], domains: { "openai-codex": { domain: "openai-codex", tokens: 7, cost: 0, input: 7, output: 0, cacheRead: 0, cacheWrite: 0, requests: 1, windows: { "5h": { tokens: 7, cost: 0 }, week: { tokens: 7, cost: 0 }, month: { tokens: 7, cost: 0 } } } } }, allowances, { "openai-codex": "plus" });
  assert.match(opaque[0].cell5h, /opaque/);
  assert.doesNotMatch(opaque[0].cell5h, /\d+%/);
});

test("renderUsage never exceeds the requested width and reports a missing source", () => {
  const dir = fixture([assistant("2026-11-06T11:00:00.000Z", "deepseek-v4.1-flash", { input: 1000, output: 500, cacheRead: 9000, totalTokens: 10_500, cost: { total: 1 } })]);
  const usage = collectUsage({ sessionsDir: dir, days: 30, now: NOW });
  const rendered = renderUsage(usage, { domains: { "opencode-go": { kind: "dollar-metered", windows: { "5h": 0.2, week: 0.5, month: 1 }, models: { "deepseek-v4.1-flash": { monthlyUsd: 100 } } } } }, 70, {});
  for (const line of rendered.split("\n")) assert.ok(line.length <= 70, line);
  assert.match(rendered, /Effort is not recorded/);
  const missing = renderUsage({ missing: true, dir: "/a/very/long/session/log/path" }, {}, 20);
  for (const line of missing.split("\n")) assert.ok(line.length <= 20, line);
  assert.match(missing, /No session\s+logs\s+found/);
});
