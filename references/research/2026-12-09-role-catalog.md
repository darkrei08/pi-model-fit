# Enterprise role catalog and capability profiles

Wayfinder ticket #98 of map #96, `darkrei08/pi-model-fit`.

Question: what is the virtual enterprise role catalog for this effort, and which
capability profile does each role carry? Directive references WF-033 (enterprise role
taxonomy) and WF-034 (role capability profiles). The directive text itself is not in
this checkout, so the taxonomy is taken from the ticket body; only the logical IDs are
kept for traceability.

Inputs read first: `references/research/2026-12-08-role-capability-schema.md` (the
13-field profile, floor vs preference vs informational), `references/threshold-policy.json`
(canonical floors, 15 roles), `references/research/2026-12-08-pi-ext-roles-contract.md`
(role resolution), and the live installed definitions
`/root/.pi/agent/pi-ext-roles/roles/*.md` (21 files) with
`/root/.pi/agent/pi-ext-roles/settings.json`.

## Decision 1: which roles exist

All 21 installed `pi-ext-roles` definitions survive, and no new role is created.
Instantiating every role of the directive's 12-category taxonomy is explicitly not the
goal, so the catalog is the installed set plus a stated reason for every category that
has no role.

| Directive category | Installed role(s) | Disposition |
| --- | --- | --- |
| executive | `oracle` | kept: second opinion on a plan or decision; the master session itself is not a role |
| engineering | `developer`, `debugger`, `architect`, `data-engineer` | kept |
| QA | `qa`, `tests-expert`, `verifier`, `reviewer` | kept |
| operations | `sre`, `release` | kept |
| security | `security` | kept |
| product | `product-designer` | kept |
| data/AI | `data-engineer` | kept (same role as engineering; no duplicate role) |
| research | `researcher`, `market-researcher`, `scout` | kept |
| marketing | `marketing-strategist` | kept |
| documentation | `technical-writer`, `visual-designer` | kept |
| finance | none | **dropped**: no task in this operator's work needs a routed finance agent; a finance question is a research task on `researcher` |
| open source | none | **dropped**: issue and PR work is the `issue-ops` skill carried by `developer`, not a separate agent |
| (utility, not in the taxonomy) | `companion`, `summarizer` | kept: read-only tutor and bulk summarizer are already in use |

A dropped category is a routing decision, not a deletion: nothing is removed from
`pi-ext-roles`, and a future task may re-open the category by adding a role.

## Decision 2: one capability profile per surviving role

Floors are the schema-note fields that filter. Preferences only order eligible routes.
`min_context` / `min_output` / `min_effort` / `needs_reasoning` are shown; every role
also carries `preferred_output: 64000` (from `threshold-policy.json` defaults) except
the two light roles, whose preferred output equals their floor.

| Role | Purpose | Floors (context / output / effort / reasoning) | Profile | Source |
| --- | --- | --- | --- | --- |
| `oracle` | second opinion on a plan or decision | 200K / 32768 / high / yes | `advisory-high` | shipped |
| `architect` | system design, boundaries, integration | 200K / 32768 / high / yes | `advisory-high` | shipped |
| `reviewer` | review decisions and diffs | 200K / 32768 / high / yes | `advisory-high` | shipped |
| `qa` | test coverage, edge cases, test correctness | 200K / 32768 / high / yes | `advisory-high` | **proposed** |
| `verifier` | independent acceptance verification | 200K / 32768 / high / yes | `advisory-high` | shipped |
| `security` | vulnerabilities, auth, data exposure | 200K / 32768 / high / yes | `advisory-high` | shipped |
| `developer` | implementation | 200K / 32768 / medium / no | `production-medium` | shipped |
| `debugger` | reproducible failure, root cause | 200K / 32768 / high / yes | `production-high` | shipped |
| `data-engineer` | schemas, provenance, migrations | 200K / 32768 / medium / no | `production-medium` | **proposed** |
| `tests-expert` | write and read tests | 200K / 32768 / high / yes | `production-high` | shipped |
| `researcher` | deep research, codebase and web | 272K / 32768 / high / yes | `research-long` | shipped |
| `market-researcher` | market, provider, competitor research | 272K / 32768 / high / yes | `research-long` | shipped |
| `marketing-strategist` | marketing strategy and content planning | 272K / 32768 / high / yes | `research-long` | shipped |
| `scout` | gather information for a task | 200K / 16384 / low / no | `scout-fast` | shipped |
| `sre` | operational readiness, observability | 200K / 32768 / high / yes | `advisory-high` | shipped |
| `release` | release readiness, migrations, changelog | 200K / 32768 / high / yes | `advisory-high` | shipped |
| `product-designer` | user flows, specifications, UI behavior | 200K / 32768 / medium / no | `production-medium` | **proposed** |
| `technical-writer` | source-faithful documentation | 200K / 32768 / low / no | `writing` | **proposed** |
| `visual-designer` | illustration, visual systems, critique | 128K / 16384 / medium / no, image input yes | `visual` | **proposed** |
| `companion` | read-only tutor | 128K / 16384 / low / no | `light` | **proposed** |
| `summarizer` | bulk summarization | 128K / 8000 / low / no | `summary` | shipped |

Named profiles (the 13-field object, abbreviated to the differentiating fields):

