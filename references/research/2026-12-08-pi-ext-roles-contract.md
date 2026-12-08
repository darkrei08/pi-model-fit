# Pi Ext Roles: role → alias → model → effort resolution and a capability contract

## Research question

How do Pi Ext Roles definitions, discovery and preparation resolve a role to model
aliases, effort values and provider routes today, and what is the smallest contract
that lets a role declare a capability requirement instead of a hardcoded commercial
model? (Wayfinder ticket #73, map #66, `darkrei08/pi-model-fit`.)

## Sources consulted

- `/root/.agents/skills/research/SKILL.md` (method: primary sources, one findings file).
- Ticket #73 body via `gh issue view 73 --repo darkrei08/pi-model-fit`.
- Installed package `/root/.pi/agent/npm/node_modules/@piewf/pi-ext-roles` (npm `0.2.1`):
  `src/roles.ts`, `src/settings.ts`, `src/utils.ts`, `src/types.ts`, `src/extension.ts`,
  `src/workflow.ts`, `src/launcher.ts`, `src/contributions.ts`, `src/authorization.ts`,
  `src/cli-tool-bridge.ts`, `src/paths.ts`, `docs/roles.md`, `README.md`,
  `starter/roles/*.md`.
- Live configuration `/root/.pi/agent/pi-ext-roles/settings.json` and all 21 files in
  `/root/.pi/agent/pi-ext-roles/roles/`.
- `/root/.pi/agent/settings.json` (package source list, line 91).
- Local upstream checkout `/root/git/fork/vekexasia/pi-ext-roles` (HEAD `ee7d7a9`,
  dirty only in `odd/`), including commit `58b4031` that the live Pi configuration
  references.
- Pi `1.8.0` SDK sources under `/root/.pi/agent/install/releases/1.8.0/node_modules/@earendil-works/`:
  `pi-coding-agent/dist/core/agent-session.js`, `dist/core/defaults.js`,
  `dist/cli/args.js`, `pi-ai/dist/models.js`.
- Repository memory: `.ai/decisions/0005-effort-intelligence-boundaries.md`,
  `.ai/context`, `.ai/conventions.md`; `scripts/role-routes.mjs` and
  `references/agent-routing.json` for the downstream consumer shape.
- Bounded local probes: Node imports of `@piewf/pi-ext-roles/utils` and `/roles` from a
  scratch copy under `/tmp/rolesprobe` (originals untouched; peer SDK symlinked).
  No network calls, no configuration edits.

## Repositories, versions and commits

| Artifact | Version | Commit / identity | Notes |
|---|---|---|---|
| `darkrei08/pi-model-fit` workspace | skill repo | `9129bcf822c17ef713bc02efbd4748671a9aa4a5` (2026-12-08) | Only untracked gateway-sync and report files existed before this note |
| `@piewf/pi-ext-roles` npm install | `0.2.1` | published tarball, no git metadata | `/root/.pi/agent/npm/node_modules/@piewf/pi-ext-roles`; `src` lacks `mcp` support |
| Configured Pi package | `0.2.1` in `package.json` | `git:github.com/darkrei08/pi-ext-roles@58b4031932ba887c24eb26b31b8a82461f644f0a` | `/root/.pi/agent/settings.json:91`; commit dated 2026-12-02 |
| Local upstream checkout | `0.2.1` | HEAD `ee7d7a9e56cdf816c0bc3d431e1bc5087d306ee8` (2026-11-07) | `/root/git/fork/vekexasia/pi-ext-roles`; `git diff 58b4031 HEAD -- src` is empty |
| Pi harness | `1.8.0` | install release `1.8.0` | `/root/.pi/agent/install/releases/1.8.0` |

The version string `0.2.1` does not identify one source tree: the npm tarball predates
the `mcp` selector that exists both at `58b4031` and at local HEAD `ee7d7a9`.

## Files and symbols

- `src/roles.ts` — `ROLE_DIRECTORY`, `starterDirectory`, `validateRoleName`,
  `parseRoleMarkdown(content, strict?, rolePath?)`, `roleDirectories`,
  `projectRoleDirectories`, `roleDirectorySources`, `scanRoleFiles`, `roleEntries`,
  `discoveredRoleEntries`, `discoverRoles`, `loadRole`, `loadAgentDefinitions`,
  `loadProjectAgentDefinitions`, `canonicalExtensionSelector`, `roleDefinitionFor`,
  `resolveRole(name, options)`.
- `src/settings.ts` — `roleSettingsPath`, `roleProjectSettingsPath`,
  `loadSettings`, `resolveRoleSettings`, `composeRoleConfiguration`,
  `validateSelectorList`, `validateContextFileScopes`, `validateExtensionSettings`.
- `src/utils.ts` — `MODEL_ALIAS_NAME`, `parseModelReference`, `assertModelThinking`,
  `modelAliasName`, `validateModelAliases`, `resolveModelReference`,
  `modelCapability`, `selectResourcesByLayers`, `unmatchedResourcePatterns`.
- `src/types.ts` — `ERROR_CODES` (10 codes), `RoleError`, `THINKING_LEVELS`
  (`off, minimal, low, medium, high, xhigh, max`), `ThinkingLevel`, `ModelSpec
  {provider, model, thinking?}`, `AgentDefinition`, `RoleSettings`,
  `AgentResourceSelectors` (`skills`, `extensions`, `tools`, and `mcp` only in the
  git source), `RoleDirectoryRegistration`.
- `src/extension.ts` — `rolesExtension`; `before_agent_start` handler that appends
  discovered role descriptions to `systemPromptOptions.appendSystemPrompt`.
- `src/workflow.ts` — `AgentPreparation`, `AgentPreparationContext`,
  `layeredModelAliases`, `registerWorkflowRoles`, `prepareWorkflowRole`,
  `agentPreparationHooks.roles`.
- `src/launcher.ts` — `runPiRole`, `launch`, `scanOptions`, `VALUE_OPTIONS`,
  `NATIVE_FLAGS`, `LAUNCHER_USAGE`.
- `src/contributions.ts` — `ROLE_COLLECTION_CHANNEL` (`pi-ext-roles:collect:v1`),
  `registerRoleContribution`, `collectRoleContributions`.
- `src/authorization.ts` — `resolveProjectAuthorization`.
- `src/cli-tool-bridge.ts` — `TOOL_LAYERS_FLAG`, `parseToolLayers`, `toolBridge`.
- `src/paths.ts` — `canonicalPath`, `extensionIdentity`, `sameFilesystemPath`.
- Pi `1.8.0` `pi-ai/dist/models.js` — `getSupportedThinkingLevels` (line 717),
  `clampThinkingLevel` (line 729); `pi-coding-agent/dist/core/defaults.js` —
  `DEFAULT_THINKING_LEVEL = "medium"`, `THINKING_LEVEL_OPTIONS`.

## Confirmed facts

### Discovery

1. Role directories are `getAgentDir()/pi-ext-roles/roles` (global) and
   `<cwd>/.pi/pi-ext-roles/roles` (project), plus packaged `starter/roles` and
   extension contributions (`roles.ts:roleDirectories`,
   `projectRoleDirectories`, `discoveredRoleEntries`).
2. Precedence is `builtin < extension < global < project`; within a scope, higher
   `priority` wins, then path order. Standard global/project directories use
   priority 100. Project sources are dropped when the project is untrusted
   (`discoveredRoleEntries`).
3. Project trust is explicit approve/no-approve, then the saved
   `ProjectTrustStore`, then global `defaultProjectTrust: always`
   (`authorization.ts:resolveProjectAuthorization`).
4. Settings live at `~/.pi/agent/pi-ext-roles/settings.json` and
   `<cwd>/.pi/pi-ext-roles/settings.json` (`settings.ts:roleSettingsPath`,
   `roleProjectSettingsPath`). The live worktree has no project settings file.
5. Role name = filename without `.md`; names with path separators, surrounding
   whitespace, or `__proto__`/`constructor`/`prototype` are rejected
   (`validateRoleName`).
6. Extension contributions arrive over the event-bus channel
   `pi-ext-roles:collect:v1`; `registerRoleContribution` activates on
   `session_start` and deactivates on `session_shutdown`
   (`contributions.ts`).

### Definition parsing

7. Strict parsing (`parseRoleMarkdown(..., true, path)`, used for role files) reads
   frontmatter with Pi's `parseFrontmatter`. Supported keys in the installed npm
   build: `model`, `description`, `tools`, `skills`, `extensions`,
   `extensionSettings`, `overrideSystemPrompt` (synonyms `override_system_prompt`,
   `is_system_prompt`), `contextFiles`. The git build adds `mcp`.
8. `thinking:` is always rejected with `INVALID_METADATA` ("Role thinking is not
   supported; put it on model as provider/model:thinking"); so is
   `disabledAgentResources`.
9. Unknown frontmatter keys are silently ignored, in strict and non-strict mode.
   Probe: `requires: {reasoning: true}` and (npm build) `mcp: [codegraph]` both parse
   successfully and disappear from the returned `AgentDefinition`.
10. A role `model` that contains `/` must carry `:thinking`
    (`assertModelThinking` → `INVALID_METADATA "Role model must be
    provider/model:thinking"`). Alias references cannot contain `/`, so they are
    allowed without an effort suffix.
11. There is no role inheritance; a role with no `model` inherits the root/consumer
    model (`resolveRole`, `roleDefinitionFor`).
12. No frontmatter field expresses a capability requirement. `mcp` and the three
    selector lists are resource selectors, not model requirements.

### Alias, model and effort resolution

13. `resolveModelReference(value, aliases, knownModels?, settingsPath?)`
    (`utils.ts:92`) resolves in this order:
    1. contains `/` → `parseModelReference`: `provider/model[:thinking]`, first
       segment is the provider, the model id may itself contain `/`.
    2. optional `:thinking` suffix; the token must be one of the seven
       `THINKING_LEVELS`, otherwise `UNKNOWN_MODEL "Invalid thinking level: …"`.
    3. exact alias name lookup (case-sensitive, own property only). Targets resolve
       recursively; a cycle fails with `UNKNOWN_MODEL "Circular model alias: a -> b
       -> a"`. A suffix on the alias reference **overrides** the target's thinking.
    4. no alias → fuzzy match: catalog entries whose id after the first `/` equals
       the reference are candidates; exactly one resolves, zero or several fail
       with `UNKNOWN_MODEL`.
14. Alias names must match `^[A-Za-z][A-Za-z0-9_-]*$`; targets must be non-empty
    strings and every target is itself resolved at settings load
    (`validateModelAliases`), so an empty/broken target is a `CONFIG_ERROR` for the
    whole settings file.
15. Role `model` → `requestedModel`; `resolveRole` (`roles.ts:311`) then resolves it,
    and finally checks `modelCapability(model)` (`provider/model`, thinking
    stripped) against `availableModels ?? knownModels ?? {root model}` when one is
    supplied. Failure: `UNKNOWN_MODEL "Unknown model <alias> resolved to
    <provider/model>"`.
16. If no alias is involved, `requestedModel` is not returned in `ResolvedRole`;
    only alias-resolved roles populate `requestedModel` (`modelAliasName`).
17. Effort is a property of the resolved `ModelSpec.thinking`; it is not stored in
    the role definition. The single source is the alias target suffix or an
    explicit override suffix. Alias targets without a suffix produce **no**
    thinking value (probe: `resolveModelReference('c', {c:'a', a:'prov/m1:high'})`
    → `{provider:'prov', model:'m1', thinking:'high'}`; a target without suffix →
    no `thinking` key).
18. An alias target without a thinking suffix is not an error. The downstream
    consumer then applies its own default: Pi `1.8.0` has
    `DEFAULT_THINKING_LEVEL = "medium"`.
19. Effort support is **not** validated per model by pi-ext-roles. It validates only
    enum membership. Pi `1.8.0` derives supported levels from
    `model.reasoning` and `model.thinkingLevelMap`
    (`pi-ai/dist/models.js:getSupportedThinkingLevels`); `xhigh` and `max` are
    available only when explicitly mapped. `clampThinkingLevel` silently moves an
    unsupported request to the nearest higher, then lower, supported level.
20. Provider route is carried only as the `provider` string of `ModelSpec`.
    pi-ext-roles never looks up provider configuration, endpoints or credentials;
    Pi's provider runtime owns routing. The launcher forwards the resolved
    `--model provider/model:thinking` to a normal `pi` process (`launcher.ts`),
    without catalog validation.

### Preparation and runtime hooks

21. The workflow adapter `prepareWorkflowRole` (`workflow.ts`) is the only place
    that turns a role into a prepared model string. It composes settings,
    layers aliases (`dynamic < shared < consumer static` when
    `defaults.dynamicModelAliasNames` exists, otherwise `shared < consumer`),
    loads the role, resolves it with consumer `knownModels`/`availableModels`/
    `capabilities`, and writes `configuration.model` as
    `provider/model[:thinking]` only when a thinking level or an explicit model
    exists. Otherwise it leaves the model unset so the root model and its effort
    are inherited.
22. Packaged fallback roles without a model may pick a `<role>-model` alias; a
    thinking-free alias that resolves to the root physical model keeps the root
    thinking level (`aliasInheritsRoot`).
23. `before_agent_start` (`extension.ts:8`) only appends role descriptions to the
    system prompt when a workflow/subagent tool is active. It makes no model
    decision.
24. The CLI tool bridge (`cli-tool-bridge.ts`) applies tool selector layers on
    `session_start` and `before_agent_start`; it never touches models or effort.
25. No hook reads an external recommendation file. The only extension-facing
    inputs are Pi events, the workflow registry context and the role-contribution
    event bus.

### Failure modes observed or read from source

| Condition | Where | Result | Closed? |
|---|---|---|---|
| Effort token not in enum, physical model in role | `parseRoleMarkdown` → `parseModelReference` | `UNKNOWN_MODEL "Invalid thinking level: ultra"` (probe) | closed |
| Effort token not in enum on an alias | accepted at parse; `resolveRole` | `UNKNOWN_MODEL "Invalid thinking level: ultra"` (probe) | closed at preparation |
| Valid effort unsupported by the model | pi-ext-roles accepts | Pi silently clamps (`xhigh`→`high` etc.); no error or warning | **open/silent** |
| Alias target without effort | `resolveModelReference` | no `thinking`; consumer default (`medium`) or root effort | **open/defaulted** |
| Missing alias, no matching catalog id | `resolveModelReference` | `UNKNOWN_MODEL "Unknown model architect-model"` (probe) | closed |
| Missing alias but exactly one catalog id matches | `resolveModelReference` | silently resolves to that provider/model (probe) | open by design |
| Ambiguous bare id | `resolveModelReference` | `UNKNOWN_MODEL` | closed |
| Alias target not in `availableModels` | `resolveRole` | `UNKNOWN_MODEL "Unknown model architect-model resolved to prov/m1"` (probe) | closed |
| Alias target unavailable in native launcher | no catalog check | argv forwarded; native Pi decides | delegated |
| Circular alias | `resolveModelReference` | `UNKNOWN_MODEL "Circular model alias: …"` (probe) | closed |
| Empty alias target | `loadSettings` → `validateModelAliases` | `CONFIG_ERROR "Invalid model alias target for …"` | closed |
| Unknown settings key | `loadSettings` | `INVALID_SETTINGS` | closed |
| Malformed role frontmatter | `roleEntries` | `INVALID_METADATA`; one bad global/project role aborts the whole discovery; one bad extension role aborts the contributed set | closed |
| Duplicate extension role name | `roleEntries` | `INVALID_METADATA` | closed |
| Unknown role name | library/CLI | `UNKNOWN_AGENT_TYPE`; workflow prepare rethrows as `INVALID_METADATA` | closed |
| Role with no model | `resolveRole` | inherits root/consumer model; no error | open/intended |
| Untrusted project roles/settings | `discoveredRoleEntries`, `resolveRoleSettings` | ignored, not an error | intended |

### Live configuration shape

26. 21 global role files, all with `model:`, `tools:` and `description:`; 21 alias
    entries; two providers (`cliproxyapi`, `opencode-go`); 8 roles carry `mcp:`
    (supported only by the git build); 4 aliases carry no effort suffix
    (`security-model`, `verifier-model`, `oracle-model`, `reviewer-model`).
27. Settings selectors in use are `skills`, `tools`, `extensions`; no `mcp`
    selector is configured globally, so per-role `mcp` selectors are the only ones.

## Contradictory evidence

- **Same version, different code.** npm `0.2.1` has no `mcp` frontmatter/selector
  support; the git source at `58b4031` (also `0.2.1`) and local HEAD `ee7d7a9` do.
  `docs/roles.md` in the npm tarball documents no `mcp`, while the git source's
  `docs/roles.md` does. The live role files use `mcp:`, which the npm build would
  silently ignore.
- **Installed vs running copy.** The ticket and this task name the npm install
  `0.2.1`; `/root/.pi/agent/settings.json:91` configures a git source instead.
  Prior environment research also recorded the git source. The npm tarball is
  therefore evidence about the published artifact, not necessarily about the
  process running this session.
- **Docs vs reality on effort.** The docs present `provider/model:thinking` as the
  contract, which suggests effort is always explicit; in practice 4 of 21 live
  aliases omit it and inherit Pi's default.
- **"Alias" vs route.** Alias targets such as
  `cliproxyapi/go/deepseek-v4.1-flash:high` look like three path segments, but
  `parseModelReference` assigns provider `cliproxyapi` and model id
  `go/deepseek-v4.1-flash`. A reader assuming `provider/route/model` would be wrong.
- **Capability validation location.** `pi-ext-roles` imports no model catalog and
  validates no capability; Pi's model runtime does. Yet the workflow context passes
  `knownModels`/`availableModels`, so some name-level validation does happen in
  roles. The split is name availability (roles) vs effort support (Pi).

## Unknowns

- Which pi-ext-roles copy the current Pi process actually loaded (git `58b4031`
  vs another install). Only the configured source is proven, not the loaded module.
- The complete `thinkingLevelMap` and `reasoning` flags for every CLIProxyAPI and
  opencode-go route; no network or gateway query was in scope. Unsupported-effort
  behavior is therefore proven at Pi's generic clamp layer, not per route.
- Whether Pi rejects some effort values at the provider boundary instead of
  clamping; provider implementations differ (`pi-ai/dist/api/*`).
- Whether upstream pi-ext-roles would accept a capability-requirement field, and
  in which form. No upstream issue or maintainer statement was consulted.
- Whether `parseFrontmatter` preserves nested unknown objects for a future reader;
  today they are simply discarded, so this is untested beyond the probe.
- Exact `knownModels`/`availableModels` sets the workflow consumer supplies at
  runtime; they are runtime data, not in the role files.

## Quantitative findings

| Measure | Value | Evidence |
|---|---|---|
| `THINKING_LEVELS` | 7 (`off`…`max`) | `types.ts:6`; same list in Pi `defaults.js` |
| `ERROR_CODES` | 10 | `types.ts:1` |
| pi-ext-roles `src` files / lines | 13 / 1183 | `wc -l src/*.ts` |
| Live role files | 21 | `pi-ext-roles/roles/` |
| Live aliases | 21 | `settings.json` |
| Alias effort distribution | `high` 14, `low` 3, none 4 | parsed from `settings.json` |
| Alias providers | `cliproxyapi` 14, `opencode-go` 7 | first path segment |
| Alias targets whose model id contains `/` | 10 | `cliproxyapi/go/...` |
| Live roles by frontmatter key | model 21, tools 21, description 21, extensions 19, skills 18, overrideSystemPrompt 16, contextFiles 16, mcp 8 | parsed from role files |
| Installed-version supported role keys | 9 (+2 synonyms), 2 rejected | `parseRoleMarkdown` |
| Pi default effort | `medium` | `pi-coding-agent/dist/core/defaults.js` |

## Decision alternatives

**A. Status quo: role names an alias, the alias holds the commercial model.**
Already true for all 21 live roles. No capability semantics; the requirement is
implicit in the alias name (`architect-model`). Zero change.

**B. Capability-alias convention plus a pi-model-fit capability manifest (no
pi-ext-roles code change).** Reserve alias names such as
`cap-reasoning-high` / `cap-context-long`. pi-model-fit owns a manifest mapping
each capability to a target `provider/model:effort`, ordered alternatives and
dated evidence; the effective `modelAliases` map is generated/validated from it.
Roles write `model: cap-reasoning-high`. Compatibility is total: these are
ordinary aliases that today's parser already accepts. Enforcement lives in
pi-model-fit, not the runtime.

**C. New optional role frontmatter `requires:` resolved by pi-ext-roles.** Example:
`requires: {reasoning: true, thinking: high}`. `resolveRole` would need a
consumer-supplied per-model capability map because pi-ext-roles has none. This is
a real upstream feature: parser, types, resolution, workflow context, diagnostics,
tests and docs.

**D. External recommendation file read by a runtime hook.** A new hook (in a
consumer extension) reads a pi-model-fit artifact and rewrites the prepared
model. It adds file I/O and a second authority on the critical path, against ADR
0005's "no network or subprocess call" and its pi-model-fit-owns-the-registry
boundary.

**E. Upstream `requires` but resolved entirely by the consumer.** pi-ext-roles
only parses and exposes `definition.requires`; the workflow consumer (or
pi-model-fit extension) chooses the model. Smallest upstream diff, but the role
runtime then does nothing with the field and the contract is split across two
projects.

## Recommended decision

Adopt **B now**, and pursue **C** upstream only if runtime enforcement becomes a
requirement.

**Contract v1 (works with pi-ext-roles 0.2.1/git as-is).** A capability
requirement is an alias name with a reserved prefix, bound by a pi-model-fit
manifest.

```json
{
  "schema": 1,
  "capabilities": {
    "cap-reasoning-high": {
      "requires": { "reasoning": true, "minThinking": "high" },
      "target": "cliproxyapi/gemini-4-hydrogen-xhigh",
      "alternatives": ["opencode-go/deepseek-v4-pro:high"],
      "evidence": { "date": "2026-12-08", "source": "pi-model-fit" }
    }
  }
}
```

- Required fields: `requires`, `target`. `alternatives` and `evidence` are
  recommended, ordered and dated.
- `target` must be a physical reference (`/` present) with an explicit
  `:thinking` suffix, so no role silently inherits `medium`.
- `requires.minThinking` uses the same seven-value enum; `requires.reasoning`
  is a boolean. Unknown requirement keys are ignored for forward compatibility.
- The capability id must match `MODEL_ALIAS_NAME`; no `/` or `:`.
- Roles keep `model: cap-...`; no commercial model ever appears in a role file.
- Compatibility rules: capability ids are ordinary alias keys, so old readers
  work; the project alias map replaces the global map, so every effective layer
  must contain the capability aliases; a missing or unparsable target fails
  closed with `UNKNOWN_MODEL`; when `model` is present there is no fallback to
  the root model; `requires` is advisory in v1 and validated by pi-model-fit's
  doctor/drift checks, not by the runtime.

**Contract v2 (upstream proposal, only if v1's advisory check is insufficient).**
Add one optional frontmatter object:

```yaml
requires:
  reasoning: true      # optional boolean
  thinking: high       # optional minimum ThinkingLevel
  contextTokens: 200000 # optional integer
```

Resolution rules: `model` wins if both are present, and the resolved model must
satisfy `requires` or the role fails with `UNKNOWN_MODEL`; `model` absent +
`requires` present selects the first alias (declaration order) whose resolved
capability satisfies the requirement, else fails. `resolveRole` gains an optional
`modelCapabilities: Record<"provider/model", {reasoning, thinkingLevels,
contextTokens?}>` input. Older readers ignore the unknown key, so roles must keep
a `model:` fallback until the field is baseline. No new dependency or network
call is needed; the data stays consumer-supplied, preserving ADR 0005 ownership.

## Confidence

- Resolution path, alias ordering, effort handling and failure modes: **high**
  (source read + local probes).
- Live configuration shape: **high** (files parsed directly).
- Version/identity discrepancy: **high** for the code difference; **medium** for
  which copy runs in this session.
- Unsupported-effort clamping per provider route: **medium** (generic Pi code is
  proven; per-route catalog values are not).
- Upstream feasibility and acceptance of v2: **medium** for implementation size,
  **low** for acceptance.

## Trade-offs

- B adds no runtime enforcement. A wrong manifest target still runs; only
  pi-model-fit's checks catch it. In exchange, it needs no upstream release and
  keeps the role runtime free of file I/O and model catalogs.
- C enforces the requirement at preparation time but makes pi-ext-roles depend on
  capability data it does not own, expands its public types, and needs a
  coordinated release between two projects.
- D gives the strongest "single recommendation file" story but puts another read
  and another decision on the critical path, contrary to ADR 0005.
- Keeping effort in the alias (B) preserves `scripts/role-routes.mjs`
  normalization (`:effort` suffix → `effort` field); putting `requires` in the
  role would split effort across two sources unless v2 resolution rewrites it into
  the prepared model string.
- Explicit commercial models remain the most predictable: no alias layer, no
  default inheritance, direct `provider/model:effort`. Capability indirection
  trades that predictability for portability.

## Downstream implications

- `pi-model-fit` can own the capability manifest and emit/validate capability
  aliases without touching another domain's configuration; merging aliases into
  `settings.json` stays with the store/config owner.
- Existing scripts that read role routes (`scripts/role-routes.mjs`,
  `scripts/agent-routing.mjs`, `references/agent-routing.json`) keep working
  because a capability alias is still a role `model:` string and the effort
  remains a suffix on the alias target.
- A `doctor`/`drift` check can compare each capability target's route and effort
  against the effort-capability registry from ADR 0005 and report `unknown`
  instead of guessing.
- If v2 lands, the workflow adapter is the only integration point: extend
  `AgentPreparationContext` with `modelCapabilities`, pass it into `resolveRole`,
  and let `prepareWorkflowRole` continue writing `provider/model:thinking`.
- Native `pi-role` has no catalog validation; capability guarantees there remain
  only as good as the alias target.

## Remaining blockers

- No upstream commitment for `requires`; this note is a proposal, not an agreed
  contract.
- The running pi-ext-roles module identity is not proven from inside this session.
- Per-route reasoning/thinking capability data (the input any enforcement needs)
  is not available in pi-ext-roles and was not fetched here.
- Capability alias names and manifest schema need acceptance by the map #66 owner
  before becoming a repository registry.
