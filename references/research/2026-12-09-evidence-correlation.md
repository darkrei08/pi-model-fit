# Evidence correlation across Taskbus, Workspace History, Engram, Beacon and GGA

Wayfinder ticket #102 of map #96, `darkrei08/pi-model-fit`.

Question: what correlation identifiers exist across Taskbus, Workspace History, Engram,
Agent Beacon and GGA, and what is the minimal interoperable evidence contract? Directive
references WF-040, WF-041, WF-042, WF-045, WF-046, WF-047.

Inputs read first: `references/research/2026-12-08-applied-effort-observability.md` (the
effort carriers and their absence). The Beacon capture verification of #64 was not
re-read; the observations below are from the live files.

Method: read-only inspection on 2026-12-09 of the installed components, their persisted
files and schemas. No configuration changed, no credential printed, no memory written.

## Naming first: two of the five are not product names

- **Taskbus**: no installed component is called that. It is the orchestration report-back
  mailbox of `pi-herdr-orchestration` 1.8.1 (`orch_report`, `orch_ask`, `orch_reply`,
  `orch_status`), persisted per run under `<git-common-dir>/orchestrator/<run>/`.
- **Workspace History**: no installed component is called that either. It is Herdr's
  `WorkspaceHistory` persistence: `~/.config/herdr/session.json` plus the
  `session-snapshots/` files.

Both are treated as the real artifacts behind the names, and both are marked as such
rather than pretending a product exists.

## Per-component table

| Component | Installed | Identity it carries | Where it persists | Retention | Format |
| --- | --- | --- | --- | --- | --- |
| **Taskbus** (orchestration mailbox) | yes, `pi-herdr-orchestration` 1.8.1 | `run`, `task` (e.g. `pi-model-fit/release-pointer`), `agent`, `seq`, `message_id` (`report:<sha256>`), `message_ids[]` (the chain), `state` / `lifecycle` / `phase`, `branch`, `candidate`, `checks[]`, `required_checks[]`, `usage` / `budget`, `evidence_binding` (review refs, memory refs), optional `pane` / `session`, `notify` | `<git-common-dir>/orchestrator/<run>/events.jsonl` (append-only) and `<run>.json` (latest snapshot) | untracked, no automatic pruning found in `mailbox.mjs`; it lasts until removed by hand | JSONL events + one JSON snapshot |
| **Workspace History** (Herdr) | yes, Herdr server | workspace `id` (e.g. `wWY`), `custom_name`, `identity_cwd`, `public_pane_numbers` / `public_tab_numbers`, `tabs`, `active_tab`, `active`, `selected`, and per workspace the agent name (`"agent":"pi"`) | `~/.config/herdr/session.json` (v3) and `~/.config/herdr/session-snapshots/session-<numeric>-<pid>-0.json` | 48 snapshots observed, oldest 2026-12-08, newest 2026-12-09; no retention policy was read | JSON |
| **Engram** | yes, `engram` v3.7.2 | observations: `id`, `sync_id`, `session_id`, `project`, `scope`, `org`, `type`, `topic_key`, `created_at`; sessions: `id`, `project`, `directory`, `started_at`, `ended_at`, `summary`; user prompts: `session_id`, `project`, `content`; relations: `source_id`, `target_id`, `relation`, `marked_by_model`, `session_id` | `~/.engram/engram.db` (SQLite, 16k pages) and the repo's `.engram/chunks/` git transport | no expiry by default (`expires_at` and `review_after` exist but are not set automatically); soft delete unless `--hard` | SQLite; JSON chunks in git |
| **Agent Beacon** | yes, endpoint agent under `/root/.beacon` | `session.id` (Pi session UUID), `session.working_directory`, `trace.id` = `session:pi_cli:<uuid>`, `trace.span_id` = `call-<uuid>` per tool call, `event.id`, `harness.name` (`pi_cli`, collection `poll`), `vendor`/`product`/`schema_version`, tool `name` + `command`, `error.type` | `~/.beacon/endpoint/logs/runtime.jsonl` (+ `.1` rotation), `active-sessions.json`, `state/pi.json` (per-session `last_line`, `started`, `size_bytes`, `mod_time_ms`) | rotation at about 10 MB with one generation kept (both files dated 2026-12-07, 9 and 10 MB); no longer policy read | JSONL, one event per line |
| **GGA** (Guardian Angel) | yes, v2.10.1 | none of its own beyond a project path hash: the cache directory `~/.cache/gga/<sha256>/` keys on the project, and cached files key on content. Global config `/root/.config/gga/config`: provider `kilo:reviewer-model`, rules file `AGENTS.md`, strict mode | `/root/.cache/gga/<hash>/` (99 cached files, 416 K observed) | until `gga cache clear` | file cache; the review verdict is stdout only (`STATUS: PASSED`) and is not persisted |

## What actually correlates today

The only identifier that already crosses components is the **Pi session UUID**:

