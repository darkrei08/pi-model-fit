#!/usr/bin/env node
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readPackage } from "./package-check.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));

// The Console entry is ui/extension.js once MF-30..32 land on dev; until
// then the packed Pi entry is extensions/pi-model-fit.ts. Either way the
// installed tarball must contain the declared entry and the entry must
// load and register when exercised from the installed copy, not just be
// listed in the archive.
const consoleExtension = "ui/extension.js";

test("installed tarball carries and exercises the Pi extension entry (ui/extension.js when present)", async () => {
  const pkg = readPackage(root);
  const tmp = mkdtempSync(join(tmpdir(), "pi-model-fit-tarball-"));
  try {
    execFileSync("npm", ["pack", "--pack-destination", tmp], { cwd: root, encoding: "utf8", timeout: 120_000 });
    const tarballName = readdirSync(tmp).find((name) => name.endsWith(".tgz"));
    assert.ok(tarballName, "npm pack produced a tarball");
    const tarball = join(tmp, tarballName);

    const listing = execFileSync("tar", ["-tzf", tarball], { encoding: "utf8", timeout: 60_000 })
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    const packed = (path) => listing.includes(`package/${path}`);

    for (const resource of (pkg.pi?.extensions ?? []).map((entry) => entry.replace(/^\.\//, ""))) {
      assert.ok(packed(resource), `packed tarball must contain ${resource}`);
    }
    assert.ok(packed("package.json"), "packed tarball must contain package.json");
    assert.ok(packed("scripts/package-check.mjs"), "packed tarball must contain scripts/package-check.mjs");

    const hasUiExtension = packed(consoleExtension);
    if (hasUiExtension) {
      assert.ok(
        (pkg.pi?.extensions ?? []).includes(`./${consoleExtension}`),
        `packed tarball contains ${consoleExtension} but pi.extensions does not declare ./${consoleExtension}`,
      );
    } else {
      // Pre-MF-30..32 dev tip: name the expected Console entry so its absence
      // is a visible assertion, and pin the legacy entry that is packed today.
      assert.ok(existsSync(join(root, consoleExtension)) === false, `${consoleExtension} exists in source but was not packed`);
      assert.ok(packed("extensions/pi-model-fit.ts"), "packed tarball must contain the legacy extension entry before ui/extension.js lands");
    }

    const installDir = join(tmp, "install");
    execFileSync("npm", ["install", "--prefix", installDir, "--ignore-scripts", "--no-audit", "--no-fund", tarball], {
      cwd: tmp,
      encoding: "utf8",
      timeout: 180_000,
    });
    const installedRoot = join(installDir, "node_modules", "pi-model-fit");
    assert.ok(existsSync(installedRoot), "tarball installed into isolated temp dir");

    const entry = hasUiExtension ? consoleExtension : (pkg.pi.extensions[0] ?? "").replace(/^\.\//, "");
    assert.ok(entry, "installed package declares a Pi extension entry");
    // Node refuses type stripping for files under node_modules
    // (ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING); Pi's own loader handles
    // the .ts entry in place. Exercise identical bytes copied outside
    // node_modules for .ts entries, and import .js entries (ui/extension.js)
    // in place from the installed copy.
    let entryToLoad = join(installedRoot, entry);
    if (entry.endsWith(".ts")) {
      const exerciseDir = join(tmp, "exercise");
      mkdirSync(exerciseDir, { recursive: true });
      entryToLoad = join(exerciseDir, entry.split("/").pop());
      copyFileSync(join(installedRoot, entry), entryToLoad);
    }
    const mod = await import(pathToFileURL(entryToLoad).href);
    assert.equal(typeof mod.default, "function", `installed ${entry} default export is a register function`);
    const commands = [];
    const events = [];
    mod.default({
      registerCommand: (name) => { commands.push(name); },
      on: (name) => { events.push(name); return () => {}; },
    });
    assert.ok(commands.length > 0, `installed ${entry} registers at least one command`);
    if (typeof mod.frame === "function") {
      const framed = mod.frame("tarball smoke", ["body"], "footer", 40);
      assert.ok(Array.isArray(framed) && framed.join("\n").includes("tarball smoke"), "installed extension frame() renders");
    }

    const check = execFileSync("node", [join(installedRoot, "scripts/package-check.mjs")], { encoding: "utf8", timeout: 60_000 });
    assert.match(check, /package metadata check passed/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
