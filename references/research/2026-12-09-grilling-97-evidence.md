# Grilling evidence for #97: online evidence on the six open choices

- **Ticket:** darkrei08/pi-model-fit#97 (map #96)
- **Date:** 2026-12-09
- **Input:** section 6 of `references/research/2026-12-09-role-alias-execution-contract.md`
  plus the online research gathered by the master session.
- **Limit:** the online research answered questions 1, 2 and 4. Questions 3, 5 and 6
  returned errors (`cliproxyapi: Codex returned no web search call`,
  `openai-codex: No credentials for openai-codex/gpt-5.6-luna`) and have no online
  evidence. For those three, only repository notes are cited, and that is stated
  explicitly. No source below was invented and nothing was browsed from this worktree.

Strength labels: `strong`, `weak`, `none`. Strength measures how much the cited
evidence constrains the choice, not how confident the operator is.

## Q1. Route declares only `high`, role requests `medium`: rewrite up, fail closed, or let Pi clamp?

**Online evidence.** There is no cross-provider "nearest supported level" rule; behavior
is provider and model specific.

- OpenAI `reasoning_effort` / `reasoning.effort`: both behaviors exist. Some unsupported
  values cause HTTP 400; `gpt-6.1-sol` is documented to not support `none` or `minimal`
  and to default to `medium`. That is a default/fallback, not nearest-level mapping.
  (developers.openai.com, https://developers.openai.com/api/docs/guides/reasoning)
- Anthropic `thinking.budget_tokens`: unsupported features or values are rejected with
  400, e.g. legacy extended thinking on Claude 4.7+ and budgets below 1024 tokens. It
  does not silently clamp or map to the nearest budget.
  (platform.claude.com, https://platform.claude.com/docs/en/build-with-claude/extended-thinking)
- Gemini `thinkingLevel`: the docs define an explicit per-model support matrix, and
  unsupported levels return HTTP 400 `INVALID_ARGUMENT` in practice, e.g.
  `Thinking level is unsupported: THINKING_LEVEL_XHIGH`.
  (aistudio.google.com, https://aistudio.google.com/docs/thinking)

The evidence recommendation is to keep a per-model capability table, validate before
sending, and treat unsupported values as errors unless the vendor docs explicitly
document a fallback. It explicitly warns not to assume `medium` is clamped to `low` or
`high`.

These are vendor-documented behaviors, not measurements made in this repository.

**Local evidence.** `references/research/2026-12-08-free-subq-route.md` lines 38-39:
a `min_effort` floor is a set-membership test, not a comparison, and Pi's clamp direction
is unknown when a route declares `low` and `high` but `medium` is requested. One direction
silently under-delivers, the other silently over-charges.
`references/research/2026-12-08-native-reasoning-controls.md` section 3 documents two
silent clamps in series (Pi `thinkingLevelMap`, then the gateway `ValidateConfig`).
`references/research/2026-12-08-applied-effort-observability.md` records that neither
clamp authority exposes its levels as an observed value.

**Strength and favored option.** `weak` for (a), `strong` against (c). The evidence does
not test a harness policy directly, but it does rule out relying on clamp semantics:
`let Pi clamp` is exactly the unvalidated assumption the vendor docs and the local clamp
notes warn against. Rewriting to a declared level at or above the request is the only
option that sends a known-supported value and keeps the decision explicit. Failing closed
(b) is defensible but blocks a request that the route can satisfy with a higher level.

**Not settled.** Whether "declared" equals "supported" for a given route, and whether
escalation cost is acceptable for every role. That needs the capability registry and an
operator cost decision.

**Recommendation.** Keep (a) rewrite to the smallest declared level at or above the
request, and fail when none exists. Reason: (c) is rejected by both the online evidence
and the local clamp notes, and (a) is the #88 next-level-up rule already recorded in the
prepared model string.

## Q2. Unknown effort ladder (no catalog row): fail for floored roles and warn otherwise, warn always, or fail always?

**Online evidence.** No vendor document addresses this policy directly. The gathered
answer is a general recommendation derived from the reasoning and context-window docs:

- Unknown capability metadata is not low capability; it means the harness cannot prove
  its assumptions.
- Fail closed for active or side-effecting execution; warn and continue only in an
  explicitly degraded, read-only mode with conservative budgets, bounded turns and no
  irreversible tool calls.
- Omit an optional reasoning parameter rather than inventing a value; if a minimum
  reasoning capability is required, route to a verified model or fail closed.
- Citation: OpenAI reasoning guide
  (developers.openai.com, https://developers.openai.com/api/docs/guides/reasoning),
  and NIST AI RMF (nist.gov, https://nvlpubs.nist.gov/nistpubs/AI/NIST.AI.100-1.pdf).

This is an engineering recommendation, not a measured fact. It is not a vendor
statement about any model.

**Strength and favored option.** `weak` for (a). The evidence supports "fail when the
assumption matters, warn only in a bounded read-only mode", which is closest to (a),
but its discriminator is write scope and side effects, not the presence of a role
effort floor. It argues against (b) warn always, which would let a state-changing agent
run on unverified assumptions, and against (c) fail always, which would block bounded
read-only work that the evidence says can proceed with warnings.

**Not settled.** Whether a role floor is a good proxy for "the assumption matters".
A role can have a floor and still be read-only, or have no floor and still write.

**Recommendation.** Keep (a) but narrow it: fail for roles with a floor or with a
non-read-only `write_scope`, warn and bound the run otherwise. Reason: the evidence
keys the decision on risk and side effects, and the role profile already carries
`write_scope` and `risk_level`, so the refinement needs no new upstream field.

## Q3. Where does the effort registry live: generated pi-model-fit artifact, pi-ext-roles settings, or live Pi registry?

**Online evidence (second attempt, master session).** A retried search returned a three-tier
hierarchy, presented by the summarizing source rather than measured:
1. Canonical registry/settings is the source of truth for intent (declared capabilities,
   policy, limits, operator overrides); refresh data should not silently replace
   human-approved overrides.
2. A generated, versioned, content-hashed artifact is the "deployable truth" that runtime
   services consume for deterministic behavior.
3. The live API is the "observed truth": probes produce evidence, drift detection and
   refresh proposals, not the primary definition of capability.
Sources named by the search: docs.vertiplatform.com, playbook.agentskit.io (self-describe
pattern), openviglet.github.io, github.com/odysseus-dev/odysseus. Vendor/architecture
guidance, not a measurement.

**Local evidence.**
- `.ai/decisions/0005-effort-intelligence-boundaries.md` item 1: `pi-model-fit` owns the
  normalized effort-capability registry, with raw values read-only and provenance.
- Item 4: the shared API is a versioned JSON CLI (`capabilities`, `recommend`), and
  consumers read a regenerated recommendation file; the runtime makes no network or
  subprocess call on the critical path.
- Section 5 of the contract note proposes `references/effort-ladders.json` (or a generated
  `reports/` artifact) as the file the preparation hook reads.

**Strength and favored option.** `weak` online, and it supports (a) once the canonical
registry is pi-model-fit's own references: the artifact is the deployable projection the
hook reads, and probes only propose refreshes. `strong` on local notes for (a) a
generated pi-model-fit artifact. (b) puts pi-model-fit's authority inside another
extension's settings, and (c) needs an upstream context field plus a live read that
ADR 0005 item 4 forbids on the critical path.

**Not settled.** The exact artifact path and schema (`references/` vs `reports/`), and
how often it is regenerated. That is an operator/implementation decision.

**Recommendation.** Keep (a). Reason: only (a) matches both the ownership decision and
the no-network-on-critical-path constraint, and the retried evidence fits it if
`references/` stays canonical and the consumed artifact is generated from it.

## Q4. Alias naming: keep `<role>-model`, introduce `cap-*`, or put `requires:` in role frontmatter?

**Online evidence.** The gathered answer recommends semantic role aliases as the public
API and treats capability names as a secondary, internal vocabulary:

- LiteLLM separates the caller-facing `model_name` from the provider model in
  `litellm_params.model`, and its auto-router uses tiers such as `SIMPLE`, `MEDIUM`,
  `COMPLEX`, `REASONING`, with examples like `fast` and `capable`.
  (docs.litellm.ai, https://docs.litellm.ai/docs/router/learn/names,
  https://docs.litellm.ai/docs/autorouter_sdk/routing)
- Vercel AI SDK supports application-defined aliases (`fast`, `writing`, `reasoning`)
  through `customProvider`, and also shows a capability-specific alias such as
  `gpt-4o-reasoning-high`.
  (ai-sdk.dev, https://ai-sdk.dev/docs/reference/ai-sdk-core/custom-provider,
  https://ai-sdk.dev/docs/ai-sdk-core/provider-management)
- OpenRouter mostly uses provider/model slugs and family aliases, with named presets as
  the closest equivalent to a team-defined semantic alias.
  (learn.openrouter.ai, https://learn.openrouter.ai/courses/control-routing/use-a-preset)

The answer explicitly says it would avoid `cap-reasoning-high` as the primary convention
because it reads like an internal capability taxonomy, and warns against encoding every
routing variable in the name.

These are prior-art descriptions from vendor documentation, not measurements.

**Local evidence.** `references/research/2026-12-08-role-capability-schema.md` and the
contract note (hop 2) record that `parseRoleMarkdown` silently drops unknown frontmatter
keys, so a `requires:` block parses and disappears. That rejects (c) regardless of the
naming evidence.

**Strength and favored option.** `weak` for (a), `weak` against (b). The evidence is
about naming conventions in other ecosystems and does not test these aliases. It clearly
disfavors `cap-*` as the public convention, and `<role>-model` is a stable semantic alias
in the same spirit. It says nothing about frontmatter, which local facts settle.

**Not settled.** Whether `<role>-model` should gain meaningful suffixes later
(`developer-model-high`), and how aliases are versioned when a contract changes. That is
an operator decision.

**Recommendation.** Keep (a) for v1. Reason: (b) is the convention the prior art
disfavors as a primary namespace, and (c) needs an upstream parser change.

## Q5. Persist the accepted/effective effort in the workflow snapshot: no (report only), or yes (extend PreparedAgentConfiguration and bump identityVersion)?

**Online evidence (third attempt, Firecrawl route).** The earlier Codex-backed searches
failed three times; the Firecrawl search route answered. What it returned:
- arXiv 2603.21692, "Reasoning Provenance for Autonomous AI Agents": proposes an Agent
  Execution Record that keeps intent, observation and inference as queryable fields on
  every step, with versioned plans, evidence chains, structured verdicts with confidence
  and delegation chains. It argues for recording provenance per step, not for discarding
  it.
- OpenTelemetry GenAI semantic conventions (opentelemetry.io, "Inside the LLM Call: GenAI
  Observability"): standardizes attributes on model calls so latency, tool calls and
  retries can be attributed.
- DProvenanceKit (GitHub, Apache-2.0): records instrumented execution steps and compares a
  candidate run against a known-good baseline to catch regressions.
None of these discusses a workflow snapshot's identity version; they support keeping the
value as recorded evidence (a), not necessarily persisting it in the launch snapshot (b).
Papers and vendor guidance, not measurements of this stack.

**Local evidence.**
- The contract note, hop 6: `PreparedAgentConfiguration` lives in
  `pi-extensible-workflows` (`src/types.ts:379`) and is persisted by
  `WorkflowAgentExecutor.prepare`.
- Section 5, "pi-extensible-workflows (must NOT change)": extending
  `AgentPreparationContext` or `WorkflowModelAlias` changes `LaunchSnapshot` and
  `LAUNCH_SNAPSHOT_IDENTITY_VERSION = 6`, described as a compatibility cost for
  information a preparation hook can already obtain from pi-model-fit.
- `references/research/2026-12-08-applied-effort-observability.md`: the effective level is
  readable through the `thinkingLevel` getter but no workflow or role code reads it back,
  and the clamp authorities do not expose applied levels as a verified value.

**Strength and favored option.** `none` online; `strong` on local notes for (a) report
only. (b) is an upstream change that the contract note explicitly rules out for this
ticket.

**Not settled.** Where the reported effective level is stored if not in the snapshot
(session log, telemetry, report artifact), and whether a later upstream change makes
persistence worth the identity bump. That is an operator/upstream decision.

**Recommendation.** Keep (a). Reason: it avoids the `identityVersion` bump and still
exposes the value for reporting.

## Q6. Where does the requirement enter: existing role/model options with a derived profile, or a new explicit `profile` option?

**Online evidence (second attempt, master session).** A retried search recommended an
explicit \`profile\` option as the source of truth, keeping role-name derivation only as a
backward-compatible default (\`profile = explicit_profile ?? legacy_role_mapping[role] ??
default_restricted_profile\`), warning when the role-derived path is used, never merging
inferred privileges into an explicit profile, and logging the resolved profile. Its
argument: a role name describes intent, not permissions, and renaming a role silently
changes behavior. Sources named: aiorchestrators.org, docs.oracle.com, learn.microsoft.com,
docs.digital.ai, help.datafor.com.cn. Architecture guidance from vendor documentation, not
a measurement.

**Local evidence.**
- Contract note, hop 1: `AgentPreparationContext.options` in `@piewf/pi-ext-roles`
  `src/workflow.ts:22-30` already carries `label`, `model`, `tools`, `skills`,
  `extensions`, `contextFiles` and `role`.
- `pi-extensible-workflows` `src/validation.ts:329` rejects a standalone `thinking`
  option with `INVALID_METADATA "agent thinking is not supported; use model
  provider/model:thinking"`.
- Section 5: the pi-model-fit preparation hook parses `configuration.model` and the
  `optionsSchema` can add `profile` later without breaking callers.

**Strength and favored option.** `weak` online, favoring (b) explicit profile with (a) as
the compatibility default; `weak` to `strong` on local notes for (a) as the v1. The role name and model option already exist, so deriving the profile from the role
name is the smallest change. (b) is not blocked, just larger: it needs a new
`optionsSchema` entry and every caller must pass it.

**Not settled.** Whether a workflow ever needs to request a profile that differs from its
role name (e.g. a harder task class for the same role). If that need appears, (b) becomes
necessary.

**Recommendation.** Keep (a) for v1, with `profile` as the forward-compatible extension,
and adopt the online advice at that point: when `profile` exists, it is exclusive, the
role-derived path warns, and the resolved profile is logged. Reason: v1 needs no caller
change, and the evidence argues for the explicit option as the end state, not as the first
step.

## Summary

| Q | Evidence strength | Recommended option | Operator still decides? |
| --- | --- | --- | --- |
| 1 | weak (strong against clamp) | (a) rewrite to the smallest declared level at or above the request | yes: whether declared equals supported, and cost of escalation |
| 2 | weak | (a) narrowed by write scope: fail for floored or writing roles, warn and bound otherwise | yes: whether the floor is the right risk proxy |
| 3 | weak online; strong local | (a) generated pi-model-fit artifact | yes: exact path and refresh policy |
| 4 | weak | (a) keep `<role>-model` | yes: suffix and versioning policy |
| 5 | weak online (record, not necessarily persist); strong local | (a) report only, no snapshot change | yes: where the report lands |
| 6 | weak online (favors explicit profile); weak local | (a) existing role/model options, derive the profile | yes: whether a distinct profile is ever needed |
