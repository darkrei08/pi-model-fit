#!/usr/bin/env node
// Detect the OpenAI and Anthropic subscription plans from Pi's local OAuth login.
// Prints plan names only, never tokens or personal data.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const auth = JSON.parse(readFileSync(join(process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent"), "auth.json"), "utf8"));
const out = { openai: "unknown", anthropic: "unknown" };

try {
  const payload = auth["openai-codex"].access.split(".")[1];
  out.openai = JSON.parse(Buffer.from(payload, "base64url"))["https://api.openai.com/auth"].chatgpt_plan_type ?? "unknown";
} catch { /* no login or unexpected token shape: stays unknown */ }

try {
  // NOTE: undocumented endpoint, may change; "unknown" means ask the user.
  const res = await fetch("https://api.anthropic.com/api/oauth/profile", {
    headers: { authorization: `Bearer ${auth.anthropic.access}`, "anthropic-beta": "oauth-2025-04-20" },
    signal: AbortSignal.timeout(10_000),
  });
  const p = await res.json();
  out.anthropic = p.account?.has_claude_max ? "max" : p.account?.has_claude_pro ? "pro" : p.organization?.organization_type ?? "unknown";
} catch { /* stays unknown */ }

console.log(JSON.stringify(out));
