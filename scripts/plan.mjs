#!/usr/bin/env node
// Detect the OpenAI and Anthropic subscription plans from Pi's local OAuth login.
// Prints plan names only, never tokens or personal data.
import { detectOpenAIPlan, piDirFrom, planClaimFromJwt, readAccessToken } from "./plan-status.mjs";
import { isEntrypoint } from "./lib/entrypoint.mjs";

export async function detectPlans({ dir = piDirFrom() } = {}) {
  const out = {
    openai: detectOpenAIPlan(dir),
    anthropic: "unknown",
    opencodeGo: "unknown",
    antigravity: "unknown",
  };

  for (const [provider, key] of [["opencode-go", "opencodeGo"], ["google-antigravity", "antigravity"]]) {
    const token = readAccessToken(dir, provider);
    if (token) out[key] = planClaimFromJwt(token);
  }

  try {
    // NOTE: undocumented endpoint, may change; "unknown" means ask the user.
    const token = readAccessToken(dir, "anthropic");
    if (!token) throw new Error("no anthropic login");
    const res = await fetch("https://api.anthropic.com/api/oauth/profile", {
      headers: { authorization: `Bearer ${token}`, "anthropic-beta": "oauth-2025-04-20" },
      signal: AbortSignal.timeout(10_000),
    });
    const p = await res.json();
    out.anthropic = p.account?.has_claude_max ? "max" : p.account?.has_claude_pro ? "pro" : p.organization?.organization_type ?? "unknown";
  } catch { /* stays unknown */ }

  return out;
}

if (isEntrypoint(import.meta.url)) {
  console.log(JSON.stringify(await detectPlans()));
}
