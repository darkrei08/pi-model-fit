#!/usr/bin/env node
// Read the subscription plan from the local logins. Pi keeps native OAuth in auth.json and the
// high-availability extension keeps its own copies in ha.json, so both are checked. No token,
// key or account identifier ever leaves this module.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export function piDirFrom(env = process.env) {
  return env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent");
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

export function readAccessToken(piDir, provider) {
  const auth = readJson(join(piDir, "auth.json"))?.[provider];
  if (auth?.access) return auth.access;
  const ha = readJson(join(piDir, "ha.json"))?.credentials?.[provider];
  if (!ha) return null;
  const first = ha.__meta?.defaultName ?? Object.keys(ha)[0];
  return ha?.[first]?.access ?? null;
}

export function openaiPlanFromJwt(token) {
  try {
    const payload = String(token).split(".")[1];
    return JSON.parse(Buffer.from(payload, "base64url"))["https://api.openai.com/auth"]?.chatgpt_plan_type ?? "unknown";
  } catch {
    return "unknown";
  }
}

export function detectOpenAIPlan(piDir = piDirFrom()) {
  const token = readAccessToken(piDir, "openai-codex");
  return token ? openaiPlanFromJwt(token) : "unknown";
}

export function planClaimFromJwt(token) {
  try {
    const payload = JSON.parse(Buffer.from(String(token).split(".")[1], "base64url"));
    const candidates = [
      payload.plan,
      payload.plan_type,
      payload.subscription_plan,
      payload.tier,
      payload.subscription?.plan,
      payload.account?.plan,
      payload.profile?.plan,
    ];
    return candidates.find((value) => typeof value === "string" && value.trim()) ?? "unknown";
  } catch {
    return "unknown";
  }
}
