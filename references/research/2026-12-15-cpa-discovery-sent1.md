# CPA discovery + sent-effort telemetry coverage — 2026-12-15 (sanitized)

Live, read-only discovery of the deployed stack (`cliproxy-stack`): gateway
`cli-proxy-api:v8.1.8-sent1`, Keeper `cpa-usage-keeper:sent1`, PostgreSQL 16.
No raw key, token, password, private account identifier or authorization
header was printed, persisted here, or measured. Counts and stable aggregates
only. Gateway config: `data/cliproxy/gitstore/config/config.yaml`
(config-version 8). Auth files: `data/cliproxy/gitstore/auths/`.

## Credential inventory (upstream account credentials)

| Kind | Count | Detail (sanitized) |
| --- | ---: | --- |
| OAuth auth files (JSON) | 11 | 9 Antigravity, 2 Codex |
| Antigravity disabled | 1 of 9 | `disabled=true` flag present |
| Codex `plan_type` | plus ×2 | authoritative subscription signal in the auth file |
| Antigravity plan/tier | UNKNOWN | auth files carry no plan field; tier not inferred |
| OpenAI-compatible groups | 2 | `opencode-go` (prefix `go`, 1 key entry, 38 models, priority 11), `goat` (1 key entry, 115 models); both enabled |
| Gateway client keys (`access.api-keys`) | 1 | matches Keeper `cpa_api_keys`: 1 active, 0 deleted |
| `.lock`/`.db` sidecar files in auths | 3 | not credentials |

Key lengths observed (never values): opencode-go key 51 chars, goat key
93 chars, gateway client key in local Pi config 68 chars. These are gateway
client keys and upstream-group keys, distinct from OAuth account credentials.

## Subscriptions actually detected

- **ChatGPT Plus ×2 accounts** — `plan_type=plus` on both Codex OAuth files.
  Official price: USD 20/month billed monthly (OpenAI Help Center, retrieved
  2026-12-15). Italy EUR checkout total: **UNKNOWN** — OpenAI multicurrency
  billing shows the local amount at checkout; no primary EUR figure was
  retrieved. Not converted by assumption.
- **Google Antigravity ×9 accounts (1 disabled)** — tier UNKNOWN locally.
  Google AI Pro (which includes extended Antigravity limits) lists at
  EUR 21.99/month on the official Italy page; Antigravity quotas refresh on a
  rolling five-hour basis plus a separate weekly limit, with no fixed
  published request counts (antigravity.google/docs/plans, retrieved
  2026-12-15). Do not infer the owned tier from the OAuth files alone.
- **OpenCode Go (upstream group key)** — USD 10/month plus tax where
  applicable (opencode.ai, retrieved 2026-12-15). Usage allowances are
  fractions of the monthly allowance: 5-hour 20%, weekly 50% (resets Monday
  00:00 UTC), monthly 100% at billing-cycle reset; not fixed request counts.
- **Goat (upstream group key)** — provider identity/plan UNKNOWN from local
  evidence (opaque OpenAI-compatible upstream). No plan inferred.

## Sent-effort telemetry end-to-end (Keeper PostgreSQL `usage_events`)

Measured 2026-12-15 on the live database (aggregates only):

| Metric | Value |
| --- | ---: |
| Total usage events | 102,880 |
| With requested effort (`reasoning_effort`) | 96,869 (94.2%) |
| With sent effort (`reasoning_effort_sent`) | 18,380 (17.9%) |
| Requested ≠ sent (where sent present) | 0 |
| Failed events | 9,327 |
| Sent values | high 17,847 · medium 470 · low 62 · xhigh 1 |

Sent coverage by provider: goat 12,098/12,110 (99.9%); codex 2,762/48,819
(5.7%); antigravity 2,361/28,040 (8.4%); openai-compatible-opencode-go
1,159/13,911 (8.3%). The production v8.1.8-sent1 fork already writes
`reasoning_effort_sent`; the low Codex/Antigravity/OpenCode-Go coverage is
the pre-#9103-fix gap those paths carry (Kimi Responses affected the same
way and is fixed in upstream PR #9103 commit `508b6c49f`, not yet in the
deployed sent1 image). Sent effort is never inferred from reasoning tokens,
and sent ≠ verified-applied.

Token/cost aggregates over the same events: input 10,600,641,240; output
49,766,576; reasoning 27,295,227; cache-read 9,878,195,520; cost available on
59,130 events totalling USD 537.89 (operator-paid subscription cost is not
derivable from API-equivalent cost). TTFT present on all events:
mean 3,824 ms; mean latency 8,989 ms.

Schema note: `usage_events` carries both `reasoning_effort` (requested) and
`reasoning_effort_sent` (post-clamp sent) as separate columns, plus
`service_tier`/`effective_service_tier` — the four-way distinction
(configured / requested / sent / verified-applied) is preserved in storage;
verified-applied remains UNKNOWN (no backend-honoring evidence).

## Live quota propagation

NOT VERIFIED this session: `CPA_USAGE_KEEPER_URL`, `CPA_USAGE_KEEPER_TOKEN`,
`CPA_USAGE_KEEPER_PASSWORD` and `CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES` are
absent from the host environment (#192 provisioning still pending), so
`status`/`quota`/`matrix`/`fit select` quota views could not be re-probed
against Keeper HTTP here. No eligibility gate was weakened to compensate.

## Sources

- Local deployed config structure and auth-file fields (counts only), 2026-12-15.
- Keeper PostgreSQL `usage_events` aggregates, 2026-12-15.
- OpenAI Help Center, ChatGPT Plus: https://help.openai.com/en/articles/6950777-what-is-chatgpt-plus
- OpenAI multicurrency billing: https://help.openai.com/it-it/articles/10421635-multicurrency-billing
- Google Gemini subscriptions (IT): https://gemini.google/it/subscriptions/
- Antigravity plans: https://antigravity.google/docs/plans/
- OpenCode Go pricing/limits: https://opencode.ai/console/go and https://opencode.ai/docs/console/go
- Prior Italy inventory (MI-02, reused not duplicated): `references/research/2026-12-14-mi02-italy-subscription-inventory.md`
