import assert from "node:assert/strict";
import { mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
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
