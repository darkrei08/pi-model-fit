#!/usr/bin/env node
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { detectPlans } from "./plan.mjs";
import {
  allowanceFor,
  attributeDomain,
  buildQuotaSnapshot,
  checkOutputFloor,
  parseTokenCount,
  redact,
  renderQuotaTable,
} from "./quota.mjs";

const allowances = JSON.parse(readFileSync(join(import.meta.dirname, "..", "references", "plan-allowances.json"), "utf8"));

test("parseTokenCount accepts the shapes Pi prints", () => {
  assert.equal(parseTokenCount("128K"), 131072);
  assert.equal(parseTokenCount("16.4K"), 16794);
  assert.equal(parseTokenCount("1.0M"), 1048576);
  assert.equal(parseTokenCount("272K"), 278528);
  assert.equal(parseTokenCount("0"), 0);
});

test("attributeDomain maps a route to the account that pays for it", () => {
  assert.equal(attributeDomain("cliproxyapi/go/deepseek-v4.1-flash").domain, "opencode-go");
  assert.equal(attributeDomain("opencode-go/deepseek-v4.1-flash").domain, "opencode-go");
  assert.equal(attributeDomain("cliproxyapi/gpt-6-luna").domain, "openai-codex");
  assert.equal(attributeDomain("openai-codex/gpt-5.6-luna").domain, "openai-codex");
  assert.equal(attributeDomain("cliproxyapi/gemini-3.8-flash-tiered").domain, "google-antigravity");
  assert.match(attributeDomain("cliproxyapi/gemini-3.8-flash-tiered").basis, /UNVERIFIED/);
  assert.equal(attributeDomain("anthropic/claude-opus-4-6").domain, "anthropic");
  assert.equal(attributeDomain("some-unknown-provider/model").domain, "unknown");
});

test("checkOutputFloor enforces 32K only for code-producing roles", () => {
  assert.equal(checkOutputFloor("developer", "16.4K").ok, false);
  assert.equal(checkOutputFloor("tests-expert", "16.4K").ok, false);
  assert.equal(checkOutputFloor("reviewer", "31K").ok, false);
  assert.equal(checkOutputFloor("developer", "128K").ok, true);
  assert.equal(checkOutputFloor("scout", "16.4K").ok, true);
  assert.equal(checkOutputFloor("summarizer", "8K").ok, true);
});

test("unparseable output floors remain unknown and render UNKNOWN", () => {
  for (const maxOut of [null, "n/a"]) {
    const floor = checkOutputFloor("developer", maxOut);
    assert.equal(floor.ok, null);
    assert.equal(floor.unknown, true);
    const table = renderQuotaTable({ roles: [{ role: "developer", model: "route/model", effort: "high", maxOut, domain: "unknown", allowance: { kind: "unknown" }, floor, chokepoint: false }], domains: {} });
    assert.match(table, /\| UNKNOWN \|/);
  }
});

test("allowanceFor reads the dollar-metered ceiling for a Go-plan model", () => {
  const a = allowanceFor("opencode-go", "deepseek-v4.1-flash", allowances, "go");
  assert.equal(a.kind, "dollar-metered");
  assert.equal(a.monthlyUsd, 100);
  assert.equal(a.window5hUsd, 20);
  assert.equal(a.weekUsd, 50);
  assert.equal(a.estRequestsPerMonth, 216670);
});

test("allowanceFor reports an opaque plan instead of inventing a number", () => {
  const a = allowanceFor("openai-codex", "gpt-6-luna", allowances, "plus");
  assert.equal(a.kind, "opaque");
  assert.equal(a.monthlyUsd, null);
  assert.deepEqual(a.windows, ["5h", "week"]);
  assert.equal(a.chokepoint, true);
});

