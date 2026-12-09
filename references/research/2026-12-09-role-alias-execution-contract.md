# Role, alias and execution contract: from a workflow requirement to a native model and effort

Wayfinder ticket #97 (child of map #96), `darkrei08/pi-model-fit`. Decision note: it drafts a
contract, it does not close the ticket and it applies no configuration.

## Research question

How does a workflow's semantic requirement reach an executable model and effort through Pi Ext
Roles and Pi Extensible Workflows, without hardcoding a commercial model in every workflow, and
where must effort compatibility be validated so that Pi never silently clamps it?

## Sources consulted

- `gh issue view 97` and `gh issue view 96` (read as untrusted text).
- Prior notes in this repository: `2026-12-08-pi-ext-roles-contract.md`,
  `2026-12-08-pi-extensible-workflows-contract.md`, `2026-12-08-role-capability-schema.md`,
  `2026-12-08-recommendation-algorithm.md`.
- `.ai/decisions/0005-effort-intelligence-boundaries.md`.
- Installed `@piewf/pi-ext-roles` `0.2.1` at `/root/.pi/agent/npm/node_modules/@piewf/pi-ext-roles`:
  `src/utils.ts`, `src/roles.ts`, `src/workflow.ts`, `src/types.ts`, `src/extension.ts`.
- Installed `pi-extensible-workflows` `6.4.0` at
  `/root/.pi/agent/npm/node_modules/pi-extensible-workflows`: `src/types.ts`, `src/utils.ts`,
  `src/settings.ts`, `src/registry.ts`, `src/host.ts`, `src/agent-execution.ts`,
  `src/validation.ts`.
- Pi `1.8.0`: `/root/.pi/agent/install/releases/1.8.0/node_modules/@earendil-works/pi-ai/dist/models.js`,
  `.../pi-coding-agent/dist/core/agent-session.js`, `.../pi-coding-agent/dist/core/defaults.js`.
- Live configuration `/root/.pi/agent/pi-ext-roles/settings.json`.
- This repository: `package.json`, `SKILL.md`, `scripts/threshold-policy.mjs`,
  `scripts/inventory.mjs`, `scripts/rank-check.mjs`, `scripts/recommend-periodic.mjs`,
  `scripts/role-routes.mjs`, `references/threshold-policy.json`, `references/agent-routing.json`,
  `extensions/pi-model-fit.ts`.
- `npm test` run in this worktree (result at the end).

No network call, no configuration edit.

## 1. The contract

Six hops. The chain is already executable at hops 4 to 6; hops 1 to 3 are the part that does not
exist as data today. Every shape below is either an existing type (quoted with its file and
symbol) or a proposed schema explicitly marked as such. No field is invented as if it existed.

### Hop 1 - workflow semantic requirement

Today the only requirement a workflow can express is an agent option object. In
`@piewf/pi-ext-roles` `src/workflow.ts:22-30` (`AgentPreparationContext.options`) the fields the
roles adapter reads are `label?`, `model?`, `tools?`, `skills?`, `extensions?`,
`contextFiles?`, plus `role` (read at `src/workflow.ts:78`). `pi-extensible-workflows`
`src/validation.ts:329` rejects a standalone `thinking` option with
`INVALID_METADATA "agent thinking is not supported; use model provider/model:thinking"`.
There is no task class, no floor and no capability requirement in that object.

Proposed shape, `pi-model-fit/requirement@1`:

| Field | Type | Required | Produced today | Consumed today |
| --- | --- | --- | --- | --- |
| `schema` | string, const `pi-model-fit/requirement@1` | yes | not produced today | not consumed today |
| `role` | string, a pi-ext-roles role name | yes | workflow script option `role` | pi-ext-roles `prepareWorkflowRole` (`src/workflow.ts:78`) |
| `taskClass` | string, one of the nine classes of #84 | yes | not produced today | not consumed today |
| `minEffort` | string, one of the seven thinking levels | no | not produced today (derivable from `references/threshold-policy.json`) | not consumed today |
| `needsReasoning` | boolean | no | not produced today (derivable from `references/threshold-policy.json`) | not consumed today |

```json
{ "schema": "pi-model-fit/requirement@1", "role": "developer",
  "taskClass": "bounded-implementation", "minEffort": "medium", "needsReasoning": false }
```

### Hop 2 - role capability profile

