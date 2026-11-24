# Problems & solutions

> Non-obvious problems and how they were solved. Search here before re-debugging.

## Engram resolved a different project inside a worktree

- **Symptom:** recall started empty in an isolated worktree even though the repository had memory.
- **Cause:** Engram derives the project name from the working-directory basename, lowercased. An isolated worktree is named `worktree-<slug>`, so the derived name never matched `pi-model-fit`.
- **Fix:** `engram_name: pi-model-fit` is pinned in `.ai/manifest.yml`; agents read the manifest instead of trusting the derived name.
- **Learned:** any checkout whose directory name is not the repository name needs the manifest. Pinning the name is cheaper than debugging an empty recall.

## Repository memory lived in sessions, not in the repository

- **Symptom:** ownership boundaries, the backup contract and the route authorization were re-derived every session, and two workflows could act on different versions of the same rule.
- **Cause:** the rules were in operator messages, wayfinder maps and Engram, none of which a fresh clone carries.
- **Fix:** `.ai/` holds the contract and is authoritative; Engram is a cache; arbitration order is written in `.ai/conventions.md`.
- **Learned:** a memory file that names its owner and its arbitration rule stops the same argument from being replayed.
