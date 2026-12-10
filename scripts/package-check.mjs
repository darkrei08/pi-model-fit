#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isEntrypoint } from "./lib/entrypoint.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const requiredResources = [
  ["extensions", "./extensions/pi-model-fit.ts"],
  ["skills", "./SKILL.md"],
];
const requiredFiles = ["./scripts", "./references", "./prompts", "./directives"];
// MF-30..32 introduce the Console entry at ui/extension.js. That file is not
// on the dev tip this check was added against (43d6ea7, PR #143), where
// extensions/pi-model-fit.ts above is still the packed Pi entry, so the Pi
// declaration is only enforced once ui/extension.js exists. The files[]
// coverage below is enforced unconditionally: package.json lists "ui", so
// the packed tarball carries ui/extension.js as soon as it lands.
const consoleExtension = "./ui/extension.js";
const requiredExclusions = ["!references/benchmarks/**", "!references/gateway-sync/**", "!reports/**"];
const forbiddenInclusions = [
  "references/benchmarks/2026-11-21/mapping.json",
  "references/benchmarks/2026-11-21/summary.json",
  "references/gateway-sync/2026-11-25/catalog.json",
  "references/gateway-sync/2026-11-25/sync.json",
];

export function readPackage(rootDirectory = root) {
  return JSON.parse(readFileSync(resolve(rootDirectory, "package.json"), "utf8"));
}

function isListed(resource, files) {
  const normalized = resource.replace(/^\.\//, "");
  return files.some((entry) => {
    const prefix = String(entry).replace(/^\.\//, "").replace(/\/$/, "");
    return normalized === prefix || normalized.startsWith(`${prefix}/`);
  });
}

export function validatePackage(rootDirectory = root) {
  const pkg = readPackage(rootDirectory);
  const errors = [];
  const files = Array.isArray(pkg.files) ? pkg.files : [];

  if (pkg.name !== "pi-model-fit") errors.push("name must be pi-model-fit");
  if (!/^\d+\.\d+\.\d+$/.test(pkg.version ?? "")) errors.push("version must be semver");
  if (pkg.type !== "module") errors.push("type must be module");
  if (pkg.private === true) errors.push("private packages cannot be published");
  if (!Array.isArray(pkg.keywords) || !pkg.keywords.includes("pi-package")) errors.push("keywords must include pi-package");
  if (Object.keys(pkg.dependencies ?? {}).length > 0) errors.push("runtime dependencies are not allowed");

  for (const [kind, resource] of requiredResources) {
    if (!Array.isArray(pkg.pi?.[kind]) || !pkg.pi[kind].includes(resource)) {
      errors.push(`pi.${kind} must include ${resource}`);
      continue;
    }
    const path = resolve(rootDirectory, resource);
    try {
      statSync(path);
    } catch {
      errors.push(`missing resource ${resource}`);
    }
    if (!isListed(resource, files)) errors.push(`${resource} must be included by files`);
  }

  for (const resource of requiredFiles) {
    try {
      statSync(resolve(rootDirectory, resource));
    } catch {
      errors.push(`missing runtime directory ${resource}`);
    }
    if (!isListed(resource, files)) errors.push(`${resource} must be included by files`);
  }

  if (!isListed(consoleExtension, files)) errors.push(`${consoleExtension} must be included by files`);
  if (existsSync(resolve(rootDirectory, consoleExtension)) && !pkg.pi?.extensions?.includes(consoleExtension)) {
    errors.push(`pi.extensions must include ${consoleExtension}`);
  }

  for (const exclusion of requiredExclusions) {
    if (!files.includes(exclusion)) errors.push(`files must exclude ${exclusion}`);
  }
  for (const resource of forbiddenInclusions) {
    if (files.includes(resource)) errors.push(`files must not explicitly include ${resource}`);
  }

  // A direct argv[1] comparison silently exits 0 through a symlinked install.
  const scripts = resolve(rootDirectory, "scripts");
  // The checker itself names the pattern it forbids, so it is not scanned.
  for (const entry of readdirSync(scripts).filter((name) => name.endsWith(".mjs") && name !== "package-check.mjs")) {
    const source = readFileSync(resolve(scripts, entry), "utf8");
    if (source.includes("process.argv[1]")) errors.push(`scripts/${entry} must guard with isEntrypoint from scripts/lib/entrypoint.mjs`);
  }

  return errors;
}

if (isEntrypoint(import.meta.url)) {
  const errors = validatePackage();
  if (errors.length > 0) {
    console.error(["Package metadata check failed:", ...errors.map((error) => `- ${error}`)].join("\n"));
    process.exitCode = 1;
  } else {
    console.log("package metadata check passed");
  }
}
