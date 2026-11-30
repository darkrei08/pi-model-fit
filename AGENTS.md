# Repository purpose

This repository contains the pi-model-fit agent skill for evaluating AI models, routes, context budgets, and workflow-role fit.

## Agent skills

### Issue tracker

GitHub Issues for `darkrei08/pi-model-fit`, using `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the five canonical triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context domain documentation uses root `GLOSSARY.md` and `docs/adr/`. See `docs/agents/domain.md`.

### Memory

`.ai/` is the authoritative repository memory and `.engram/` is a derived cache. Read `.ai/manifest.yml` before any Engram write or recall: Engram derives the project name from the checkout basename, so an isolated worktree resolves to a different project unless the pinned `engram_name` is used. Facts land in the `.ai/` file that owns them, then reach Engram through `aimem sync`.
