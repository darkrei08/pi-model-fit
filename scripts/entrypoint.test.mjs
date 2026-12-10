import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isEntrypoint } from "./lib/entrypoint.mjs";

test("recognises the entrypoint through a symlink", () => {
  const dir = mkdtempSync(join(tmpdir(), "entrypoint-"));
  const real = join(dir, "real.mjs");
  writeFileSync(real, "");
  const link = join(dir, "link.mjs");
  symlinkSync(real, link);
  const metaUrl = pathToFileURL(real).href;
  assert.equal(isEntrypoint(metaUrl, real), true);
  // The installed path is a link: without realpath this returned false and the
  // CLI exited 0 having done nothing.
  assert.equal(isEntrypoint(metaUrl, link), true);
  assert.equal(isEntrypoint(metaUrl, join(dir, "other.mjs")), false);
  assert.equal(isEntrypoint(metaUrl, undefined), false);
});

test("a real CLI invoked through a symlink runs and prints the same output", () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const dir = mkdtempSync(join(tmpdir(), "entrypoint-cli-"));
  cpSync(join(root, "scripts"), join(dir, "scripts"), { recursive: true });
  mkdirSync(join(dir, "references"));
  cpSync(join(root, "references", "threshold-policy.json"), join(dir, "references", "threshold-policy.json"));
  const cli = join(dir, "scripts", "threshold-policy.mjs");
  const link = join(dir, "link.mjs");
  symlinkSync(cli, link);
  const direct = spawnSync(process.execPath, [cli], { encoding: "utf8" });
  const linked = spawnSync(process.execPath, [link], { encoding: "utf8" });
  assert.equal(direct.status, 0, direct.stderr);
  assert.equal(linked.status, 0, linked.stderr);
  // Exit 0 alone is not success: the symlinked run must produce real output.
  assert.ok(linked.stdout.trim().length > 0);
  assert.equal(linked.stdout, direct.stdout);
});
