# CLIProxyAPI canary — wave-3 validation gate (2026-12-11)

Status: GATE ONLY. No production change, no container restart, no paid
inference in this wave. Execution needs explicit operator authorization
of the concrete steps in `2026-12-11-cmiar-cliproxyapi-canary-plan.md`.

## Installed vs reviewed source

- Running: `cli-proxy-api:v8.1.8-sent1` (healthy, up 8h at check time).
  Keeper: `cpa-usage-keeper:sent1` (healthy).
- Local source checkout `/root/git/ref/router-for-me/CLIProxyAPI` is
  `v8.0.21` — BEHIND the running image. Line-level executor behaviour
  must be re-verified against the v8.1.8-sent1 build (or its source tag)
  before execution; findings below are hypotheses to confirm, not proof.

## Verified against source checkout (v8.0.21)

- Anthropic executor builds the upstream URL as `baseURL + /v1/messages`
  (`claude_executor_tokens.go:137` pattern; beta passthrough tests use
  `https://api.anthropic.com/v1/messages`). Consequence for the plan's
  candidate base `https://api.commandcode.ai/provider/v1`: the final URL
  would contain a duplicate `/v1/v1` unless the base is configured
  without the trailing `/v1`. This confirms the plan's step-4 hypothesis
  as a REAL risk; the canary must observe the final URL at a mock
  upstream before any live call.
- Auth shape: executor deletes/sets `Authorization: Bearer <apiKey>`
  depending on key kind (`claude_executor.go:229-236`); Anthropic-native
  keys use `x-api-key` style handling elsewhere. No header-dump logging
  was found in the executor grep for the checkout; debug-log safety
  (no Authorization/API-key values) still needs a live mock-upstream
  check because the running build is ahead of the checkout.
- Translators exist for `codex/claude`, `codex/openai`, `codex/gemini`
  request/response paths in the checkout; protocol translation
  capability itself is present in source. Whether a Claude-format
  request to a chat-configured route is translated or rejected at
  runtime remains UNVERIFIED until the isolated-instance step runs.

## Authorization gate (all must hold before execution)

1. Operator authorizes the canary plan explicitly (isolated instance,
   second port/profile; prod untouched).
2. Source/build parity: v8.1.8-sent1 executor source (or binary strings
   for `/v1/messages` joining) inspected; duplicate-`/v1` resolved by
   config choice recorded in the candidate config.
3. Mock upstream captures: final URL, auth header NAME only (never
   values in logs/reports), request/response shapes for
   Messages-in, Chat-out and Chat-in scenarios; decision models absent
   from chat catalog; `go/`/`goat/` prefixes present in `/v1/models`.
4. Billing isolation: no fallback path selects extra-credit/payg
   credentials (zero-spend); retry budget bounded and recorded.
5. Hot-reload verified on the isolated instance (edit alias, re-list);
   if unsupported, restart requirement recorded — prod never restarted.
6. Rollback drill on the isolated instance: restore snapshot, re-list,
   prior behaviour confirmed. Prod cutover is a separate authorization.

## Not verified (explicit)

Runtime translation on v8.1.8-sent1, hot reload, retry/credential
fallback order, and debug-log header safety. No live Command Code call
was made from this host (Cloudflare 403 per fixture provenance; do not
bypass).
