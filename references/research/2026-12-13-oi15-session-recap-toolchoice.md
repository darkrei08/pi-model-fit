# OI-15: Session Recap HTTP 400 — pi-atelier `tool_choice=none` rejected by OpenCode Go

Date: 2026-12-13. Map: #261. Status: root cause verified statically on the installed host; live repro NOT RUN (zero-spend rule: no inference was sent to reproduce). Owning fix: upstream `pi-atelier`. This repo owns the evidence and the ticket only — no external repository was modified.

## Observed error

```text
Session recap failed (opencode-go/muse-ember-1.1-free), HTTP 400:
only "auto" is supported for tool_choice
```

This is a capability incompatibility, not quota exhaustion and not a model-fit quota-gate decision.

## Verified chain (installed host)

1. Model routing: the recap has no dedicated model setting on this host, so it uses the session model (`resolveModel`: empty setting -> `ctx.model`, pi-atelier `session-recap-runner.ts:107`).
2. Catalog: `muse-ember-1.1-free` in pi-ai's generated catalog (`dist/providers/data/opencode.json`) carries `"api":"openai-responses"`, provider `opencode` (served as `opencode-go`).
3. pi-atelier 0.22.0 warm path (`src/session-recap-runner.ts:124-129,259`): for `openai-responses` / `azure-openai-responses` it sends `toolChoice: "none"` so OpenAI keeps the cached prefix.
4. pi-ai `openai-responses` provider serializes `options.toolChoice` into `params.tool_choice`.
5. OpenCode Go gateway rejects any non-`auto` `tool_choice` with HTTP 400.

The cold path (same file, excerpt branch) sends no `tool_choice` and is unaffected; a tool call in the warm reply is already discarded by the recap parser, and any error reply becomes a one-line warning (`maxRetries: 0`, recaps are best-effort). So the failure mode is loss of recap only — no paid fallback, no repeated costly retry.

## Minimal upstream patch proposal (pi-atelier, NOT applied)

Option A (smallest, capability-aware): only send `tool_choice=none` to first-party OpenAI Responses endpoints.

```ts
// session-recap-runner.ts — restricts the cache-preserving tool switch-off
// to providers whose own Responses API documents it. Third-party
// openai-responses gateways (e.g. OpenCode Go) may accept only "auto".
const keepsCacheWithoutTools = (model: Model): boolean =>
  TOOLS_OFF_KEEPS_CACHE_APIS.has(model.api) &&
  (model.provider === "openai" || model.provider === "azure-openai-responses");
```

Option B (robust fallback, recommended in addition): when the warm request fails with a `tool_choice` rejection (HTTP 400 mentioning `tool_choice`), retry once via the existing cold/excerpt path instead of warning and dropping the recap. This covers gateways whose provider identity is not enumerable in advance.

Do not hardcode a model-name exception (`muse-ember-*`): the trigger is the api/provider capability pair, not the model.

## Deterministic tests

`scripts/session-recap-toolchoice.test.mjs` (this repo, no network):

- catalog api for `muse-ember-1.1-free` is `openai-responses` and triggers the warm `none` (skipped where pi-ai is not installed);
- OpenCode Go supported set `{auto}` rejects `none` (the observed HTTP 400);
- desired compatibility rule: unsupported or unknown capability -> omit explicit `tool_choice` (cold-safe default); supported first-party -> `none` preserved.

Upstream test matrix to add with the fix: supported `auto` passes through; explicit `none`/`required`/named rejected by gateway -> cold fallback; capability unknown -> no explicit tool choice; no eligible fallback -> recap skipped (best-effort), never a paid route.

## Non-goals

- No new summarization/compaction engine in this repo. Pi VCC compaction/recall, Session Recap, and summarizer roles are distinct paths; only the recap warm path is affected.
- No automatic substitution of a paid or higher-cost recap route.