```json
{
  "advisory-high":    { "min_context": 200000, "min_output": 32768, "preferred_output": 64000, "min_effort": "high",   "needs_reasoning": true,  "needs_tools": ["read"],  "write_scope": "none" },
  "production-medium":{ "min_context": 200000, "min_output": 32768, "preferred_output": 64000, "min_effort": "medium", "needs_reasoning": false, "needs_tools": ["read","edit"], "write_scope": "worktree" },
  "production-high":  { "min_context": 200000, "min_output": 32768, "preferred_output": 64000, "min_effort": "high",   "needs_reasoning": true,  "needs_tools": ["read","bash"], "write_scope": "worktree" },
  "research-long":    { "min_context": 272000, "min_output": 32768, "preferred_output": 64000, "min_effort": "high",   "needs_reasoning": true,  "needs_tools": ["read","web_search"], "write_scope": "none" },
  "scout-fast":       { "min_context": 200000, "min_output": 16384, "preferred_output": 16384, "min_effort": "low",    "needs_reasoning": false, "needs_tools": ["read"], "write_scope": "none" },
  "writing":          { "min_context": 200000, "min_output": 32768, "preferred_output": 64000, "min_effort": "low",    "needs_reasoning": false, "needs_tools": ["read","edit"], "write_scope": "worktree" },
  "visual":           { "min_context": 128000, "min_output": 16384, "preferred_output": 16384, "min_effort": "medium", "needs_reasoning": false, "needs_tools": ["read"], "needs_image_input": true, "write_scope": "none" },
  "light":            { "min_context": 128000, "min_output": 16384, "preferred_output": 16384, "min_effort": "low",    "needs_reasoning": false, "needs_tools": ["read"], "write_scope": "none" },
  "summary":          { "min_context": 128000, "min_output": 8000,  "preferred_output": 8000,  "min_effort": "low",    "needs_reasoning": false, "needs_tools": [],       "write_scope": "none" }
}
```

Why these floors, briefly:

- The review and advisory class shares one profile because they do the same kind of
  work on the same input: a long artifact, a judgment, no writes. Splitting it into six
  near-identical profiles would be six names for one requirement.
- `min_effort: high` plus `needs_reasoning: true` on that class is the shipped policy,
  not a measurement. The schema note already records that the values are policy-level.
- `scout` is the only role whose job is retrieval rather than judgment, so it keeps the
  light output floor and low effort.
- `visual-designer` is the only role declaring `needs_image_input`, so it is the only
  one whose eligibility depends on a multimodal route.
- The six **proposed** rows follow the schema note's rule: a role without a
  `threshold-policy.json` entry is `unroutable by policy`. The proposal makes them
  routable; it is not adopted until the operator puts the values into that file
  (canonical floors live in one file, and this note is not a second authority).

## Decision 3: mapping to installed definitions without duplication

The catalog key is the installed role name and the catalog stores **only** what a role
file cannot express: the model requirement. Everything else is read from the
definition at use time, never copied:

| Fact | Owner | Catalog behavior |
| --- | --- | --- |
| role name, description, tools, skills, extensions, mcp, context files | `pi-ext-roles/roles/<role>.md` | referenced by name only |
| model alias (`<role>-model`) and its effort suffix | `pi-ext-roles/settings.json` | referenced; never restated |
| context / output / effort / reasoning floors | `threshold-policy.json` | the profile table above mirrors it; a disagreement is a defect in the role definition, not a second opinion |
| task class, risk level, review requirement | this catalog | the only fields the catalog adds |

Consequence: adding a role means adding a `pi-ext-roles` definition plus one catalog
row; it never means editing another role's row. A shared profile is reused by name
(nine profiles for 21 roles) instead of writing 21 full objects.

## Decision 4: independence constraints

Independence is a property of a **pair** of agents, not of one model, so it can never be
a route floor: a route is not "independent" on its own. It is expressed as a workflow
constraint on the catalog entry, checked when a workflow prepares its agents:

| Role | Independent from | On | Strength |
| --- | --- | --- | --- |
| `reviewer` | the producing role (`developer`, `debugger`, `data-engineer`, `tests-expert`) | provider route, account | required |
| `verifier` | the producer **and** the reviewer | provider route, account | required |
| `qa` | `reviewer` when both review the same change | provider route | required |
| `security` | the producer, for a high-risk change | provider route | required; advisory otherwise |

Expression in the catalog:

```json
{ "role": "verifier", "independence": { "from": ["producer", "reviewer"], "on": ["route", "account"], "strength": "required" } }
```

`strength: advisory` means the workflow may proceed with a recorded warning;
`required` means the workflow refuses to start the role. The check belongs to the
workflow preparation (the same hook that resolves the role), because only it knows the
whole set of agents in one run.

## Uncertainties

- The directive text for WF-033/WF-034 is not in this checkout, so the category list
  is the ticket's, and a category the directive names differently may be missing.
- The six proposed floor sets are derived from each role's declared tools and duty, not
  from measured outcomes; they are policy, like the shipped ones.
- `needs_tools` is read from the role definitions, but a route's actual tool support is
  not verified per route.
- `write_scope` for `debugger`, `sre` and `release` is `worktree` in practice because
  they carry `bash`, although they declare no `edit`/`write` tool; the catalog records
  the declared tools and notes the gap.

## Downstream

- `references/threshold-policy.json` adoption of the six proposed rows is the next
  implementation step, by the operator's authorization.
- #90 ranking consumes the profile name, never the prose.
- #97 (role to alias to execution contract) already decided that a missing catalog row
  is a hard failure for every role, which is exactly why the six uncovered roles need a
  row before they can be routed.
