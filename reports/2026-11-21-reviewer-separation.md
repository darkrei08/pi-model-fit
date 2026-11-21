# Reviewer Provider Separation and Default Token Ceiling (2026-11-21)

Supersedes the role matrix in [`2026-11-21-final.md`](2026-11-21-final.md) for the four control roles listed below. Evidence date: 2026-11-21. No credential, `auth.json`, live `ha.json`, provider configuration, or workflow ownership was changed.

## 1. Diagnosis: roles that resolved to OpenAI

Every active route is `cliproxyapi/...`, and `cliproxyapi/gpt-*` is OpenAI-backed through the Codex account. Fifteen of twenty-one roles were OpenAI-backed before this change, ten of them on the review/verification path.

| Role | Route before | Backing | Billing domain |
|---|---|---|---|
| `reviewer` | `cliproxyapi/gpt-6.2-sol:high` | OpenAI | `openai-codex` (5-hour + weekly window) |
| `oracle` | `cliproxyapi/gpt-6.2-sol:high` | OpenAI | `openai-codex` |
| `security` | `cliproxyapi/gpt-6.2-sol:high` | OpenAI | `openai-codex` |
| `verifier` | `cliproxyapi/gpt-6.2-sol:high` | OpenAI | `openai-codex` |
| `release`, `sre` | `cliproxyapi/gpt-6.2-sol:high` | OpenAI | `openai-codex` |
| `architect`, `developer`, `data-engineer`, `debugger`, `qa`, `tests-expert`, `researcher`, `market-researcher`, `marketing-strategist` | `cliproxyapi/gpt-6.1-sol:high` | OpenAI | `openai-codex` |
| `scout` | `cliproxyapi/deepseek-v4.1-flash:high` | DeepSeek | `opencode-go` |
| `companion`, `summarizer`, `technical-writer` | `cliproxyapi/gemini-3.5-flash-lite:low` | Google | `google-antigravity` |
| `product-designer`, `visual-designer` | `cliproxyapi/claude-sonnet-4-6:off` | Anthropic | `anthropic` |

Non-OpenAI catalogue facts that decide eligibility (`pi --list-models`, 2026-11-21):

| Route | Context | Max out | Thinking | Control-role floor |
|---|---:|---:|---|---|
| `cliproxyapi/gemini-3.8-flash-high` | 1.0M | 65.5K | yes (`low`, `medium`, `high`) | passes |
| `cliproxyapi/gemini-3.5-flash-lite` | 1.0M | 65.5K | yes | passes, but lite reasoning |
| `cliproxyapi/deepseek-v4.1-flash` | 1.0M | 16.4K | yes | fails the 32K output floor |
| `cliproxyapi/claude-sonnet-4-6` | 200K | 64K | no | fails the thinking gate; Anthropic login expired |

Only `gemini-3.8-flash-high` clears every control-role gate among non-OpenAI routes.

## 2. Practices found, with sources

1. Separate the approving role from the generating role; NIST SP 800-53 AC-5 requires separation of duties and warns against one actor holding several critical roles. https://csf.tools/reference/nist-sp-800-53/r5/ac/ac-5/
2. Cross-vendor review reduces but does not remove correlated error: across 350+ models, both erred together in about 60% of cases, and larger models stayed correlated across providers (ICML 2025). https://arxiv.org/abs/2506.07962
3. Do not let the author's family judge: LLM judges show self-preference bias toward their own distribution. https://arxiv.org/abs/2410.21819
4. Self-verification is not verification: models struggle to self-correct without external feedback and can degrade after self-correction. https://arxiv.org/abs/2310.01798
5. Blind the review: hide author identity and ordering; judges show position, verbosity and self-enhancement bias. https://arxiv.org/abs/2306.05685
6. Keep reviewer, verifier and oracle as distinct controls so "reviewer found nothing" cannot alone authorize a change; GitHub itself states AI review "is not guaranteed to spot all problems". https://docs.github.com/en/copilot/concepts/agent-capabilities/agent-powered-workflows-and-operations/code-review
7. Vendor guidance stops short of mandating cross-family review: Anthropic only asks that two domain experts would independently reach the same pass/fail verdict. https://www.anthropic.com/research/demystifying-evals-for-ai-agents

Vendor claims, independent evidence and anecdote were kept separate: items 1-7 are external/peer-reviewed or vendor policy statements, while the local Antigravity `429 RESOURCE_EXHAUSTED` observations are anecdotal and are not treated as a reliability measurement.

## 3. Changes

| Role | Before | After | Why |
|---|---|---|---|
| `reviewer` | `cliproxyapi/gpt-6.2-sol:high` | `cliproxyapi/gemini-3.8-flash-high:high` | Approval gate must not share the author's family (sources 1-4); Gemini is the only non-OpenAI route clearing the floors |
| `oracle` | `cliproxyapi/gpt-6.2-sol:high` | `cliproxyapi/gemini-3.8-flash-high:high` | Independent architectural challenge is a control duty; same independence requirement |
| `security` | `cliproxyapi/gpt-6.2-sol:high` | `cliproxyapi/gemini-3.8-flash-high:high` | Trust-boundary analysis gates delivery like review |
| `verifier` | `cliproxyapi/gpt-6.2-sol:high` | `cliproxyapi/gemini-3.8-flash-high:medium` | Same independent family; bounded checks need less reasoning, so `medium` spends fewer Antigravity work units |
| `release`, `sre`, `architect`, and the writer roles | unchanged | unchanged | They execute or co-design rather than gate; no documented reason to move them |
| GGA reviewer | `kilo:cliproxyapi/gpt-6.2-sol:high` | `kilo:cliproxyapi/gemini-3.8-flash-high:high` | The commit gate must review on the same independent family |
| reviewer HA group | `gpt-6.2-sol`, `gpt-6.1-sol`, `claude-sonnet-4-6`, `claude-opus-4-6-thinking`, `gpt-6-luna` | `gemini-3.8-flash-high`, `gpt-6.2-sol`, `gpt-6.1-sol`, `claude-sonnet-4-6`, `claude-opus-4-6-thinking`, `gpt-6-luna` | Failover stays ordered; crossing back to Codex is explicit, not silent |
| All 27 enabled models | trigger at `contextWindow - 16384` (up to 983,616 tokens) | trigger at 276,000 tokens on the 14 models whose window exceeds 292,384 | Imposes the requested default ceiling through `compaction.modelOverrides`; smaller windows already trigger below the cap |

