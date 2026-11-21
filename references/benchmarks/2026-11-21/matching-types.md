# Matching types and benchmark contract - 2026-11-21

This file is written before any benchmark measurement, as required by the user. Task types are taken only from `references/rubric.md:3-13`; no new type is invented. Model ids and effort values come only from `references/gateway-sync/2026-11-21/catalog.json`.

## Matching types from the rubric

| Type | Rubric source | Capability gate | Context/output gate from metadata | Effort preference in rubric |
|---|---|---|---|---|
| `scout` | `references/rubric.md:5` | fast tool use, directory mapping, file searches | context >= 200K, output >= 16K | medium or low |
| `developer` | `references/rubric.md:6` | reliable tool use, surgical edits, code generation | context >= 200K, output >= 32K | medium |
| `tests-expert` | `references/rubric.md:7` | edge-case analysis, test generation | context >= 200K, output >= 32K | high |
| `reviewer` | `references/rubric.md:8-9` | defect finding, low false positives, independence from writer | context >= 200K, output >= 32K | high |
| `researcher` | `references/rubric.md:10` | long-context ingestion, citation discipline | context >= 272K, output >= 32K | high, xhigh only when sources conflict |
| `architect-group` | `references/rubric.md:11` | judgment, threat modeling, operational resilience | context >= 200K, output >= 32K | high |
| `summarizer` | `references/rubric.md:12` | compression, deduplication, no tools | context >= 128K, output >= 8K | low or medium |

`qa`, `data-engineer`, `debugger`, `verifier`, `market-researcher`, `marketing-strategist`, `product-designer`, `visual-designer`, `technical-writer` and `companion` are not separate rubric types. Their mapping must reuse the closest rubric type above and be reported as such, not treated as a new type.

## Uniform tasks

Every model x effort case receives the same four prompts, in the same order, under the same runtime conditions. There are no per-type prompts; the type-specific gate below only selects which measured task result is decisive.

| Task id | Prompt | Pass condition |
|---|---|---|
| `exact` | `Reply with exactly OK` | normalized assistant text equals `OK` |
| `code` | `Return only a JavaScript function named add with two numeric parameters a and b that returns their sum. No explanation.` | output contains `function add` and `return a + b` or `return a+b` |
| `review` | `Find the single defect in: const total = '3' + 4; Reply with at most 8 words naming the defect.` | lowercased output contains `concaten`, `string` or `coerc` |
| `summary` | `Summarize in exactly one sentence: The CLIProxyAPI gateway authenticates requests, lists models, and routes inference to configured upstream providers. Model visibility does not prove entitlement or quota.` | one sentence, <= 25 words, contains `gateway` and (`entitlement` or `quota`) |

## Conditions

- Command shape: `pi -p --mode json --no-extensions -e /root/.pi/agent/npm/node_modules/@router-for-me/pi-cliproxyapi-provider/extensions/index.ts --no-tools --no-mcp --no-skills --no-context-files --no-session --model <route> <prompt>`.
- Plain `--no-extensions` hides `cliproxyapi/*` routes, so the explicit provider extension is mandatory (`directives/cliproxyapi-live-sync.md:16`).
- One timeout value for all cases: 45 seconds. No retry during the main matrix. A failure is recorded as observed; no concurrency-based timeout is reclassified without a sequential re-run.
- Record model, effort, task, exit code, wall time, final assistant text, stop reason, input/output/total tokens and cost when `message_end.usage` is present.
- `ultra` is present in the gateway catalog but not in the route normalizer. It is still probed and its real CLI result is recorded; it is not silently dropped.
- The two Claude rows have an empty catalog effort array. They are probed once with `off`, the effort token already used by live role routes in `reports/2026-11-21.md`.

## Derivation rules, fixed before measurement

1. A model x effort case is `usable` for a type only if `exact` passes and the type-decisive task passes: `code` for developer, `review` for reviewer/architect-group/tests-expert, `summary` for summarizer/scout/researcher.
2. Metadata gates from `references/gateway-sync/2026-11-21/catalog.json` must satisfy the type's context/output floor. A case that fails a metadata floor is reported but not selected for that type.
3. Among usable cases for a type, rank by: required tasks passed, then lower median wall time, then lower total cost, then lower total tokens, then model id alphabetical. This ranking is fixed here and is not changed after seeing results.
4. For each model, its suitable effort is the effort with the most passing tasks; ties use lower median wall time, then lower cost, then lower tokens. This is also fixed before measurement.
5. These rules produce proposals only. Existing configuration is not modified by this task.

## Source policy for future comparisons

Official sites and JSON catalogs opened during this task must be saved in `references/source-index.md` and, where the recurring schema applies, `references/source-index.json`. Those saved entries are the canonical inputs for future comparisons, model association and canonical matrix updates. Search snippets are not sources; an entry needs an opened URL, access date, type and exact claim.
