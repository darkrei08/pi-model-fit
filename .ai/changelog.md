# Change & refactor log

> Notable changes and refactors, newest first. Memory, not a release changelog:
> capture why and what to know next time.

## 2026-11-24 — Repository memory contract

Added `.ai/` under the `ai-memory-kit` contract: `CONTEXT.md`, `conventions.md`, `directives.md`, `todo.md`, `problems.md`, `changelog.md`, `decisions/0001-wayfinder-implementation.md`, `manifest.yml` with `engram_name: pi-model-fit`. Reason: the evidence rules, domain ownership, backup contract, route authorization and memory arbitration existed only in sessions and wayfinder maps.

The contract states that `.ai/` is authoritative and Engram is a cache, that evidence and decisions belong to this repository while runtime, secrets, and usage belong to the gateway stack, the store and the keeper, that backup is local restic plus a verified restore drill, and that the Gemini control-route substitution is the only route change currently authorized. `.engram/chunks/` is not populated yet; `aimem sync` is tracked in `.ai/todo.md`.

- 2026-11-24: applied the authorized control-route substitution to `cliproxyapi/gemini-4-hydrogen-xhigh`, merged report/memory/research work units, and recorded Wayfinder implementation evidence.

- 2026-11-24: merged the Wayfinder release branch into local `main` and added `RELEASE_NOTES.md` for an untagged `v0.4.1` draft with the Non verificato state.

- 2026-11-25: confirmed the release note Non verificato state and residual risk; no push, tag, release, live probe, backup write or OAuth login was performed.

- 2026-11-25: published the v0.4.1 release cycle with verified gateway/price refresh, real restic backup plus restore drill, clean-session 132/132 suite, today report, and explicit non-verified OAuth/Gemini probe state. npm publish failed because this repository has no package.json; v0.4.0 was not rewritten.

- 2026-11-25: cleared the draft-era memory debt. The v0.4.1 note is cited as published (tag on `origin`), the restore drill is cited with its date, command, dump and restic snapshot, the stale `.ai/` draft worktree is recorded as superseded by merge `7be1cfc`, and runtime compaction is declared out of scope here: `AGENTS.md` now requires reading `.ai/manifest.yml` before an Engram write.
