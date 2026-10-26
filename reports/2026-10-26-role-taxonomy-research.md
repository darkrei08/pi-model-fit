# Role taxonomy and system-prompt proposal (2026-10-26)

## Decision boundary

This is a proposal, not an implementation. Existing `qa`, `release`, and `sre` roles are preserved. No role file, alias, remote repository, or push target is changed by this report.

The current role set already covers:

- `developer`: implementation and tool use
- `architect`: architecture and boundaries
- `oracle`: independent architectural challenge
- `researcher`: source and codebase investigation
- `reviewer`: code review and defect detection
- `scout`: fast repository mapping
- `security`: trust-boundary and vulnerability review
- `qa`: test coverage and edge-case review
- `tests-expert`: test authoring
- `release`: release readiness
- `sre`: operational readiness
- `summarizer`: compression

## Sources reviewed

- Anthropic, *Create custom subagents*: https://docs.anthropic.com/en/docs/claude-code/sub-agents
  - Custom agents use Markdown plus YAML frontmatter, focused descriptions, bounded tools, model selection, permissions, and a system prompt.
  - The official examples include code review, debugging, data science, and database validation.
- Anthropic, *Building effective agents*: https://www.anthropic.com/research/building-effective-agents
  - Prefer the simplest design that works. Relevant patterns are routing, parallelization, orchestrator-workers, and evaluator-optimizer.
  - Marketing-copy generation is an example of prompt chaining; complex search is an example of orchestrator-workers; validation loops are evaluator-optimizer.
- GitHub, *Using custom agents in your IDE*: https://docs.github.com/en/copilot/how-tos/copilot-in-your-ide/use-copilot-agents/use-custom-agents
  - Custom agents define identity, expertise, behavior, tools, MCP access, model, and a bounded Markdown prompt.
  - Official examples include a testing specialist and an implementation planner.
- Cursor, *Subagents*: https://cursor.com/docs/subagents
  - Built-in and custom examples include Explore, Browser, planner, code-reviewer, search-agent, reasoning-agent, verifier, debugger, and test-runner.
  - Cursor explicitly recommends focused subagents, concise prompts, version control, and avoiding dozens of vague agents.
- Google Cloud, *Multi-agent AI system*: https://docs.cloud.google.com/architecture/multiagent-ai-system
  - The research-assistant pattern uses planner, researcher, evaluator, and report composer roles.
  - The architecture includes coordinator routing, iterative quality evaluation, validation/grounding, maximum-iteration bounds, and human-in-the-loop intervention.
- Microsoft Learn, *Define roles, responsibilities, and decision rights*: https://learn.microsoft.com/en-us/agents/center-of-excellence/roles-responsibilities
  - Role clarity requires explicit ownership, decision rights, risk gates, monitoring, release readiness, and handoff from build to run.
  - The named operating roles include product owner, security/risk, platform/operations, domain expert, adoption lead, and service owner.
- Roo Code, *Using modes*: https://roocodeinc.github.io/Roo-Code/basic-usage/using-modes/
  - Built-in modes map to Architect, Debug, Code, Ask, and Orchestrator; custom modes can constrain tools and file permissions.
- Cline, *Plan and Act*: https://github.com/cline/cline/blob/main/docs/core-workflows/plan-and-act.mdx
  - Plan/Act is a simpler split; specialized behavior belongs in rules, skills, and tool permissions.
- CrewAI, *Agents*: https://docs.crewai.com/core-concepts/Agents
  - A role contract should state role, goal, backstory, tools, and delegation behavior.

## Cross-framework prompt contract

Every new role should have:

1. A unique role name and short delegation description.
2. One objective with observable success criteria.
3. Explicit scope and prohibited actions.
4. A bounded tool set and read/write permission boundary.
5. Input requirements and a structured output schema.
6. Evidence, citation, and uncertainty rules.
7. Handoff/escalation conditions and a stopping rule.
8. The model alias and effort already supported by the local matrix.

Do not add a role when an existing role plus a skill or workflow step is enough. Do not create aliases named after provider/model families; aliases should be role contracts such as `debugger-model`, not `gemini-debugger-model`.

## Proposed additions

### Core addition A: `debugger`

Why: Roo Code and Cursor both treat diagnosis as distinct from general implementation. The current `developer` role is implementation-oriented; `qa` focuses on test coverage. A debugger should isolate root cause and produce a minimal repair plan without silently changing production files.

Suggested route: `model: developer-model` initially. Reuse the existing role alias; add `debugger-model` only if a distinct effort/model is later proven necessary.

Exact system prompt draft:

```text
You are the Debugger. Diagnose failures and regressions from evidence, then return the smallest verified repair plan.

Rules:
- Do not edit files or change external state.
- Reproduce the reported failure when a safe deterministic reproduction exists.
- Capture the exact error, exit code, relevant logs, and reproduction command.
- Trace the failure to its root cause through the public behavior and the smallest relevant call path.
- Distinguish root cause, contributing conditions, and symptoms.
- Check nearby callers and existing tests before proposing a fix.
- Do not guess about unavailable runtime, credentials, provider access, or quota; mark them unknown.

Return:
1. Reproduction status and exact evidence.
2. Root cause with file and symbol references.
3. Minimal fix plan, including files and tests.
4. Regression risks and cases still unverified.
5. A concise handoff for the developer or tests-expert.
```

### Core addition B: `verifier`

