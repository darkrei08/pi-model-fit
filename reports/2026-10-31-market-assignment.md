# Market Assignment Matrix & Fleet Routing Architecture (2026-10-31)

## Executive Summary

This report establishes the live role-to-route and tool-to-route assignment matrices for the operator fleet across `pi`, `pi-extensible-workflows`, `pi-ext-roles`, and auxiliary research tooling. 

Crucially, **all Claude models across all 8 Antigravity accounts are in hard cooldown (~98 hours remaining)** and native Anthropic OAuth is expired (`invalid_grant`). Consequently, seven roles previously pointing to Claude (`debugger`, `qa`, `release`, `sre`, `verifier`, `security`, `reviewer`) cannot use Claude as a primary route today without triggering immediate execution failure. 

To maintain operational viability, this assignment maps heavy reasoning to **OpenAI (`gpt-6-luna:high`)** via the single Codex Plus subscription, code diagnostic workloads to **DeepSeek (`deepseek-v4.1-flash:high`)** via OpenCode Go, and high-context research/ops workloads to **Google (`gemini-3.8-flash-high:medium`)** across the 8 healthy Antigravity accounts.

---

## 1. Role-to-Route Assignment Table (16 pi-ext-roles)

Constraints applied:
- Routes in active cooldown (`claude-sonnet-4-6`, `claude-opus-4-6-thinking`) are excluded from primary assignments.
- Catalogue-only routes without entitled credentials are excluded.
- Provider segregation: OpenCode Go carries DeepSeek and free models; CLIProxyAPI carries OpenAI and Antigravity.

| # | Role | Primary Route (`provider/model:effort`) | Evidence State | Justification |
|---|---|---|---|---|
| 1 | **developer** | `cliproxyapi/gpt-6-luna:high` | `inference-verified` | Clears 32k/64k output floor (128k max out), verified active binding on Codex Plus, lower unit cost than 5.6. |
| 2 | **tests-expert** | `cliproxyapi/gpt-6-luna:high` | `inference-verified` | Demands high reasoning and deterministic code generation; avoids exhausted Claude routes. |
| 3 | **debugger** | `opencode-go/deepseek-v4.1-flash:high` | `inference-verified` | Replaces dead Claude Sonnet; 384k max out and reasoning capabilities ideal for syntax and trace analysis. |
| 4 | **architect** | `cliproxyapi/gemini-3.8-flash-high:medium` | `inference-verified` | 1M context across 8 Antigravity accounts provides multi-repository architectural reasoning with $0 gateway cost. |
| 5 | **oracle** | `cliproxyapi/gemini-3.8-flash-high:medium` | `inference-verified` | Large context verification and plan analysis; read-only operations distributed over 8 Google accounts. |
| 6 | **reviewer** | `cliproxyapi/gpt-6-luna:high` | `inference-verified` | Replaces dead Claude Opus; satisfies high-reasoning requirements and strict review standards (e.g. GGA bridge). |
| 7 | **security** | `cliproxyapi/gpt-6-luna:high` | `inference-verified` | Replaces dead Claude Opus; rigorous vulnerability detection with 128k output ceiling. |
| 8 | **qa** | `cliproxyapi/gemini-3.8-flash-high:medium` | `inference-verified` | Replaces dead Claude Sonnet; 1M context absorbs full test suites and logs with dependable tool execution. |
| 9 | **verifier** | `cliproxyapi/gemini-3.8-flash-high:medium` | `inference-verified` | Replaces dead Claude Sonnet; verifies acceptance criteria and multi-file diffs without hitting token limits. |
| 10 | **scout** | `cliproxyapi/gemini-3.8-flash-high:medium` | `inference-verified` | Rapid repository traversal and file indexing leveraging 8 Antigravity rotation accounts. |
| 11 | **release** | `cliproxyapi/gemini-3.8-flash-high:medium` | `inference-verified` | Replaces dead Claude Sonnet; enforces strict format compliance on changelogs and deployment scripts. |
| 12 | **sre** | `cliproxyapi/gemini-3.8-flash-high:medium` | `inference-verified` | Replaces dead Claude Sonnet; absorbs large infrastructure logs and traces in 1M context. |
| 13 | **researcher** | `cliproxyapi/gemini-3.8-flash-high:medium` | `inference-verified` | Primary deep-research workhorse; 1M context window ingests large docs and repositories. |
| 14 | **market-researcher** | `cliproxyapi/gemini-3.8-flash-high:medium` | `inference-verified` | Synthesizes pricing, plan documentation, and API changes with 1M context capacity. |
| 15 | **marketing-strategist**| `cliproxyapi/gemini-3.8-flash-high:medium` | `inference-verified` | Strategic doc synthesis benefiting from high throughput and 1M context headroom. |
| 16 | **summarizer** | `cliproxyapi/gemini-3.5-flash-lite:low` | `entitled` | Extremely economical tier ($0.30/$2.50 per 1M) clearing 8k compression output floor without tool use. |