## 4. Gates for the new routes

| Gate | Result |
|---|---|
| Exact `provider/model:thinking` | `cliproxyapi/gemini-3.8-flash-high:high` and `:medium` |
| Provider is `cliproxyapi`, never `kilo` | Pass (the `kilo:` prefix stays only in `.gga` as GGA's provider selector) |
| Model ID in Pi catalog and `enabledModels` | Pass: `cliproxyapi/gemini-3.8-flash-high` |
| Thinking level in the catalog map and `modelThinkingLevels` | Pass: catalog exposes `low`, `medium`, `high`; `modelThinkingLevels` now maps the model to `high`, which the checker requires for the GGA route |
| Visible in `pi --list-models` | Pass: `cliproxyapi gemini-3.8-flash-high 1.0M 65.5K yes yes` |
| Control-role context/output floor (≥200K / ≥32K) | Pass: 1.0M / 65.5K |
| Named billing domain and plan | Domain `google-antigravity` (8 local accounts, work-based caps). Plan tier is UNKNOWN; vendor list price is free tier or $0.75-$3.75 per MTok if paid. |

Catalogue visibility proves none of entitlement, inference health, or quota.

## 5. Commands and results

| Command | Result |
|---|---|
| `jq` parse of every edited JSON file | exit 0 |
| `diff <(jq -S .compaction,.modelThinkingLevels local) <(…dotenv)` | identical |
| `diff <(jq -S .modelAliases local) <(…dotenv)` | identical |
| `node scripts/preflight.mjs --json --refresh` | exit 0 |
| `node scripts/inventory.mjs` | exit 0; reviewer/oracle/security → `gemini-3.8-flash-high:high`, verifier → `:medium` |
| `node scripts/matrix.mjs --table --aliases` | exit 0; aliases resolve to the new routes |
| `bash check-config.sh` (dotenv) | exit 0, `config check passed` |
| `node --test agents/*.test.mjs tests/*.test.mjs pi/agent/extensions/*.test.mjs pi/agent/extensions/pi-ha-role-groups/*.test.mjs` | exit 0, 92/92 |
| `bash tests/role-tool-policy.sh` | exit 0 |
| `node --test scripts/*.test.mjs` (pi-model-fit) | exit 0, 81/81 |
| `node scripts/report.mjs --out reports/2026-11-21.md` | exit 0 |

## 6. Files changed, with backups

| File | Backup |
|---|---|
| `/root/.pi/agent/settings.json` | `settings.json.2026-11-21.bak` |
| `/root/.pi/agent/pi-ext-roles/settings.json` | `settings.json.2026-11-21.bak` |
| `/root/git/personale/dotenv/pi/agent/settings.json` | `settings.json.2026-11-21.bak` |
| `/root/git/personale/dotenv/pi/agent/pi-ext-roles/settings.json` | `settings.json.2026-11-21.bak` |
| `/root/git/personale/dotenv/pi/agent/ha-failover.example.json` | `ha-failover.example.json.2026-11-21.bak` |
| `/root/git/personale/dotenv/.gga` | `.gga.2026-11-21.bak` |
| `/root/git/personale/pi.dev/pi-model-fit/references/comparison-canon.md` | `comparison-canon.md.2026-11-21.bak` |
| `/root/git/personale/pi.dev/pi-model-fit/reports/2026-11-21.md` | regenerated artifact |
| `/root/git/personale/pi.dev/pi-model-fit/reports/2026-11-21-reviewer-separation.md` | this file |
| dotenv docs and checker: `README.md`, `REVIEW_RULES.md`, `check-config.sh`, `tests/medium-effort-policy.test.mjs`, `agents/gga-pi/bin/kilo` | no sibling backup; tracked in Git |

Task entry: [`odd/tasks/reviewer-provider-separation-20261121.md`](../odd/tasks/reviewer-provider-separation-20261121.md).

## 7. UNKNOWNs and decisions awaiting approval

- **Plan tier of `google-antigravity`**: the eight local accounts use work-based caps with no published number; the effective plan is UNKNOWN.
- **Gemini reliability**: local 429 `RESOURCE_EXHAUSTED` events were observed before this change, and the exhausted dimension was never identified. A review gate on this route can therefore fail and fall back to Codex.
- **Entitlement, inference and quota** for every changed route remain UNVERIFIED; no smoke call was authorized, and none was run.
- **GGA commit gate**: the pre-commit reviewer now points at Gemini, but no commit has exercised it, because running it is an inference call that needs explicit approval.
- **Approval needed**: (a) run one GGA review on a staged diff to prove the gate works; (b) decide whether `architect` and `sre` should also leave the writer family; (c) decide whether the 276,000-token cap should be 276,000 (current) or 300,000; (d) decide whether live `ha.json` should adopt the new reviewer group, which this change deliberately did not touch.
