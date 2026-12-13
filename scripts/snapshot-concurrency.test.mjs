#!/usr/bin/env node
// SYS-02 (#220) + #234 residuals: cross-process quota-snapshot consistency
// over the REAL persistence path (fetchImpl mock legs, no resolveImpl seam,
// which is memory-only by design). Two actual Node processes, temp dirs,
// STARTED/RELEASE barrier files instead of sleeps-as-synchronization, and
// relative far-future reset dates (no fixed calendar bomb).
//
// Deterministic ordering: FAKE_NOW_MS is the caller now; WALL_TICK_MS makes
// the child patch Date.now() to a controllable wall clock that fetchImpl
// advances by exactly that many ms just before returning. The completion
// stamp observedAtMs = nowMs + (Date.now() - startWallMs) then equals
// FAKE_NOW_MS + WALL_TICK_MS exactly, with zero real-time jitter.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test, { before } from "node:test";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CHILD_SRC = `
import { existsSync, writeFileSync } from "node:fs";
import { getQuotaEvidenceSnapshot } from "file://${ROOT}scripts/lib/quota-remaining.mjs";
const waitFor = async (f) => { for (let i = 0; i < 6000 && !existsSync(f); i++) await new Promise((r) => setTimeout(r, 5)); };
let fakeWall = Date.now();
const tickMs = process.env.WALL_TICK_MS != null && process.env.WALL_TICK_MS !== "" ? Number(process.env.WALL_TICK_MS) : null;
if (tickMs !== null) Date.now = () => fakeWall;
if (process.env.GO_FILE) await waitFor(process.env.GO_FILE);
const delay = Number(process.env.DELAY_MS ?? 0);
const percent = Number(process.env.PERCENT ?? 50);
let fetchCount = 0;
const win = (p) => ({ percent: p, status: "active", resetsAt: process.env.RESET_AT ?? new Date(Date.now() + 86400000).toISOString() });
const fetchImpl = async () => {
  fetchCount += 1;
  if (process.env.STARTED_FILE) writeFileSync(process.env.STARTED_FILE, "started");
  if (process.env.RELEASE_FILE) await waitFor(process.env.RELEASE_FILE);
  if (delay) await new Promise((r) => setTimeout(r, delay));
  if (tickMs !== null) fakeWall += tickMs;
  return new Response(JSON.stringify({ rolling: win(percent), weekly: win(percent), monthly: win(percent) }), { status: 200, headers: { "content-type": "application/json" } });
};
const env = { OPENCODE_API_KEY: process.env.OPENCODE_API_KEY ?? "synthetic-key", XDG_CACHE_HOME: process.env.TMPHOME };
const args = { env, fetchImpl, now: Number(process.env.FAKE_NOW_MS), snapshotPath: process.env.SNAP_PATH, deadlineMs: 30000, refresh: process.env.REFRESH !== "false", ...(process.env.TTL_MS ? { ttlMs: Number(process.env.TTL_MS) } : {}) };
const slim = (r) => ({ remaining: r.evidence?.["opencode-go"]?.remaining ?? null, stale: r.stale ?? null, fromCache: r.fromCache ?? null, persisted: r.persisted ?? null, supersededBy: r.supersededBy ?? null, persistError: r.persistError ?? null, availability: r.availability ?? null, fetchCount });
const r1 = await getQuotaEvidenceSnapshot(args);
const out = { first: slim(r1) };
if (process.env.FIRST_DONE_FILE) writeFileSync(process.env.FIRST_DONE_FILE, "done");
if (process.env.MODE === "twice") {
  if (process.env.SECOND_GO_FILE) await waitFor(process.env.SECOND_GO_FILE);
  out.second = slim(await getQuotaEvidenceSnapshot({ ...args, now: Number(process.env.FAKE_NOW2_MS ?? process.env.FAKE_NOW_MS), ...(process.env.TTL2_MS ? { ttlMs: Number(process.env.TTL2_MS) } : {}) }));
}
console.log(JSON.stringify(out));
`;

let childPath;
before(() => {
  const dir = mkdtempSync(join(tmpdir(), "sys02-child-"));
  childPath = join(dir, "child.mjs");
  writeFileSync(childPath, CHILD_SRC);
});

// Relative to the real clock so fake timelines stay inside real TTL/reset
// windows at commit time (commit checks use max(nowMs, Date.now())).
const T1 = Math.floor(Date.now() / 1000) * 1000 - 60000;
const FAR_RESET = new Date(Date.now() + 86400000).toISOString();

async function waitForFile(file, what = file) {
  const deadline = Date.now() + 15000;
  while (!existsSync(file)) {
    if (Date.now() > deadline) assert.fail(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}

function kid(dir, snap, over = {}, { killAfterMs = null } = {}) {
  return new Promise((resolve) => {
    const c = spawn("node", [childPath], { env: { ...process.env, SNAP_PATH: snap, TMPHOME: dir, RESET_AT: FAR_RESET, ...over }, stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "";
    c.stdout.on("data", (d) => out += d); c.stderr.on("data", (d) => err += d);
    const timer = killAfterMs ? setTimeout(() => c.kill("SIGKILL"), killAfterMs) : null;
    c.on("close", (code) => { if (timer) clearTimeout(timer); resolve({ code, out: out.trim(), err: err.trim(), json: out.trim() ? JSON.parse(out.trim().split("\n").at(-1)) : null }); });
  });
}
const docRemaining = (snap) => JSON.parse(readFileSync(snap, "utf8")).snapshot?.evidence?.["opencode-go"]?.remaining ?? null;
const readDoc = (snap) => JSON.parse(readFileSync(snap, "utf8"));

// #234 S1 semantics change: the ordering key is CONTENT freshness
// (completion-stamped observedAtMs), not request-start order. A slow writer
// whose content completed after a fast writer's content is the fresher
// evidence and wins, even though it started earlier. The pre-#234 test
// encoded start-order and asserted the fresher evidence was discarded.
test("SYS-02/#234 S1: slow-but-fresher writer wins (completion-stamped ordering)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02s1-"));
  const snap = join(dir, "q.json");
  const started = join(dir, "a-started"), release = join(dir, "a-release");
  // A starts at T1, its content completes at T1+60000 (remaining 10).
  const a = kid(dir, snap, { FAKE_NOW_MS: String(T1), WALL_TICK_MS: "60000", PERCENT: "90", STARTED_FILE: started, RELEASE_FILE: release });
  await waitForFile(started, "writer A fetch start");
  // B starts later (T1+30000) but its content completes at T1+30000 (remaining 90).
  const b = await kid(dir, snap, { FAKE_NOW_MS: String(T1 + 30000), WALL_TICK_MS: "0", PERCENT: "10" });
  assert.equal(b.json.first.remaining, 90);
  assert.equal(b.json.first.persisted, true);
  assert.equal(docRemaining(snap), 90);
  writeFileSync(release, "go");
  const ra = await a;
  assert.equal(ra.json.first.remaining, 10, "fresher-completed evidence is served, not discarded");
  assert.equal(ra.json.first.persisted, true);
  assert.equal(docRemaining(snap), 10, "disk keeps the fresher-completed evidence");
  assert.equal(readDoc(snap).observedAtMs, T1 + 60000);
});

test("SYS-02 S2: older in-memory snapshot never overrides newer persisted snapshot", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02s2-"));
  const snap = join(dir, "q.json"); const go2 = join(dir, "go2"); const firstDone = join(dir, "first-done");
  const p1 = kid(dir, snap, { FAKE_NOW_MS: String(T1), WALL_TICK_MS: "0", PERCENT: "80", MODE: "twice", FIRST_DONE_FILE: firstDone, SECOND_GO_FILE: go2, FAKE_NOW2_MS: String(T1 + 240000) });
  await waitForFile(firstDone, "first writer first call");
  const p2 = await kid(dir, snap, { FAKE_NOW_MS: String(T1 + 360000), WALL_TICK_MS: "0", PERCENT: "20" }); // remaining 80, newer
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
  const started = join(dir, "started"), release = join(dir, "release");
  const resetAt = new Date(Date.now() - 1000);
  const p = kid(dir, snap, { FAKE_NOW_MS: String(resetAt.getTime() - 60000), WALL_TICK_MS: "0", PERCENT: "50", RESET_AT: resetAt.toISOString(), STARTED_FILE: started, RELEASE_FILE: release });
  await waitForFile(started, "fetch start");
  writeFileSync(release, "go");
  const r = await p;
  assert.equal(r.json.first.stale, true);
  assert.equal(r.json.first.persisted, false);
  assert.equal(existsSync(snap), false);
});

test("SYS-02 S3b: persistence failure is reported, candidate still returned locally", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02s3-"));
  const blocker = join(dir, "blocker");
  writeFileSync(blocker, "x");
  const snap = join(blocker, "q.json"); // parent is a file: mkdir/write must fail even as root
  const r = await kid(dir, snap, { FAKE_NOW_MS: String(T1), WALL_TICK_MS: "0", PERCENT: "50" });
  assert.equal(r.json.first.remaining, 50);
  assert.equal(r.json.first.persisted, false);
  assert.ok(r.json.first.persistError, "persistError reported instead of silent swallow");
});

// #234 defect 2: the unpersisted candidate must not poison the in-process
// cache; the next same-process call refetches instead of serving it fresh.
test("#234: refetch after persist failure (no in-process cache poison)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02s3c-"));
  const blocker = join(dir, "blocker");
  writeFileSync(blocker, "x");
  const snap = join(blocker, "q.json");
  const r = await kid(dir, snap, { FAKE_NOW_MS: String(T1), WALL_TICK_MS: "0", PERCENT: "50", MODE: "twice", FAKE_NOW2_MS: String(T1 + 1000) });
  assert.equal(r.json.first.remaining, 50);
  assert.equal(r.json.first.persisted, false);
  assert.ok(r.json.first.persistError);
  assert.equal(r.json.first.fetchCount, 1);
  assert.equal(r.json.second.fetchCount, 2, "second call refetches; failed candidate was never cached");
  assert.equal(r.json.second.fromCache, false);
  assert.equal(r.json.second.persisted, false);
});

// #234 defect 6 (caller TTL): a cache entry created under a long TTL is not
// usable by a caller asking for a shorter TTL once now passes observed+ttl.
test("#234: caller TTL governs usable cache hit", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02ttl-"));
  const snap = join(dir, "q.json");
  const r = await kid(dir, snap, { FAKE_NOW_MS: String(T1), WALL_TICK_MS: "0", PERCENT: "50", MODE: "twice", TTL_MS: "999999", TTL2_MS: "1000", FAKE_NOW2_MS: String(T1 + 5000) });
  assert.equal(r.json.first.fetchCount, 1);
  assert.equal(r.json.second.fetchCount, 2, "caller TTL expired (now >= observed+ttl) despite creator expiresAtMs");
  assert.equal(r.json.second.fromCache, false);
  assert.equal(r.json.second.remaining, 50);
});

test("SYS-02 S9: held lock fails persistence closed (reported), next writer after release succeeds", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02s9-"));
  const snap = join(dir, "q.json");
  writeFileSync(`${snap}.lock`, `${process.pid}\n`);
  const held = await kid(dir, snap, { FAKE_NOW_MS: String(T1), WALL_TICK_MS: "0", PERCENT: "50" });
  assert.equal(held.json.first.remaining, 50);
  assert.equal(held.json.first.persisted, false);
  assert.match(held.json.first.persistError ?? "", /lock/);
  rmSync(`${snap}.lock`);
  const free = await kid(dir, snap, { FAKE_NOW_MS: String(T1 + 1000), WALL_TICK_MS: "0", PERCENT: "40" });
  assert.equal(free.json.first.persisted, true);
  assert.equal(docRemaining(snap), 60);
});

// #234 defect 5: an orphan lock (stale mtime + dead owner pid) is reclaimed
// by the quota commit path (opt-in reclaim), so a second writer persists.
test("#234: orphan lock (stale + dead owner pid) reclaimed by second writer", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02orphan-"));
  const snap = join(dir, "q.json");
  const victim = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" });
  const deadPid = victim.pid;
  victim.kill("SIGKILL");
  await new Promise((resolve) => victim.on("close", resolve));
  assert.throws(() => process.kill(deadPid, 0), /ESRCH/);
  writeFileSync(`${snap}.lock`, `${deadPid}\n`);
  const old = new Date(Date.now() - 120000);
  utimesSync(`${snap}.lock`, old, old);
  const r = await kid(dir, snap, { FAKE_NOW_MS: String(T1), WALL_TICK_MS: "0", PERCENT: "40" });
  assert.equal(r.json.first.remaining, 60);
  assert.equal(r.json.first.persisted, true, "stale lock with dead owner reclaimed, persistence succeeds");
  assert.equal(docRemaining(snap), 60);
  assert.equal(existsSync(`${snap}.lock`), false);
});

// #234 defect 6 (tie): equal completion stamps keep the first persisted
// evidence; a later writer with the same observedAtMs does not overwrite.
test("#234: tie on observedAtMs keeps first persisted evidence", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02tie-"));
  const snap = join(dir, "q.json");
  const started = join(dir, "a-started"), release = join(dir, "a-release");
  // A completes at T1+4000+1000 = T1+5000 (remaining 10), held until B lands.
  const a = kid(dir, snap, { FAKE_NOW_MS: String(T1 + 4000), WALL_TICK_MS: "1000", PERCENT: "90", STARTED_FILE: started, RELEASE_FILE: release });
  await waitForFile(started, "writer A fetch start");
  // B completes at T1+5000 (remaining 77) and persists first.
  const b = await kid(dir, snap, { FAKE_NOW_MS: String(T1), WALL_TICK_MS: "5000", PERCENT: "23" });
  assert.equal(b.json.first.persisted, true);
  assert.equal(readDoc(snap).observedAtMs, T1 + 5000);
  writeFileSync(release, "go");
  const ra = await a;
  assert.equal(docRemaining(snap), 77, "first persisted wins the tie");
  assert.equal(ra.json.first.remaining, 77, "tied writer adopts the stored evidence");
  assert.equal(ra.json.first.persisted, false);
  assert.equal(ra.json.first.supersededBy, T1 + 5000);
  assert.equal(ra.json.first.stale, false);
});

// #234 defect 6 (legacy): a persisted doc without observedAtMs/acquiredAt
// keys ordering by expiresAtMs (inflated by TTL) must not supersede a
// fresher writer; its ordering key is 0.
test("#234: legacy doc without observedAtMs/acquiredAt does not supersede fresher writer", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02legacy-"));
  const snap = join(dir, "q.json");
  const seed = await kid(dir, snap, { FAKE_NOW_MS: String(T1), WALL_TICK_MS: "0", PERCENT: "23" }); // remaining 77
  assert.equal(seed.json.first.persisted, true);
  const doc = readDoc(snap);
  delete doc.observedAtMs;
  delete doc.snapshot.acquiredAt;
  doc.expiresAtMs = T1 + 10 * 365 * 86400000; // legacy inflated ordering fallback
  writeFileSync(snap, JSON.stringify(doc));
  const r = await kid(dir, snap, { FAKE_NOW_MS: String(T1 + 60000), WALL_TICK_MS: "0", PERCENT: "90" }); // remaining 10, fresher
  assert.equal(r.json.first.remaining, 10);
  assert.equal(r.json.first.persisted, true, "legacy expiresAtMs no longer inflates ordering");
  assert.equal(docRemaining(snap), 10);
});

// #234 defect 3: superseded adoption rechecks the stored snapshot at commit
// time; a stored snapshot whose reset has since passed is returned
// stale-marked, never fresh.
test("#234: superseded adoption after stored reset passed is stale-marked", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02adopt-"));
  const snap = join(dir, "q.json");
  const started = join(dir, "a-started"), release = join(dir, "a-release");
  const storedReset = Date.now() + 1500;
  // A (older observed, far-future own reset) is held in fetch while B lands.
  // Tick 30000 keeps A's observed (T1-30000) older than B's (T1) while its
  // patched wall clock at commit is past the stored reset (real +3s margin).
  const a = kid(dir, snap, { FAKE_NOW_MS: String(T1 - 60000), WALL_TICK_MS: "30000", PERCENT: "90", STARTED_FILE: started, RELEASE_FILE: release });
  await waitForFile(started, "writer A fetch start");
  const b = await kid(dir, snap, { FAKE_NOW_MS: String(T1), WALL_TICK_MS: "0", PERCENT: "23", RESET_AT: new Date(storedReset).toISOString() }); // remaining 77
  assert.equal(b.json.first.persisted, true);
  const deadline = Date.now() + 10000;
  while (Date.now() < storedReset + 300) {
    if (Date.now() > deadline) assert.fail("stored reset never passed");
    await new Promise((r) => setTimeout(r, 20));
  }
  writeFileSync(release, "go");
  const ra = await a;
  assert.equal(ra.json.first.persisted, false);
  assert.equal(ra.json.first.supersededBy, T1);
  assert.equal(ra.json.first.stale, true, "stored reset passed by commit time: adoption is stale-marked");
  assert.equal(ra.json.first.remaining, 77);
  assert.equal(docRemaining(snap), 77);
});

test("#244-5: superseded adoption respects caller TTL, not only creator expiresAtMs", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02adoptttl-"));
  const snap = join(dir, "q.json");
  const started = join(dir, "a-started"), release = join(dir, "a-release");
  // A (tie observed T1+5000, remaining 10) is held; its caller TTL is 1000ms.
  const a = kid(dir, snap, { FAKE_NOW_MS: String(T1 + 4000), WALL_TICK_MS: "1000", PERCENT: "90", TTL_MS: "1000", STARTED_FILE: started, RELEASE_FILE: release });
  await waitForFile(started, "writer A fetch start");
  // B lands first at the same observed T1+5000 (remaining 77) under a long
  // creator TTL, so stored expiresAtMs is far in the future.
  const b = await kid(dir, snap, { FAKE_NOW_MS: String(T1), WALL_TICK_MS: "5000", PERCENT: "23", TTL_MS: "999999" });
  assert.equal(b.json.first.persisted, true);
  assert.equal(readDoc(snap).observedAtMs, T1 + 5000);
  writeFileSync(release, "go");
  const ra = await a;
  assert.equal(ra.json.first.persisted, false);
  assert.equal(ra.json.first.supersededBy, T1 + 5000);
  assert.equal(ra.json.first.remaining, 77, "stored evidence still returned for diagnostics");
  assert.equal(ra.json.first.stale, true, "caller TTL expired vs stored observedAtMs: adoption must not be fresh");
});

test("SYS-02 S8: process killed during fetch preserves prior persisted snapshot", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02s8-"));
  const snap = join(dir, "q.json");
  const seed = await kid(dir, snap, { FAKE_NOW_MS: String(T1), WALL_TICK_MS: "0", PERCENT: "30" });
  assert.equal(seed.json.first.persisted, true);
  const beforeDoc = readFileSync(snap, "utf8");
  await kid(dir, snap, { FAKE_NOW_MS: String(T1 + 60000), DELAY_MS: "30000", PERCENT: "99" }, { killAfterMs: 400 });
  assert.equal(readFileSync(snap, "utf8"), beforeDoc);
});

test("SYS-02 S5: different configuration identity on same path never adopts other's evidence", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02s5-"));
  const snap = join(dir, "q.json");
  const a = await kid(dir, snap, { FAKE_NOW_MS: String(T1), WALL_TICK_MS: "0", PERCENT: "10", OPENCODE_API_KEY: "key-A" });
  assert.equal(a.json.first.remaining, 90);
  const bCold = await kid(dir, snap, { FAKE_NOW_MS: String(T1 + 1000), WALL_TICK_MS: "0", PERCENT: "80", OPENCODE_API_KEY: "key-B", REFRESH: "false" });
  assert.equal(bCold.json.first.remaining, null, "key-B refresh:false sees no evidence, never key-A's");
  const b = await kid(dir, snap, { FAKE_NOW_MS: String(T1 + 2000), WALL_TICK_MS: "0", PERCENT: "80", OPENCODE_API_KEY: "key-B" });
  assert.equal(b.json.first.remaining, 20);
  assert.equal(b.json.first.persisted, true, "identity mismatch on commit overwrites (own config), ordering only applies within identity");
});

test("SYS-02 S4: corrupt persisted snapshot is cold on read:false, refreshed on refresh:true (no crash)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sys02s4-"));
  const snap = join(dir, "q.json");
  writeFileSync(snap, "{garbage");
  const cold = await kid(dir, snap, { FAKE_NOW_MS: String(T1), WALL_TICK_MS: "0", PERCENT: "50", REFRESH: "false" });
  assert.equal(cold.json.first.remaining, null);
  const fresh = await kid(dir, snap, { FAKE_NOW_MS: String(T1), WALL_TICK_MS: "0", PERCENT: "50" });
  assert.equal(fresh.json.first.remaining, 50);
  assert.equal(fresh.json.first.persisted, true);
});