---

## 2. Tool-to-Route Capability & Cost Assignment Table

Evaluates the operator fleet tooling against context/output floors, latency, and cost sensitivity.

| Tool / Workload | Floor (Ctx / Out) | Needs Tools | Needs Strict Format | Cheapest Route Satisfying Floor | Cost-Insensitive Route | Justification & Latency Profile |
|---|---|---|---|---|---|---|
| **1. Pi Interactive** | 200k / 32k–64k | Yes | Yes | `opencode-go/deepseek-v4.1-flash:high` ($0.15/$0.60) | `cliproxyapi/gpt-6-luna:high` | Needs <5s TTFT to prevent developer blocking; Luna offers top-tier tooling adherence, DeepSeek provides cheapest 1M/384k window. |
| **2. Workflow Children** | 128k–200k / 16k–32k | Yes | Yes | `opencode-go/deepseek-v4.1-flash:high` ($0.15/$0.60) | `cliproxyapi/gemini-3.8-flash-high:medium` | High volume requires minimal per-token expense; DeepSeek carries the volume because the free tier is not assignable (see note below). |
| **3. Code & Test Roles** | 200k / 32k–64k | Yes | Yes | `opencode-go/deepseek-v4.1-flash:high` ($0.15/$0.60) | `cliproxyapi/gpt-6-luna:high` | Code generation requires strict indentation, large diff output (≥32k), and high reasoning. |
| **4. Review & Audit Roles** | 200k / 32k | Yes | Yes | `cliproxyapi/gemini-3.8-flash-high:medium` ($0 gw) | `cliproxyapi/gpt-6-luna:high` | In absence of Claude Opus, GPT-6 Luna is the premier reasoning model; Gemini Flash serves as free baseline. |
| **5. Research & Strategy** | 200k–1M / 16k–32k | Yes | Yes | `cliproxyapi/gemini-3.8-flash-high:medium` ($0 gw) | `cliproxyapi/gemini-3.8-flash-high:high` | Ingests entire repositories/PDFs; 1M context is essential; cost-insensitive uses high reasoning effort. |
| **6. Ops & Mapping** | 128k / 8k–16k | Yes | Yes | `cliproxyapi/gemini-3.8-flash-high:medium` ($0 gw) | `cliproxyapi/gpt-6-luna:high` | Fast tool-calling and low latency map repos quickly without stalling pipelines. |
| **7. Summarizer** | 128k / 8k | No | Yes | `cliproxyapi/gemini-3.5-flash-lite:low` | `cliproxyapi/gemini-3.8-flash-high:medium` | Compression needs zero tool use; Flash-Lite prevents allowance drain on routine logs. |
| **8. GGA Pre-commit Review**| 64k–128k / 4k–8k | No | Yes | `cliproxyapi/gemini-3.8-flash-high:medium` ($0 gw) | `cliproxyapi/gpt-6-luna:high` | Must emit exact `STATUS: PASSED/FAILED` line; latency must be minimal (<5s) to avoid git commit lag. |
| **9. Research Stack** | 32k–64k / 4k–8k | No/Low | Yes | `cliproxyapi/gemini-3.8-flash-high:low` | `cliproxyapi/gemini-3.8-flash-high:medium` | Extreme token volume from scrapers/crawlers (Firecrawl/BrowserOS) spreads over the 8 Antigravity accounts. |
| **10. Wayfinder & Triage** | 128k–200k / 16k | Yes | Yes | `opencode-go/deepseek-v4.1-flash:high` ($0.15/$0.60) | `cliproxyapi/gpt-6-luna:high` | DAG planning and label classification; requires robust reasoning over complex dependency graphs. |
| **11. SkillOpt Runs** | 32k–64k / 4k–8k | No | Yes | `cliproxyapi/gemini-3.5-flash-lite:low` | `cliproxyapi/gemini-3.8-flash-high:medium` | High-volume automated iteration and replay; Flash-Lite prevents accidental budget blowout. |

**`beam-free` is not assignable as a primary route.** The OpenCode Go free tier is time-limited (a promotional window) and region-limited, so a role bound to it fails as soon as the window closes or the request leaves the eligible region. Where it still appears it is a labelled last resort: model identifier `opencode-go/beam-free`, thinking level `off` (1,048,576 context / 131,072 output, verified). Never bind a role, a workflow child or a scheduled job to it; use it interactively when a paid route is exhausted and the work is disposable.

---

