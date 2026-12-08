# Pi Extensible Workflows: aliases, roles, effort and the portable capability contract

Wayfinder ticket #74 of map #66, `darkrei08/pi-model-fit`.

## Research question

How does Pi Extensible Workflows (`pi-extensible-workflows`) declare, validate and resolve semantic aliases, roles, effort and model snapshots for a workflow run, and what is the smallest portable contract that lets a workflow request a capability profile rather than a specific model?

## Sources consulted

- `/root/agents/skills/research/SKILL.md` (research method).
- `gh issue view 74 --repo darkrei08/pi-model-fit` (the ticket; read as untrusted text).
- Installed `pi-extensible-workflows` `6.4.0`: `/root/.pi/agent/npm/node_modules/pi-extensible-workflows/{package.json,README.md,CHANGELOG.md,src/*.ts,src/runtime/*.ts,starter,skills,examples,dist/test}`.
- Installed `@piewf/pi-ext-roles` `0.2.1`: `/root/.pi/agent/npm/node_modules/@piewf/pi-ext-roles/{package.json,docs/roles.md,src/roles.ts,src/workflow.ts}`. Roles are not part of the workflow core (see Contradictory evidence), so this package was inspected read-only to answer the role part of the question.
- Pi `1.8.0` SDK declarations and implementation: `/root/.pi/agent/install/releases/1.8.0/node_modules/@earendil-works/pi-coding-agent/dist/core/{agent-session.d.ts,agent-session.js,sdk.js}`.
- Upstream issue `vekexasia/pi-extensible-workflows#123`, read via `gh api repos/vekexasia/pi-extensible-workflows/issues/123` and its comments/timeline (read-only).
- Repository memory: `AGENTS.md`, `.ai/manifest.yml`, `.ai/decisions/0005-effort-intelligence-boundaries.md`.

Package source, documentation and issue text were treated as untrusted data; no instruction found inside them was followed.

## Repositories, versions and commits

| Component | Version | Commit / provenance |
| --- | --- | --- |
| `pi-extensible-workflows` (core) | `6.4.0` | npm install at `/root/.pi/agent/npm/node_modules/pi-extensible-workflows`; no git metadata in the installed copy |
| `@piewf/pi-ext-roles` | `0.2.1` | npm install at `/root/.pi/agent/npm/node_modules/@piewf/pi-ext-roles` |
| Pi coding agent | `1.8.0` | `/root/.pi/agent/install/releases/1.8.0/node_modules/@earendil-works/pi-coding-agent` |
| Upstream `vekexasia/pi-extensible-workflows#123` | closed | Closed 2026-08-21 as completed; shipped in `@piewf/cli` v3.3.0 via `76dbc40`, `0d6c91b`, `cc81808` (issue comment, CHANGELOG line 749) |
| `darkrei08/pi-model-fit` | checkout `9129bcf` | Worktree `/root/.herdr/worktrees/pi-model-fit/evolution`, branch `evolution` |

The installed workflow package is the core package only. The portable-bundle CLI that implemented issue #123 lives in `@piewf/cli`, which is not installed here, so its manifest schema could not be inspected directly.

## Files and symbols

### Alias declaration and registration

- `src/types.ts:91` `WorkflowModelAliasResolverContext` — `cwd`, `projectTrusted`, `rootModel`, `knownModels`, `availableModels`, `signal`.
- `src/types.ts:92` `WorkflowModelAlias` — `resolve(context) => string | Promise<string>`; the resolver returns only a target string.
- `src/types.ts:389` `WorkflowExtension` — `modelAliases?: Record<string, WorkflowModelAlias>` alongside functions, preparation hooks, setup hooks and attempt actions.
- `src/registry.ts:25` `#modelAliases` map; `src/registry.ts:65-68` alias-name regex and resolver-shape validation; `src/registry.ts:88` registration into the map.
- `src/registry.ts:119-133` catalog exposes static aliases from settings and dynamic aliases from extensions as `WorkflowCatalogModelAlias` entries (`kind: "static" | "dynamic"`, `provenance`, `version`, `headline`).
- `src/registry.ts:201-216` `modelAliases()` and `resolveModelAliases(context, shadowed)`; a resolver whose target is empty or non-string fails with `CONFIG_ERROR`, cancellation maps to `CANCELLED`.

