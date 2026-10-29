# GGA bridge and routing ownership

Read when the work touches GGA commit/PR review, or a request that spans several routing layers.

## Effective GGA route

For GGA commit/PR review, inspect `.gga`, any `GGA_PROVIDER` override, and the repository hook/bridge named by that configuration. Record bridge, provider, model and effort separately; do not infer the effective model from an alias or inspect credentials. For a Pi-backed bridge, verify the model with `pi --list-models <provider>`; otherwise use the provider's documented read-only model listing. If no such check exists, mark availability UNVERIFIED. Compare official model documentation with independent code-review/bug-detection evaluations, matching task and harness where possible; general coding scores are not code-review scores. Treat Reddit/Hacker News reports as anecdotal and harness-specific. Weigh review quality and false-positive risk against cost, latency and documented quota weighting; mark quota UNKNOWN when no source establishes it. Do not silently replace a rate-limited model or change persistent GGA configuration. A one-run override requires the user's explicit authorization for that specific substitution; otherwise retain the configured model.

## Responsibility matrix

When the request involves `pi-extensible-workflows`/P-workflow, include a responsibility matrix:

- P-workflow owns durable orchestration, sequencing, budgets, checkpoints, worktrees, retries, and model-alias resolution.
- `pi-ext-roles` owns role prompts and role model assignments.
- Gentle AI/gentle-pi owns ODD clarification, task tracking, delegation discipline, memory, and native review.
- GGA owns its provider bridge and staged Git pre-commit/CI gate.

Mark shared concerns (model selection, approvals, retries, review) as coordination points, not duplicated ownership. Do not let model-fit silently mutate any of those systems.