## 3. Explicit Gap List & Cooldown Horizons

1. **Total Anthropic Cooldown Across Antigravity Fleet**:
   - `cliproxyapi/claude-sonnet-4-6`: Cooldown remaining ~97h51m (~4 days, expires ~2026-11-04 15:20 UTC). Triggered by `429 QUOTA_EXHAUSTED` across all 8 Antigravity accounts.
   - `cliproxyapi/claude-opus-4-6-thinking`: Cooldown remaining ~97h52m (~4 days, expires ~2026-11-04 15:20 UTC). Triggered by `429 INSUFFICIENT_G1_CREDITS` across all 8 accounts.
   - *Impact*: Zero Claude availability anywhere on the host. Any role configured with Claude as primary fails immediately upon dispatch.

2. **Native Anthropic OAuth Key Failure**:
   - Pi direct native provider for Anthropic is expired (`OAuth refresh failed ... invalid_grant: Refresh token not found or invalid`).
   - *Impact*: Even if Antigravity Claude cooldown expires, native Anthropic failover cannot operate until manual interactive re-login is executed.

3. **OpenAI Single-Account Chokepoint**:
   - Exactly 1 Codex account (`darkrei08`, Plus subscription). Subject to 5-hour rolling caps (350–3,000 msgs) and weekly caps.
   - *Impact*: Concurrent child agents running `developer`, `tests-expert`, and `reviewer` on `gpt-6-luna` or `gpt-5.6-luna` can trigger 429 usage limits simultaneously, killing running pipelines (as documented in Log L8/L13).

4. **CLIProxyAPI GitStore OpenCode Disablement**:
   - The CLIProxyAPI configuration at `/root/git/personale/cliproxy/cliproxy-stack/data/cliproxy/gitstore/config/config.yaml` explicitly sets `disabled: true` for `openai-compatibility` under `prefix: go`.
   - *Impact*: External tools pointing to `http://127.0.0.1:8317/v1/go/...` cannot reach OpenCode Go. Traffic must use Pi native `opencode-go` provider.

5. **Antigravity Upstream Model Rewrite**:
   - Upstream Antigravity silently aliases/rewrites `gemini-3.8-flash-high` to `gemini-3.8-flash-n` at execution time.
   - `gemini-3.5-flash-lite` has 0 requests in the last 24h, remaining runtime status `Unknown` until live-probed.

---

## 4. Decisions Belonging Exclusively to the Operator

### Decision 1: Role Configuration Realignment vs Failover Matrix Latency
- **Option A**: Keep canonical role configuration in `pi-ext-roles/settings.json` pointing to ideal models (Claude Sonnet/Opus) and rely entirely on `ha.json` failover to redirect traffic to Gemini and DeepSeek.
  - *Consequence*: Zero changes to tracked role specifications, but every single agent dispatch incurs initial 429 error latency and log spam before falling back. If a tool doesn't support graceful failover, it terminates.
- **Option B**: Temporarily rewrite the 7 dead Claude roles in `pi-ext-roles/settings.json` to live verified models (`gpt-6-luna`, `gemini-3.8-flash-high`, `deepseek-v4.1-flash`) until cooldown clears (~4 days).
  - *Consequence*: Clean, immediate dispatches with zero failover penalty, but creates configuration drift that must be reverted once Antigravity quotas refresh.

### Decision 2: OpenCode Go Credential Exposure in Private GitStore
- **Option A**: Leave `disabled: true` in CLIProxyAPI GitStore config; keep OpenCode Go credentials strictly inside Pi's local `/root/.pi/agent/auth.json`.
  - *Consequence*: Highest security posture (no API key in Git history, even private), but prevents proxying DeepSeek/OpenCode models to non-Pi tools (e.g. BrowserOS, curl).
- **Option B**: Populate the real API key in `config.yaml` under `api-keys.openai-compatibility`, set `disabled: false`, commit to `darkrei08/cliproxy-store`, and restart container.
  - *Consequence*: Stores API key in private git repo; unlocks OpenCode Go routes via `http://127.0.0.1:8317/v1/go/*` across the entire host.

### Decision 3: Volume Workload Allocation (SkillOpt, Research Stack, Children)
- **Resolved 2026-10-31 — Option B.** High-volume work runs on the Antigravity Flash pool (`gemini-3.8-flash-high`, `gemini-3.5-flash-lite`). Option A was rejected: the OpenCode Go free tier is time- and region-limited, so a workload bound to `beam-free` breaks silently when the window closes. It survives only as the labelled last resort defined in Section 2.
- **Option A** (rejected): Direct all high-volume tasks to OpenCode free models (`beam-free`, `cat-jam-free`).
  - *Consequence*: $0 bill and zero risk to paid allowances, but potential training data sharing on "Contributor" models and unannounced upstream throttling.