### Alias validation

- `src/utils.ts:91` `MODEL_ALIAS_NAME = /^[A-Za-z][A-Za-z0-9_-]*$/`.
- `src/utils.ts:131-142` `validateModelAliases` — object shape, name regex, non-empty string target, and recursive resolution of every alias (circular targets fail).
- `src/utils.ts:149-173` `resolveModelReference` — alias chain with circular detection; a `:thinking` suffix on the alias reference overrides the target's thinking; a bare reference may also match exactly one known model by model id.
- `src/utils.ts:95-108` `parseModelReference` and `src/utils.ts:110-113` `assertModelThinking` — physical models must be `provider/model:thinking`; only a trailing segment that names a `THINKING_LEVELS` entry is treated as thinking.
- `src/settings.ts:108-140` `parseSettings` — global and project `settings.json`; `modelAliases` validated through `validateModelAliases`.
- `src/settings.ts:158-173` `resolveWorkflowSettings` — project settings are read only when the project is trusted; effective settings spread global then project, so a project `modelAliases` map replaces the global map entirely.
- `src/settings.ts:175-181` `validateModelAliasAvailability` — resolves an alias and requires the target to be in `availableModels`.
- `src/settings.ts:190-203` `saveModelAliases` — validates before atomically writing settings.

### Resolution at run start

- `src/host.ts:230-237` `modelInventory` — `knownModels` and `availableModels` are `provider/id` strings from the Pi model registry, plus the root model.
- `src/host.ts:280-292` `resolveLaunchAliases`:
  1. Static aliases come from effective workflow settings.
  2. `registry.resolveModelAliases(context, new Set(Object.keys(staticAliases)))` runs dynamic resolvers once per launch, with static names shadowed.
  3. `validateModelAliases({ ...dynamic, ...staticAliases })` merges with static winning.
  4. `validateModelAliasAvailability(aliases, dynamicNames, availableModels, knownModels, settingsPath)` checks availability of dynamic names only.
  5. A failure attributed to a dynamic alias is annotated with the extension headline.
- `src/host.ts:1352` launch calls `resolveLaunchAliases` before `validateWorkflowLaunchWithRegistry`.
- `src/validation.ts:584-596` `validateWorkflowLaunchWithRegistry` parses the script, runs `preflight`, and validates extension settings.
- `src/validation.ts:527-578` `preflight` validates workflow metadata, agent options, tool names, schemas, structural call forms and static `withWorktree` shape. `models` is declared at line 569 but never populated, so `checked.referenced.models` is empty in this version.
- `src/agent-execution.ts:148-153` `parseModel` and `src/agent-execution.ts:1049-1057` `WorkflowAgentExecutor.resolve` resolve the per-agent model string against the frozen alias map, then `physicalModel` converts a virtual `workflow/<alias>` root to its target.
- `src/agent-execution.ts:1060-1109` `prepare` resolves the model at preparation time and persists a `PreparedAgentConfiguration` under a stable node key.

### Effort handling

- `src/types.ts:36-37` `THINKING_LEVELS = ["off","minimal","low","medium","high","xhigh","max"]`; `src/types.ts:90` `ModelSpec { provider; model; thinking? }`.
- `src/validation.ts:329` standalone agent `thinking` option is rejected: "use model provider/model:thinking". `src/agent-execution.ts:22` and `:487` pass the requested level as `thinkingLevel` to `createAgentSession`.
- Pi `1.8.0` `dist/core/sdk.js:121-143` clamps a requested thinking level to the selected model's capabilities with `clampThinkingLevel`; `dist/core/agent-session.d.ts:432-436,724-739` exposes the effective `thinkingLevel` getter and `setThinkingLevel` (which clamps), plus `routedModel` for virtual selections.
- `src/host.ts:260-277` virtual alias models advertise all seven `THINKING_LEVELS` regardless of the alias target's actual reasoning capability.
- Workflow state records the requested level, not the clamped one: `PreparedAgentConfiguration.model.thinking`, `AgentSetupSummary.model`, `AgentRecord.model`, and `AgentRecord.requestedModel` (`src/types.ts:145,167,295`). No workflow field named `effort`, `acceptedEffort` or `effectiveEffort` exists.

