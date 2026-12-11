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

## Gateway rows carry default limits and no price

- **Symptom:** every `cliproxyapi/go/*` route reports 272K context and 16.4K output in `pi --list-models`, and a cost comparison between Go routes is impossible.
- **Cause:** the gateway's `opencode-go` block is an `openai-compatibility` entry with an explicit allowlist. Models without a declared `max-context-length` inherit the block default, and `/v1/models` has no price field at all: it returns `id`, `object`, `created`, `owned_by`.
- **Fix:** read limits and prices from `GET https://opencode.ai/console/api/v1/models` and derive the Pi overlay with `node scripts/opencode-overlay.mjs`. The gateway fix is `odd/tasks/cliproxyapi-opencode-price-overlay-20261207.md`, owned by the stack.
- **Learned:** a catalog response is not a limit source unless it carries the limit. A route row that looks uniform across 37 models is a default, not data.

## The OpenCode 5-hour allowance has no API

- **Symptom:** a Go role assignment cannot be justified by remaining headroom, and any number quoted for it would be invented.
- **Cause:** `range=5h` and `range=1d` both return 400 on the usage export, `/console/api/v1/budgets` and `/console/api/v1/usage` return 404, and budgets are monthly and UI-only. The documented per-model `go.monthly_usage` block is absent from every measured Go row.
- **Fix:** record the headroom as `UNKNOWN` and use per-UTC-day spend from `range=7d` as the only observed evidence. Probes are in `references/opencode-api/2026-12-07-probes.md`.
- **Learned:** absence of an endpoint is a finding, not a gap to fill with arithmetic. A dollar ceiling is not a token quota.

## The OpenCode catalog is unstable within a day

- **Symptom:** the Go catalog held 37 models on 2026-12-06 and 36 on 2026-12-07, and one call returned `{"providers": {...}}` while a later call returned the provider map at the top level.
- **Cause:** upstream catalog churn and an inconsistent response envelope.
- **Fix:** the overlay reads the dated snapshot, never the live response, and every consumer accepts both shapes.
- **Learned:** never report a live catalog count as stable across dates, and never key a parser to one wrapper shape.

## Gateway routing failures: protocol mismatch, decision models, Go quota (CMIAR-02)

- **Symptom:** Command Code Claude models fail on chat routes (403/503), decision models fail on chat, and correct Go routes fail with 429 monthly `GoUsageLimitError`.
- **Cause:** Three distinct classes, verified live 2026-12-11 (source evidence: Engram #3676, `cliproxyapi-corrections-2026-12-11`; this `.ai/` entry is the authoritative repo record): (1) the 12 `claude-*` Command Code models answer Anthropic Messages only (`supported_endpoints` census: 115 rows, 12 messages-only) and are exposed through a chat-only block; a `POST /v1/messages` probe returned 503 `auth_unavailable` (providers=openai-compatible), which proves only that no Messages-capable auth was selected for that path — translation capability itself is unverified until executor URL joining and auth are checked (Track E canary plan). (2) Decision models (`jev-1.14`, `*-decision`) live on `systemone`, never chat completions. (3) `go/*` routes hit the OpenCode Go monthly quota (429), independent of protocol correctness.
- **Fix:** Gateway-stack domain, operator-authorized only: add an `api-keys.claude` block (base `https://api.commandcode.ai/provider/v1`) for the 12 Claude models and remove them from the goat chat block; keep decision models off chat catalogs; set distinct prefixes (`go/`, `goat/`) with `force-model-prefix` or alias pools only for economically equivalent routes. Never merge different-protocol models into one alias.
- **Learned:** Do not infer missing translation capability from `auth_unavailable` alone — that error means no Messages-capable auth was selected for the path. Quota exhaustion (429) makes even correct routes fail until reset; do not conflate it with protocol mismatch.
