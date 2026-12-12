# CMIAR Wave 5 — runtime correctness, secure activation, adaptive execution (2026-12-11)

Baseline verified: `dev = origin/dev = 81f450c7db35019bef852093d88a2fe808485253`
(merge of PR #193). PR #193 state MERGED, issues #190/#192 OPEN.
Keeper env in this Pi shell: all ABSENT (URL, token, embed session,
password, quota auth indexes, OPENCODE_API_KEY). Keeper container:
`cliproxy-stack-cpa-usage-keeper-1 Up 9 hours (healthy)`. No secret read,
printed, committed or sent to Engram.

## W5-01 findings: reproduced then fixed (hermetic, fake fetch / synthetic provider)

| ID | Finding | Reproduced before | Fix |
| --- | --- | --- | --- |
| A cross-process | In-process cache only; proc B `refresh:false` -> `cold` | Yes (2 real Node processes) | Persisted snapshot `quota-snapshot.json` via `atomicWriteJson` (0600), schema=1, read on cold memory; test spawns 2 processes |
| B stale | Stale fallback kept `acquiredInThisOperation:true`; selector+explain PASS on stale remaining=80 | Yes | `markEntriesStale` sanitizes all maps + `stale:true`; `quotaEntryFresh` rejects `stale===true`; registry derives `quotaFreshThisOperation` from snapshot stale flag (deps explicit still wins) |
| C identity | Presence-only signature reused snapshot across endpoint/credential/index changes | Yes (calls=1) | `envSignature` = SHA-256(url\|mode\|cred-fingerprint\|indexes\|go-fingerprint); only digest persisted |
| D reset/collision | `every()` reset + `sag` inheritance; pool id collision across domains overwrote | Yes | ANY window reset invalidates; `byBillingPool` keyed `domain\0pool` (legacy plain-key lookup retained in selector/fit-intents, domain-mismatch guarded) |
| E opaque | Fresh opaque (no remaining) PASSed strict gates | Yes | Opaque -> `unknown` unless `entitlementVerified`/`admissionVerified` AND fresh |
| F deadline | `Promise.race` did not abort underlying fetch/poll | Yes (orphan completed after deadline) | `AbortController` signal threaded through `boundedFetch`/poll loop of both legs; poll breaks on abort; no new POST after deadline in test |

Files: `scripts/lib/quota-remaining.mjs`, `cache-policy.mjs`, `selector.mjs`,
`fit-intents.mjs`, `command-registry.mjs`, `telemetry-sources.mjs` (shared
Keeper auth), tests `scripts/quota-wave5.test.mjs` (new, 8) + updated
`quota-wave3.test.mjs` / `fit-intents.test.mjs` expectations for the new
qualified pool keys and strict opaque rule.

Hermetic seam note (shortcut): injected `resolveImpl` stays memory-only and
never reads/writes the shared file, so existing unit tests cannot leak state
into the operator cache. Real fetch path persists. Upgrade condition: none
needed unless a test needs file sharing via `resolveImpl`.

Known limit (documented, not hidden): cross-process sharing is local-file
atomic rename only — no distributed locking. Concurrent writers last-win;
readers never see partial files. This matches the wave-5 constraint
(no daemon/DB).

## W5-02 Keeper activation

Presence: all six inputs ABSENT in this shell (verified 2026-12-11).
Authentication unified in code: `keeperAuthHeaders(env)` in
`telemetry-sources.mjs` (embed > Bearer for GET telemetry; password-cookie
login remains quota-leg owned because POST refresh needs the session
cookie). Quota precedence unchanged: embed > password > Bearer.

NOT RUN: authenticated Keeper verification, auth-index discovery, selector
parity on live data, OpenCode Go / Command Code entitlement. Blocker is
operator provisioning only (one secure action, see final report). No
`--apply`, no billable inference.

## W5-03 CLIProxyAPI exact-build + mock canary

Image `192.168.87.11:8080/cliproxy/cli-proxy-api:v8.1.8-sent1`,
digest `sha256:93270ee927011a5b15862d10a8d52471175122a9cc526459a96264934ad4b1d9`.
Binary extracted from the image (no prod mount/restart):
`go version -m` -> `main.Version=v8.1.8-sent1`, `main.Commit=dbe641f28`,
`BuiltAt=2026-12-09T00:45:03Z`. Local checkout HEAD is ahead of tag
`v8.1.8` (executor files differ by 176/222 lines) — do not use HEAD as proof;
tag `v8.1.8` source matches the joining behaviour observed live.

Isolated mock canary (real sent1 binary, loopback only, synthetic key,
mock upstream on 127.0.0.1:18099, no real egress):

- `GET /v1/models` -> 200, `mock-claude` listed.
- `POST /v1/messages` -> 200 mock message; upstream path observed:
  `/provider/v1/v1/messages?beta=true` — **duplicate `/v1` CONFIRMED** for
  base-url `.../provider/v1`. Correct base is `.../provider` (executor
  appends `/v1/messages?beta=true`, `claude_executor_execute.go:35` @v8.1.8).
- Streaming Messages -> 200 SSE passthrough.
- Chat completions -> translated to Messages upstream; mock responded
  non-stream JSON to a stream request -> 502
  (`upstream stream response ended before message completion`). Mock
  limitation, not a proxy defect proof; needs a streaming mock to close.
- Auth header name at mock: `authorization` (never logged values).
- Hot reload / rollback / retry-budget / `go/`-prefix isolation: NOT RUN
  in this pass (mock had no `go/` models; file-watcher log line present).

Production gate remains: separate explicit authorization; candidate config
must use `/provider` base. No prod config changed, no container restarted.

## W5-04 Pi Workflows UNKNOWN_MODEL

Reproduced twice live (2026-12-11, cost 0):

1. `reviewer` role (inherits root `cliproxyapi/meta/muse-ember-1.1:free`):
   `UNKNOWN_MODEL Unknown model: cliproxyapi/meta/muse-ember-1.1:free`
   (run `ff091f9e-4c25-43d7-80ab-a2d89399538f`).
2. Explicit allowed model `cliproxyapi/deepseek-v4.1-flash:high`:
   same error shape (run `00c74dfa-d80e-46fd-a794-b6eddef3aea9`).

Traced chain (pi-extensible-workflows 6.4.0, `src/host.ts:230-237`,
`src/utils.ts:149-178`, Pi 1.9.1 `model-registry.js:21-22`):

- `pi --list-models` DOES list `cliproxyapi/meta/muse-ember-1.1:free`.
- Snapshot persisted for both runs: `models: ["cliproxyapi/meta/muse-ember-1.1:free"]`
  only — i.e. workflow launch snapshot captures the root model, not the
  registry inventory. Resume/recovery paths rebuild `availableModels` from
  `snapshot.models` (`host.ts:1287` src / dist equivalent), so any
  non-root model is unavailable by construction there.
- Fresh-launch inventory uses `registry.getAvailable()`
  (`getAvailableSnapshot()`), which filters by Pi `enabledModels`
  (settings.json: 12 entries; `meta/muse-ember-1.1:free` absent).
  Root model is force-added (`host.ts:236`), others are not.

Root cause: two-layer restriction — (a) launch snapshot only carries the
root model; (b) `getAvailable()` is allowlist-filtered. The session model
works because Pi chat uses the full catalog, not `getAvailable()`.

Fix owner: `vekexasia/pi-extensible-workflows` (issue to open upstream,
linked from epic #190). Smallest justified fix: inventory from
`getAll()` for `knownModels` and treat session/root + explicitly requested
catalog models as resolvable, keeping `availableModels` as the
auth-filtered set for location; or snapshot the full inventory at launch.
Do NOT blindly extend `enabledModels` as a permanent workaround in this
repo. GGA remains complementary, never reported as delegated review.

NOT VERIFIED: that an upstream fix lands; delegated Developer->Reviewer
review still BLOCKED until then.

## W5-05 / W5-06

NOT RUN in this wave (dependencies: W5-01 done, W5-02 blocked on
provisioning, W5-04 blocked upstream). No second scheduler built; no new
catalog service; lifecycle still derives from same matrix rows with empty
validated/approved sets (safe interim, already documented in code).

## Governance corrections

- Rollback of merge `81f450c`: `git revert -m 1 81f450c` (after verifying
  parent 1 is previous `dev`). Plain `git revert 81f450c` is insufficient
  for a merge commit. Not executed.
- PR #193 body still describes pre-remediation numbers (501 pass / 1 skip /
  GGA unverified). Final verified state was 506/506 + GGA PASS per merged
  HEAD `9f11631`; PR body correction comment posted 2026-12-11.
- Engram manifest/chunk drift: NOT investigated/fixed this wave (no chunk
  deletion, no history rewrite).

## Verification (this wave)

- `node --test scripts/quota-wave5.test.mjs`: 8/8 PASS.
- Full suite `node --test scripts/*.test.mjs`: 514/514 PASS (506 baseline
  + 8 new), 0 fail/skip. Command: `node --test scripts/*.test.mjs`.
- Cross-process: proc A acquires (remaining=80), proc B `refresh:false`
  separate process reads file (fromCache=true, 0600, no secret material).
- Workflow probes: 2 runs, both UNKNOWN_MODEL (above). NOT a PASS.
- Mock canary: real sent1 binary + loopback mock (above). NOT RUN: live
  upstream, hot reload, rollback drill, `go/` isolation, effort transport.

### W5-03 second pass (2026-12-12, same sent1 binary, loopback mock v2)

- Correct base `/provider` -> upstream `/provider/v1/messages?beta=true` (no duplicate).
- Messages non-stream + stream: 200. Chat completions (non-stream + stream): 200, translated to Messages upstream, `stream:true` upstream with proper SSE mock.
- OpenAI-compat model (`mock-chat-model`): 200 via `/provider/v1/chat/completions`.
- Effort (`thinking:{type:enabled,budget_tokens:1024}`): 200; mock log shows body forwarded (thinking field stripped by proxy normalization in non-stream path observed).
- Hot reload: alias edit -> `/v1/models` shows renamed model within ~3s, no restart.
  Rollback: restore config -> original model listed again. Both verified live.
- Auth header name at mock: `authorization` (values never logged).
- NOT RUN: `go/`/`goat/` prefix isolation with real Go models, tool-call round-trip, retry/credential-fallback order, live upstream.
GGA rounds 1-2 additionally fixed: cached reuse sanitizes acquired flag; reset checks all maps; pin freshness uses pool entry; pool/domain freshness = AND (never sag inheritance); partial Keeper refresh -> availability partial, diagnostics-only; fit explain uses refresh:false, fit select acquires evidence (snapshot cache write only, no routing writes without --apply — comment corrected).

### W5-05 first slice (2026-12-12, branch feat/cmiar-wave5-reservations)
- Scope per Decision 2 of the shared-budget design: this repo computes ceiling/caps and READS held leases; the Keeper ledger writes leases, Herdr admits. No lease written here, no second scheduler.
- New pure policy `scripts/lib/reservations.mjs`: 80%-used ceiling (20-point reserve), tightest-window-first headroom, held-lease sum with expiry reclaim on read, lease = min(per-task cap, floor(net headroom / active agents)), unknown quota -> unverified single-task (never free), exhausted/ceiling -> refused.
- Selector wiring: optional `quotaReservations` input on `selectRoute` (threaded via deps in fit select). Fresh remaining>0 + reservations at ceiling -> quota gate FAIL `quota-reservation-ceiling`; pin rejected on fresh ceiling like exhaustion. No input -> legacy verdict unchanged.
- Tests: `scripts/reservations.test.mjs` (8): ceiling math, tightest window, held consumption, unknown policy, expiry reclaim, selector fail + pin rejection.
- NOT RUN: live Keeper lease ledger (W5-02 blocked on provisioning), Herdr admission wiring, fit-explain threading (selector path only), adaptive re-ranking across windows beyond tightest-window binding.

### W5-02 live check (2026-12-12, operator: "fai tutto tu, controlla")
- Env in Pi shell still ABSENT; Keeper container `cliproxy-stack-cpa-usage-keeper-1` healthy on 127.0.0.1:8080. Authentication used the container's own LOGIN_PASSWORD in-process only (never printed/saved): POST /api/v1/auth/login -> 204 + session cookie (intent header `x-cpa-usage-keeper-request: fetch` required).
- GET /api/v1/usage/events requires `range` + `page_size` in {50,...} (`limit=5` -> 400 invalid page_size; live allowed page_size {20,50,100}, ranges today|7d|30d — repo telemetry fixed on branch fix/cmiar-wave5-keeper-events-params: sends range (from audit --days) + mapped page_size, first page only). Discovered 7 auth indexes from live events (`auth_index` field).
- Live defect found and fixed: antigravity observation windows carry identity/reset only; remaining lives in `quota.quota` rows under the same key. Concatenation + strict incomplete-set rule rejected 5/6 credentials. Fix: merge by key (quota row fills window lacking remaining); strict rejection retained when still lacking. Fixture tests in quota-wave5.test.mjs shaped from live payload keys.
- After merge fix alone: 6/6 returned tasks normalized (google-antigravity remaining=0 from live remainingFraction=0 rows, openai-codex remaining=50). GGA round then tightened completeness: measured against REQUESTED indexes, not returned tasks. Live re-check with all 7 discovered indexes -> `partial` 6/7 (one index returns no Keeper quota task; diagnostics-only by design). Configuring only quota-capable indexes yields present/complete; the dropped index is not silently treated as covered.
- End-to-end (run with the pre-tightening completeness rule, 6 returned tasks): `fit select --billing subscription --json` exit 0, no writes; quotaEvidenceByDomain non-empty, quota gates 5 pass / 2 fail / 14 unknown of 21. After the GGA completeness tightening, the same 7-index config correctly degrades to partial; re-running fit-select e2e post-tightening NOT RUN (live fetch re-verified partial 6/7).
- Secrets: password transited container->subprocess memory only; auth indexes are operational ids. Nothing written to files, Engram, or this doc beyond truncated prefixes in probes.

### W5-06 first slice (2026-12-12)
- TUI PTY: real PTY drive (python pty, xterm-256color): bare `model-fit` renders help and exits 0 (0.1s, no input needed); `status` renders `probe=ok models=231 ready-groups=7` and exits 0. No isTTY/key-driven interactive component exists in the CLI (grep: no isTTY branches in model-fit.mjs/command-registry.mjs) — PTY evidence covers rendering under a real terminal, not key interaction.
- Lifecycle/width/entrypoint/publish-workflow tests: 15/15 PASS targeted.
- Release readiness: package.json 0.6.1 == annotated tag v0.6.1; .github/workflows/publish.yml present (tag trigger, trusted publishing, skip-if-published, --generate-notes release) but simpler than the scaffold standard (no explicit tag==version verify step, no --provenance flag). Actual publish NOT RUN (release/tag is operator-owned). No CHANGELOG.md; workflow does not read one.
- Continuous intelligence machinery already in tree (recommend-periodic, weekly-refresh, skillopt-evidence) with tests; live periodic run NOT RUN this slice.