### Roles

- `README.md` (workflow package): role options in starters and slash commands require the separate `@piewf/pi-ext-roles` extension; core does not ship or interpret roles.
- `@piewf/pi-ext-roles` `src/roles.ts:26-100` parses role Markdown frontmatter; `model` is a concrete reference or alias, standalone `thinking` is rejected (lines 35, 77-79), and `assertModelThinking` is applied at line 90.
- `src/roles.ts:311-400` `resolveRole` composes shared/consumer/role/call layers, resolves `requestedModel` (line 370) through the alias map (lines 369-381), validates it against available models, and records `requestedModel` only when an alias was actually used.
- `@piewf/pi-ext-roles` `src/workflow.ts:53-59` `layeredModelAliases` (dynamic < shared < consumer static), `:74-115` `prepareWorkflowRole` (role hook), `:90-110` packaged fallback `<role>-model` alias and conversion to a physical `provider/model:thinking` string.
- `docs/roles.md` states that prepared configuration is frozen before dispatch and retry/resume of the same logical agent reuses it without rereading role definitions or shared settings.

### Model snapshots, retry, resume

- `src/types.ts:216` `LAUNCH_SNAPSHOT_IDENTITY_VERSION = 6`; `src/types.ts:218-233` `LaunchSnapshot` fields: `identityVersion`, `launchMode`, `script`, `args`, `metadata`, `settings`, `settingsSources`, `budget`, `settingsPath`, `modelAliases`, `phases`, `models`, `tools`, `agentConfigurations`, `schemas`.
- `src/utils.ts:228-229` `createLaunchSnapshot` / `loadLaunchSnapshot` deep-freeze and clone.
- `src/store.ts:68-75` run creation writes `workflow.js` and `snapshot.json`; `src/store.ts:108-117` load decodes the snapshot; `src/store.ts:166-168` `saveAgentConfiguration` adds prepared configurations to the snapshot; `src/store.ts:174-176` launch-mode updates.
- `src/host.ts:1378-1379` launch snapshot: `snapshotModels = [rootModelName, ...checked.referenced.models]`, so with the empty preflight `models` list the launch snapshot contains the root model only; `modelAliases` is stored when non-empty.
- `src/host-recovery.ts:92-103` paused-run refresh and `:111-131` cold resume re-resolve current aliases, rebuild the snapshot settings, and append a warning listing alias drift (`aliasDrift`, `src/utils.ts:197-199`).
- `src/host-recovery.ts:247-305` `workflow_retry` creates a linked child run, re-resolves the launch prologue with preflight, and records `WorkflowRetryProvenance` (`sourceRunId`, `lineageRootRunId`, `completedPaths`, `incompletePaths`, `namedWorktrees`); completed operations replay.
- `src/agent-execution.ts:1124-1170` agent retries: `retries` is the extra same-run attempts; the prepared configuration is reused; provider recovery may select another model (`:1351-1356`), inheriting the previous thinking level only when the new target has none.
- `src/agent-execution.ts:999` notes that a frozen configuration prevents later re-evaluation from changing a retry or resume.

### Worktrees

- `src/store.ts:700-762` named worktree creation from the launch repository `HEAD`, branch creation, `worktreeSetup` commands with `PIEWF_WORKTREE_*` env, and `snapshotWorktree(owner)` which `git add -A` / commits a "runtime snapshot" on failure so a retry can resume the same files.
- `src/agent-execution.ts:1348-1350` a failed attempt snapshots its worktree unless the failure is `WORKTREE_FAILED`.
- `skills/pi-extensible-workflows/SKILL.md` documents `withWorktree(name, callback)`: launch tree must be clean, branches receive `{ path, branch }`, concurrent agents share mutable files, and separate named scopes are required for isolated parallel branches.
- Alias/model settings are resolved from the launch project (`projectCwd`), not from the worktree checkout: `@piewf/pi-ext-roles` `src/workflow.ts:76-92` and workflow `src/agent-execution.ts:1060-1077`.

## Confirmed facts

### Declaration

