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

// `pi --list-models` only lists models whose provider is usable (logged in or keyed).
let listed = "";
try { listed = execFileSync("pi", ["--list-models"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { listed = String(e.stdout ?? ""); }
const available = new Set();
for (const line of listed.split("\n")) {
  const [provider, model] = line.trim().split(/\s+/);
  if (provider && model && provider !== "provider") available.add(`${provider}/${model}`);
}

const workflow = json(join(dir, "pi-extensible-workflows", "settings.json")) ?? {};
const aliases = workflow.modelAliases ?? {};
const resolve = (name) => {
  let ref = name, effort;
  for (let i = 0; i < 10 && ref in aliases; i++) {
    const [target, e] = String(aliases[ref]).split(/:(?=[^:/]*$)/);
    ref = target; effort ??= e; // outermost effort wins
  }
  return { model: ref, effort, available: available.has(ref) };
};

const roleDir = join(dir, "pi-extensible-workflows", "roles");
const roles = existsSync(roleDir) ? readdirSync(roleDir).filter((f) => f.endsWith(".md")).map((f) => {
  const m = /^model:\s*(.+)$/m.exec(readFileSync(join(roleDir, f), "utf8"));
  return { role: f.slice(0, -3), model: m?.[1].trim() ?? null };
}) : [];

console.log(JSON.stringify({
  piDir: dir,
  harnesses: Object.fromEntries(["pi", "claude", "codex", "opencode", "gemini"].map((c) => [c, has(c)])),
  loggedInProviders: Object.keys(json(join(dir, "auth.json")) ?? {}),
  packages: { workflows: existsSync(join(dir, "npm", "node_modules", "pi-extensible-workflows")), gentlePi: existsSync(join(dir, "npm", "node_modules", "gentle-pi")) },
  availableModels: [...available],
  aliases: Object.fromEntries(Object.keys(aliases).map((a) => [a, resolve(a)])),
  roles: roles.map((r) => ({ ...r, ...(r.model ? resolve(r.model) : {}) })),
}, null, 1));
