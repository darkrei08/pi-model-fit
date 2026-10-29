#!/usr/bin/env node
// Report what is installed, logged in and usable, and what each workflow alias and role resolves to.
// Output is JSON; it never contains tokens.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseModelList } from "./preflight.mjs";
import { classifyRoute } from "./opencode-go-fit.mjs";

const dir = process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent");
const json = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };
const has = (cmd) => { try { execFileSync("sh", ["-c", `command -v ${cmd}`], { stdio: "ignore" }); return true; } catch { return false; } };

const authProviders = json(join(dir, "auth.json")) ?? {};
const modelsConfig = json(join(dir, "models.json")) ?? {};
const splitKey = (ref) => {
  const separator = ref.indexOf("/");
  return separator < 1 ? null : { provider: ref.slice(0, separator), model: ref.slice(separator + 1) };
};
const configuredModel = (ref) => {
  const key = splitKey(ref);
  if (!key) return {};
  const models = modelsConfig?.providers?.[key.provider]?.models;
  if (Array.isArray(models)) return models.find((model) => model?.id === key.model) ?? {};
  return models?.[key.model] ?? {};
};
const classify = (provider, id) => classifyRoute({
  provider,
  modelId: id,
  model: configuredModel(id),
  authType: authProviders?.[provider]?.type ?? null,
});

// `pi --list-models` lists models whose provider is usable (logged in or keyed).
let listed = "";
try { listed = execFileSync("pi", ["--list-models"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { listed = String(e.stdout ?? ""); }
const available = new Set();
const modelsMetadata = {};

for (const row of parseModelList(listed).rows) {
  available.add(row.id);
  const routeClass = classify(row.provider, row.id);
  modelsMetadata[row.id] = {
    provider: row.provider,
    model: row.model,
    context: row.context,
    maxOut: row.maxOut,
    thinking: row.thinking,
    images: row.images,
    budgetClass: routeClass.class,
    freePromotion: routeClass.freePromotion,
  };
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
  const budgetClass = meta?.budgetClass ?? classify(splitKey(ref)?.provider ?? "", ref).class;
  return {
    model: ref,
    effort: effort ?? null,
    available: available.has(ref),
    context: meta?.context ?? null,
    maxOut: meta?.maxOut ?? null,
    thinking: meta?.thinking ?? null,
    budgetClass,
    contextBudget: {
      contextWindow: meta?.context ?? null,
      maxOutput: meta?.maxOut ?? null,
      budgetClass,
    },
    freePromotion: meta?.freePromotion ?? false,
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