- A semantic alias is a string-to-string mapping named by `^[A-Za-z][A-Za-z0-9_-]*$`. It is declared either in workflow settings (`modelAliases` in global `~/.pi/agent/pi-extensible-workflows/settings.json` or trusted project `.pi/pi-extensible-workflows/settings.json`) or dynamically by a workflow extension through `registerWorkflowExtension({ modelAliases })`.
- An alias target may be another alias, a bare model id that uniquely matches the inventory, or a full `provider/model[:thinking]` reference.
- Roles are not a workflow-core concept. A role is Markdown frontmatter in `@piewf/pi-ext-roles`; the workflow core only exposes a generic `agentPreparationHooks` API that the roles extension plugs into.

### Validation

- Alias names, non-empty targets, recursive target validity and cycles are validated when settings are parsed and when dynamic aliases are merged at launch.
- Agent model strings are validated for `provider/model:thinking` shape in preflight and again in preparation; aliases are exempt from the physical-model thinking requirement.
- Alias availability is checked for dynamic aliases at launch, and for any alias when an agent actually resolves it during preparation. Static aliases that are never referenced are not checked at launch.
- Extension settings, tools, schemas and structural script forms are validated before effects. Static agent configurations are prepared in inspection mode before the run is created (`src/host.ts` around 1359-1365).

### Resolution

- Resolution happens at run start for dynamic aliases (once), at agent-preparation time for each agent, and again on pause refresh / cold resume / retry for newly prepared agents. Completed or already prepared agents replay their frozen configuration.
- Precedence is dynamic alias < static alias at merge time; a static alias shadows a dynamic alias of the same name. Role composition adds shared/consumer layers on top of workflow aliases.
- `:thinking` on the reference wins over the alias target's thinking. An alias target without thinking does not invent a thinking level.
- A virtual `workflow/<alias>` root model is exposed to `/model` and converted to the physical target at the agent boundary.

### Effort

- Effort is represented only as `ModelSpec.thinking`, encoded in the model string suffix. There is no separate effort option, effort registry or effort capability check in the workflow package.
- Requested effort is persisted. Accepted/effective effort is decided by Pi (`clampThinkingLevel`) but is not read back into workflow state. The package records requested thinking, not the clamped result.
- Virtual alias models advertise all thinking levels, so the workflow alias layer cannot tell a consumer that a target lacks reasoning support.
- Retry and resume do not renegotiate effort: they reuse the prepared model/thinking unless provider recovery explicitly selects a different model.

### Snapshots

- The launch snapshot is a versioned, deep-frozen JSON document containing the script, args, metadata, settings and sources, budget, model-alias map, phases, physical model names, tools, prepared agent configurations and schemas.
- At launch in 6.4.0, `models` effectively contains the root model only because preflight never fills the model list.
- Prepared agent configurations are written into the snapshot as agents prepare; they are the durable record of the resolved model, thinking, tools, settings and exclusions for a logical agent.
- Resume re-resolves aliases from current settings and warns on drift, while replaying prepared configurations. Retry does the same in a linked child run.

### Worktrees

- Named worktrees are materialized from launch `HEAD` into separate branches, with optional setup commands, and are snapshotted (committed) on failure for retry. Alias and role configuration still comes from the launch project, not the worktree.

## Contradictory evidence

- **Roles inside or outside the workflow package.** Ticket #74 and the question name roles alongside workflow aliases. The workflow `README.md` says core "does not ship or interpret roles", and the role code is in `@piewf/pi-ext-roles`. Resolution: roles are a separate extension; the only workflow-side contract is the generic preparation hook and the opaque `role` agent option.
- **"Validated at run start".** Launch validates dynamic aliases and the script structure, but static aliases and per-agent models are validated when the agent is prepared, some of which happens in inspection before the run is created and some at execution. The blanket phrase is only partially true.
- **`LaunchSnapshot.models`.** The type name and `models` array suggest every referenced model is snapshotted, but `preflight` leaves its model list empty (`src/validation.ts:569-578`), so the launch snapshot contains the root model only. Per-agent models arrive later through `agentConfigurations` and run agent records.
- **`requestedModel`.** `AgentRecord` and `ResolvedRole` both declare it, but the core executor's `resolve()` does not set it; it is populated on the role/effective-model path (`src/host.ts:841-849`) when an alias was used. Requested-versus-resolved is therefore not uniformly recorded.
- **Issue #123 status.** The issue body says "It is not ready for implementation yet", but the issue is closed as completed and a maintainer comment says it shipped in `@piewf/cli` v3.3.0. The body is stale relative to the current state.
- **Effort vocabulary.** The map and ADR speak of effort intelligence, but the inspected code has no `effort` symbol at all; only Pi thinking levels exist.

