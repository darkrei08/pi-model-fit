# Model-fit evidence directive

- Route: `anthropic/claude-sonnet-5-5:medium`
- Evidence gates: Pi-listed PASS, entitlement UNKNOWN, inference NOT RUN, quota UNKNOWN
- Benchmark dimensions: correctness, efficiency, latency, consumption
- Rule: never infer entitlement, inference success, quota, or cost boundary from catalog visibility.
- Rule: SkillOpt proposals remain staged until explicitly adopted; do not mutate live skills, credentials, aliases, or provider configuration.

- Historical comparison: inspect the current report and two prior dated local reports; duplicate dates are one version.
- Permission boundary: project trust loads resources but does not sandbox tools; use one-process approval or container isolation rather than global trust.
