#!/usr/bin/env node
// SYS-02 (#220): cross-process quota-snapshot consistency over the REAL
// persistence path (fetchImpl mock legs, no resolveImpl seam, which is
// memory-only by design). Two actual Node processes, temp dirs, barrier
// files instead of sleeps-as-synchronization. Deterministic ordering via
// injected FAKE_NOW_MS observation times.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test, { before } from "node:test";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CHILD_SRC = `
import { existsSync } from "node:fs";
import { getQuotaEvidenceSnapshot } from "file://${ROOT}scripts/lib/quota-remaining.mjs";
const waitFor = async (f) => { for (let i = 0; i < 3000 && !existsSync(f); i++) await new Promise((r) => setTimeout(r, 5)); };
if (process.env.GO_FILE) await waitFor(process.env.GO_FILE);
const delay = Number(process.env.DELAY_MS ?? 0);
const percent = Number(process.env.PERCENT ?? 50);
const win = (p) => ({ percent: p, status: "active", resetsAt: process.env.RESET_AT ?? "2027-06-01T00:00:00.000Z" });
const fetchImpl = async () => {
  if (delay) await new Promise((r) => setTimeout(r, delay));
  return new Response(JSON.stringify({ rolling: win(percent), weekly: win(percent), monthly: win(percent) }), { status: 200, headers: { "content-type": "application/json" } });
};
const env = { OPENCODE_API_KEY: process.env.OPENCODE_API_KEY ?? "synthetic-key", XDG_CACHE_HOME: process.env.TMPHOME };
const args = { env, fetchImpl, now: Number(process.env.FAKE_NOW_MS), snapshotPath: process.env.SNAP_PATH, deadlineMs: 30000, refresh: process.env.REFRESH !== "false" };
const slim = (r) => ({ remaining: r.evidence?.["opencode-go"]?.remaining ?? null, stale: r.stale ?? null, fromCache: r.fromCache ?? null, persisted: r.persisted ?? null, supersededBy: r.supersededBy ?? null, persistError: r.persistError ?? null, availability: r.availability ?? null });
const r1 = await getQuotaEvidenceSnapshot(args);
const out = { first: slim(r1) };
if (process.env.MODE === "twice") {
  if (process.env.SECOND_GO_FILE) await waitFor(process.env.SECOND_GO_FILE);
  out.second = slim(await getQuotaEvidenceSnapshot({ ...args, now: Number(process.env.FAKE_NOW2_MS ?? process.env.FAKE_NOW_MS) }));
}
console.log(JSON.stringify(out));
`;

let childPath;
before(() => {
  const dir = mkdtempSync(join(tmpdir(), "sys02-child-"));
  childPath = join(dir, "child.mjs");
  writeFileSync(childPath, CHILD_SRC);
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T1 = Date.parse("2026-12-12T00:00:00.000Z");

function kid(dir, snap, over = {}, { killAfterMs = null } = {}) {
  return new Promise((resolve) => {
    const c = spawn("node", [childPath], { env: { ...process.env, SNAP_PATH: snap, TMPHOME: dir, ...over }, stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "";
    c.stdout.on("data", (d) => out += d); c.stderr.on("data", (d) => err += d);
    const timer = killAfterMs ? setTimeout(() => c.kill("SIGKILL"), killAfterMs) : null;
    c.on("close", (code) => { if (timer) clearTimeout(timer); resolve({ code, out: out.trim(), err: err.trim(), json: out.trim() ? JSON.parse(out.trim().split("\n").at(-1)) : null }); });
  });
}
const docRemaining = (snap) => JSON.parse(readFileSync(snap, "utf8")).snapshot?.evidence?.["opencode-go"]?.remaining ?? null;

test("SYS-02 S1: older observation completing after newer cannot overwrite it (two processes)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02s1-"));
  const snap = join(dir, "q.json");
  const a = kid(dir, snap, { FAKE_NOW_MS: String(T1), DELAY_MS: "700", PERCENT: "90" }); // remaining 10, older, slow
  await wait(200);
  const b = await kid(dir, snap, { FAKE_NOW_MS: String(T1 + 60000), DELAY_MS: "0", PERCENT: "10" }); // remaining 90, newer, fast
  assert.equal(b.json.first.remaining, 90);
  assert.equal(b.json.first.persisted, true);
  const ra = await a;
  assert.equal(docRemaining(snap), 90, "newer persisted evidence survives the older late writer");
  assert.equal(ra.json.first.remaining, 90, "superseded writer adopts the newer stored evidence");
  assert.equal(ra.json.first.persisted, false);
  assert.equal(ra.json.first.supersededBy, T1 + 60000);
});

test("SYS-02 S2: older in-memory snapshot never overrides newer persisted snapshot", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02s2-"));
  const snap = join(dir, "q.json"); const go2 = join(dir, "go2");
  const p1 = kid(dir, snap, { FAKE_NOW_MS: String(T1), DELAY_MS: "0", PERCENT: "80", MODE: "twice", SECOND_GO_FILE: go2, FAKE_NOW2_MS: String(T1 + 240000) });
  await wait(600);
  const p2 = await kid(dir, snap, { FAKE_NOW_MS: String(T1 + 360000), DELAY_MS: "0", PERCENT: "20" }); // remaining 80, newer
  assert.equal(p2.json.first.remaining, 80);
  writeFileSync(go2, "go");
  const r1 = await p1;
  assert.equal(r1.json.first.remaining, 20);
  assert.equal(r1.json.second.remaining, 80, "second call sees the newer persisted evidence, not stale memory");
  assert.equal(r1.json.second.fromCache, true);
});

test("SYS-02 S6: quota reset during refresh is not persisted or republished as fresh", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02s6-"));
  const snap = join(dir, "q.json");
  const resetAt = new Date(Date.now() - 1000);
  const r = await kid(dir, snap, { FAKE_NOW_MS: String(resetAt.getTime() - 60000), DELAY_MS: "400", PERCENT: "50", RESET_AT: resetAt.toISOString() });
  assert.equal(r.json.first.stale, true);
  assert.equal(r.json.first.persisted, false);
  assert.equal(existsSync(snap), false);
});

test("SYS-02 S3b: persistence failure is reported, candidate still returned locally", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02s3-"));
  const blocker = join(dir, "blocker");
  writeFileSync(blocker, "x");
  const snap = join(blocker, "q.json"); // parent is a file: mkdir/write must fail even as root
  const r = await kid(dir, snap, { FAKE_NOW_MS: String(T1), DELAY_MS: "0", PERCENT: "50" });
  assert.equal(r.json.first.remaining, 50);
  assert.equal(r.json.first.persisted, false);
  assert.ok(r.json.first.persistError, "persistError reported instead of silent swallow");
});

test("SYS-02 S9: held lock fails persistence closed (reported), next writer after release succeeds", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02s9-"));
  const snap = join(dir, "q.json");
  writeFileSync(`${snap}.lock`, `${process.pid}\n`);
  const held = await kid(dir, snap, { FAKE_NOW_MS: String(T1), DELAY_MS: "0", PERCENT: "50" });
  assert.equal(held.json.first.remaining, 50);
  assert.equal(held.json.first.persisted, false);
  assert.match(held.json.first.persistError ?? "", /lock/);
  rmSync(`${snap}.lock`);
  const free = await kid(dir, snap, { FAKE_NOW_MS: String(T1 + 1000), DELAY_MS: "0", PERCENT: "40" });
  assert.equal(free.json.first.persisted, true);
  assert.equal(docRemaining(snap), 60);
});

test("SYS-02 S8: process killed during fetch preserves prior persisted snapshot", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02s8-"));
  const snap = join(dir, "q.json");
  const seed = await kid(dir, snap, { FAKE_NOW_MS: String(T1), DELAY_MS: "0", PERCENT: "30" });
  assert.equal(seed.json.first.persisted, true);
  const beforeDoc = readFileSync(snap, "utf8");
  await kid(dir, snap, { FAKE_NOW_MS: String(T1 + 60000), DELAY_MS: "30000", PERCENT: "99" }, { killAfterMs: 400 });
  assert.equal(readFileSync(snap, "utf8"), beforeDoc);
});

test("SYS-02 S5: different configuration identity on same path never adopts other's evidence", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02s5-"));
  const snap = join(dir, "q.json");
  const a = await kid(dir, snap, { FAKE_NOW_MS: String(T1), PERCENT: "10", OPENCODE_API_KEY: "key-A" });
  assert.equal(a.json.first.remaining, 90);
  const bCold = await kid(dir, snap, { FAKE_NOW_MS: String(T1 + 1000), PERCENT: "80", OPENCODE_API_KEY: "key-B", REFRESH: "false" });
  assert.equal(bCold.json.first.remaining, null, "key-B refresh:false sees no evidence, never key-A's");
  const b = await kid(dir, snap, { FAKE_NOW_MS: String(T1 + 2000), PERCENT: "80", OPENCODE_API_KEY: "key-B" });
  assert.equal(b.json.first.remaining, 20);
  assert.equal(b.json.first.persisted, true, "identity mismatch on commit overwrites (own config), ordering only applies within identity");
});

test("SYS-02 S4: corrupt persisted snapshot is cold on read:false, refreshed on refresh:true (no crash)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02s4-"));
  const snap = join(dir, "q.json");
  writeFileSync(snap, "{garbage");
  const cold = await kid(dir, snap, { FAKE_NOW_MS: String(T1), PERCENT: "50", REFRESH: "false" });
  assert.equal(cold.json.first.remaining, null);
  const fresh = await kid(dir, snap, { FAKE_NOW_MS: String(T1), PERCENT: "50" });
  assert.equal(fresh.json.first.remaining, 50);
  assert.equal(fresh.json.first.persisted, true);
});