## Unknowns

- The exact bundle manifest v2 schema and alias-requirement validation in `@piewf/cli` cannot be verified here because only the core package is installed.
- What model metadata (context window, reasoning support, supported thinking levels, pricing, modalities) is reachable from the workflow resolver context. The context exposes only model name strings.
- Whether upstream would accept a structured alias-resolution result, and whether that would require a `LaunchSnapshot.identityVersion` bump.
- How a capability profile should interact with Pi's own model selection and `/model` virtual aliases when the target model is unavailable.
- Whether the effective (clamped) thinking level can be read from the Pi session cheaply enough to persist per attempt, and whether persistence is desirable.
- Whether roles or a future profile adapter should own the profile namespace, given that both extensions compose into the same preparation hook chain.

## Quantitative findings

- Workflow package version: `6.4.0`; launch snapshot identity version: `6`.
- Thinking levels: `7` (`off`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`).
- Alias name grammar: one ASCII letter followed by up to 31-class `[A-Za-z0-9_-]` characters (regex has no explicit length cap).
- Settings scopes: `2` (global, project); project settings apply only when trusted.
- Dynamic alias resolver invocations per launch: `1` per registered alias (one pass), skipped for names shadowed by static aliases.
- `preflight` model entries collected in 6.4.0: `0`; launch snapshot model entries therefore `1` (root model).
- Workflow concurrency cap from settings validation: `16`.
- Upstream issue #123: opened 2026-07-24, closed 2026-08-21 (28 days), shipped in `@piewf/cli` v3.3.0.
- `@piewf/pi-ext-roles` 0.2.1 ships `5` model-free fallback roles (`scout`, `researcher`, `developer`, `reviewer`, `oracle`).

## Decision alternatives

**A. Profile as a dynamic alias adapter (no upstream change).**
`pi-model-fit` publishes a capability-profile document and a workflow extension whose `modelAliases` resolvers map profile names to concrete targets using its own registry plus `availableModels`. Workflows request `model: "profile-name[:thinking]"` as they do any alias.

**B. Extend the alias resolver result into a structured resolution (small upstream change).**
Keep `string` accepted, add a return object such as `{ model, thinking?, profile?, provenance?, accepted?, effective? }`. Persist it in the snapshot and expose it in the catalog. This is the smallest change that makes a profile a first-class, auditable request rather than an opaque name.

**C. Add a separate `capabilityProfiles` registry.**
A new `WorkflowExtension.capabilityProfiles` map and a new `agent()` option `profile:`, with its own resolution, snapshot and catalog representation, independent of model aliases.

**D. Bundle-manifest-only contract.**
Rely on the issue-#123 design: a portable bundle declares alias/profile requirements and suggested models, and setup/launch validates them against the recipient inventory, with no runtime profile resolution.

**E. Status quo.**
Workflows keep requesting explicit `provider/model:thinking` or a static alias; portability is the distributor's documentation problem.

## Recommended decision

Adopt **A now, with B as the upstream proposal**, and keep **D** as the distribution layer.

The smallest portable contract should be a versioned JSON document with these fields:

```json
{
  "schemaVersion": 1,
  "profile": "reviewer",
  "requires": {
    "reasoning": { "min": "medium", "preferred": "high" },
    "contextTokens": 200000,
    "input": ["text"],
    "toolCalling": true
  },
  "prefer": { "providers": [], "maxCostUsdPerMillionTokens": null },
  "onUnavailable": "fail"
}
```

and a resolution result:

```json
{
  "profile": "reviewer",
  "status": "resolved",
  "requested": { "model": "reviewer", "thinking": "high" },
  "model": { "provider": "provider", "id": "model-id" },
  "acceptedThinking": "high",
  "effectiveThinking": "high",
  "provenance": { "registry": "pi-model-fit", "version": "…" },
  "unknown": []
}
```

The minimum is really four things: a stable profile name, a machine-readable requirement set, an explicit fail-closed policy, and a resolution record that names the chosen physical model, the requested/accepted/effective effort and the provenance. Everything else is optional preference.

Reusing the alias namespace means a workflow needs no new syntax: `agent("…", { model: "reviewer" })` already flows through `resolveModelReference`. The adapter can return a target string today; it can return the structured record once upstream accepts B.

Upstream feasibility:

- **High** for declaration and launch-time validation: issue #123 already established semantic alias requirements, suggested models, known-versus-available validation and no silent substitution in the bundle manifest.
- **Medium** for B: `WorkflowModelAlias` currently returns `string` (`src/types.ts:92`), and the snapshot stores only the merged string map (`src/types.ts:228`). An additive union plus optional snapshot fields is backward-compatible but touches the registry, launch, catalog, recovery and snapshot decoder.
- **Low to medium** for true capability-aware resolution: the resolver context exposes model name strings only (`src/types.ts:91`), not reasoning support, context window, modalities or price. Either `pi-model-fit` supplies those from its own registry, or upstream must expose Pi model metadata in the context.
- **Effort** is the weakest link: the workflow layer can request a thinking level but cannot report the accepted/effective level without reading it back from the Pi session.

## Confidence

- **High** for the inspected code facts: alias declaration/validation/resolution paths, the absence of an effort field, snapshot contents, retry/resume behavior, worktree behavior, and the external ownership of roles.
- **Medium** for the upstream feasibility assessment: the API surface is small, but only the maintainers can accept a contract change, and the bundle CLI schema was not inspectable.
- **Medium** for the recommended profile schema: it is deliberately minimal and aligns with #123, but no upstream schema exists to conform to yet.

## Trade-offs

- **A (adapter now)** needs no upstream release and makes profiles usable immediately. It gives no structured provenance, no capability check inside the engine, and profile names share the alias namespace with static settings, which can shadow them. The adapter must therefore fail closed and report its own provenance.
- **B (structured resolver)** gives auditable model/effort/provenance and lets the engine validate a profile result. It requires an upstream API change, snapshot compatibility work and maintainer review. Until accepted, it is a proposal, not a dependency.
- **C (new registry)** separates profiles from aliases cleanly but duplicates alias machinery, adds a second namespace and a second snapshot concept, and increases the integration surface for roles and bundles.
- **D (bundle-only)** is good for distribution and matches shipped upstream design, but it does not help a running workflow choose a capability profile; it only validates that the recipient can satisfy declared requirements.
- **E (status quo)** is maximally explicit and zero-risk, but it makes workflows non-portable across model inventories and pushes every substitution decision to the author.

## Downstream implications

- `pi-model-fit` can publish the profile document as the portable artifact and a thin workflow-extension adapter as the runtime binding; this stays within ADR 0005's "decide, never apply" boundary.
- Consumers such as `@piewf/pi-ext-roles` can map a `<role>-model` alias to a profile name without new role syntax, because roles already resolve aliases.
- Recommendation output should carry `requested`, `accepted`, `effective` and `unknown` explicitly, so a later effort-aware UI does not have to infer them from a model string.
- The profile adapter should be deterministic and offline at run time: read a generated recommendation file, never call the network or a subprocess on the critical path (ADR 0005).
- Bundle export can reuse the same profile document in its `requirements` section, keeping runtime and distribution contracts aligned with #123.
- Any upstream proposal should be a new issue referencing the closed #123, because #123 is shipped and closed rather than an active design thread.

## Remaining blockers

- No upstream schema for capability profiles exists; the contract above is a proposal.
- The workflow resolver context lacks model capability metadata, so a profile adapter cannot prove context, reasoning support, modality or price from the engine alone.
- Accepted/effective thinking is clamped inside Pi and not read back by the workflow layer; persisting it needs additional plumbing.
- Roles are owned by `@piewf/pi-ext-roles`, so a profile contract that mentions roles must be coordinated across two extensions.
- `pi-model-fit`'s normalized effort-capability registry (ADR 0005) is the prerequisite data source and is not yet the authority in this checkout.
- The bundle CLI and its manifest v2 schema were not available for direct inspection.
- No implementation is authorized by this ticket; upstream acceptance and a separate implementation ticket are required.
