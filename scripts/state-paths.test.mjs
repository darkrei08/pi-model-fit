import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cacheDir, healthSnapshotPath, latestReportInDirs, legacyReportsDir, reportsDir, reportSearchDirs } from "./lib/state-paths.mjs";

test("cacheDir mirrors the preflight cache base (XDG_CACHE_HOME, else ~/.cache)", () => {
  assert.equal(cacheDir({ env: { XDG_CACHE_HOME: "/xdg" }, homeDir: "/home/u" }), join("/xdg", "pi-model-fit"));
  assert.equal(cacheDir({ env: {}, homeDir: "/home/u" }), join("/home/u", ".cache", "pi-model-fit"));
  // Platform does not change the base: preflight applies XDG everywhere.
  assert.equal(cacheDir({ env: {}, homeDir: "/home/u", platform: "win32" }), join("/home/u", ".cache", "pi-model-fit"));
});

test("reportsDir is <cacheBase>/reports and PI_MODEL_FIT_REPORTS_DIR wins", () => {
  assert.equal(reportsDir({ env: { XDG_CACHE_HOME: "/xdg" }, homeDir: "/home/u" }), join("/xdg", "pi-model-fit", "reports"));
  assert.equal(reportsDir({ env: {}, homeDir: "/home/u", packageRoot: "/pkg" }), join("/home/u", ".cache", "pi-model-fit", "reports"));
  assert.equal(reportsDir({ env: { PI_MODEL_FIT_REPORTS_DIR: "/tmp/my-reports" }, homeDir: "/home/u" }), "/tmp/my-reports");
});

test("legacyReportsDir is the package-root reports/ (read-only fallback)", () => {
  assert.equal(legacyReportsDir({ packageRoot: "/pkg" }), join("/pkg", "reports"));
  const dirs = reportSearchDirs({ env: { XDG_CACHE_HOME: "/xdg" }, homeDir: "/home/u", packageRoot: "/pkg" });
  assert.deepEqual(dirs, [join("/xdg", "pi-model-fit", "reports"), join("/pkg", "reports")]);
});

test("healthSnapshotPath defaults under the cache base; PI_MODEL_FIT_HEALTH_SNAPSHOT wins (#19 C8)", () => {
  assert.equal(healthSnapshotPath({ env: { XDG_CACHE_HOME: "/xdg" }, homeDir: "/home/u" }), join("/xdg", "pi-model-fit", "health-snapshot.json"));
  assert.equal(healthSnapshotPath({ env: { PI_MODEL_FIT_HEALTH_SNAPSHOT: "/tmp/h.json" }, homeDir: "/home/u" }), "/tmp/h.json");
});

test("latestReportInDirs prefers the user dir, falls back to legacy, else null", () => {
  const dir = mkdtempSync(join(tmpdir(), "mf-state-paths-"));
  try {
    const user = join(dir, "user");
    const legacy = join(dir, "legacy");
    mkdirSync(user, { recursive: true });
    mkdirSync(legacy, { recursive: true });
    writeFileSync(join(user, "2026-01-01.md"), "user\n");
    writeFileSync(join(legacy, "2026-02-02.md"), "legacy newer but fallback\n");
    writeFileSync(join(legacy, "README.md"), "ignore\n");
    const hit = latestReportInDirs([user, legacy]);
    assert.equal(hit.name, "2026-01-01.md");
    assert.equal(hit.path, join(user, "2026-01-01.md"));

    // User dir missing/empty: legacy fixture is read (migration path).
    const emptyUser = join(dir, "missing-user");
    assert.equal(latestReportInDirs([emptyUser, legacy]).name, "2026-02-02.md");
    assert.equal(latestReportInDirs([join(dir, "nope"), join(dir, "also-nope")]), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
