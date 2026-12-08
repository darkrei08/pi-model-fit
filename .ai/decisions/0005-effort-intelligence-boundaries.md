# 0005 — Effort-intelligence responsibility boundaries

- **Status:** Accepted
- **Date:** 2026-12-08
- **Supersedes:** —
- **Superseded-by:** —

## Context

Map #66 ("model and reasoning-effort intelligence for roles and aliases") asks which component is authoritative for every fact an effort-aware recommendation needs: route, model, supported effort, price, quota, usage, role, alias, telemetry, memory, review and context. The directive that opened the map names many components, and several of them overlap: Pi Ext Roles already carries alias and effort configuration, CLIProxyAPI already knows routes, Keeper already records usage, and Pi VCC already owns compaction.

The first research wave found that `pi-model-fit` already displays effort in many places but decides it in exactly one script, and that no component currently owns a normalized effort-capability registry.

## Decision

1. **Effort capability authority.** `pi-model-fit` owns the normalized registry: per route, the supported effort values, default, minimum, maximum, whether effort can be disabled, whether reasoning is mandatory, whether adaptive reasoning exists and whether an explicit token budget is accepted. Raw values are read read-only from the CLIProxyAPI and Pi catalogs with provenance; an unobserved value stays `unknown`.
2. **Decide, never apply.** `pi-model-fit` recommends only. It does not rewrite aliases, role `model:` values, provider configuration or credentials; any such change needs an explicit command and an authorization recorded in `.ai/decisions/`.
3. **Data it never owns.** Usage and quota stay in CPA Usage Keeper, telemetry in Agent Beacon, credentials in the store, curated knowledge in Engram, compaction in Pi VCC/Recall, scheduling in Herdr. `pi-model-fit` reads them through read-only adapters and keeps only dated evidence with provenance.
4. **Minimal shared API.** A versioned JSON CLI with two verbs: `capabilities` (route to effort registry) and `recommend` (chosen configuration plus alternatives, confidence and explanation in the same output). No MCP server, no HTTP service, no third verb. Consumers read a regenerated recommendation file; the role runtime makes no network or subprocess call on the critical path.
5. **Contract compatibility.** JSON Schema with semver in this repository; consumers ignore unknown fields; missing data is an explicit `unknown`, never a silent default; a producer/consumer compatibility test ships in the repository.
6. **Harness scope.** Pi with its extension profiles is the only executable harness. Other harnesses stay external benchmark evidence, not candidates.

## Consequences

- Quota and routing questions stay in map #19, review policy in #20, cross-stack ownership and evidence in #40; this ADR does not reopen them.
- The next tickets can audit concrete surfaces (CLIProxyAPI, Pi Ext Roles, Pi Extensible Workflows) without renegotiating ownership.
- Any runtime contract with another extension is a proposal until upstream accepts it; nothing here authorizes an external write.