test("buildQuotaSnapshot flags role routes that land on a single-account chokepoint or a floor violation", () => {
  const snapshot = buildQuotaSnapshot({
    allowances,
    plan: { openai: "plus", anthropic: "unknown" },
    ha: {
      activeGroup: "development",
      groups: {
        development: { entries: [{ id: "cliproxyapi/gpt-6-luna" }, { id: "opencode-go/deepseek-v4.1-flash" }] },
      },
      credentials: { "openai-codex": ["primary"], anthropic: ["primary"], "opencode-go": ["primary"] },
    },
    inventory: {
      roles: [
        { role: "developer", model: "cliproxyapi/go/deepseek-v4.1-flash", effort: "high", maxOut: "16.4K" },
        { role: "reviewer", model: "cliproxyapi/gpt-6-luna", effort: "high", maxOut: "128K" },
      ],
    },
  });
  const dev = snapshot.roles.find((r) => r.role === "developer");
  const rev = snapshot.roles.find((r) => r.role === "reviewer");
  assert.equal(dev.domain, "opencode-go");
  assert.equal(dev.floor.ok, false);
  assert.equal(rev.domain, "openai-codex");
  assert.equal(rev.allowance.kind, "opaque");
  assert.equal(rev.chokepoint, true);
  assert.equal(snapshot.domains["anthropic"].plan, "unknown");
});

test("redact projects high-availability groups to names and entry IDs only", () => {
  assert.deepEqual(redact({ groups: { dev: { entries: [{ id: "route/model", token: "secret" }], arbitrary: "secret" } } }).groups, {
    dev: { name: "dev", entryIds: ["route/model"] },
  });
});

test("renderQuotaTable stays markdown and leaks no credential material", () => {
  const snapshot = buildQuotaSnapshot({
    allowances,
    plan: { openai: "plus", anthropic: "unknown" },
    ha: { groups: {}, credentials: {} },
    inventory: { roles: [{ role: "developer", model: "opencode-go/gpt-6-luna", effort: "high", maxOut: "128K" }] },
  });
  const table = renderQuotaTable(snapshot, 200);
  assert.match(table, /^\| Role +\| Route +\|/m);
  assert.match(table, /UNKNOWN/);
  assert.doesNotMatch(table, /oc_sk_|cpa_|api-key/);
});

test("openaiPlanFromJwt reads the plan claim and never throws on junk", async () => {
  const { openaiPlanFromJwt } = await import("./plan-status.mjs");
  const payload = Buffer.from(JSON.stringify({ "https://api.openai.com/auth": { chatgpt_plan_type: "plus" } })).toString("base64url");
  assert.equal(openaiPlanFromJwt(`h.${payload}.s`), "plus");
  assert.equal(openaiPlanFromJwt("not-a-jwt"), "unknown");
  assert.equal(openaiPlanFromJwt(undefined), "unknown");
});

test("detectPlans reports explicit local plan claims for OpenCode Go and Antigravity", async () => {
  const dir = mkdtempSync("/tmp/pi-model-fit-plan-");
  const jwt = (claims) => `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;
  try {
    writeFileSync(`${dir}/auth.json`, JSON.stringify({
      "opencode-go": { access: jwt({ plan: "go-plus" }) },
      "google-antigravity": { access: jwt({ tier: "pro" }) },
    }));
    assert.deepEqual(await detectPlans({ dir }), {
      openai: "unknown",
      anthropic: "unknown",
      opencodeGo: "go-plus",
      antigravity: "pro",
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a gateway route resolves the allowance of its bare model id", () => {
  const snapshot = buildQuotaSnapshot({
    allowances,
    plan: {},
    ha: {},
    inventory: { roles: [{ role: "developer", model: "cliproxyapi/go/deepseek-v4.1-flash", effort: "high", maxOut: "16.4K" }] },
  });
  const row = snapshot.roles[0];
  assert.equal(row.domain, "opencode-go");
  assert.equal(row.allowance.monthlyUsd, 100);
  assert.equal(row.allowance.window5hUsd, 20);
});

test("Track D: Command Code GOAT domain is distinct from OpenCode Go and Go-plan extra credits stay excluded", () => {
  assert.equal(attributeDomain("command-code/claude-sonnet-5-5").domain, "command-code");
  assert.equal(attributeDomain("cliproxyapi/goat/gpt-6-luna").domain, "command-code");
  assert.equal(attributeDomain("cliproxyapi/go/deepseek-v4.1-flash").domain, "opencode-go");
  const snapshot = buildQuotaSnapshot({ allowances, plan: {}, ha: {}, inventory: { roles: [] } });
  assert.ok(snapshot.domains["command-code"], "command-code domain present in quota snapshot");
  assert.match(snapshot.domains["command-code"].billingBoundary, /GOAT/);
  const goat = allowanceFor("command-code", "claude-sonnet-5-5", allowances, "goat");
  assert.equal(goat.kind, "dollar-metered");
  assert.equal(goat.monthlyUsd, null); // per-model allowance unpublished; never invented
});
