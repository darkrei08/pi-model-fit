# Workflow scheduler precedence

`pi-extensible-workflows` is the only workflow scheduler. It stays enabled in `/root/.pi/agent/settings.json`, including the below-editor workflow widget and the `pi-ext-roles` alias store.

The runtime policy is:

1. `pi-extensible-workflows` registers workflow commands and owns delegation to managed agents.
2. `@piewf/pi-ext-roles` supplies role aliases and `agentPreparationHooks.roles`; it does not start workflows.
3. No other package may replace `systemPrompt` or append a competing orchestrator contract on `before_agent_start`.

## De-overlap applied

- `gentle-pi` is filtered with `-extensions/gentle-ai.ts`. This removes the second `before_agent_start` appender, the competing `subagent_run` delegation policy and the `gentle_review` tool from the shared session. Other gentle-pi extensions remain loaded.
- The local `pi-herdr-orchestration` package is filtered with `-extensions/workflow-autostart.mjs`. This removes the `systemPrompt` replacement at `workflow-autostart.mjs:25`. Herdr itself remains loaded for terminal/pane coordination.
- Handler order follows extension load order: workflows, then roles. Since the competing handlers are filtered out, no two active handlers claim the same hook without an explicit order.

## Fallback

Do not re-enable the hybrid form in the primary session. If `gentle-ai` is needed, run it in a separate Pi process with its own settings profile, no herdr autostart and no `pi-extensible-workflows` scheduler. That process is a reporting/review tool only; its result must be passed back as evidence, not used as the execution scheduler.

If a future integration needs both, first introduce an explicit ordered hook registration mechanism and a single routing store. Until then, the filtered configuration is the supported state.

## Model store boundary

`pi-ext-roles` reads aliases and `agentPreparationHooks.roles`. gentle-pi reads `models.json`, `subagents.json` and agent frontmatter. They are not merged automatically. The `agent-routing.mjs --table` report is advisory; `--apply` is required to write any projection.
