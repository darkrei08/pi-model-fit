# Runtime telemetry correlation without duplicating owned collection (OI-07)

Date: 2026-12-13. Ticket: #253 (OI-07), parent map #261. Baseline: `dev`
@ `75d9cfb`. Scope: design only. This note inventories the telemetry
fields already emitted by their owning collectors, defines the key and
provenance rules for correlating them, and drafts upstream proposals for
gaps owned elsewhere. It adds no collector, no daemon, and no external
write of any kind: every upstream text below is a draft in this file.

Method: read-only inspection of repository evidence only —
`scripts/lib/telemetry-sources.mjs` (the MF-12/#135 source registry and
normalizer), `scripts/lib/quota-remaining.mjs` (Keeper quota shapes),
`references/sent-effort-observations.json`, `scripts/lib/delivery.mjs`
(`CONFIDENCE_RANK`), `.ai/todo.md`, and the dated research notes cited
per row. No live trace was mutated, replayed or re-emitted; no session
or record was written. Where the repository has no evidence for a
field, the row says `UNKNOWN`; no field is invented.

## 1. Owners and reliability grades

Telemetry is already collected by six owners. This repository owns none
of them; it reads and normalizes (`scripts/lib/telemetry-sources.mjs`,
`scripts/usage.mjs`, `scripts/observed-usage.mjs`):

| Owner | Transport in this repo | Integrated |
| --- | --- | --- |
| Pi session JSONL | file scan (`scripts/usage.mjs`) | yes |
| Agent Beacon runtime log | file scan (`scripts/observed-usage.mjs`) | yes |
| CPA Usage Keeper (`GET /api/v1/usage/events`) | HTTP, env-gated (`fetchKeeperObservations`) | yes |
| CLIProxyAPI gateway | catalog HTTP only; debug log read offline for `#93` | no safe per-request read path (see rows 48-49) |
| Pi workflow / pi-ext-roles (run snapshot) | read from installed-package contract notes, not scanned by telemetry code | no |
| Quota legs: Keeper quota observation + OpenCode Go `/v1/usage` | HTTP via `scripts/lib/quota-remaining.mjs` | yes (quota domain, not per-request telemetry) |

Reliability grades used in the inventory:

- **A** — the owner literally emits the field per request, and the
  semantics are documented in repo evidence.
- **B** — the owner literally emits a field, but its semantics carry a
  documented caveat (mixed meaning, cache-inclusive, "as reported",
  aggregate-only, or copied under a repo-side mapping).
- **U** — absent or `UNKNOWN`: the repository has no evidence that the
  owner emits this field. `U` is never silently read as yes or no.

## 2. Field inventory

60 rows. "Literal field" is the name the source itself emits; the
normalized name is from `normalizeObservation` where one exists.

### Pi session JSONL

