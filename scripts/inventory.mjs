#!/usr/bin/env node
// Report what is installed, logged in and usable, and what each workflow alias and role resolves to.
// Output is JSON; it never contains tokens.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const dir = process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent");
const json = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };
const has = (cmd) => { try { execFileSync("sh", ["-c", `command -v ${cmd}`], { stdio: "ignore" }); return true; } catch { return false; } };

// `pi --list-models` lists models whose provider is usable (logged in or keyed).
let listed = "";
try { listed = execFileSync("pi", ["--list-models"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { listed = String(e.stdout ?? ""); }
const available = new Set();
const modelsMetadata = {};

for (const line of listed.split("\n")) {
  const parts = line.trim().split(/\s+/);
  if (parts.length >= 2 && parts[0] !== "provider") {
    const [provider, model, context, maxOut, thinking, images] = parts;
    const key = `${provider}/${model}`;
    available.add(key);
    modelsMetadata[key] = {
      provider,
      model,
      context: context ?? "unknown",
      maxOut: maxOut ?? "unknown",
      thinking: thinking === "yes",
      images: images === "yes",
    };
  }
}

// Support both new pi-ext-roles standard and legacy pi-extensible-workflows paths
const extRolesDir = join(dir, "pi-ext-roles");
const legacyWorkflowsDir = join(dir, "pi-extensible-workflows");

let rolesSource = null;
let settingsSource = null;

let roleDir = join(extRolesDir, "roles");
if (existsSync(roleDir)) {
  rolesSource = roleDir;
} else if (existsSync(join(legacyWorkflowsDir, "roles"))) {
  roleDir = join(legacyWorkflowsDir, "roles");
  rolesSource = roleDir;
}

let settings = {};
const extRolesSettings = json(join(extRolesDir, "settings.json"));
const legacySettings = json(join(legacyWorkflowsDir, "settings.json"));

if (extRolesSettings) {
  settings = { ...extRolesSettings };
  settingsSource = join(extRolesDir, "settings.json");
  if (legacySettings?.modelAliases) {
    settings.modelAliases = { ...extRolesSettings.modelAliases, ...legacySettings.modelAliases };
  }
} else if (legacySettings) {
  settings = { ...legacySettings };
  settingsSource = join(legacyWorkflowsDir, "settings.json");
}

const aliases = settings.modelAliases ?? {};
const resolve = (name) => {
  let ref = name, effort;
  for (let i = 0; i < 10 && ref in aliases; i++) {
    const [target, e] = String(aliases[ref]).split(/:(?=[^:/]*$)/);
    ref = target; effort ??= e; // outermost effort wins
  }
  const meta = modelsMetadata[ref];
  return {
    model: ref,
    effort: effort ?? null,
    available: available.has(ref),
    context: meta?.context ?? null,
    maxOut: meta?.maxOut ?? null,
    thinking: meta?.thinking ?? null,
  };
};

const roles = (roleDir && existsSync(roleDir)) ? readdirSync(roleDir).filter((f) => f.endsWith(".md")).map((f) => {
  const m = /^model:\s*(.+)$/m.exec(readFileSync(join(roleDir, f), "utf8"));
  return { role: f.slice(0, -3), model: m?.[1].trim() ?? null };
}) : [];

console.log(JSON.stringify({
  piDir: dir,
  harnesses: Object.fromEntries(["pi", "claude", "codex", "opencode", "gemini"].map((c) => [c, has(c)])),
  loggedInProviders: Object.keys(json(join(dir, "auth.json")) ?? {}),
  packages: {
    workflows: existsSync(join(dir, "npm", "node_modules", "pi-extensible-workflows")),
    extRoles: existsSync(join(dir, "npm", "node_modules", "@piewf", "pi-ext-roles")),
    gentlePi: existsSync(join(dir, "npm", "node_modules", "gentle-pi")),
    cliproxyapiProvider: existsSync(join(dir, "npm", "node_modules", "@router-for-me", "pi-cliproxyapi-provider")),
  },
  sources: {
    roles: rolesSource,
    settings: settingsSource,
  },
  availableModels: [...available],
  modelsMetadata,
  aliases: Object.fromEntries(Object.keys(aliases).map((a) => [a, resolve(a)])),
  roles: roles.map((r) => ({ ...r, ...(r.model ? resolve(r.model) : {}) })),
}, null, 1));