No role frontmatter field carries a capability requirement. `AgentDefinition` in
`@piewf/pi-ext-roles` `src/types.ts:18` is
`{ prompt?, description?, model?, thinking?, tools?, skills?, extensions?, overrideSystemPrompt?,
contextFiles?, extensionSettings?, provenance? }`. Unknown frontmatter keys are silently
dropped by `parseRoleMarkdown` (prior note #73, fact 9), so a `requires:` block parses and
disappears.

The profile schema is the 13-field object of note #88. Required means "needed by the ranker or
the effort guard"; the rest is informational or a preference.

| Field | Type | Class | Required | Source today |
| --- | --- | --- | --- | --- |
| `role` | string | informational | yes | role name |
| `task_classes` | string[] | informational | no | #84 mapping |
| `min_context` | integer | floor | yes | `references/threshold-policy.json` `roles.<role>.context` |
| `min_output` | integer | floor | yes | `roles.<role>.output` |
| `preferred_output` | integer | preference | no | `defaults.preferredOutput` |
| `min_effort` | string enum | floor | yes | `roles.<role>.effort` |
| `needs_reasoning` | boolean | floor | yes | `roles.<role>.needsReasoning` |
| `needs_tools` | string[] | floor | no | role definition |
| `needs_structured_output` | boolean | floor | no | role definition |
| `needs_image_input` | boolean | floor | no | role definition |
| `risk_level` | string, `low`/`medium`/`high` | informational | no | #84 class |
| `review_required` | boolean | floor on the workflow | no | role definition |
| `write_scope` | string, `none`/`worktree`/`repo` | informational | no | role definition |

```json
{ "schema": "pi-model-fit/role-profile@1", "role": "developer",
  "task_classes": ["bounded-implementation"], "min_context": 200000, "min_output": 32768,
  "preferred_output": 64000, "min_effort": "medium", "needs_reasoning": false,
  "needs_tools": ["read", "edit", "bash"], "needs_structured_output": false,
  "needs_image_input": false, "risk_level": "medium", "review_required": false,
  "write_scope": "worktree" }
```

Produced today: only four of the floors, as non-JSON policy entries, by
`references/threshold-policy.json` read through `loadThresholdPolicy` and `roleRequirement`
(`scripts/threshold-policy.mjs:79-88`). The full profile is not produced today and no runtime
consumes it. The `schema` key is proposed; the policy file carries `schemaVersion: 1` instead
(`references/threshold-policy.json` line 2).

### Hop 3 - model-fit recommendation

The output schema is `pi-model-fit/recommendation@1` from note #90, section 8. The fields the
rest of the chain reads:

| Field | Type | Required | Produced today | Consumed today |
| --- | --- | --- | --- | --- |
| `schema` | string, const `pi-model-fit/recommendation@1` | yes | not produced today | not consumed today |
| `generatedAt` | string (ISO-8601) | yes | not produced today | not consumed today |
| `inputDigest` | string (`sha256:...`) | yes | not produced today | not consumed today |
| `policy.version` | string | yes | not produced today | not consumed today |
| `policy.ladder` | string[7] | yes | constant in code (`LADDER`, `scripts/rank-check.mjs`) | internal |
| `target.role` | string | yes | `evaluate(roleName)` (`scripts/rank-check.mjs:231`) | internal |
| `target.taskClass` | string | yes | `taskOf(roleName)` (`scripts/rank-check.mjs:236`) | internal |
| `target.floors` | object `{context, output, effort, needsReasoning}` | yes | `roleRequirement` (`scripts/threshold-policy.mjs:79`) | `rank-check.mjs` |
| `current` | object `{route, effort, evaluable, why}` | yes | `inventory.roles` (`scripts/rank-check.mjs:237`) | `rank-check.mjs` |
| `verdict` | enum `assigned`, `insufficient-evidence`, `unroutable`, `capacity-blocked`, `disputed`, `invalid-input` | yes | `evaluate` (`scripts/rank-check.mjs:294-301`) | text renderer only |
| `reason` | string or null | yes | `evaluate` (`scripts/rank-check.mjs:234`) | text renderer |
| `assignment.route` | string | yes when assigned | `evaluate` (`ordered[0]`) | not consumed today |
| `assignment.effort` | string enum | yes when assigned | `evaluate` | not consumed today |
| `assignment.effortRequested` | string enum | yes when assigned | not produced today (the code keeps `role.effort` only) | not consumed today |
| `assignment.effortRule` | string, e.g. `next-declared-level-up` | yes when assigned | not produced today | not consumed today |
| `assignment.evidenceLevel` | integer 0-4 | yes when assigned | `evaluate` (`c.level`) | internal |
| `assignment.capacityState` | enum `pass`, `warn`, `block`, `unknown` | yes when assigned | `capacityFor` (`scripts/rank-check.mjs`) | internal |
| `assignment.provisional` | boolean | yes when assigned | not produced today | not consumed today |
| `assignment.explanation` | string | yes when assigned | text renderer (`scripts/rank-check.mjs:321`) | operator |
| `ranked[]` | object[] | yes | `evaluate` (`ordered`) | text renderer |
| `candidates[]` | object[] | yes | `evaluate` (`excluded`) | text renderer |
| `missingRows[]` | object[] | yes | not produced today | not consumed today |
| `counts` | object | yes | `evaluate` (`counts`) | text renderer |
| `state` | enum `complete`, `complete-with-unknowns`, `incomplete`, `failed` | yes | not produced today | not consumed today |

Produced today, but not in this shape and not as JSON: `evaluate()` returns
`{ role, task, current, currentEvaluable, counts, ordered, excluded, verdict, total,
deliverySent, deliveryVerified }` (`scripts/rank-check.mjs:301`) and the CLI only prints text.
`scripts/recommend-periodic.mjs:262-273` produces per-role records
`{ role, alias, type, current, proposed, source, accessDate, sourceKind, rubricReuse,
independence, contextLimitKind }` into a report file. Neither is the versioned JSON of #90.
The ADR 0005 item 4 asks for exactly two CLI verbs, `capabilities` and `recommend`. No
`capabilities` verb exists in `scripts/` today, and no `recommend` verb emits the versioned JSON:
`scripts/recommend-periodic.mjs` is a Markdown report generator with a different record shape.

### Hop 4 - alias

Shape: one entry of a `modelAliases` map, a string to string mapping.

| Part | Type | Required | Produced today | Consumed today |
| --- | --- | --- | --- | --- |
| alias name (key) | string, `^[A-Za-z][A-Za-z0-9_-]*$` | yes | `/root/.pi/agent/pi-ext-roles/settings.json` lines 2-24 (21 entries, hand-maintained) | `modelAliasName` (`@piewf/pi-ext-roles` `src/utils.ts:70`; `pi-extensible-workflows` `src/utils.ts`) |
| target (value) | non-empty string: another alias, a unique bare model id, or `provider/model[:thinking]` | yes | same file | `resolveModelReference` (`@piewf/pi-ext-roles` `src/utils.ts:92`; `pi-extensible-workflows` `src/utils.ts:149`) |

`MODEL_ALIAS_NAME` is defined twice: `@piewf/pi-ext-roles` `src/utils.ts:37` and
`pi-extensible-workflows` `src/utils.ts:91`. Validation: `validateModelAliases`
(`@piewf/pi-ext-roles` `src/utils.ts:74`, `pi-extensible-workflows` `src/utils.ts:131-142`).

### Hop 5 - native model and effort

`ModelSpec` (`@piewf/pi-ext-roles` `src/types.ts:10`,
`pi-extensible-workflows` `src/types.ts:90`):

| Field | Type | Required | Produced by | Consumed by |
| --- | --- | --- | --- | --- |
| `provider` | string | yes | `parseModelReference` (`src/utils.ts:46`) | `resolveRole` (`src/roles.ts:382-383`), `prepareWorkflowRole` (`src/workflow.ts:110`) |
| `model` | string (may contain `/`) | yes | same | same |
| `thinking` | string, one of seven levels | no | alias target suffix or reference override (`resolveModelReference`, `src/utils.ts:92-117`) | same |

When `thinking` is absent nothing fills it in this layer. Pi applies
`DEFAULT_THINKING_LEVEL = "medium"` (`pi-coding-agent/dist/core/defaults.js:1`) or the root
session effort is inherited (`@piewf/pi-ext-roles` `src/workflow.ts:105-108`,
`aliasInheritsRoot`).

### Hop 6 - execution

Two representations.

Prepared configuration, `PreparedAgentConfiguration` (`pi-extensible-workflows`
`src/types.ts:379`): `{ ...AgentPreparation (label?, model?, tools, skills, extensions,
contextFiles?, systemPrompt?, systemPromptAppend, settings), model: ModelSpec, projectTrusted:
boolean, excludeTools?: string[] }`. `configuration.model` is written by
`prepareWorkflowRole` as the string `${provider}/${model}${thinking ? ':'+thinking : ''}`
(`@piewf/pi-ext-roles` `src/workflow.ts:109-111`) and persisted by `WorkflowAgentExecutor.prepare`
(`pi-extensible-workflows` `src/agent-execution.ts:1060-1109`).

Pi session request: `createAgentSession` receives `thinkingLevel`
(`pi-extensible-workflows` `src/agent-execution.ts:22` and `:487`), which reaches
`AgentSession.setThinkingLevel` (`agent-session.js:2249-2252`) and
`_clampThinkingLevel` (`agent-session.js:2311-2312`) -> `clampThinkingLevel`
(`pi-ai/dist/models.js:729-746`). The effective level is readable through the `thinkingLevel`
getter (`agent-session.js:1132`) but no workflow or role code reads it back.

## 2. Resolution order

The exact sequence today, with the actor of each step.

1. Launch, settings: `pi-extensible-workflows` reads global settings and, only when the project
   is trusted, project settings; the project `modelAliases` map replaces the global map
   (`src/settings.ts:158-173`, `resolveWorkflowSettings`).
2. Launch, aliases: `resolveLaunchAliases` (`src/host.ts:280-292`) runs dynamic resolvers once
   (`WorkflowModelAlias.resolve`, `src/types.ts:92`), merges `{ ...dynamic, ...staticAliases }`
   (static wins), validates, and checks availability of dynamic names only. Called from
   `src/host.ts:1352`. No role is involved at this point.
3. Preparation, ordering: preparation hooks are sorted by `byPriorityThenName`
   (`src/utils.ts:88`, applied at `src/agent-execution.ts:1089`). The pi-ext-roles hook is
   registered as `roles` with the default priority 10 (`src/registry.ts:89`).
4. Preparation, pi-ext-roles: `prepareWorkflowRole` (`@piewf/pi-ext-roles` `src/workflow.ts:74`)
   composes role settings, layers aliases `dynamic < shared (pi-ext-roles settings) < consumer
   static (workflow settings)` via `layeredModelAliases` (`src/workflow.ts:53-60`), loads the
   role, then calls `resolveRole`.
5. Preparation, resolveRole (`src/roles.ts:311`): `requestedModel` is
   `options.model ?? definition.model` (line 370); blocked-alias check (line 374);
   `assertModelThinking` if the reference contains `/` (line 376); `resolveModelReference`
   (line 378); then the `availableModels` membership check (lines 382-383).
6. Preparation, write-back: `prepareWorkflowRole` writes `configuration.model` only when a
   thinking level exists or the model is explicit; otherwise the field stays unset and the root
   model and effort are inherited (`src/workflow.ts:105-111`).
7. Preparation, persistence: the workflow executor resolves the per-agent string against the
   frozen alias map (`src/agent-execution.ts:1049-1057`) and stores the prepared configuration
   (`:1060-1109`).
8. Execution: `createAgentSession` with the requested `thinkingLevel`; Pi clamps it to the
   levels supported by the selected model (`pi-ai/dist/models.js:717-746`).

### Where the chain loses information

Clamp 1, effort not supported by the route. `getSupportedThinkingLevels`
(`pi-ai/dist/models.js:717-727`) derives the levels from `model.reasoning` and
`model.thinkingLevelMap`; `clampThinkingLevel` (`:729-746`) then silently moves the request to
the nearest higher supported level, else the nearest lower one, else the first. A request for
`xhigh` on a route that maps only `low, medium, high` becomes `high` with no error and no
warning. `RequestedAgentConfiguration.model.thinking` (`src/types.ts:379`),
`AgentSetupSummary.model` and `AgentRecord.requestedModel` (`src/types.ts:145,151,167`)
record the requested value only. Prior notes #73 and #74 document the same clamp.

Clamp 2, no effort declared. An alias target without a `:thinking` suffix yields a `ModelSpec`
with no `thinking` key (prior note #73, fact 17). The downstream value is then Pi's
`DEFAULT_THINKING_LEVEL = "medium"` (`defaults.js:1`), or the root session effort when
`aliasInheritsRoot` holds (`@piewf/pi-ext-roles` `src/workflow.ts:105-108`). Four of the 21 live
aliases are in this state: `security-model` (settings line 6), `verifier-model` (line 10),
`oracle-model` (line 22), `reviewer-model` (line 23).

A third, related loss: virtual alias models advertise all seven levels regardless of the target
(`pi-extensible-workflows` `src/host.ts:267`, `thinkingLevels: THINKING_LEVELS`), so the
`/model` selector cannot show that a route lacks a level.

## 3. Validation point

What must be validated: that the requested effort (or the role's `min_effort` floor) is
supported by the route the alias resolves to, and that the route is actually listed.

### Option A - validate at launch

Where: `resolveLaunchAliases` / `validateWorkflowLaunchWithRegistry`
(`pi-extensible-workflows` `src/host.ts:280-292`, `src/validation.ts:584-596`).

- Pros: fails before any run is created; no partial run state.
- Cons: at launch no role has been resolved, so a model that comes from role frontmatter or
  from the `<role>-model` fallback is invisible. `preflight` also leaves its model list empty
  (`src/validation.ts:569-578`), so a launch check would have to walk roles itself, duplicating
  the preparation logic. It would need the effort ladders in the launch context, which does not
  have them (`src/types.ts:91` exposes name strings only).
- Verdict: can only validate alias names and availability, which it already does.

### Option B - validate at preparation (recommended)

Where: a preparation hook after the roles hook. `AgentPreparationHook`
(`pi-extensible-workflows` `src/types.ts:372`) has `priority?: number` and
`prepare(configuration, context)`; hooks run sorted by priority then name
(`src/agent-execution.ts:1089`). The roles hook is `roles` at priority 10
(`src/registry.ts:89`), so a hook named, for example, `modelFitEffort` with priority 20 sees the
final `configuration.model` string.

- Pros: the first point where the resolved route and the requested effort are both known; it
  can normalize the effort to the smallest declared level at or above the request (the #88
  rule) instead of letting Pi pick arbitrarily; it can fail closed before the session exists;
  static configurations are even inspected before the run is created
  (`inspectStaticAgentConfigurations`, `src/host.ts`); it needs no change to either
  dependency because a `WorkflowExtension` can register it (`src/types.ts:389`).
- Cons: no capability data is in `AgentPreparationContext` (`src/types.ts:91`), so the hook
  must read pi-model-fit's own registry file; a failure happens per agent, after the run
  starts for non-static agents; the context and output floors still cannot be checked here
  because the context carries names, not limits.
- Data need: a route -> supported levels map. pi-model-fit already reads effort ladders from the
  gateway catalog (`references/gateway-sync/<date>/catalog.json`, used by
  `scripts/rank-check.mjs:72`).

### Option C - validate at recommendation time

Where: `scripts/rank-check.mjs` / the proposed `recommend` verb.

- Pros: the only place with the whole picture (context, output, effort, evidence, capacity);
  already implements set membership with next-level-up (`scripts/rank-check.mjs:251-252`); no
  runtime coupling.
- Cons: advisory. Nothing forces the alias in `settings.json` to match the recommendation, and
  `settings.json` can change between the recommendation and the run. It cannot prevent a clamp.
- Verdict: keep it as the authoring check, not the enforcement point.

### Option D - never validate

- Pros: zero code, current behavior.
- Cons: the reviewer role can run at `medium` on a route that cannot do `high`, and the failure
  is a worse answer, not an error. That is exactly the silent loss this ticket is about.

### Recommendation

Validate at preparation, in a pi-model-fit preparation hook (Option B), and keep Option C as
the authoring check. Reasoning: B is the earliest point where the actual route and the actual
effort are both known, it can apply the deterministic next-level-up rule instead of Pi's clamp,
it fails before execution, and it is the only option that needs no upstream change. A stays as
name availability, D is rejected because the failure is silent and capability-shaped.

## 4. Failure states

Codes are either existing error codes (`@piewf/pi-ext-roles` `src/types.ts:1`: `CONFIG_ERROR`,
`INVALID_SETTINGS`, `INVALID_METADATA`, `DUPLICATE_NAME`, `UNKNOWN_MODEL`, `UNKNOWN_TOOL`,
`UNKNOWN_AGENT_TYPE`, `CONTRIBUTOR_EXCLUDED`, `UNSUPPORTED_ARGUMENT`, `INTERNAL_ERROR`) or the
closed `whyNot` vocabulary of note #90, section 8 (`min_context`, `min_output`, `min_effort`,
`needs_reasoning_unsupported`, `needs_reasoning_unverified`, `effort_level_unrecognized`,
`effort_levels_unknown`, `not_pi_listed`, `maxout_equals_context`, `capacity_exceeded`,
`capacity_unknown`, `evidence_insufficient`, `evidence_route_mismatch`,
`evidence_task_mismatch`, `evidence_pinned_mismatch`, `evidence_superseded`,
`evidence_disputed`, `evidence_contradicted`, `price_unknown`). No new code is invented here.

"Diagnostic" is the exact line a resolver must print. Where the text already exists in code it
is quoted from source. Where it does not, it is proposed contract text with `<placeholders>`
and marked "proposed".

| Code | Fires when | Diagnostic text |
| --- | --- | --- |
| `UNKNOWN_MODEL` (alias missing) | the requested alias is not in the effective map and no unique bare id matches | existing: `Unknown model <alias>` from `unknownModel` (`@piewf/pi-ext-roles` `src/utils.ts:87`; `pi-extensible-workflows` `src/utils.ts`). Proposed augmentation: `Unknown model alias <alias> for role <role> (floor min_effort=<effort>). No alias with that name in <settings path>; 21 aliases are defined. Run the recommend verb for an alternative.` |
| `UNKNOWN_MODEL` (alias target unavailable) | the resolved `provider/model` is not in `availableModels` | existing: `Unknown model <alias> resolved to <provider/model>` (`@piewf/pi-ext-roles` `src/roles.ts:383`) |
| `min_effort` (effort unsupported by the route) | the route declares no level at or above the requirement | proposed: `min_effort: route <provider/model> declares [<levels>]; role <role> requires <effort> and no declared level is at or above it. Alias <alias> is ineligible; choose another alias or lower the floor.` |
| `effort_levels_unknown` (effort clamped, undetectable) | the route has no catalog row or no declared ladder, so support cannot be checked | proposed: `effort_levels_unknown: route <provider/model> has no declared effort ladder; requested <effort> cannot be verified and Pi may clamp it. Refusing to run role <role> with a floor.` |
| `effort_clamped` (observation, not a pre-check) | after the session starts, the effective level differs from the requested one | not produced today. Proposed read-back line: `effort_clamped: requested <requested>, effective <effective> on <provider/model> (Pi clampThinkingLevel; declared [<levels>])`. Read from the `thinkingLevel` getter (`agent-session.js:1132`). |
| `not_pi_listed` (model route unavailable) | the route is not in the live `pi --list-models` set | proposed: `not_pi_listed: <provider/model> is not listed by this Pi installation; role <role> alias <alias> cannot run. Run node scripts/preflight.mjs --refresh.` |
| `min_context` (capability floor unmet) | the route context window is below the profile floor | existing wording in `rank-check.mjs`: `<route>: <code> (<observed> vs required <required>).` (note #90, section 3.7). Verdict line: `unroutable: no route meets floor min_context=<required> for role <role>; <n> routes failed at min_context` |
| `min_output` (capability floor unmet) | the route max output is below the profile floor or unknown | same why-not template; `unroutable` verdict line as above with `min_output` |
| `needs_reasoning_unsupported` | the route does not declare reasoning support | same why-not template; at preparation this cannot be checked today (no capability data in context) |
| `needs_reasoning_unverified` | reasoning is required but no delivery-facet evidence exists | `insufficient evidence. Missing rows: <n>.` |
| `evidence_insufficient` | no candidate has a level-4 row or two level-3 rows for the required facets | exact sentence: `insufficient evidence. Missing rows: <n>.` plus the enumerated `missingRows` |
| `CONFIG_ERROR` (empty or invalid alias target) | an alias target is empty, or a cycle exists | existing: `Invalid model alias target for <name>` / `Circular model alias: a -> b -> a` (`@piewf/pi-ext-roles` `src/utils.ts:79,83,100`) |
| `UNKNOWN_MODEL` (invalid effort token) | the suffix is not one of the seven levels | existing: `Invalid thinking level: <token>` (`@piewf/pi-ext-roles` `src/utils.ts:50`) |
| `INVALID_METADATA` (physical model without effort) | a `provider/model` reference has no `:thinking` suffix | existing: `model must be provider/model:thinking` (`@piewf/pi-ext-roles` `src/utils.ts:54`) |
| `UNKNOWN_AGENT_TYPE` (unknown role) | the role name is not discovered | existing: `Unknown agent role: <name>` (`@piewf/pi-ext-roles` `src/roles.ts:275,308`) |

## 5. Per-repository smallest change

### pi-model-fit (must change)

Files and changes:

1. `scripts/capabilities.mjs` (new, or a `--json` mode on `scripts/rank-check.mjs`): emit
   `pi-model-fit/capabilities@1`, one record per route:
   `{ "schema": "pi-model-fit/capabilities@1", "generatedAt": "string", "source": "string",
   "routes": { "<provider/model>": { "levels": ["off","minimal","low","medium","high","xhigh","max"],
   "delivery": "verified|sent-only|unknown", "context": 200000, "maxOut": 32768,
   "listed": true, "evidence": "string|null" } } }`.
   Rough size: 80-120 lines plus tests.
2. `extensions/pi-model-fit.ts`: register a workflow preparation hook once
   `pi-extensible-workflows` resolves (same guarded import pattern as
   `@piewf/pi-ext-roles` `src/extension.ts:24-34`), named `modelFitEffort`, `priority: 20`.
   It parses `configuration.model`, looks the route up in the registry loaded from the
   capabilities file, picks the smallest declared level at or above the requested one,
   rewrites the suffix when it differs, and throws a `WorkflowError` when none exists or the
   ladder is unknown. Rough size: 50-80 lines plus tests.
3. `references/effort-ladders.json` (new, generated from
   `references/gateway-sync/<date>/catalog.json`) or a generated `reports/` artifact: the
   registry the hook reads. Rough size: data, not code.
4. Optional: `scripts/recommend.mjs` emitting `pi-model-fit/recommendation@1` as JSON, to satisfy
   ADR 0005 item 4. Rough size: 60-100 lines if `rank-check.mjs` is refactored to export
   `evaluate`.

Total: roughly 200-300 lines of code plus tests and one generated data file.

### pi-ext-roles (optional change, recommended deferral)

File: `src/roles.ts` (plus `src/types.ts` and `src/workflow.ts` if the data comes from the
workflow context).

Smallest change if native `pi-role` launches must be covered too: add an optional
`effortLadders?: Readonly<Record<string, readonly ThinkingLevel[]>>` to `RoleResolutionOptions`
and, after `resolveModelReference` at `src/roles.ts:378`, one check that the resolved
`model.thinking` is at or above the required level for `provider/model`. Rough size: 20-40
lines plus tests.

For v1, no change is required: the pi-model-fit hook covers the workflow path, and the native
`pi-role` launcher (`src/launcher.ts`) forwards argv without catalog validation anyway (prior
note #73, fact 20). Deferring avoids a coordinated release for a path with no capability data.

### pi-extensible-workflows (must NOT change)

No change. It already provides every extension point the contract needs:
`AgentPreparationHook.priority` (`src/types.ts:372`), `WorkflowExtension.agentPreparationHooks`
(`src/types.ts:389`), hook ordering (`src/agent-execution.ts:1089`), alias resolution
(`src/utils.ts:149`), and persistence of prepared configurations
(`src/agent-execution.ts:1060-1109`). Adding a field to `WorkflowModelAlias` or to
`AgentPreparationContext` would change `LaunchSnapshot` (`src/types.ts:218-233`) and its
`LAUNCH_SNAPSHOT_IDENTITY_VERSION = 6` (`src/types.ts:216`), which is a compatibility cost for
information a preparation hook can already obtain from pi-model-fit.

## 6. Open choices for the operator

1. **Guard behavior when the route has a higher declared level than requested.**
   - (a) Rewrite to the smallest declared level at or above the request, and continue.
   - (b) Fail closed and require the alias to name the exact level.
   - (c) Leave the request and let Pi clamp.
   Recommendation: (a). It is the #88 next-level-up rule, deterministic and recorded in the
   prepared model string. (c) is the current silent behavior and is rejected.

2. **Guard behavior when the route ladder is unknown (no catalog row).**
   - (a) Fail for roles with a floor, warn for roles without one.
   - (b) Warn always and run.
   - (c) Fail always.
   Recommendation: (a). #90 already treats an unknown ladder as unable to satisfy
   `min_effort`; a role without a floor has nothing to enforce.

3. **Where the effort registry lives.**
   - (a) A generated pi-model-fit artifact (`reports/` or `references/`), read by the hook.
   - (b) Inline in the pi-ext-roles settings file, next to the aliases.
   - (c) Read live from the Pi model registry at preparation (needs an upstream context field).
   Recommendation: (a). It is pi-model-fit's authority per ADR 0005 item 1, it is a file read
   (allowed by ADR 0005 item 4), and it needs no upstream change.

4. **Alias naming.**
   - (a) Keep `<role>-model` and let pi-model-fit own the values.
   - (b) Introduce capability aliases (`cap-reasoning-high`) as in note #73, option B.
   - (c) Put `requires:` in role frontmatter (note #73, option C).
   Recommendation: (a) for v1. (b) doubles the namespace, and (c) needs an upstream feature.

5. **Persist accepted/effective effort in the workflow snapshot.**
   - (a) No: read the effective level back and report it, but do not persist it.
   - (b) Yes: extend `PreparedAgentConfiguration` and bump `identityVersion`.
   Recommendation: (a). (b) is a `pi-extensible-workflows` change, and the ticket's smallest
   change is to avoid it.

6. **Where the requirement object enters the workflow.**
   - (a) Today's role/model options, with the profile derived by pi-model-fit from the role name.
   - (b) A new explicit `profile` agent option (needs a preparation hook `optionsSchema` entry).
   Recommendation: (a) for v1, because the role name already exists and the hook's
   `optionsSchema` can add `profile` later without breaking callers.

## 7. Verification

`npm test` in `/root/git/personale/pi.dev/pi-model-fit/.worktrees/wf97`: `node --test
scripts/*.test.mjs`, 214 tests, 214 pass, 0 fail, 0 skipped (duration 76052 ms).

## 8. Sources

- `/root/git/personale/pi.dev/pi-model-fit/.worktrees/wf97/references/research/2026-12-08-pi-ext-roles-contract.md`
- `/root/git/personale/pi.dev/pi-model-fit/.worktrees/wf97/references/research/2026-12-08-pi-extensible-workflows-contract.md`
- `/root/git/personale/pi.dev/pi-model-fit/.worktrees/wf97/references/research/2026-12-08-role-capability-schema.md`
- `/root/git/personale/pi.dev/pi-model-fit/.worktrees/wf97/references/research/2026-12-08-recommendation-algorithm.md`
- `/root/git/personale/pi.dev/pi-model-fit/.worktrees/wf97/.ai/decisions/0005-effort-intelligence-boundaries.md`
- `/root/git/personale/pi.dev/pi-model-fit/.worktrees/wf97/references/threshold-policy.json`
- `/root/git/personale/pi.dev/pi-model-fit/.worktrees/wf97/scripts/threshold-policy.mjs`
- `/root/git/personale/pi.dev/pi-model-fit/.worktrees/wf97/scripts/rank-check.mjs`
- `/root/git/personale/pi.dev/pi-model-fit/.worktrees/wf97/scripts/recommend-periodic.mjs`
- `/root/git/personale/pi.dev/pi-model-fit/.worktrees/wf97/scripts/inventory.mjs`
- `/root/git/personale/pi.dev/pi-model-fit/.worktrees/wf97/scripts/role-routes.mjs`
- `/root/git/personale/pi.dev/pi-model-fit/.worktrees/wf97/references/agent-routing.json`
- `/root/git/personale/pi.dev/pi-model-fit/.worktrees/wf97/extensions/pi-model-fit.ts`
- `/root/git/personale/pi.dev/pi-model-fit/.worktrees/wf97/package.json`
- `/root/.pi/agent/pi-ext-roles/settings.json`
- `/root/.pi/agent/npm/node_modules/@piewf/pi-ext-roles/src/utils.ts`
- `/root/.pi/agent/npm/node_modules/@piewf/pi-ext-roles/src/roles.ts`
- `/root/.pi/agent/npm/node_modules/@piewf/pi-ext-roles/src/workflow.ts`
- `/root/.pi/agent/npm/node_modules/@piewf/pi-ext-roles/src/types.ts`
- `/root/.pi/agent/npm/node_modules/@piewf/pi-ext-roles/src/extension.ts`
- `/root/.pi/agent/npm/node_modules/pi-extensible-workflows/src/types.ts`
- `/root/.pi/agent/npm/node_modules/pi-extensible-workflows/src/utils.ts`
- `/root/.pi/agent/npm/node_modules/pi-extensible-workflows/src/settings.ts`
- `/root/.pi/agent/npm/node_modules/pi-extensible-workflows/src/registry.ts`
- `/root/.pi/agent/npm/node_modules/pi-extensible-workflows/src/host.ts`
- `/root/.pi/agent/npm/node_modules/pi-extensible-workflows/src/agent-execution.ts`
- `/root/.pi/agent/npm/node_modules/pi-extensible-workflows/src/validation.ts`
- `/root/.pi/agent/install/releases/1.8.0/node_modules/@earendil-works/pi-ai/dist/models.js`
- `/root/.pi/agent/install/releases/1.8.0/node_modules/@earendil-works/pi-coding-agent/dist/core/agent-session.js`
- `/root/.pi/agent/install/releases/1.8.0/node_modules/@earendil-works/pi-coding-agent/dist/core/defaults.js`
- `gh issue view 97 --repo darkrei08/pi-model-fit`
- `gh issue view 96 --repo darkrei08/pi-model-fit`
