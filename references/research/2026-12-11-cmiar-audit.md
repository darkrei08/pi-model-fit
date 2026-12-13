# CMIAR-01 capability coverage and gap analysis

Date: 2026-12-11. Branch: `feat/cmiar-audit-six-command` from `dev` (4f9b07c).
Scope: read-only audit of existing implementation against the CMIAR epic
(Continuous Model Intelligence & Adaptive Routing). No live inference was run;
no provider config, alias, or billing setting was changed.

## Baseline evidence (this checkout, 2026-12-11)

| Probe | Result |
|---|---|
| `node scripts/model-fit.mjs --version` / `npm view pi-model-fit version` | `0.6.1` / `0.6.1` (installed == npm) |
| `npm test` (full) | 466/467 pass. One failure: `rank-check.test.mjs:311` "the summary counts sent rows separately" (`sentTotal > 0`). Standalone rerun of `rank-check.mjs` immediately after printed `sent=24`, `universe gap 0` — live-dependent, flaky, not reproduced standalone. |
| `model-fit doctor` | exit 0, verdict partial (CDP down); firecrawl/crawl4ai/scrape01/browseros-neo/cpa-usage-keeper up |
| `model-fit status` | `probe=ok models=232 ready-groups=7`, providers `opencode-go,google-antigravity` |
| `model-fit context check` | `match=219 drift=0 invalid=0 unresolved=5` (5 `workflow/*` native-invalid), exit 0 |
| `model-fit quota --json` | `capturedAt 2026-11-22`; domains: `opencode-go` (plan unknown, dollar-metered, 3 configured credentials), `openai-codex` (plus, opaque), `anthropic` (unknown, opaque, 8 creds), `google-antigravity` (unknown, opaque). No `commandcode` domain. No `remaining`/`exhausted` field emitted. |
| `model-fit fit select --billing subscription --json` | `status=pinned` (pin bypass), `quotaEvidenceByDomain={}`, `quotaRemainingSources`: keeper absent (needs `CPA_USAGE_KEEPER_URL`+token/indexes), opencode-go-usage absent (needs `OPENCODE_API_KEY`). Gates identity/runtime-listing/capabilities pass; entitlement unknown for opencode-go/google-antigravity; quota-policy unknown; runtime-health unknown. Result: fail-closed (nothing auto-selected except pin). |
| `model-fit report` (before this change) | exit 2, `choose one of report latest` — bare primary missing |
| `rank-check.mjs` live | `roles=15 assigned=3 insufficient=12` (delivery facet `sent=24`), `universe catalog 243, listed 225, gap 0` |

Authoritative repo record: `.ai/problems.md` section "Gateway routing failures"
(CMIAR-02). Source evidence read in full: Engram #3676
(`cliproxyapi-corrections-2026-12-11`): CLIProxyAPI routing failures have three distinct
classes — (1) protocol mismatch: Command Code Claude models are Messages-only
(census: 115 rows, 12 messages-only `claude-*`, 4 chat+resp+messages) exposed
through a chat-only block; a `POST /v1/messages` probe returned 503
`auth_unavailable` (providers=openai-compatible), which proves only that no
Messages-capable auth was selected for that path — it does NOT prove the
gateway cannot translate protocols; (2) decision models (`jev-1.14`, `*-decision`) live on
`systemone`, never chat; (3) OpenCode Go monthly quota exhaustion (429
`GoUsageLimitError`, resets ~16d23h at probe time). Fix direction recorded
there: `api-keys.claude` block for Messages, remove the 12 from the goat chat
block, distinct prefixes + `force-model-prefix` or alias pools. That fix is
owned by the gateway stack domain, not this repository.

## Capability matrix

State key: IMPLEMENTED_AND_VERIFIED / IMPLEMENTED_BUT_UNVERIFIED /
PARTIALLY_IMPLEMENTED / DUPLICATED / MISSING / BLOCKED / NOT_APPLICABLE.

