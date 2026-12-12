// CP-R04 (#222): unit tests for the shared runtime-discovery resolver used by
// both the compaction-runtime and wire-budget harnesses. Pure filesystem
// fixtures in unique temp dirs; no Pi install required.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  compareSemver,
  isRuntimeRequired,
  parseSemver,
  readPackageVersion,
  resolvePiRuntime,
  sortReleaseVersions,
} from "./lib/runtime-discovery.mjs";

test("parseSemver/compareSemver: numeric ordering, not lexicographic (1.10.0 > 1.9.1)", () => {
  assert.deepEqual(parseSemver("1.10.0"), { major: 1, minor: 10, patch: 0, prerelease: null });
  assert.deepEqual(parseSemver("v2.0.3"), { major: 2, minor: 0, patch: 3, prerelease: null });
  assert.equal(parseSemver("not-a-version"), null);
  assert.equal(parseSemver("1.10"), null);
  assert.ok(compareSemver("1.10.0", "1.9.1") > 0, "lexicographic sort would pick 1.9.1; semver must not");
  assert.ok(compareSemver("1.9.1", "1.10.0") < 0);
  assert.equal(compareSemver("1.10.0", "1.10.0"), 0);
  assert.ok(compareSemver("2.0.0", "1.99.99") > 0);
});

test("parseSemver/compareSemver: prerelease ordering (release > prerelease, numeric identifiers numeric)", () => {
  assert.deepEqual(parseSemver("1.0.0-alpha.1"), { major: 1, minor: 0, patch: 0, prerelease: ["alpha", "1"] });
  assert.deepEqual(parseSemver("1.0.0-rc.1+build.5"), { major: 1, minor: 0, patch: 0, prerelease: ["rc", "1"] });
  assert.equal(parseSemver("1.0.0-"), null);
  // SemVer spec precedence chain.
  const chain = ["1.0.0-alpha", "1.0.0-alpha.1", "1.0.0-alpha.beta", "1.0.0-beta", "1.0.0-beta.2", "1.0.0-beta.11", "1.0.0-rc.1", "1.0.0"];
  for (let i = 0; i + 1 < chain.length; i++) assert.ok(compareSemver(chain[i], chain[i + 1]) < 0, `${chain[i]} < ${chain[i + 1]}`);
  assert.ok(compareSemver("1.0.0-alpha.2", "1.0.0-alpha.10") < 0, "numeric prerelease identifiers compare numerically, not lexicographically");
  assert.ok(compareSemver("1.5.1-alpha", "1.5.1") < 0, "prerelease of the pin is below the pinned release");
  assert.ok(compareSemver("1.5.2-alpha", "1.5.1") > 0, "higher core wins regardless of prerelease");
  assert.equal(compareSemver("1.0.0+build", "1.0.0"), 0, "build metadata does not affect precedence");
});

test("sortReleaseVersions: ascending numeric, non-semver entries dropped", () => {
  assert.deepEqual(sortReleaseVersions(["1.9.1", "1.10.0", "1.2.3", "latest", ""]), ["1.2.3", "1.9.1", "1.10.0"]);
  assert.deepEqual(sortReleaseVersions(["1.0.0", "1.0.0-rc.1", "1.0.0-alpha"]), ["1.0.0-alpha", "1.0.0-rc.1", "1.0.0"]);
});

test("isRuntimeRequired: only explicit 1/true/yes enable mandatory mode", () => {
  assert.equal(isRuntimeRequired({ PI_MODEL_FIT_REQUIRE_RUNTIME: "1" }), true);
  assert.equal(isRuntimeRequired({ PI_MODEL_FIT_REQUIRE_RUNTIME: "true" }), true);
  assert.equal(isRuntimeRequired({ PI_MODEL_FIT_REQUIRE_RUNTIME: "0" }), false);
  assert.equal(isRuntimeRequired({}), false);
  assert.equal(isRuntimeRequired({ PI_MODEL_FIT_REQUIRE_RUNTIME: "" }), false);
});

function fakeRelease(home, version, { withPi = true, withPiAi = true } = {}) {
  const nm = join(home, ".pi/agent/install/releases", version, "node_modules");
  if (withPi) {
    const dist = join(nm, "@earendil-works/pi-coding-agent/dist/core/compaction");
    mkdirSync(dist, { recursive: true });
    writeFileSync(join(dist, "compaction.js"), "");
    const pkgDir = join(nm, "@earendil-works/pi-coding-agent");
    writeFileSync(join(pkgDir, "package.json"), JSON.stringify({ name: "@earendil-works/pi-coding-agent", version }));
  }
  if (withPiAi) {
    const aiDist = join(nm, "@earendil-works/pi-ai/dist/api");
    mkdirSync(aiDist, { recursive: true });
    writeFileSync(join(aiDist, "openai-completions.js"), "");
  }
  return nm;
}

test("resolvePiRuntime: picks highest semver release (not lexicographic last)", (t) => {
  const home = mkdtempSync(join(tmpdir(), "rtd-home-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  fakeRelease(home, "1.9.1");
  const expected = fakeRelease(home, "1.10.0");
  fakeRelease(home, "9.9.9", { withPi: false, withPiAi: false });
  const info = resolvePiRuntime({ env: {}, homeDir: home });
  assert.equal(info.nm, expected);
  assert.equal(info.piVersion, "1.10.0");
  assert.equal(info.source, "releases");
});

test("resolvePiRuntime: partial highest release falls through to next complete release (ALL probes required)", (t) => {
  const home = mkdtempSync(join(tmpdir(), "rtd-home-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const expected = fakeRelease(home, "1.9.1");
  fakeRelease(home, "1.10.0", { withPiAi: false }); // compaction probe only: partial install
  const info = resolvePiRuntime({ env: {}, homeDir: home });
  assert.equal(info.nm, expected, "highest release missing a required probe must not be selected");
  assert.equal(info.piVersion, "1.9.1");
});

test("resolvePiRuntime: PI_RUNTIME_NM override preserved verbatim", (t) => {
  const home = mkdtempSync(join(tmpdir(), "rtd-home-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  fakeRelease(home, "1.10.0");
  const override = join(home, "elsewhere/node_modules");
  mkdirSync(join(override, "@earendil-works/pi-coding-agent"), { recursive: true });
  writeFileSync(join(override, "@earendil-works/pi-coding-agent/package.json"), JSON.stringify({ version: "3.2.1" }));
  const info = resolvePiRuntime({ env: { PI_RUNTIME_NM: override }, homeDir: home });
  assert.equal(info.nm, override);
  assert.equal(info.piVersion, "3.2.1");
  assert.equal(info.source, "PI_RUNTIME_NM");
});

test("resolvePiRuntime: no releases dir -> nm null (caller skips or fails under mandatory mode)", (t) => {
  const home = mkdtempSync(join(tmpdir(), "rtd-home-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const info = resolvePiRuntime({ env: {}, homeDir: home });
  assert.equal(info.nm, null);
});

test("readPackageVersion: missing/invalid package.json -> null", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "rtd-pkg-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  assert.equal(readPackageVersion(dir), null);
  writeFileSync(join(dir, "package.json"), "{not json");
  assert.equal(readPackageVersion(dir), null);
  writeFileSync(join(dir, "package.json"), JSON.stringify({ version: "1.5.1" }));
  assert.equal(readPackageVersion(dir), "1.5.1");
});
