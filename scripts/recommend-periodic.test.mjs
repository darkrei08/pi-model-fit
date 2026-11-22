import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const script = join(root, "scripts/recommend-periodic.mjs");
const hash = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");

function run(outDir, rolesPath) {
  return spawnSync(process.execPath, [script, "--weekly", "--date", "2026-11-21", "--out-dir", outDir, "--roles", rolesPath], { encoding: "utf8", cwd: root });
}

test("periodic recommendation is deterministic and does not touch canonical files", () => {
  const dir = mkdtempSync(join(tmpdir(), "periodic-fit-"));
  const rolesPath = join(dir, "settings.json");
  writeFileSync(rolesPath, JSON.stringify({ modelAliases: {
    "developer-model": "cliproxyapi/go/deepseek-v4.1-flash:high",
    "reviewer-model": "cliproxyapi/gpt-6-sol:high",
    "summarizer-model": "cliproxyapi/go/deepseek-v4.1-flash:low",
  } }, null, 2) + "\n");
  const canon = join(root, "references/comparison-canon.md");
  const observations = join(root, "references/model-observations.json");
  const allowances = join(root, "references/plan-allowances.json");
  const before = [hash(canon), hash(observations), hash(allowances), hash(rolesPath)];
  const a = join(dir, "a");
  const b = join(dir, "b");
  try {
    for (const out of [a, b]) {
      const result = run(out, rolesPath);
      assert.equal(result.status, 0, result.stderr);
      const report = readFileSync(join(out, "2026-11-21-periodic-recommendation.md"), "utf8");
      assert.match(report, /Source weights/);
      assert.match(report, /D1-D6 outcomes/);
      assert.match(report, /Independence check/);
      assert.match(report, /different family .* from writer family/);
      assert.match(report, /WEAK/);
      assert.match(report, /canonical files were not modified/);
      const diff = readFileSync(join(out, "2026-11-21-periodic-recommendation.diff"), "utf8");
      assert.match(diff, /references\/comparison-canon\.md/);
      assert.match(diff, /settings\.json/);
    }
    for (const name of ["2026-11-21-periodic-recommendation.md", "2026-11-21-periodic-recommendation.json", "2026-11-21-periodic-recommendation.diff"]) {
      assert.equal(hash(join(a, name)), hash(join(b, name)), `${name} is not repeatable`);
    }
    const staleOut = join(dir, "stale");
    const stale = spawnSync(process.execPath, [script, "--weekly", "--date", "2026-11-22", "--out-dir", staleOut, "--roles", rolesPath], { encoding: "utf8", cwd: root });
    assert.equal(stale.status, 0, stale.stderr);
    assert.match(readFileSync(join(staleOut, "2026-11-22-periodic-recommendation.md"), "utf8"), /STALE/);
    const after = [hash(canon), hash(observations), hash(allowances), hash(rolesPath)];
    assert.deepEqual(after, before, "canonical or role fixture changed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