| # | Capability (CMIAR §) | State | Evidence |
|---|---|---|---|
| 1 | Single command registry, npm bin `model-fit` (§20, MF-04 #127) | IMPLEMENTED_AND_VERIFIED | `scripts/lib/command-registry.mjs` (1151 lines), `command-registry.test.mjs`, `model-fit.test.mjs` |
| 2 | Six primary commands (§20 CMIAR-13) | PARTIALLY_IMPLEMENTED → this change | `status doctor fit bench refresh` existed; bare `report` missing (exit 2). Fixed here as alias of `report latest`. `status --view quota/routes/candidates/usage` added here over existing delegates. `refresh --scope`, `doctor --scope`, `report --diff`, `fit --simulate` still MISSING (proposed UX, not implemented — do not invent). |
| 3 | Legacy commands preserved (§20) | IMPLEMENTED_AND_VERIFIED | 33 commands; `quota routes fit select context check sources check roles recommend usage audit report latest` all present, exit codes unchanged |
| 4 | Inventory snapshot single acquisition (§7, MF-03) | IMPLEMENTED_AND_VERIFIED | `lib/inventory-snapshot.mjs` single-flight, `status` probe ok 232 models |
| 5 | Canonical model vs route vs billing domain (§7) | PARTIALLY_IMPLEMENTED | Route string `provider/model`, `domain` (billing domain) on quota/matrix rows; `references/provider-index.json`, `parameter-index.json`, `source-index.json` exist. No separate canonical-model-id / revision / credential-ref schema; revision identity is implicit in the model string. Counts: catalog 243 rows vs listed 225 (rank-check universe gap 0). |
| 6 | Lifecycle DISCOVER→…→OBSERVE (§6) | MISSING | No lifecycle state machine in `scripts/` (grep: no `discovered/quarantined/deprecated` states). Discovery exists as dated snapshots (`gateway-sync/`, `opencode-go-sync/2026-12-11/`, 39 Go rows) but no per-model lifecycle record or transition evidence. |
| 7 | Source registry + precedence (§8) | IMPLEMENTED_BUT_UNVERIFIED (partially verified) | `sources.mjs` (models.dev/LiteLLM/pi.dev), `source-index.json` with refreshPolicy; `sources check` composes live. The 17 seed URLs in §8 are not all registered as sources; field-specific precedence is documented in research notes, not one machine-checked table. |
| 8 | Price evidence (§11) | PARTIALLY_IMPLEMENTED | `prices.mjs`, `plan-allowances.json` (capturedAt 2026-11-22, stale), per-role `price` in matrix. 20 catalog rows still price `UNKNOWN` (`.ai/todo.md`: 14 original + 6 new, blocked on official source). No opportunity-cost model. |
| 9 | Quota evidence, multi-window (§10) | PARTIALLY_IMPLEMENTED | `quota.mjs` emits published allowances only (5h/week/month dollar windows for opencode-go; opaque for codex/anthropic/google). Live remaining: `lib/quota-remaining.mjs` adapters exist (Keeper primary, OpenCode Go `/v1/usage`) but both legs absent in this shell (`quotaRemainingSources.availability=absent`) → gate stays `unknown`, fail-closed. No Command Code domain at all. |
| 10 | Subscription-only financial policy (§12) | PARTIALLY_IMPLEMENTED | Selector `billing=subscription` gate + entitlement gate fail closed on unknown; quota-exhausted fails for all billing types. Gaps: (a) explicit pin bypasses unknown gates (`status=pinned` with quota/health unknown) — by design, operator pin; (b) upstream fallback (CLIProxyAPI retry/failover, Use Balance) is not verified from this repo — cannot be constrained here; (c) no `commandcode` entitlement evidence. |
| 11 | Adaptive selection tuple + hard gates (§13, MF-13 #136) | IMPLEMENTED_AND_VERIFIED (gates) / PARTIALLY_IMPLEMENTED (optimization) | `lib/selector.mjs` GATE_ORDER = identity, runtime-listing, capabilities, context-output-floors, billing-domain, entitlement, quota-policy, runtime-health + intent gates; priority axes quality/speed/context/cost/quotaPreservation; deterministic. Missing: cross-window quota-aware scheduling, hysteresis beyond quota-move records (§18 partial), opportunity cost, latency/reliability scoring currently evidence-labelled `—` (no speed evidence on most rows). |
| 12 | Model-effort candidates (§14) | PARTIALLY_IMPLEMENTED | Effort on rows, delivery facet `sent` implemented 2026-12-11 (`lib/delivery.mjs`, per-request Keeper rows 1409). No effort-escalation loop, no lowest-sufficient-effort search; effort is assigned, not optimized. |
| 13 | Role model-effort recommendations (§15) | IMPLEMENTED_AND_VERIFIED (assignment) | `agent-routing.mjs` + matrix + selector pins; T2 applied 2026-12-11 (reviewer `cliproxyapi/gpt-6-luna:high`), `routes check` match. Shadow/replay before role change: NOT IMPLEMENTED as a gate (`routes preview` is a diff, not a replay). |
| 14 | Context policy (§16) | IMPLEMENTED_AND_VERIFIED | `context-policy.mjs`; live check `match=219 drift=0 invalid=0 unresolved=5`; 276K trigger / 300K admission (`.ai/decisions/0006`). maxTokens==contextWindow handled as native-invalid only for the 5 `workflow/*` aliases. |
| 15 | Benchmarks / qualification levels (§17) | PARTIALLY_IMPLEMENTED | `benchmark.mjs`, `bench-baseline.mjs` (perf baseline, MF-02/MF-14), `ingest-benchmarks.mjs`. Levels 0-2 evidenced; local replay fixtures exist (`telemetry-fixture.test.mjs`); no progressive qualification state per candidate (blocked by #6). |
| 16 | Concurrency quota reservations (§18) | PARTIALLY_IMPLEMENTED | Quota-move decision records (`quota-move-decisions.jsonl`) with hysteresis (same-operation ban, >=3 alternation block). No atomic per-request reservations against a billing pool; external clients can still consume shared capacity — limitation stands and is documented in selector comments. |
| 17 | Failure classification / retries (§19) | PARTIALLY_IMPLEMENTED | health-probe per-family verdicts, gate primaryReason per candidate. No provider error taxonomy (429 window kind, 401 entitlement, protocol 403/503) in this repo; that evidence lives in #3676 / gateway stack. |
| 18 | Interactive console (§21, MF-08 #131) | IMPLEMENTED_BUT_UNVERIFIED | Dashboard exists per MF-08; live TUI drive NOT RUN in headless session (recorded residual in `.ai/todo.md`). Bare invocation prints help (non-TTY safe) — verified exit 0. |
| 19 | Refresh automation (§22) | PARTIALLY_IMPLEMENTED | `refresh` (preflight cache only), `weekly-refresh.mjs`, `runtime-refresh.mjs` wired in extension (`.ai/todo.md` #13 done, live evidence cited). No reset-aware quota invalidation hook; refresh never deploys config (correct). |
| 20 | Runtime learning / observability (§23, MF-12 #135) | PARTIALLY_IMPLEMENTED | `usage.mjs` (67840 entries live), `observed-usage.mjs`, Beacon `usage audit`, Keeper telemetry seam. Decision-event capture (selected/rejected reasons per dispatch) exists only for quota moves, not general selection. |
| 21 | Performance baseline (§24, MF-02/MF-14) | IMPLEMENTED_AND_VERIFIED | `bench-baseline.mjs`; Node kept, Rust revisit trigger = production-scale scan (`.ai/todo.md`). No new profiling run in this audit: NOT RUN. |
| 22 | CLIProxyAPI protocol/route repair (§9) | BLOCKED (external domain) | Root causes verified in #3676. Fix is gateway-stack config (`api-keys.claude` block, prefix policy) requiring operator authorization + canary; this repo must not edit gateway config. Decision/image rows (14) stay `UNKNOWN` until an official source publishes limits (`.ai/todo.md`, re-checked 2026-12-11T15:49Z). |
| 23 | Command Code entitlement (§10) | MISSING | No `commandcode` domain in quota/plan data; `/alpha/*` and `/provider/v1/models` candidates unverified; direct host calls get Cloudflare 403 (1010) per #3676. Needs authorized probe plan, no spend. |
| 24 | Wayfinder governance (§25) | IMPLEMENTED_AND_VERIFIED (prior maps) | Maps #123 (MF-01..16, closed), #91/#96 effort maps closed. CMIAR epic itself: filed with this PR (see §Next). |

Coverage (24 rows; verified rows 1,3,4,13,14,21,24 = 7; partial rows
2,5,7,8,9,10,11,12,15,16,17,18,19,20 = 14; missing/blocked rows 6,22,23 = 3):
- Fully verified coverage: 7/24 = 29.2%.
- Weighted coverage (verified=1, partial=0.5, missing/blocked=0):
  (7 + 14*0.5)/24 = 14/24 = 58.3%.
The claimed "~80%" is not supported by either measure: the gaps are
lifecycle (#6), Command Code entitlement (#23), live quota remaining
(env-gated), and scheduler optimization depth — not missing basics.

## Duplication audit

No duplicate scheduler/catalog/pricing/quota/command registry found.
`command-registry.mjs` is the single registry; `quota-remaining.mjs` is the
single remaining-quota adapter module; `selector.mjs` is the single selector.
Historical duplicate `odd/<slug>/tasks` was deleted 2026-12-07 and guarded by
`skill-contract.test.mjs`.

## Root causes (routing failures)

From #3676, verified live 2026-12-11 (see above): (1) Messages-only Claude
models in a chat block — the 503 `auth_unavailable` probe shows no
Messages-capable auth was selected (translation capability itself is
unverified; see Track E canary plan);
(2) decision models on chat endpoints — they require `systemone`;
(3) OpenCode Go monthly quota exhausted — 429 even on correct routes.
None is a pi-model-fit selection bug; #1/#2 are gateway config, #3 is quota
state. pi-model-fit's correct behaviour today: fail closed (`unknown`).

## Next executable tickets (proposed CMIAR-02..06)

1. CMIAR-02 (gateway domain, operator-authorized): Messages block + prefix
   policy per #3676 addendum, canary + rollback. Evidence: canary transcript.
2. CMIAR-03: wire Keeper/OpenCode-Go remaining env in the operator shell so
   `quotaRemainingSources` reports present; verify `fit select` quota gate
   flips from `unknown` on fresh evidence. No code change expected.
3. CMIAR-04: Command Code domain in quota/plan data + entitlement probe plan
   (read-only endpoints, no inference spend).
4. CMIAR-05: per-model lifecycle record (discovered→qualified→…) as dated
   evidence files, transition reasons; reuse gateway-sync snapshots.
5. CMIAR-06: scenario simulations A-R (§28) as fixtures over `selector.mjs`
   (hermetic, no network).

## What this change does NOT do

- No gateway config edit, no alias/role change, no billing change.
- No live inference probe (zero-spend constraint).
- No new daemon, scheduler, or registry. `status --view` reuses existing
  delegates; bare `report` reuses `reportLatest`.
- `refresh --scope`, `doctor --scope`, `report --diff`, `fit --simulate`
  remain unimplemented proposals, not silent stubs.
