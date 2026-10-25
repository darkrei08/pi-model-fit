# Model-fit evidence directive

- Route: `anthropic/claude-sonnet-5-5:medium`
- Evidence gates: Pi-listed PASS, entitlement UNKNOWN, inference NOT RUN, quota UNKNOWN
- Benchmark dimensions: correctness, efficiency, latency, consumption
- Rule: never infer entitlement, inference success, quota, or cost boundary from catalog visibility.
- Rule: SkillOpt proposals remain staged until explicitly adopted; do not mutate live skills, credentials, aliases, or provider configuration.

- Historical comparison: inspect the current report and two prior dated local reports; duplicate dates are one version.
- Permission boundary: project trust loads resources but does not sandbox tools; use one-process approval or container isolation rather than global trust.

## Reusable efficiency directive

Use this as an optional instruction for catalog/update research and bounded implementation batches:

> I want to minimize token usage without affecting performance or accuracy. Be concise and omit unrelated information. For a batch of changes, test once at the end of the batch rather than after every individual change, unless an intermediate check is required to avoid compounding errors. Use the smallest sufficient model and effort; increase effort only after a concrete failure or unresolved uncertainty.

## Reusable planning prompts

- **Planning**: `Before implementation, produce a concise phased plan, identify assumptions and ask only the questions needed to remove real ambiguity.`
- **Role/effort comparison**: `Compare exact provider/model:effort routes for each role. Separate current configuration, catalog evidence, entitlement, inference, quota, benchmark evidence, and anecdotal claims. Do not change defaults.`
- **Research update**: `Refresh only changed or currently used routes. Use bounded official and independent-source passes, cite access dates, stop at sufficient evidence, and mark unresolved claims UNVERIFIED.`
- **Escalation**: `Use higher effort only for a named high-risk role, a concrete failure, or unresolved evidence; do not infer that extra effort improves quality without task-matched evidence.`
- **UI work**: `If visual fidelity is the question, make one approved mockup/prototype first, then implement it; do not use image generation as a substitute for requirements or runtime verification.`

## Anecdotal claims from community posts

Claims such as “Sol 6.1 and Luna 6.0 cover 95% of prompts,” usage savings from concise directives, speed figures, weekly quota outcomes, or “extra high/max only after two failures” are stored as anecdotal hypotheses. They may guide which routes to compare, but never establish availability, quality, pricing, quota, or a default recommendation. Verify each claim against exact local route metadata and task-matched official/independent evidence.