| # | Field | Literal source field | Grade | Caveat / evidence |
| --- | --- | --- | --- | --- |
| 1 | provider | `message.provider` | A | registry `pi-session-jsonl` |
| 2 | route (physical model) | `message.model` | A | the model Pi recorded; not a workflow alias |
| 3 | requested effort | `message.thinkingLevel` | B | requested, **pre-clamp**: set from config before provider-stream clamping (2026-12-08 #92 note, section 2) |
| 4 | sent effort | — | U | no Pi-session carrier for the post-clamp level on this route; `providerThinkingLevel` exists only for mid-conversation updates and is unreachable via CLIProxyAPI (#92) |
| 5 | verified effort | — | U | no backend-applied carrier anywhere in this stack (#92 verdict: verified 0) |
| 6 | reasoning tokens | `usage.reasoning` | B | a consequence count, never a level; subset-of-output vs separate field varies by provider family (#92 section 3) |
| 7 | input tokens (uncached) | `usage.input` | A | verified uncached; cache reads are separate (CP-07, 2026-12-10 workflow audit) |
| 8 | output tokens | `usage.output` | A | |
| 9 | cache read | `usage.cacheRead` | A | |
| 10 | cache write | `usage.cacheWrite` | A | provider-dependent; 0 in every pi-model-fit subset (CP-07) |
| 11 | total tokens | `usage.totalTokens` | A | literal total only; never summed by the normalizer |
| 12 | latency (duration) | `message.durationMs` | A | per assistant message |
| 13 | outcome | `message.stopReason`, `message.errorMessage` | A | `stopReason="error"` becomes the error string |
| 14 | compaction | compaction entries in session files | B | countable in raw Pi sessions (CP-07: 1,006 entries) but **not** part of the normalized observation shape (2026-12-10 telemetry-owners note) |
| 15 | retries | — | U | no counter anywhere; only proxies (error stop reasons, `workflow_retry` calls) (CP-07 gap 5) |
| 16 | role / task | — | U | normalized `role` is null for Pi rows; `message.role` is `"assistant"`, not a workflow role. No task id in the registry field list |

### Agent Beacon runtime log

| # | Field | Literal source field | Grade | Caveat / evidence |
| --- | --- | --- | --- | --- |
| 17 | session correlation | `session.id` | A | the only exact cross-owner id Beacon emits |
| 18 | harness | `harness.name` | B | names the harness (e.g. `pi`), not a workflow role or task |
| 19 | model | `model` | A | no provider alongside it |
| 20 | input tokens | `gen_ai.usage.input_tokens` | B | semantics "as reported", unproven — never relabelled uncached (CP-07) |
| 21 | output tokens | `gen_ai.usage.output_tokens` | A | |
| 22 | cache read | `gen_ai.usage.cache_read.input_tokens` | A | |
| 23 | cache creation | `gen_ai.usage.cache_creation.input_tokens` | A | |
| 24 | reasoning tokens | `gen_ai.usage.reasoning.output_tokens` | B | count only, same never-infer rule as row 6 |
| 25 | cost | `gen_ai.usage.cost_usd` | B | lands as API-equivalent in the normalizer, never spend |
| 26 | provider / effort / duration / TTFT / retries / outcome | — | U | none emitted (2026-12-10 key-count probe: no provider/effort/duration keys) |

### CPA Usage Keeper — usage events

Record shape per the pinned fork `65449637`
(`references/research/2026-12-08-cpa-usage-keeper-surfaces.md` section
2) and the live contract pinned in `fetchKeeperObservations` (#202).

| # | Field | Literal source field | Grade | Caveat / evidence |
| --- | --- | --- | --- | --- |
| 27 | provider | `provider` | A | gateway-side provider string |
| 28 | route (model) | `model`, `model_alias`, `response_model` | B | three columns: "the model" is ambiguous per request; a correlation must say which one it means (keeper-surfaces note, contradictory evidence) |
| 29 | effort (mixed) | `reasoning_effort` | B | **mixed meaning**: requested on the plugin-executor path, post-clamp sent on the codex-executor path; one string, two meanings (#92 section 2). Normalized as `effort`; never read as sent or verified |
| 30 | sent effort | `reasoning_effort_sent` | A | per-request post-clamp level from the local `sent1` patch; 1,409 of 85,739 usage events, `perRequest` in `references/sent-effort-observations.json`; empty when no thinking config applied (2026-12-11 delivery-facet note) |
| 31 | reasoning tokens | `reasoning_tokens` | B | provider-reported count; consequence only (row 6 rule) |
| 32 | input tokens | `input_tokens` | B | **cache-inclusive** (CP-07); never mapped to uncached input |
| 33 | output tokens | `output_tokens` | A | |
| 34 | cache read | `cache_read_tokens` / `cached_tokens` | A | CP-07: the two are duplicate presentations of one metric in every inspected row |
| 35 | cache creation | `cache_creation_tokens` | A | |
| 36 | total tokens | `total_tokens` | A | literal; `input_tokens + output_tokens` per CP-07 |
| 37 | cost | `cost_usd`, `cost_available` | B | price-rule/API-equivalent accounting, not proven provider billing; `cost_available` says whether it could be computed |
| 38 | TTFT | `ttft_ms` | A | only owner that emits TTFT |
| 39 | latency | `latency_ms` | A | per-request gateway latency (CP-07); the normalizer maps it to `durationMs` for Keeper rows only |
| 40 | outcome | `failed`, `status_code` | A | `failed=true` or `status_code>=400` becomes the literal error string |
| 41 | request correlation | `request_id` | A | present on every usage-events row (sent-effort `perRequest` provenance); the per-request join key inside Keeper |
| 42 | session correlation | `session_id`, `parent_session_id` | B | columns exist; **whether Pi populates them is UNKNOWN** (#92 section 6, keeper-surfaces Unknowns) |
| 43 | trace correlation | `trace_id`, `execution_id`, `event_key` | B | columns exist; population by Pi/gateway is UNKNOWN in repo evidence |
| 44 | compaction | `is_compaction`, `node_kind` | A | literal per-event flags in the pinned entity; whether Pi sets them per compaction is UNKNOWN |
| 45 | retries / role / task | — | U | no retry counter, role, or task field in the entity (keeper-surfaces section 6: no task/workflow id beyond session/trace/request ids) |

### CLIProxyAPI gateway

| # | Field | Literal source field | Grade | Caveat / evidence |
| --- | --- | --- | --- | --- |
| 46 | catalog route | `/v1/models` `id`/`object`/`created`/`owned_by` | B | catalog only; `integrated: false` in the registry |
| 47 | requested effort (log) | `thinking: original config from request` | B | gateway debug log line; aggregate window only |
| 48 | sent effort (log) | `thinking: processed config to apply` | B | post-clamp sent level, but every line carries literal request id `[--------]` — **cannot be joined to a usage event** (#93 section 1); outside the local `sent1` patch this is the only stock sent carrier, and it is window-aggregate |
| 49 | usage queue | `GET /v0/management/usage-queue` | U | pops records (destructive): no safe read path, so per-request gateway telemetry is `UNKNOWN` through HTTP |
| 50 | verified effort | — | U | no response-side effort field in any translator; stock upstream has no `reasoning_effort_sent` (`total_count=0` code search, 2026-12-11) |

### Workflow layer (pi-extensible-workflows + pi-ext-roles)

Per `references/research/2026-12-08-pi-extensible-workflows-contract.md`
and the pi-ext-roles contract note. None of this is scanned by the
telemetry normalizer today.

| # | Field | Literal source field | Grade | Caveat / evidence |
| --- | --- | --- | --- | --- |
| 51 | requested effort | `ModelSpec.thinking`, `PreparedAgentConfiguration.model.thinking` | B | the requested level in the model string; recorded, never the clamped result |
| 52 | route resolution | `AgentRecord.model`, `AgentRecord.requestedModel` | B | `requestedModel` is populated only on the role/effective-model path, not uniformly |
| 53 | role | opaque `role` agent option; role frontmatter via pi-ext-roles `prepareWorkflowRole` | B | roles live in the separate `@piewf/pi-ext-roles` extension; workflow core passes the name opaquely and does not interpret it |
| 54 | run identity | `snapshot.json` run records; `WorkflowRetryProvenance` (`sourceRunId`, `lineageRootRunId`) | B | retry lineage is recorded; a per-request key linking a run to Pi session entries is not evidenced |
| 55 | sent / verified effort, tokens, outcome | — | U | the workflow state records requested thinking only; no `effort`/`acceptedEffort`/`effectiveEffort` field exists (contract note section: "Effort is the weakest link") — per-request measurements live in the child Pi sessions, unlinked |

### Quota-window effects (Keeper quota observation + OpenCode Go)

Shapes per `scripts/lib/quota-remaining.mjs` (pinned Keeper fork
contract) and the OpenCode Go `/v1/usage` contract. These describe the
quota state at observation time; no per-request event carries a quota
snapshot reference in repo evidence.

| # | Field | Literal source field | Grade | Caveat / evidence |
| --- | --- | --- | --- | --- |
| 56 | window identity | `windows[].key`, `unit`, `limit` | A | native unit preserved, never collapsed across units (wave-3 rule) |
| 57 | remaining | `remaining`, `remainingFraction`, `percent`, `usedPercent` | A | percent-scale remaining derived only from percent fields; an amount is never min-ed against a percent |
| 58 | window reset | `reset_at` / `resetsAt` | A | a passed reset invalidates freshness at commit/read |
| 59 | exhaustion | `limitReached`, `allowed`, `remaining===0`, percent-at-100 | A | explicit signals only; contradictory fields resolve to exhausted |
| 60 | credential / pool + freshness | `authIndex`, `billingPool`, `observed_at`, `freshness` | B | `billingPool` falls back to the credential id when no pool identity is emitted; Go fingerprint is a credential placeholder, not a pool (#252 correction in quota-remaining) |

That is 60 inventory rows (rows 1-60 above; the Beacon absent-group,
row 26, and the Keeper absent-group, row 45, are each counted once).
Owners covered: Pi,
Beacon, Keeper (usage + quota), CLIProxyAPI gateway, workflow, and the
OpenCode Go quota leg.

Quota-window *effects* on a request (did a window reset or exhaustion
change the route/outcome of that request?) are `UNKNOWN` today: quota
evidence is an observation-time snapshot (`getQuotaEvidenceSnapshot`),
and no usage event or session entry carries the snapshot identity or
the `observed_at` its routing decision used. Correlation rule Q below
states how to join them without inventing a link.

### What the code change in this ticket adds (rows 30, 31, 41-44, 17, 24)

`normalizeObservation` now preserves, only from literal source fields:
`sentEffort` (Keeper `reasoning_effort_sent` only — Pi `thinkingLevel`
never becomes sent), `reasoningTokens` (Pi `usage.reasoning`, Keeper
`reasoning_tokens`, Beacon `gen_ai.usage.reasoning.output_tokens`),
`requestId`/`sessionId`/`traceId`/`isCompaction` (Keeper ids; Beacon
`session.id`). The Keeper registry field list gains the same literals.
`correlationKeys` / `primaryCorrelationKey` / `effortProvenance` encode
sections 3-4 below; `scripts/telemetry-correlation.test.mjs` pins them.

## 3. Correlation key design

Reuse, never duplicate: each owner keeps collecting exactly what it
collects today. Correlation is a read-side join over the exact ids
above, plus explicitly-labelled candidate links where no exact id
exists. No fuzzy link is ever promoted to a verified join.

### Exact keys (ladder, strongest first)

| Key | Form | Joins | Evidence status |
| --- | --- | --- | --- |
| K1 | `request:<request_id>` | Keeper usage event <-> Keeper per-request sent-effort rows (`reasoning_effort_sent` on the same row) | exact today: both live on the Keeper row (rows 30, 41) |
| K2 | `session:<session_id>` | Beacon `session.id` <-> Keeper `session_id` <-> Pi session file | exact only where populated: Beacon yes (row 17); Keeper population UNKNOWN (row 42); Pi session-file identity is the scan path, not an emitted id (row 16) |
| K3 | `trace:<trace_id>` (+ `execution_id`, `event_key`) | Keeper-internal event grouping | columns exist; cross-owner population UNKNOWN (row 43) |
| K4 | route key | `provider` + model identity, with the row-28 rule: state whether `model`, `model_alias`, or `response_model` is meant; workflow side: `AgentRecord.model` resolved physical route (row 52) | joins records to a route, never to a request |
| K5 | run key | workflow run id / `sourceRunId` lineage (row 54) <-> child Pi session | **no evidenced link today**; the join key must be stamped by the workflow/Pi side (proposal U5) |

`primaryCorrelationKey` returns K1, else K2, else K3, else `null`. A
`null` key means "unlinked", and unlinked records are reported as such.

### Candidate links (never exact)

Where no exact id survives (Pi session entry <-> Keeper event for the
same inference; gateway debug-log sent line <-> usage event), the only
available join is a composite candidate: same route (K4) + timestamp
inside a stated window + token tuple consistent under that source's
semantics (rows 7/32: Pi input is uncached, Keeper input is
cache-inclusive — a candidate must use the CP-07 conversions, never raw
equality). Candidate links are labelled `candidate` with the window and
the conversion stated; they may support aggregate analysis and
consistency checks, and must never carry an effort verdict, a delivery-confidence
upgrade, or a quota-effect claim. The gateway `[--------]` id (row 48)
makes its sent lines candidate-only by construction until U1 lands.

### Task and role

No telemetry owner emits a task id (rows 16, 45). Role is emitted only
on the workflow side (row 53) and never reaches Pi session entries,
Beacon, or Keeper in repo evidence. Therefore task/role correlation is
`UNKNOWN` per request today, and the design does not paper over it:
K5 is the proposed stamp (workflow run id + role recorded into the Pi
session entry or the request metadata the gateway forwards), drafted
as proposal U5. Until then, task-level telemetry is aggregate-only via
session-file membership, labelled as such.

### Quota-window join (rule Q)

Join a quota observation to a request only through its own identity:
`domain`/`billingPool`/`authIndex` (row 60) + `observed_at` <= request
time at the decision that used it. A request is "quota-affected" only
when the routing decision recorded which snapshot it consumed; absent
that record the effect is `UNKNOWN`, never inferred from a nearby
window reset. The snapshot commit contract in `quota-remaining.mjs`
(persisted/persistError, completion-stamped ordering) is the provenance
source for such a record if a consumer starts emitting one.

## 4. Provenance ladder for effort

Two axes, kept apart. Confusing them is how `sent` got misread as
`verified` historically (#92/#93/#103).

**Field provenance** (how a value on a record came to be there):
`observed` = the source literally emitted it on that record. Every
normalized field above is observed-or-null; nothing is estimated
(`outputTps` is never derived, MF-12 rule).

**Delivery confidence** (what an effort value proves), unchanged from
`scripts/lib/delivery.mjs` `CONFIDENCE_RANK`
`{verified: 3, declared: 2, sent: 1, none: 0}` and the 2026-12-09 /
2026-12-11 notes:

1. `verified` (rank 3) — a backend-applied observation for that
   request equals the level. **No carrier exists in this stack**
   (rows 5, 50). Rank-check assignments remain 0 at `verified`.
2. `declared` (rank 2) — a sent row exists **and** the route's own
   catalog declares the assigned level. Satisfies the floor, labelled;
   the backend's honoring is still unobserved. Never reported as
   `verified`.
3. `sent` (rank 1) — a per-request post-clamp carrier
   (`reasoning_effort_sent`, row 30) exactly equals the assigned
   effort, or (aggregate rows, row 48) evidence-only. Per-request
   exact-match satisfies the floor **labelled `sent`** (decision A,
   2026-12-11, implemented); aggregate gateway-log rows never satisfy.
4. `none` (rank 0) — no delivery evidence. Does not satisfy.

`observed < declared < sent < verified` as a reading order is
deliberately **not** adopted: it would invert `CONFIDENCE_RANK`, where
`declared` (2) outranks `sent` (1) because declared adds the catalog
condition on top of a sent row. The consistent ladder is the rank
itself: `none < sent < declared < verified`, with `observed` as the
field-provenance axis underneath all four. A tier never relabels the
evidence: a per-request sent row that satisfies the floor is still
reported `sent`.

### Hard rule: effort is never inferred from reasoning tokens alone

Reasoning-token counts (rows 6, 24, 31) are downstream consequences,
family-dependent (subset vs separate field, #92 section 3),
non-monotonic in the 2026-11-21 probe (23/37 routes had fewer than two
efforts with a positive count; one route peaked at `xhigh` then fell at
`max`), zero on easy tasks at any level, and absent on ~half the probe
records. A positive count can weakly show that *something* changed on
the same route and task; it never names the level, never distinguishes
requested/sent/applied, and never upgrades any tier above. The code
encodes this as `effortProvenance(...).inferredFromReasoningTokens ===
false` and `verified === null` unconditionally (section 2 tail); the
correlation tests pin both.

### What evidence would verify effort

Two different claims must not be conflated:

- **Verify the sent value** (that the recorded sent level is the level
  the gateway put on the wire for that request): a per-request carrier
  captured at the gateway applier call site and joined by request id —
  exactly the local `sent1` patch (row 30), or the exact outbound body
  via request-log. This upgrade is available today for Keeper rows.
- **Verify the applied effort** (the level the backend actually used,
  tier `verified`): a provider/backend echo of the applied level in
  the response payload for that request, carried through the gateway
  usage record to Keeper without renaming. No provider in this stack
  returns such a field (#92 option E; row 50). Until a provider exposes
  it, `verified` stays empty and no local instrumentation can fill it.

## 5. Upstream proposals (drafts only — no external write made)

Each text is addressed to the owning repository, ready to file as-is by
the operator. Proposal only: nothing below was created, edited or
commented on any remote.

### U1 — CLIProxyAPI: record post-clamp sent effort per request in the usage record

To: `router-for-me/CLIProxyAPI`.
Title: `Record ReasoningEffortSent per request (post-clamp) in usage Record and Redis payload`.
Text: Stock `sdk/cliproxy/usage/manager.go` carries one mixed-meaning
`ReasoningEffort` (requested-or-sent depending on executor path) and no
sent carrier (code search `ReasoningEffortSent` returned 0). Capture the
validated thinking config at the applier call site into
`usage.Record.ReasoningEffortSent`, serialize it in the Redis usage
payload as `reasoning_effort_sent`, and stamp the real request id on the
`thinking: processed config to apply` debug line (currently
`[--------]`). Our local `sent1` patch (image `cli-proxy-api:v8.1.8-sent1`)
proves the shape; upstreaming it removes a carried fork. The field must
be named for what it is — post-clamp sent, never applied/effective.

### U2 — CLIProxyAPI / providers: applied-effort echo carrier

To: `router-for-me/CLIProxyAPI` (and, per provider, upstream).
Title: `Carry a backend-applied reasoning effort echo in the usage record when a provider returns one`.
Text: No translator writes an applied-effort label; responses carry only
reasoning token counts. When a provider response includes an applied
level (or a reasoning budget actually consumed), capture it verbatim into
a distinct usage-record field (e.g. `reasoning_effort_applied` + source
path), never overwriting the sent value. This is the only change that can
create tier `verified` delivery evidence; token counts must not be
relabeled as the level.

### U3 — CPA Usage Keeper: expose sent effort and correlation ids in the events API

To: `Willxup/cpa-usage-keeper` (fork base `65449637`).
Title: `Expose reasoning_effort_sent, request/session/trace ids and is_compaction in GET /api/v1/usage/events`.
Text: The pinned entity already stores the correlation columns and the
local deployment adds `reasoning_effort_sent`, but read-side consumers
cannot rely on them in the events payload per the pinned contract. List
`reasoning_effort_sent`, `reasoning_tokens`, `request_id`, `session_id`,
`parent_session_id`, `trace_id`, `execution_id`, `is_compaction` in the
events response (and keep `model`/`model_alias`/`response_model`
distinct), so per-request sent-effort joins need no database access.
Note whether `session_id`/`trace_id` are populated by the gateway path,
since that decides if they are usable join keys.

### U4 — Pi: record the post-clamp sent thinking level and provider request id in session entries

To: `earendil-works/pi`.
Title: `Session entries: record clamped thinking level actually sent and provider request id`.
Text: Session JSONL records `thinkingLevel` pre-clamp (configured level),
so downstream telemetry cannot distinguish requested from sent without
the gateway. Record, on the assistant message, the post-clamp level the
provider stream actually sent plus the provider/request id when the
runtime exposes one. Keep `thinkingLevel` semantics unchanged; add the
sent value as its own field. This makes Pi sessions joinable to gateway
and Keeper records by exact id instead of by timestamp candidates.

### U5 — pi-extensible-workflows: persist run/session linkage and accepted effort read-back

To: `vekexasia/pi-extensible-workflows`.
Title: `Persist agent session id, role and clamped thinking level in AgentRecord/snapshot`.
Text: Workflow state records requested thinking (`ModelSpec.thinking`)
and retry lineage (`sourceRunId`), but no link from a run/agent to the
child Pi session entries that carry the measurements, and the clamped
level Pi actually used is never read back. Stamp the child session id,
the opaque role actually prepared, and the post-clamp thinking level
into `AgentRecord`/snapshot. This is the K5 key in section 3: without
it, task/role correlation to tokens, latency and outcome stays UNKNOWN.

### U6 — Agent Beacon endpoint: emit provider, effort and duration fields

To: the Agent Beacon endpoint owner (repository not identified in this
repo's evidence — addressee to confirm before filing).
Title: `Emit provider, requested effort and duration on token-usage events`.
Text: Current events carry model, session id and `gen_ai.usage.*` but no
provider, effort, duration/TTFT or outcome, and `input_tokens`
semantics are unproven. Adding literal `provider`, the requested effort
label, wall-clock duration and the input-token convention would let
Beacon join Keeper/Pi rows by session + route instead of by model alone.
Until then Beacon rows stay grade B/U as inventoried.

## 6. Verification required for this ticket

```
node --test scripts/compaction-runtime.test.mjs scripts/agent-session-runtime.test.mjs && node --test scripts/telemetry-correlation.test.mjs scripts/telemetry-sources.test.mjs && git diff --check
```

Expected: telemetry files green; the two runtime files either green or
skipped with the printed reason when the Pi install is absent in the
worktree (reported as NOT RUN/skip, never as pass). `.ai/` memory was
not updated here (forbidden by the ticket scope); the operator records
the outcome on the ticket.

NOT RUN by design: live Keeper fetch, live gateway reads, live Beacon
log mutation, Pi live inference, any cross-owner live join (no
credentials/pinned runtime exercised in this worktree), and all six
upstream proposals U1-U6 (drafts only).

## Sources

Repo, read 2026-12-13: `scripts/lib/telemetry-sources.mjs`,
`scripts/lib/quota-remaining.mjs`, `scripts/lib/delivery.mjs`,
`scripts/telemetry-sources.test.mjs`,
`references/sent-effort-observations.json`, `.ai/todo.md`,
`references/research/2026-12-10-telemetry-owners.md`,
`references/research/2026-12-10-workflow-telemetry-audit.md`,
`references/research/2026-12-09-delivery-confidence.md`,
`references/research/2026-12-11-delivery-facet.md`,
`references/research/2026-12-08-applied-effort-observability.md` (#92),
`references/research/2026-12-08-sent-effort-state.md` (#93),
`references/research/2026-12-08-cpa-usage-keeper-surfaces.md` (#77),
`references/research/2026-12-08-pi-extensible-workflows-contract.md`,
`references/research/2026-12-08-pi-ext-roles-contract.md`.
