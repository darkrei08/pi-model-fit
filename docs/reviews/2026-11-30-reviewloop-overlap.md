# Review evidence: role routing and workflow overlap

Date: 2026-11-30

## Verdicts

- Run `6433ae3b-123b-476f-afd8-27650c6143a8`: `pass=true`, `iterations=2`, reviewer `pass=true`.
- Historical run `bdba7e30-5187-4109-b625-557c23a51c2a`: `pass=true`, `iterations=3`, reviewer `pass=true`.
- Four prior HIGH/MEDIUM findings were closed. Three INFO findings remain.

## Sanitized findings

1. The right-side pi-atelier `workflows` panel is already wired in the `unified-ui-port` worktree: built-in panel ID and default visibility in `src/sidebar-panels.ts:42-58`; panel rows in `src/sidebar.ts:404-416` and `:779-785`; session event subscription, snapshot data and registry lifecycle in `extensions/index.ts:236`, `:718-725`, `:753-758`. The below-editor `piewf-widget` from `pi-extensible-workflows` remains the live status surface and is not replaced.
2. Pi TUI widget placement defaults to `aboveEditor`; explicit `belowEditor` is required. The verified expression `options?.placement ?? "aboveEditor"` is at `interactive-mode.js:1854` in the pi-atelier bundled release and at `:2015` in the active Pi 1.6.0 release.
3. `workflow-autostart.mjs:25` returns a replacement `systemPrompt` on `before_agent_start`; `gentle-ai.ts:13151` appends the gentle orchestrator and review contract through `appendSystemPromptOnce` on the same event. The runtime order was not observed; the conflict is established from code.
4. gentle-ai delegation guidance prefers `subagent_run`; herdr guidance says PiWorkflow is the only execution scheduler. These policies conflict when both prompts are present.
5. Live settings exclude PiWorkflow's subagents runtime and `gentle-agents.ts`, but do not exclude the gentle-ai orchestrator prompt, review tools or review roles.
6. `lib/child-context-files.ts:29,170` removes managed blocks from disk context files only. It does not remove the runtime-injected herdr directive from `systemPrompt` or `systemPromptOptions`.
7. `pi-ext-roles` consumes aliases and `agentPreparationHooks.roles`; gentle-pi consumes `models.json`, `subagents.json` and agent frontmatter. The local `agent-routing.mjs` bridge is gated behind `--apply`; the live gentle-pi store was left unchanged during review.
8. The reviewer environment declared no shell/exec tool. Commands reported in the developer summary were not executed by the reviewer and were re-run separately by the parent agent.

## Precision notes

- `listTrackedFiles` spans `scripts/skill-parity.mjs:17-27`.
- `collectAgentRoutes` spans `scripts/agent-routing.mjs:197-207`.
- `gentle-pi/lib/agent-profiles.ts:161` and `agent-profile-pin.ts:134` contain the observed normalizers, not the previously cited `:159` and `:127`.

## Scope

This file records sanitized review evidence only. It contains no session dumps, raw logs, credentials or local workflow artifacts.
