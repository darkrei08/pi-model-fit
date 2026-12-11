// User-writable state locations (MF-06, #129).
//
// Generated reports are runtime state, not bundled references: in an installed
// package the package directory may be read-only (node_modules), so reports
// live under the same cache base the preflight cache already uses. That base
// mirrors scripts/preflight.mjs exactly (runPreflight default cachePath):
// `$XDG_CACHE_HOME/pi-model-fit` when XDG_CACHE_HOME is set, otherwise
// `~/.cache/pi-model-fit` -- on every platform, just as preflight, catalog.mjs
// (seen.json) and command-registry's defaultCachePath already resolve it.
// The legacy package-root `reports/` stays a read-only fallback so existing
// checkouts keep working; nothing ever writes there by default.
import { readdirSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";

export function cacheDir({ env = process.env, homeDir = homedir(), platform } = {}) {
  void platform; // Mirrors preflight.mjs: the XDG base applies regardless of platform.
  return join(env.XDG_CACHE_HOME ?? join(homeDir, ".cache"), "pi-model-fit");
}

export function reportsDir({ env = process.env, packageRoot, homeDir, platform } = {}) {
  void packageRoot; // The user dir never depends on where the package is installed.
  const override = env.PI_MODEL_FIT_REPORTS_DIR;
  if (override) return isAbsolute(override) ? override : resolve(override);
  return join(cacheDir({ env, homeDir, platform }), "reports");
}

export function legacyReportsDir({ packageRoot } = {}) {
  return join(packageRoot ?? process.cwd(), "reports");
}

// Health-probe artifact (#19 C8): the probe writes its per-family snapshot
// here by default; readers point PI_MODEL_FIT_HEALTH_SNAPSHOT at it (or at
// an operator-chosen --out path). An absolute env override wins, resolved.
export function healthSnapshotPath({ env = process.env, homeDir = homedir(), platform } = {}) {
  const override = env.PI_MODEL_FIT_HEALTH_SNAPSHOT;
  if (override) return isAbsolute(override) ? override : resolve(override);
  return join(cacheDir({ env, homeDir, platform }), "health-snapshot.json");
}

// Search order for readers: user reports dir first, legacy package reports/ second.
export function reportSearchDirs(options = {}) {
  return [reportsDir(options), legacyReportsDir(options)];
}

const DATED_REPORT = /^\d{4}-\d{2}-\d{2}\.md$/;

// Newest dated report in the first directory (in order) that has one.
// A missing directory is skipped (clean no-report state); any other fs error
// propagates with its `code` so callers can surface a bounded, redacted error.
export function latestReportInDirs(dirs) {
  for (const dir of dirs) {
    let names;
    try {
      names = readdirSync(dir);
    } catch (error) {
      if (error?.code === "ENOENT") continue;
      throw error;
    }
    const name = names.filter((n) => DATED_REPORT.test(n)).sort().at(-1);
    if (name) return { name, path: join(dir, name), dir };
  }
  return null;
}
