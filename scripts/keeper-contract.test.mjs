// Wayfinder #205 prototype: live-shape contract fixtures for Keeper payloads.
//
// Fixtures under scripts/fixtures/ (published with scripts/, so the test
// also works from an installed tarball) are sanitized shapes recorded from live
// Keeper responses (auth indexes replaced with idx-* synthetics, no tokens,
// emails or account ids). Refresh procedure: re-probe the live stack, copy
// the response shape, scrub identifiers the same way, update the expected
// values below. A fixture passing here proves the recorded shape still
// normalizes; it does NOT prove the current live stack still emits it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fetchKeeperQuotaEvidence, normalizeKeeperQuotaTask, normalizeOpenCodeGoUsage } from "./lib/quota-remaining.mjs";
import { fetchKeeperObservations } from "./lib/telemetry-sources.mjs";

const load = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const antigravity = load("keeper-antigravity-task.json");
const codexAmount = load("keeper-codex-amount-task.json");
const opencodeGo = load("opencode-go-usage.json");

// Raw-shape contract for the antigravity Keeper task: identity-only
// observation windows, remaining carried by quota rows under the same key.
function assertAntigravityRawShape(task) {
  const [w] = task.observation.windows;
  assert.equal(typeof w.key, "string");
  assert.equal(typeof w.reset_at, "string");
  for (const f of ["remaining", "percent", "usedPercent", "remainingFraction"]) {
    assert.ok(!(f in w), `observation window must not carry ${f}`);
  }
  const [row] = task.quota.quota;
  assert.equal(row.key, w.key);
  assert.equal(typeof row.remainingFraction, "number", "quota row must carry numeric remainingFraction");
}

test("#205 fixture: antigravity live shape merges quota rows by key", () => {
  assertAntigravityRawShape(antigravity);
  const n = normalizeKeeperQuotaTask(antigravity, { acquiredInThisOperation: true });
  assert.ok(n);
  assert.equal(n.domain, "google-antigravity");
  assert.equal(n.entry.remaining, 40);
  assert.equal(n.entry.windows[0].remainingPercent, 40);
});

test("#205 negative control: mutated remainingFraction rename fails contract and normalization", () => {
  const mutated = structuredClone(antigravity);
  mutated.quota.quota[0].remaining_frac = mutated.quota.quota[0].remainingFraction;
  delete mutated.quota.quota[0].remainingFraction;
  assert.throws(() => assertAntigravityRawShape(mutated), /remainingFraction/);
  assert.equal(normalizeKeeperQuotaTask(mutated, { acquiredInThisOperation: true }), null);
});

test("#205 fixture: native amount window stays amount, never promoted to percent", () => {
  const [row] = codexAmount.quota.quota;
  assert.equal(typeof row.remaining, "number");
  assert.equal(typeof row.limit, "number");
  for (const f of ["percent", "usedPercent", "remainingFraction"]) assert.ok(!(f in row), `amount row must not carry ${f}`);
  const n = normalizeKeeperQuotaTask(codexAmount, { acquiredInThisOperation: true });
  assert.ok(n);
  assert.equal(n.entry.unit, "mixed-or-amount");
  assert.equal(n.entry.remaining, null);
  assert.equal(n.entry.windows[0].unit, "amount");
  assert.equal(n.entry.windows[0].remaining, 500);
  assert.equal(n.entry.windows[0].remainingPercent, null);
  assert.equal(n.entry.exhausted, false);
});

test("#205 fixture: OpenCode Go unlimited status is not exhaustion; partial set rejected", () => {
  assert.equal(opencodeGo.rolling.status, "unlimited");
  const n = normalizeOpenCodeGoUsage(opencodeGo);
  assert.ok(n);
  assert.equal(n.exhausted, false);
  assert.equal(n.remaining, 80);
  assert.equal(normalizeOpenCodeGoUsage({ rolling: opencodeGo.rolling }), null);
});

test("#205 seam: usage-events params carry required range and allowed page_size", async () => {
  const seen = [];
  const env = { CPA_USAGE_KEEPER_URL: "http://k.invalid", CPA_USAGE_KEEPER_TOKEN: "t" };
  const fetchImpl = async (url) => {
    seen.push(new URL(url));
    return { ok: true, status: 200, json: async () => [] };
  };
  const r = await fetchKeeperObservations({ env, fetchImpl, limit: 500, range: "bogus" });
  assert.equal(r.availability, "present");
  assert.equal(seen[0].searchParams.get("range"), "30d");
  assert.equal(seen[0].searchParams.get("page_size"), "100");
  await fetchKeeperObservations({ env, fetchImpl, limit: 10, range: "7d" });
  assert.equal(seen[1].searchParams.get("range"), "7d");
  assert.equal(seen[1].searchParams.get("page_size"), "20");
});

test("#205 seam: API error envelope surfaces status only, never the body", async () => {
  const env = { CPA_USAGE_KEEPER_URL: "http://k.invalid", CPA_USAGE_KEEPER_TOKEN: "t" };
  const fetchImpl = async () => ({ ok: false, status: 400, json: async () => ({ error: "invalid page_size" }) });
  const r = await fetchKeeperObservations({ env, fetchImpl });
  assert.equal(r.availability, "unreachable");
  assert.match(r.reason, /HTTP 400/);
  assert.ok(!r.reason.includes("invalid page_size"));
});

test("#205 seam: fewer tasks than requested indexes stays partial, fixture-driven", async () => {
  const fetchImpl = async (url) => {
    if (String(url).endsWith("/quota/refresh")) {
      return { ok: true, status: 200, json: async () => ({ tasks: [{ authIndex: "idx-ag" }] }) };
    }
    return { ok: true, status: 200, json: async () => antigravity };
  };
  const env = {
    CPA_USAGE_KEEPER_URL: "http://k.invalid",
    CPA_USAGE_KEEPER_TOKEN: "t",
    CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES: "idx-ag,idx-missing",
  };
  const r = await fetchKeeperQuotaEvidence({ env, fetchImpl, pollMs: 0, maxPolls: 2 });
  assert.equal(r.availability, "partial");
  assert.equal(r.complete, false);
});
