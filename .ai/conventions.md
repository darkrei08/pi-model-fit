# Conventions

> Rules this project follows. An agent respects these over generic defaults.

## Code style

- ES modules in `.mjs`, double quotes, two-space indent, `node:` prefixed builtins. No runtime dependencies: a skill must run on the host Node alone.
- One script answers one question and is runnable standalone, so an operator can paste a single command.
- Every table goes through `scripts/lib/table.mjs` and honors `--width N`, so a narrow pane stays readable.

## Architecture patterns

- Registries over logic: source, parameter and provider facts live in `references/*.json`; a script reads them instead of hardcoding a list.
- Explicit finite state vocabulary for liveness, capability, entitlement and evidence. Unknown never silently degrades into yes or no.
- Redact at the output boundary, not at the call site.

## Testing

- Test-first: red, green, then trim speculative edits. Tests assert states and evidence strings, not implementation shape.
- Contract tests pin documents other workflows depend on.
- A behavior claim needs a probe or a recorded run; "should work" is not evidence.

## Git & delivery

- Conventional Commits; one commit per reviewable work unit, tests and docs with the code.
- Branch per work unit (`feat/…`, `fix/…`, `docs/…`). Do not push, open a PR, or close an issue unless asked.
- `issue-ops` governs issue and PR shape: declarative symptom-specific titles, one `type:*` label, acceptance criteria with exact commands.
- Never rewrite a dated report or a past gateway snapshot to match a new opinion.

## Memory

- `.ai/` is authoritative. `.engram/` is a cache derived from it, never the reverse.
- Write memory when a decision, problem or convention is made, not retroactively. One fact has one owning file.
- ADR numbering is append-only; an accepted ADR is immutable, a change gets a new ADR that supersedes it.
- Commit the memory with the change it describes. Never store secrets, tokens or credentials in `.ai/`.

## Arbitration

When sources disagree, this order decides:

1. Current Git state and runtime probes.
2. `.ai/` memory, newest ADR first.
3. Engram cache and session recall.
4. The operator's general habits.

A stale `.ai/` file is a memory bug to fix, not permission to follow Engram. When two agents disagree, the owner of the affected domain decides (see `CONTEXT.md`); an explicit operator decision in `.ai/decisions/` outranks both.

## Documentation

- `SKILL.md` carries the operating contract, `references/` the facts, `.ai/` the memory.
- Documentation ships with the code change that invalidates it.
- All artifacts are English; the user-facing reply is Italian.