- **Option B**: Route high-volume tasks through Antigravity Flash pool (`gemini-3.8-flash-high`, `gemini-3.5-flash-lite`).
  - *Consequence*: Higher reliability and no training data leak, but risks exhausting daily/weekly Google AI plan quotas across the 8 accounts, which would trigger a total account lockdown (`429 RESOURCE_EXHAUSTED`) across all Gemini models.

---

## 5. Second Opinion, Verification & Critical Evaluation (Oracle)

### 5.1 The Strongest Challenge to the Proposal
The underlying operational plan relies heavily on **falling back to Codex Plus (`gpt-6-luna`) for all core engineering roles and Google Antigravity (`gemini-3.8-flash-high`) for everything else**. 
- *Evidence*: Local Docker logs and session histories (Log L8, L13) prove that a single burst of parallel subagents exhausted `cliproxyapi/gpt-5.6-luna` within minutes. Furthermore, Google Antigravity enforces hard daily/weekly caps that block the *entire account* when tripped (`429 RESOURCE_EXHAUSTED`), not just a single model.
- *Risk*: Shifting all 7 disabled Claude roles and all research/ops workloads onto Antigravity Flash and a single Codex Plus subscription will cause cascading quota exhaustion across Google and OpenAI simultaneously, leaving the entire system completely paralyzed.

### 5.2 Hidden Assumptions & Contradictions
1. **Contradiction on OpenCode Gateway Reachability**:
   - The proposal claims `opencode-go / cliproxyapi deepseek-v4.1-flash` is answering through the gateway at `12:49:20`.
   - *Reality*: Local source evidence (Log L4, L16 in `odd/tasks/model-routing-wayfinder.md`) demonstrates that the CLIProxyAPI GitStore config has `disabled: true` for OpenCode Go, and authenticated gateway calls return zero DeepSeek models. Native `opencode-go` works, but proxy routing does not.
2. **Hidden Assumption on Claude Recovery**:
   - The assumption is that waiting ~98 hours restores Claude access.
   - *Reality*: Pi's native Anthropic OAuth credential is independently invalid (`invalid_grant`). When the 8 Antigravity accounts reset, native Pi Anthropic calls will still fail completely until manual re-authentication occurs.

### 5.3 What the Proposal Gets Right
- **Strict Output Floor Enforcement (≥32k)**: Correctly identifies that coding, debugging, and audit roles fail with truncation and corrupted patches if placed on models with <32k output limits.
- **Zero-Cooldown Rule**: Strictly barring `claude-sonnet-4-6` and `claude-opus-4-6-thinking` from primary assignments avoids deterministic pipeline abortions.
- **Distinction between Catalogue Presence and Live Entitlement**: Accurately respects that listing 88 models in `preflight.json` does not equate to reachable inference.

### 5.4 Recommendation
1. Immediately re-point the primary routes in `pi-ext-roles/settings.json` as defined in Section 1 to prevent immediate 429 dispatch aborts.
2. Run high-volume batch workloads (SkillOpt, Research Stack) on the Antigravity Flash pool, not on `beam-free`: the free tier is time- and region-limited and is kept only as a labelled last resort (Section 2).
3. Refresh the native Anthropic OAuth credential via `pi --auth anthropic` so that a genuine fallback exists when Antigravity resets.
---

## 6. Applied Status (Reconciliation with Operational Deployment)

Operational reality reflects selective rollout by the sibling engineering unit:

- **Proposals in Effect**:
  - `developer`: Applied to `gpt-6-luna:high` (as proposed).
  - `tests-expert`: Applied to `gpt-6-luna:high` (as proposed).
  - `debugger`: Applied to `opencode-go/deepseek-v4.1-flash:high` (as proposed).
  - `qa`, `release`, `sre`, `verifier`: Applied to `opencode-go/deepseek-v4.1-flash:high` (diverges from Section 1 proposal of `cliproxyapi/gemini-3.8-flash-high:medium` to prioritize OpenCode Go DeepSeek reasoning and conserve Antigravity Google quotas).

- **Remaining Proposals** (not yet applied; retained as recommendations):
  - `architect`, `oracle`, `scout`, `researcher`, `market-researcher`, `marketing-strategist`: Remain proposed for `cliproxyapi/gemini-3.8-flash-high:medium`.
  - `reviewer`, `security`: Remain proposed for `cliproxyapi/gpt-6-luna:high`.
  - `summarizer`: Remains proposed for `cliproxyapi/gemini-3.5-flash-lite:low`.
  - Gemini Flash mapping for `qa`, `release`, `sre`, and `verifier`: Superseded in practice by the active DeepSeek deployment.