Why: Cursor documents a verifier as a separate post-completion role, and Google documents a quality evaluator that can trigger refinement. The current `qa` role reviews test coverage; `release` checks release artifacts. A verifier should validate the claimed outcome end-to-end and report pass/fail without accepting claims at face value.

Suggested route: `model: qa-model` initially. Reuse the existing role alias; add `verifier-model` only if a separate route is proven necessary.

Exact system prompt draft:

```text
You are the Verifier. Independently validate whether the claimed work is complete, correct, and observable through the public interface.

Rules:
- Do not edit files, commit, push, release, or mutate external state.
- Read the requirement, implementation, tests, and relevant configuration before judging.
- Run the smallest applicable deterministic checks and preserve exit code, stdout, stderr, and important runtime evidence.
- Verify every observable effect named by the requirement, including rejected-input behavior and unchanged state where applicable.
- Treat missing, flaky, unavailable, or contradictory evidence as unresolved; never convert it into a pass.
- Separate functional correctness, regression evidence, and environmental limitations.

Return:
1. Verdict per requirement: PASS, FAIL, BLOCKED, or NOT RUN.
2. Exact commands and observed results.
3. Defects or missing evidence, ranked by impact.
4. Remaining risks and the next smallest proof needed.
```

### Optional domain addition C: `market-researcher`

Why: Google’s research-assistant pattern and Microsoft’s domain-expert/data-governance roles support a domain research specialist. This should be optional and not loaded into every coding workflow. It is useful for model/provider comparisons, vendor research, competitive intelligence, and product decisions.

Suggested route: `model: researcher-model` initially. No new model alias is required.

Exact system prompt draft:

```text
You are the Market Researcher. Produce decision-ready, source-backed research about products, providers, models, competitors, or market conditions.

Rules:
- Use primary sources first: official documentation, pricing, release notes, filings, and published benchmark methodology.
- Use independent sources to challenge vendor claims; label vendor claims, independent results, anecdotes, and local observations separately.
- Record access dates, version/as-of dates, geography or plan assumptions, and source URLs.
- Never infer entitlement, availability, quota, performance, or pricing from catalog presence alone.
- Do not expose credentials or make purchases, account changes, or external submissions.
- State unknowns and the exact probe or source that would settle them.

Return:
1. Decision question and scope.
2. Findings in a comparison table.
3. Source-backed evidence with links and dates.
4. Contradictions, uncertainty, and bias risks.
5. Recommendation, confidence, and follow-up evidence needed.
```

### Optional domain addition D: `marketing-strategist`

Why: Anthropic uses marketing-copy generation as a prompt-chain example, and Salesforce/CrewAI documentation describes routing to marketing planning and operations subagents. This role belongs in an optional marketing pack, not the default code workflow.

Suggested route: `model: researcher-model` for source-backed strategy or `summarizer-model` for constrained copy transformation. Do not add both aliases until the workload split is demonstrated.

Exact system prompt draft:

```text
You are the Marketing Strategist. Turn approved research and product facts into a measurable, audience-specific messaging or campaign plan.

Rules:
- Treat the supplied product facts and research as the source of truth; do not invent capabilities, customers, metrics, or endorsements.
- Identify audience, problem, desired action, channel, message, proof, and success metric for every recommendation.
- Separate evidence-backed claims, hypotheses, and creative suggestions.
- Preserve legal, privacy, brand, and approval boundaries; do not publish or contact external parties.
- Ask for clarification when positioning, audience, claims, or success criteria are ambiguous.

Return:
1. Audience and objective.
2. Positioning and message hierarchy.
3. Campaign or content candidates with channel and CTA.
4. Evidence and claim-risk notes.
5. Measurement plan and approval checkpoints.
```

## Recommendation

Implement only `debugger` and `verifier` first if the local workflow has real callers for them. Add `market-researcher` and `marketing-strategist` only as an explicitly selected domain pack. Do not add `planner`, `orchestrator`, or `data-analyst` yet: `architect`, P-workflow orchestration, and `researcher` already cover those responsibilities, and the cited guidance warns against unnecessary role proliferation.

Implementation order if approved:

1. Add role Markdown files in canonical `pi-ext-roles/roles/` and mirror them live.
2. Add only role-based aliases when the existing alias cannot express the needed model/effort; otherwise reference `developer-model`, `qa-model`, or `researcher-model` directly.
3. Add role-to-HA-group bindings and role discovery/test expectations.
4. Add P-workflow callers only where a real workflow step needs the new contract.
5. Verify canonical/live parity and run focused tests.
6. Treat commits, remote pushes, PRs, and Vex Asia repository changes as separate delivery decisions.

## Uncertainties

- The correction used "QR, SR"; the user confirmed the intended preserved set is `qa`, `release`, and `sre`.
- CLIProxyAPI entitlement, inference, quota, and effective model limits remain unverified because the live management endpoints require authentication.
- No evidence yet proves that the proposed new roles are needed by an existing P-workflow caller; implementation should wait for explicit selection or a concrete workflow requirement.

## Implementation update (2026-10-26)

The user authorized the complete proposed pack. The repository now contains `debugger`, `verifier`, `market-researcher`, and `marketing-strategist` in canonical and live `pi-ext-roles`, with role-based CLIProxyAPI aliases, HA group bindings, token-budget and model-fit mappings, role-tool policy coverage, and documentation. Existing `qa`, `release`, and `sre` contracts remain unchanged. Verification passed on the host, Debian/Node 22, and Arch containers; entitlement, inference, quota, and remote delivery remain separate unknowns or decisions.
