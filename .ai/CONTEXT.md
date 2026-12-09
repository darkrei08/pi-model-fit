# Project context

> Source of truth for what this project is. An agent reads this first.

## Purpose

`pi-model-fit` is a Pi agent skill for evaluating AI models, routes, context budgets and workflow-role fit. It inventories providers, researches official sources, checks budgets and recommends `provider/model:effort` per alias, role and GGA reviewer slot. A catalog listing is never treated as entitlement, inference or quota proof.

## Architecture & structure

A skill, not an application: Pi advertises `SKILL.md` and the agent runs the bundled scripts.

- `SKILL.md` — activation contract, gates, steps, hard rules.
- `scripts/` — one deterministic script per question, each with a sibling `*.test.mjs`.
- `references/` — registries, the comparison canon, research toolchain, dated evidence.
- `prompts/` — `/model-fit-*` entry points.
- `directives/` — durable per-domain task directives.
- `reports/` — dated local outputs; evidence, not source of truth.
- `odd/` — task specs and wayfinder maps for multi-step work. One layout only: `odd/tasks/<slug>.md`. The retired `odd/<slug>/tasks` mirror duplicated 20 specs, 11 of them divergent, and was deleted on 2026-12-07; `scripts/skill-contract.test.mjs` fails if it comes back.
- `.ai/` — repository memory (this file and its siblings).

## Tech stack

Node.js ESM (`.mjs`), `node:test` and `node:assert/strict`, no runtime dependencies, no bundler. Inputs are CLI JSON (`pi --list-models`), public catalogs, the local CLIProxyAPI gateway and the local data-research stack.

## Boundaries & non-goals

- Never mutates aliases, role `model:` values, credentials, `auth.json`, `ha.json` or provider configuration without explicit per-change authorization.
- Never invents a token quota a vendor does not publish.
- Not a scraper runtime, not a live-inference benchmark harness, not a publisher.
- SkillOpt proposals stay staged; adoption is separate and explicit.

## Domain ownership

Ownership is by domain; a change outside your domain needs the owner's decision.

| Domain | Owner | Holds |
| --- | --- | --- |
| Runtime | gateway stack | services, containers, probes, timers |
| Config and auth secrets | store | `settings`, `auth.json`, `ha.json`, credentials |
| Usage data | keeper | quota and usage records, queues |
| Evidence and decisions | this repository | reports, registries, `.ai/` memory, ADRs |

This repository owns evidence and decisions. It reads runtime, secret and usage state through the owning domain and records the result; it never writes another domain's state.

## External dependencies & services

- CLIProxyAPI gateway and its catalog (authenticated; URLs and tokens from the environment).
- Pi harness, Pi roles, P-workflow, Gentle AI / Engram.
- Data-research stack on the operator workstation (Firecrawl, Crawl4AI, Playwright, Scrape01, Lightpanda, BrowserOS neo).
- GitHub via `gh`.

## Where memory lives

- `.ai/CONTEXT.md` — this file (architecture, ownership)
- `.ai/conventions.md` — conventions adopted
- `.ai/decisions/` — ADRs (decisions and rationale)
- `.ai/changelog.md` — notable changes and refactors
- `.ai/problems.md` — problems encountered and solutions
- `.ai/todo.md` — TODO, tech debt, open work
- `.ai/directives.md` — repo-specific operator directives
- `.ai/manifest.yml` — declarative `ai-memory-kit` contract
- `.engram/chunks/` — Engram cache derived from `.ai/`; regenerated with `aimem sync`

`.ai/` is authoritative. Engram is a cache: it may be stale, incomplete or absent, and it never overrides what these files say.
