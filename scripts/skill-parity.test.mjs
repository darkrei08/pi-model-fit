import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { compareSkillTrees, listTrackedFiles, LOCAL_ONLY_FILES, refreshSkillCopy, renderSkillParity } from "./skill-parity.mjs";

function tree() {
  const root = mkdtempSync(join(tmpdir(), "skill-parity-"));
  const source = join(root, "source");
  const deployed = join(root, "deployed");
  mkdirSync(source, { recursive: true });
  mkdirSync(deployed, { recursive: true });
  return { source, deployed };
}

test("compare reports identical tracked files", () => {
  const { source, deployed } = tree();
  writeFileSync(join(source, "SKILL.md"), "same\n");
  writeFileSync(join(deployed, "SKILL.md"), "same\n");
  const result = compareSkillTrees({ sourceRoot: source, deployedRoot: deployed, trackedFiles: ["SKILL.md"] });
  assert.equal(result.state, "identical");
  assert.deepEqual(result.differences, []);
});

test("compare names modified and missing files", () => {
  const { source, deployed } = tree();
  writeFileSync(join(source, "SKILL.md"), "repo\n");
  writeFileSync(join(deployed, "SKILL.md"), "old\n");
  writeFileSync(join(source, "new.mjs"), "new\n");
  const result = compareSkillTrees({ sourceRoot: source, deployedRoot: deployed, trackedFiles: ["SKILL.md", "new.mjs"] });
  assert.equal(result.state, "divergent");
  assert.deepEqual(result.differences.map((item) => [item.kind, item.path]), [["modified", "SKILL.md"], ["missing", "new.mjs"]]);
  const rendered = renderSkillParity(result);
  assert.match(rendered, /modified SKILL\.md/);
  assert.match(rendered, /missing new\.mjs/);
});

test("refresh copies repo files to deployed tree and creates a backup", () => {
  const { source, deployed } = tree();
  writeFileSync(join(source, "SKILL.md"), "repo\n");
  writeFileSync(join(source, "nested.mjs"), "nested\n");
  writeFileSync(join(deployed, "SKILL.md"), "old\n");
  const backup = join(deployed, "..", "backup");
  const refresh = refreshSkillCopy({ sourceRoot: source, deployedRoot: deployed, trackedFiles: ["SKILL.md", "nested.mjs"], backupDir: backup });
  assert.deepEqual(refresh.copied, ["SKILL.md", "nested.mjs"]);
  assert.equal(refresh.backupDir, backup);
  const after = compareSkillTrees({ sourceRoot: source, deployedRoot: deployed, trackedFiles: ["SKILL.md", "nested.mjs"] });
  assert.equal(after.state, "identical");
});

test("listTrackedFiles omits local-only review and ODD artifacts", () => {
  const root = mkdtempSync(join(tmpdir(), "skill-parity-local-only-"));
  execFileSync("git", ["-C", root, "init", "-q"], { stdio: "ignore" });
  writeFileSync(join(root, "SKILL.md"), "skill\n");
  for (const path of LOCAL_ONLY_FILES) {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, "local\n");
  }
  assert.deepEqual(listTrackedFiles(root), ["SKILL.md"]);
});

test("listTrackedFiles includes an untracked file so a new script reaches the deployed copy", () => {
  const root = mkdtempSync(join(tmpdir(), "skill-parity-git-"));
  execFileSync("git", ["-C", root, "init", "-q"], { stdio: "ignore" });
  writeFileSync(join(root, "SKILL.md"), "skill\n");
  writeFileSync(join(root, "new-script.mjs"), "export {};\n");
  writeFileSync(join(root, ".gitignore"), "ignored.mjs\n");
  writeFileSync(join(root, "ignored.mjs"), "export {};\n");
  execFileSync("git", ["-C", root, "add", "SKILL.md", ".gitignore"], { stdio: "ignore" });
  assert.deepEqual(listTrackedFiles(root), [".gitignore", "SKILL.md", "new-script.mjs"]);
});
