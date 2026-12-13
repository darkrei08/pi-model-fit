# CLIProxyAPI repair — canary plan (Track E, prepared 2026-12-11)

Status: PLAN ONLY. No production change, no container restart in this work.
Deployment of any step below requires explicit operator authorization of
this concrete plan.

## Authoritative configuration source (to confirm at execution time)

- Deployed: CLIProxyAPI v8 (per Engram #3676 probes, 2026-12-11).
- Config stores: gateway-stack `config.yaml` (GitStore), `/v1/models` /
  management API output, generated catalog under `cliproxy-stack`.
  First execution step: snapshot all three read-only and diff them; the
  GitStore file is authoritative, generated files are derived.

## Verified findings (do not over-claim)

- Command Code Claude (`claude-*`, 12 models) support Anthropic Messages
  only (`supported_endpoints` census, official docs). Sending them to chat
  returns 400 upstream; via gateway chat path the probe returned 503/
  `auth_unavailable` — that error means no Messages-capable auth was
  selected for `/v1/messages`, it does NOT prove the gateway cannot
  translate protocols. Translation capability is UNVERIFIED until the
  executor's URL joining and auth selection are exercised in canary.
- Decision models (`typesafe/jev-*`, `*-decision`) are `systemone`-only;
  exposing them via chat catalogs is wrong regardless of translation.
- OpenCode Go `go/*` 429s are monthly-quota exhaustion, independent of
  protocol. Use-balance/extra-usage must stay disabled (zero-spend).

## Canary steps (bounded, reversible)

1. Backup: snapshot GitStore config + generated catalog (dated dir).
2. Offline validate: YAML schema check + `model-fit routes check` dry run
   against the candidate config in a scratch copy (no live traffic).
3. Isolated instance: second gateway port/profile with candidate config;
   hot-reload support verified by editing one alias and re-listing models
   (if reload unsupported, record restart requirement — do not restart prod).
4. Protocol checks (no paid inference beyond included quota):
   - Anthropic Messages route: candidate `api-keys.claude` block
     (base `https://api.commandcode.ai/provider/v1`) — HYPOTHESIS until
     final upstream URL is observed without duplicate `/v1` segments and
     auth header shape is confirmed from gateway logs at debug level.
   - Chat catalog audit: decision/image models absent; `force-model-prefix`
     or explicit prefixes (`go/`, `goat/`) verified in `/v1/models`.
   - Alias pools only for economically equivalent routes (same billing pool).
5. Billing safety: confirm no fallback path can select extra-credit/payg
   credentials; gateway retry budget bounded (no multiplicative retries
   with pi-model-fit/workflow retries).
6. Rollback: restore step-1 snapshot; re-list models; confirm prior 503/429
   behaviour restored. Production cutover is a separate authorized step.

## Blockers

- Operator authorization for the canary deployment itself.
- Command Code direct calls from this host: Cloudflare 403 (1010) — use
  gateway-mediated path only; do not bypass access restrictions.
- Executor translation behaviour unproven until step 3/4 evidence exists.