```
Pi session file  ~/.pi/agent/sessions/<workspace-slug>/<ts>_<uuid>.jsonl
   -> Beacon      session.id = <uuid>, trace.id = session:pi_cli:<uuid>
   -> Engram      sessions.id / observations.session_id = <uuid>
   -> Taskbus     optional session field of a report
   -> GGA         nothing
```

Everything else is per-component. A task cannot currently be traced from a ticket to a
model call to a review, because:

- the Taskbus knows the task and the run, but not the model, route or effort;
- the Pi session log knows the model (`model_change` → `provider`, `modelId`),
  the effort (`thinking_level_change` → `thinkingLevel`) and the tool calls, but not the
  ticket or the run;
- Beacon knows the session and the tool spans, but not the model or the effort;
- Engram knows the project, the session and the memory, but not the model or route
  (`memory_relations.marked_by_model` is the one exception, and it names the judging
  model only);
- GGA emits a verdict and keeps nothing bound to a commit, a session or a model beyond
  its cache.

## Minimal interoperable evidence contract

One record per agent call, JSON, with these fields. "Provenance" is where the value is
readable today; "gap" means no installed carrier has it.

| Field | Meaning | Provenance | OTel GenAI mapping |
| --- | --- | --- | --- |
| `task_id` | the ticket, e.g. `I#102` | Taskbus `task` | none stable; keep as an attribute |
| `run_id` | the workflow run | Taskbus `run`, Pi workflow run id | none stable; attribute |
| `agent_id` | role plus dispatch label, e.g. `developer#2` | Taskbus `agent`, pi-ext-roles role | `gen_ai.agent.name` |
| `session_id` | Pi session UUID | Pi session file name, Beacon `session.id`, Engram `sessions.id` | `gen_ai.conversation.id` |
| `parent_agent_id` | the dispatching agent, null at the root | Taskbus `message_ids` chain; workflow parent | `gen_ai.agent.id` of the parent |
| `route` | `provider/model` | Pi session `model_change` | `gen_ai.provider.name` + `gen_ai.request.model` |
| `model_requested` | the alias or model asked for | pi-ext-roles alias (e.g. `developer-model`) | `gen_ai.request.model` |
| `model_actual` | the model that answered | Pi session log; gateway usage event | `gen_ai.response.model` |
| `effort_requested` | the level asked for | Pi session `thinking_level_change` | no stable convention observed locally; keep `gen_ai.request.reasoning_effort` only if the convention is confirmed |
| `effort_effective` | the level applied | not observable (see the applied-effort note) | gap |
| `usage` | input / output / reasoning tokens | Pi session `usage`, Beacon event | `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens` |
| `memory_ref` | Engram observation written or read | Engram `observations.id` / `sync_id` | none; attribute |
| `review_ref` | the review verdict bound to the candidate | gap: GGA persists nothing | none; attribute |
| `candidate` | the immutable commit or artifact reviewed | Taskbus `candidate`; GGA cache keys on content only | none; attribute |

Rules: `session_id` is the join key and must be the same UUID everywhere; `candidate` is a
full commit id or a content digest, never a branch; a missing value is written `unknown`,
never omitted or defaulted; the record is append-only, one line per call.

The contract uses OTel GenAI semantic conventions where a stable one exists
(`gen_ai.provider.name`, `gen_ai.request.model`, `gen_ai.response.model`,
`gen_ai.conversation.id`, `gen_ai.agent.name`, `gen_ai.usage.*`) and keeps everything
without a convention as a namespaced attribute (`pi.task_id`, `pi.run_id`,
`pi.effort_requested`, `pi.candidate`, `pi.memory_ref`, `pi.review_ref`).

## Gaps that need an upstream change

| Gap | Owner | What changes |
| --- | --- | --- |
| GGA persists no verdict artifact bound to a commit, session or model | GGA | write a review record (candidate, provider alias, model, verdict, digest) next to the cache |
| Taskbus messages carry no model, route or effort | `pi-herdr-orchestration` | optional fields on `orch_report`, or a reference to the Pi session record |
| Beacon records no model and no effort | Agent Beacon | add model / effort attributes to the runtime events |
| Engram observations record no model or route | Engram | optional fields on observations (relations already have `marked_by_model`) |
| `effort_effective` is nowhere | provider / gateway | needs a provider-reported effective effort, which no source read so far provides |
| Pi session log has no ticket or run id | Pi / pi-extensible-workflows | propagate `task_id` / `run_id` into the session metadata |

## Uncertainties

- Herdr's snapshot retention and Beacon's rotation policy were observed, not read from configuration.
- The Engram schema was read with a read-only SQLite query; the meaning of every column is not documented here.
- Whether the Taskbus `session` field is populated in practice depends on the caller; one run directory was inspected.
- The OTel GenAI attribute names above are the ones a reader can verify from the conventions today; any experimental attribute (notably effort) is marked as needing confirmation.

## Downstream

- The contract is a proposal for the components' owners; nothing here is implemented.
- #101's reservation ledger would add `lease_id` to the same record.
- A `pi-model-fit` `evidence` script could emit the record from the Pi session log once the fields exist.
