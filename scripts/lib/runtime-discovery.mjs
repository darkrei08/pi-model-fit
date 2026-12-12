// CP-R04 (#222): ONE shared runtime-discovery resolver for all Pi runtime
// harnesses (scripts/compaction-runtime.test.mjs, scripts/wire-budget.test.mjs,
// and scripts/agent-session-runtime.test.mjs — third consumer, CP-R05/#223).
//
// Egress boundary (honest statement): this module only locates already-installed
// Pi code on disk. It performs no network access and installs nothing. The
// harnesses' "no egress" property comes from their exercised paths (injected
// fetch / stubbed transport primitives around the real installed code), NOT
// from any general network block imposed here.
//
// Module-cache isolation: this module holds no mutable state. node --test runs
// each harness file in its own subprocess, so the harnesses never share a
// module cache; within a file, repeated dynamic imports of the same installed
// file intentionally reuse the cached module.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

export const REQUIRE_RUNTIME_ENV = "PI_MODEL_FIT_REQUIRE_RUNTIME";

/** Probe paths (relative to a node_modules dir) marking a usable Pi install. */
const DEFAULT_PROBES = [
  "@earendil-works/pi-coding-agent/dist/core/compaction/compaction.js",
  "@earendil-works/pi-ai/dist/api/openai-completions.js",
];

/**
 * Parse a semver string (optional leading `v`, optional `-prerelease`,
 * optional `+build` ignored for precedence) into
 * { major, minor, patch, prerelease: string[] | null }; null when invalid.
 */
export function parseSemver(value) {
  if (typeof value !== "string") return null;
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.exec(value.trim());
  if (!m) return null;
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), prerelease: m[4] ? m[4].split(".") : null };
}

function comparePrerelease(a, b) {
  // SemVer precedence: a release outranks any of its prereleases; numeric
  // identifiers compare numerically and rank below alphanumeric ones; a
  // shorter identifier list ranks below a longer one with an equal prefix.
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i >= a.length) return -1;
    if (i >= b.length) return 1;
    const x = a[i];
    const y = b[i];
    if (x === y) continue;
    const xNum = /^\d+$/.test(x);
    const yNum = /^\d+$/.test(y);
    if (xNum && yNum) return Number(x) < Number(y) ? -1 : 1;
    if (xNum) return -1;
    if (yNum) return 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

/** Numeric semver compare incl. prerelease precedence: -1/0/1. Unparseable versions sort below parseable. */
export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa && !pb) return 0;
  if (!pa) return -1;
  if (!pb) return 1;
  for (const k of ["major", "minor", "patch"]) {
    if (pa[k] !== pb[k]) return pa[k] < pb[k] ? -1 : 1;
  }
  return comparePrerelease(pa.prerelease, pb.prerelease);
}

/** Ascending numeric-semver sort; non-semver directory names are dropped. */
export function sortReleaseVersions(names) {
  return names.filter((n) => parseSemver(n) !== null).sort(compareSemver);
}

export function isRuntimeRequired(env = process.env) {
  const v = env[REQUIRE_RUNTIME_ENV];
  return typeof v === "string" && ["1", "true", "yes"].includes(v.trim().toLowerCase());
}

export function readPackageVersion(pkgDir) {
  try {
    const v = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"))?.version;
    return typeof v === "string" && parseSemver(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * Resolve the installed Pi node_modules dir.
 * Precedence: PI_RUNTIME_NM override (verbatim) > highest semver release dir
 * (full semver precedence incl. prerelease) under
 * <home>/.pi/agent/install/releases satisfying ALL required probes.
 * Returns { nm, piVersion, piAiVersion, source } with nm=null when absent.
 */
export function resolvePiRuntime({ env = process.env, homeDir = homedir(), probes = DEFAULT_PROBES } = {}) {
  const infoFor = (nm, source) => ({
    nm,
    piVersion: nm ? readPackageVersion(join(nm, "@earendil-works/pi-coding-agent")) : null,
    piAiVersion: nm ? readPackageVersion(join(nm, "@earendil-works/pi-ai")) : null,
    source,
  });
  if (env.PI_RUNTIME_NM) return infoFor(env.PI_RUNTIME_NM, "PI_RUNTIME_NM");
  const releases = join(homeDir, ".pi/agent/install/releases");
  if (!existsSync(releases)) return infoFor(null, "releases");
  const versions = sortReleaseVersions(readdirSync(releases));
  for (const version of versions.reverse()) {
    const nm = join(releases, version, "node_modules");
    if (probes.every((p) => existsSync(join(nm, p)))) return infoFor(nm, "releases");
  }
  return infoFor(null, "releases");
}

/** Missing relative paths under info.nm (all of them when nm is null). */
export function missingRuntimePaths(info, relativePaths) {
  if (!info?.nm) return [...relativePaths];
  return relativePaths.filter((p) => !existsSync(join(info.nm, p)));
}

/**
 * Gate a harness test on the runtime. Emits a TAP diagnostic with the resolved
 * Pi / pi-ai versions. Missing runtime: skips normally, but FAILS when
 * PI_MODEL_FIT_REQUIRE_RUNTIME=1 (mandatory runtime mode, CP-R04 H6/H3).
 * `extraMissing` names absent harness-specific dependencies (e.g. pi-vcc).
 * Returns true when the runtime is usable.
 */
export function gateRuntime(t, info, { needed = [], extraMissing = [], label = "runtime" } = {}) {
  const missing = [...missingRuntimePaths(info, needed), ...extraMissing];
  const diag = `resolved Pi runtime: pi=${info?.piVersion ?? "none"} pi-ai=${info?.piAiVersion ?? "none"} nm=${info?.nm ?? "none"} source=${info?.source ?? "none"}`;
  t.diagnostic?.(diag);
  if (missing.length === 0) return true;
  const msg = `installed Pi runtime incomplete for ${label}: missing ${missing.join(", ")} (set PI_RUNTIME_NM or run on the operator host)`;
  if (isRuntimeRequired()) assert.fail(`${msg} [${REQUIRE_RUNTIME_ENV}=1: mandatory runtime mode]`);
  t.skip(msg);
  return false;
}

/** Register force-removal of a temp dir when the test finishes. */
export function trackTemp(t, dir) {
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** Create a unique tracked temp dir (concurrent-run safe: unique prefix). */
export function makeTrackedTemp(t, prefix) {
  return trackTemp(t, mkdtempSync(join(tmpdir(), prefix)));
}

/** Save an env var and restore it (or delete it) when the test finishes. */
export function preserveEnv(t, key) {
  const prev = process.env[key];
  t.after(() => {
    if (prev === undefined) delete process.env[key];
    else process.env[key] = prev;
  });
  return prev;
}
