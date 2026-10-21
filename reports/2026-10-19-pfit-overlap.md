# Model Evaluation & Role Fit Report (2026-10-19)

Generated on: `2026-10-19T19:51:55.649Z`
Runtime: Node v22.23.3 | Pi Directory: `/root/.pi/agent`
Configuration Sources:
- Roles: `/root/.pi/agent/pi-ext-roles/roles`
- Settings: `/root/.pi/agent/pi-ext-roles/settings.json`

## 0. Source status and provider availability

Catalogs are cross-checks, not proof of account access or gateway registration. Pi inventory and CLIProxyAPI registration remain authoritative for local availability. Access date: `2026-10-19T19:51:55.643Z`.

| Source | Status | Records | URL | Error |
|---|---|---:|---|---|
| models.dev | ok | 9,080 | https://models.dev/api.json | - |
| LiteLLM | ok | 4,223 | https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json | - |
| Pi.dev | ok | 78 | https://pi.dev/api/models/providers/ | - |

| Provider route | Local auth entry | Models listed by Pi | Availability |
|---|---|---:|---|
| `openai-codex` | configured | 9 | available in Pi |
| `anthropic` | configured | 17 | available in Pi |
| `google-antigravity` | configured | 0 | UNVERIFIED / unavailable |
| `opencode-go` | configured | 32 | available in Pi |
| `cliproxyapi` | not listed as configured | 37 | available in Pi |

The requested Google Antigravity route is not listed by the local Pi inventory; no substitution is proposed. CLIProxyAPI models are reported from the local gateway list and are not treated as proof that an upstream account is connected.

### Subscription and route evidence

| Provider/plan | Detected state | Interpretation |
|---|---|---|
| OpenAI | plus | Plan detection only; route entitlement remains separate. |
| Anthropic | unknown | UNKNOWN must not authorize a substitution. |
| CLIProxyAPI | UNKNOWN | Gateway catalog is visible, but authenticated quota/billing and inference are not proven. |
| OpenCode Go | Pi-listed | Direct provider route is distinct from cliproxyapi/go/* aliases. |

A route is recommendation-eligible only after exact provider/model/effort matching and capability gates. Pi-listed is not equivalent to entitled, inference-verified, or quota-verified.

## 1. Executive Summary

P-workflow evidence confirms that orchestration and model fit are separate concerns: workflow aliases resolve a route, but they do not prove provider entitlement, quota, or inference health. This report keeps route selection conservative and records unknown subscription/quota gates explicitly.

This report evaluates models available in Pi across **CLIProxyAPI** and **native providers** (`openai-codex`, `anthropic`, `opencode-go`, `google-antigravity`), applying **vekexasia context-budget best practices** and the **pi-model-fit rubric**.

### Key Recommendations
1. **Developer & QA**: Retain `cliproxyapi/claude-sonnet-5-5:medium` (1M context, 128K output budget, balanced latency, excellent tool use).
2. **Reviewer, Oracle & Architect**: Standardize on `cliproxyapi/claude-opus-5-5:high` (1M context, 128K output, maximum defect-detection sensitivity).
3. **GGA Reviewer**: Maintain `kilo:cliproxyapi/claude-opus-5-5:high` to mirror the workflow reviewer role and bypass native OAuth expiration issues.
4. **Researcher & Tests-Expert**: Use `openai-codex/gpt-6-luna` (`xhigh` for researcher, `high` for tests-expert) or its CLIProxyAPI mirror `cliproxyapi/gpt-6-luna`.
5. **Summarizer Optimization**: Candidate for transition to `cliproxyapi/claude-haiku-5-5:low` or `cliproxyapi/gemini-3.5-flash-lite:low` to conserve quota without sacrificing compression fidelity; verify the exact route before changing the alias.

---

## 2. Context Budget & Compaction Thresholds (vekexasia Best Practices)

Under vekexasia's context-budget engineering discipline:
- **Compaction Trigger**: Automatically fires when $\text{contextTokens} > \text{contextWindow} - \text{reserveTokens}$.
- **Default Reserve**: `16,384` tokens.
- **Floor Constraint**: $\text{reserveTokens} \ge \max(\text{maxTokens}, 16384)$.
- **Small Output Warning**: Models with $\text{maxTokens} < 32\text{K}$ (e.g. 8.2K on Claude 3.5 Haiku / 3.7 Sonnet) are disqualified from code generation, refactoring, and comprehensive review roles.

### Context Budget Analysis Table

| Model | Context ($C$) | Max Output | Default Trigger | 85% Trigger Reserve | 80% Trigger Reserve | Output Headroom Safety |
|---|---:|---:|---:|---:|---:|:---:|
| `cliproxyapi/claude-3-5-haiku-20241022` | 128K | 8.2K | 111,616 (87.2%) | 19,200 | 25,600 | ⚠️ Restricted (<32K) |
| `cliproxyapi/claude-3-7-sonnet-20250219` | 128K | 8.2K | 111,616 (87.2%) | 19,200 | 25,600 | ⚠️ Restricted (<32K) |
| `cliproxyapi/claude-fable-5` | 1M | 128K | 983,616 (98.4%) | 150,000 | 200,000 | ✅ Full (≥32K) |
| `cliproxyapi/claude-fable-5-1` | 1M | 128K | 983,616 (98.4%) | 150,000 | 200,000 | ✅ Full (≥32K) |
| `cliproxyapi/claude-haiku-4-5-20251001` | 200K | 64K | 183,616 (91.8%) | 64,000 | 64,000 | ✅ Full (≥32K) |
| `cliproxyapi/claude-opus-4-1-20250805` | 200K | 32K | 183,616 (91.8%) | 32,000 | 40,000 | ✅ Full (≥32K) |
| `cliproxyapi/claude-opus-4-20250514` | 200K | 32K | 183,616 (91.8%) | 32,000 | 40,000 | ✅ Full (≥32K) |
| `cliproxyapi/claude-opus-4-5-20251101` | 200K | 64K | 183,616 (91.8%) | 64,000 | 64,000 | ✅ Full (≥32K) |
| `cliproxyapi/claude-opus-4-6` | 1M | 128K | 983,616 (98.4%) | 150,000 | 200,000 | ✅ Full (≥32K) |
| `cliproxyapi/claude-opus-4-6-thinking` | 200K | 64K | 183,616 (91.8%) | 64,000 | 64,000 | ✅ Full (≥32K) |
| `cliproxyapi/claude-opus-4-7` | 1M | 128K | 983,616 (98.4%) | 150,000 | 200,000 | ✅ Full (≥32K) |
| `cliproxyapi/claude-opus-4-8` | 1M | 128K | 983,616 (98.4%) | 150,000 | 200,000 | ✅ Full (≥32K) |
| `cliproxyapi/claude-opus-5` | 1M | 128K | 983,616 (98.4%) | 150,000 | 200,000 | ✅ Full (≥32K) |
| `cliproxyapi/claude-opus-5-5` | 1M | 128K | 983,616 (98.4%) | 150,000 | 200,000 | ✅ Full (≥32K) |
| `cliproxyapi/claude-sonnet-4-20250514` | 200K | 64K | 183,616 (91.8%) | 64,000 | 64,000 | ✅ Full (≥32K) |
| `cliproxyapi/claude-sonnet-4-5-20250929` | 200K | 64K | 183,616 (91.8%) | 64,000 | 64,000 | ✅ Full (≥32K) |
| `cliproxyapi/claude-sonnet-4-6` | 200K | 64K | 183,616 (91.8%) | 64,000 | 64,000 | ✅ Full (≥32K) |
| `cliproxyapi/claude-sonnet-5` | 1M | 128K | 983,616 (98.4%) | 150,000 | 200,000 | ✅ Full (≥32K) |
| `cliproxyapi/claude-sonnet-5-5` | 1M | 128K | 983,616 (98.4%) | 150,000 | 200,000 | ✅ Full (≥32K) |
| `cliproxyapi/gemini-3-flash` | 1.0M | 65.5K | 983,616 (98.4%) | 150,000 | 200,000 | ✅ Full (≥32K) |
| `cliproxyapi/gemini-3.1-flash-image` | 500K | 16.4K | 483,616 (96.7%) | 75,000 | 100,000 | ⚠️ Restricted (<32K) |
| `cliproxyapi/gemini-3.1-flash-lite` | 1.0M | 65.5K | 983,616 (98.4%) | 150,000 | 200,000 | ✅ Full (≥32K) |
| `cliproxyapi/gemini-3.1-pro-low` | 1.0M | 65.5K | 983,616 (98.4%) | 150,000 | 200,000 | ✅ Full (≥32K) |
| `cliproxyapi/gemini-3.5-flash-lite` | 1.0M | 65.5K | 983,616 (98.4%) | 150,000 | 200,000 | ✅ Full (≥32K) |
| `cliproxyapi/gemini-3.6-flash-high` | 1.0M | 65.5K | 983,616 (98.4%) | 150,000 | 200,000 | ✅ Full (≥32K) |

---

## 3. CLIProxyAPI Models Analysis

Total CLIProxyAPI models mapped: **37**

| Model | Context | Max Output | Speed Tier | Thinking | Images | Primary Role Suitability |
|---|---:|---:|---|:---:|:---:|---|
| `claude-3-5-haiku-20241022` | 128K | 8.2K | Flash / High Throughput | Yes | Yes | General / Task-specific |
| `claude-3-7-sonnet-20250219` | 128K | 8.2K | Balanced / Standard | No | Yes | General / Task-specific |
| `claude-fable-5` | 1M | 128K | Deep Reasoning / Frontier | Yes | Yes | General / Task-specific |
| `claude-fable-5-1` | 1M | 128K | Deep Reasoning / Frontier | Yes | Yes | General / Task-specific |
| `claude-haiku-4-5-20251001` | 200K | 64K | Flash / High Throughput | No | Yes | General / Task-specific |
| `claude-opus-4-1-20250805` | 200K | 32K | Deep Reasoning / Frontier | No | Yes | General / Task-specific |
| `claude-opus-4-20250514` | 200K | 32K | Deep Reasoning / Frontier | No | Yes | General / Task-specific |
| `claude-opus-4-5-20251101` | 200K | 64K | Deep Reasoning / Frontier | No | Yes | General / Task-specific |
| `claude-opus-4-6` | 1M | 128K | Deep Reasoning / Frontier | Yes | Yes | General / Task-specific |
| `claude-opus-4-6-thinking` | 200K | 64K | Deep Reasoning / Frontier | No | Yes | General / Task-specific |
| `claude-opus-4-7` | 1M | 128K | Deep Reasoning / Frontier | Yes | Yes | General / Task-specific |
| `claude-opus-4-8` | 1M | 128K | Deep Reasoning / Frontier | Yes | Yes | General / Task-specific |
| `claude-opus-5` | 1M | 128K | Deep Reasoning / Frontier | Yes | Yes | General / Task-specific |
| `claude-opus-5-5` | 1M | 128K | Deep Reasoning / Frontier | Yes | Yes | **Reviewer / Oracle / Architect / Security** |
| `claude-sonnet-4-20250514` | 200K | 64K | Balanced / Standard | No | Yes | General / Task-specific |
| `claude-sonnet-4-5-20250929` | 200K | 64K | Balanced / Standard | No | Yes | General / Task-specific |
| `claude-sonnet-4-6` | 200K | 64K | Balanced / Standard | No | Yes | General / Task-specific |
| `claude-sonnet-5` | 1M | 128K | Balanced / Standard | Yes | Yes | General / Task-specific |
| `claude-sonnet-5-5` | 1M | 128K | Balanced / Standard | Yes | Yes | **Developer / QA / Release / SRE / Scout** |
| `gemini-3-flash` | 1.0M | 65.5K | Flash / High Throughput | Yes | Yes | **Scout / Fast Summarizer** |
| `gemini-3.1-flash-image` | 500K | 16.4K | Flash / High Throughput | Yes | Yes | **Scout / Fast Summarizer** |
| `gemini-3.1-flash-lite` | 1.0M | 65.5K | Flash / High Throughput | Yes | Yes | **Scout / Fast Summarizer** |
| `gemini-3.1-pro-low` | 1.0M | 65.5K | Deep Reasoning / Frontier | Yes | Yes | General / Task-specific |
| `gemini-3.5-flash-lite` | 1.0M | 65.5K | Flash / High Throughput | Yes | Yes | **Scout / Fast Summarizer** |
| `gemini-3.6-flash-high` | 1.0M | 65.5K | Flash / High Throughput | Yes | Yes | **Scout / Fast Summarizer** |
| `gemini-3.7-flash-high` | 1.0M | 65.5K | Flash / High Throughput | Yes | Yes | **Scout / Fast Summarizer** |
| `gemini-3.8-flash-high` | 1.0M | 65.5K | Flash / High Throughput | Yes | Yes | **Scout / Fast Summarizer** |
| `gemini-pro-agent` | 1.0M | 65.5K | Deep Reasoning / Frontier | Yes | Yes | General / Task-specific |
| `gpt-5.5` | 272K | 128K | Balanced / Standard | Yes | Yes | General / Task-specific |
| `gpt-5.6-luna` | 272K | 128K | Deep Reasoning / Frontier | Yes | Yes | **Tests-Expert / Deep Logic** |
| `gpt-5.6-sol` | 272K | 128K | Balanced / Standard | Yes | Yes | General / Task-specific |
| `gpt-5.6-terra` | 272K | 128K | Balanced / Standard | Yes | Yes | General / Task-specific |
| `gpt-6-astra` | 272K | 128K | Deep Reasoning / Frontier | Yes | Yes | General / Task-specific |
| `gpt-6-luna` | 272K | 128K | Deep Reasoning / Frontier | Yes | Yes | **Tests-Expert / Deep Logic** |
| `gpt-6-sol` | 272K | 128K | Balanced / Standard | Yes | Yes | General / Task-specific |
| `gpt-6.1-sol` | 500K | 128K | Balanced / Standard | Yes | Yes | General / Task-specific |
| `gpt-oss-120b-medium` | 114K | 32.8K | Balanced / Standard | Yes | No | General / Task-specific |

---

## 4. Pi aliases and configured-role source cross-checks

Each row is a local configuration observation. `UNVERIFIED` means the public catalog did not provide an exact match; it is not evidence that the local model is unusable.

### Aliases

| Alias | Resolved model | Effort | Route evidence | Public catalog cross-check |
|---|---|---|---|---|
| `native-cheap-model` | `anthropic/claude-sonnet-5-5` | medium | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: anthropic/claude-sonnet-5-5 (1000000/128000); models.dev: anthropic/claude-sonnet-5-5 (1000000/128000); LiteLLM: claude-sonnet-5-5 (1000000/128000) |
| `native-luna` | `openai-codex/gpt-6-luna` | high | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: openai-codex/gpt-6-luna (272000/128000); models.dev: openai/gpt-6-luna (1050000/128000); LiteLLM: gpt-6-luna (922000/128000) |
| `native-reviewer-model` | `anthropic/claude-opus-5-5` | high | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: anthropic/claude-opus-5-5 (1000000/128000); models.dev: anthropic/claude-opus-5-5 (1000000/128000); LiteLLM: claude-opus-5-5 (1000000/128000) |
| `native-sol` | `openai-codex/gpt-6.1-sol` | medium | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: openai-codex/gpt-6.1-sol (500000/128000); models.dev: openai/gpt-6.1-sol (1050000/128000); LiteLLM: gpt-6.1-sol (922000/128000) |
| `native-astra` | `openai-codex/gpt-6-astra` | high | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: openai-codex/gpt-6-astra (272000/128000); models.dev: openai/gpt-6-astra (1050000/128000); LiteLLM: gpt-6-astra (922000/128000) |
| `cliproxy-cheap-model` | `cliproxyapi/claude-sonnet-5-5` | medium | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: anthropic/claude-sonnet-5-5 (1000000/128000); LiteLLM: claude-sonnet-5-5 (1000000/128000) |
| `cliproxy-luna` | `cliproxyapi/gpt-6-luna` | high | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: openai/gpt-6-luna (1050000/128000); LiteLLM: gpt-6-luna (922000/128000) |
| `cliproxy-reviewer-model` | `cliproxyapi/claude-opus-5-5` | high | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: anthropic/claude-opus-5-5 (1000000/128000); LiteLLM: claude-opus-5-5 (1000000/128000) |
| `cliproxy-sol` | `cliproxyapi/gpt-6.1-sol` | medium | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: openai/gpt-6.1-sol (1050000/128000); LiteLLM: gpt-6.1-sol (922000/128000) |
| `cliproxy-astra` | `cliproxyapi/gpt-6-astra` | high | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: openai/gpt-6-astra (1050000/128000); LiteLLM: gpt-6-astra (922000/128000) |
| `cheap-model` | `cliproxyapi/claude-sonnet-5-5` | medium | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: anthropic/claude-sonnet-5-5 (1000000/128000); LiteLLM: claude-sonnet-5-5 (1000000/128000) |
| `scout-model` | `cliproxyapi/gemini-3.8-flash-high` | medium | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: UNVERIFIED; LiteLLM: UNVERIFIED |
| `cliproxy-opencode-go-scout` | `cliproxyapi/go/cat-jam-free` | medium | UNVERIFIED / unavailable | Pi.dev: UNVERIFIED; models.dev: UNVERIFIED; LiteLLM: UNVERIFIED |
| `cliproxy-opencode-go-deepseek` | `cliproxyapi/go/deepseek-v4.1-flash` | high | UNVERIFIED / unavailable | Pi.dev: UNVERIFIED; models.dev: UNVERIFIED; LiteLLM: UNVERIFIED |
| `cliproxy-opencode-go-longcat-free` | `cliproxyapi/go/longcat-2.5-preview-free` | medium | UNVERIFIED / unavailable | Pi.dev: UNVERIFIED; models.dev: UNVERIFIED; LiteLLM: UNVERIFIED |
| `cliproxy-opencode-go-step-free` | `cliproxyapi/go/step-5-preview-free` | medium | UNVERIFIED / unavailable | Pi.dev: UNVERIFIED; models.dev: UNVERIFIED; LiteLLM: UNVERIFIED |
| `developer-model` | `cliproxyapi/claude-sonnet-5-5` | medium | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: anthropic/claude-sonnet-5-5 (1000000/128000); LiteLLM: claude-sonnet-5-5 (1000000/128000) |
| `tests-expert` | `cliproxyapi/gpt-6-luna` | high | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: openai/gpt-6-luna (1050000/128000); LiteLLM: gpt-6-luna (922000/128000) |
| `researcher-model` | `cliproxyapi/gpt-6-luna` | xhigh | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: openai/gpt-6-luna (1050000/128000); LiteLLM: gpt-6-luna (922000/128000) |
| `summarizer-model` | `cliproxyapi/claude-haiku-5-5` | low | UNVERIFIED / unavailable | Pi.dev: UNVERIFIED; models.dev: anthropic/claude-haiku-5-5 (1000000/128000); LiteLLM: claude-haiku-5-5 (1000000/128000) |
| `gemini-scout-model` | `cliproxyapi/gemini-3.8-flash-high` | medium | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: UNVERIFIED; LiteLLM: UNVERIFIED |
| `gemini-summarizer-model` | `cliproxyapi/gemini-3.5-flash-lite` | low | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: google/gemini-3.5-flash-lite (1048576/65536); LiteLLM: gemini-3.5-flash-lite (1048576/65536) |
| `gemini-researcher-model` | `cliproxyapi/gemini-pro-agent` | high | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: UNVERIFIED; LiteLLM: UNVERIFIED |
| `gemini-developer-model` | `cliproxyapi/gemini-3.8-flash-high` | high | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: UNVERIFIED; LiteLLM: UNVERIFIED |
| `gemini-tests-model` | `cliproxyapi/gemini-3.8-flash-high` | high | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: UNVERIFIED; LiteLLM: UNVERIFIED |
| `gemini-reviewer-model` | `cliproxyapi/gemini-pro-agent` | high | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: UNVERIFIED; LiteLLM: UNVERIFIED |
| `oracle-model` | `cliproxyapi/claude-opus-5-5` | high | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: anthropic/claude-opus-5-5 (1000000/128000); LiteLLM: claude-opus-5-5 (1000000/128000) |
| `reviewer-model` | `cliproxyapi/claude-opus-5-5` | high | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: anthropic/claude-opus-5-5 (1000000/128000); LiteLLM: claude-opus-5-5 (1000000/128000) |

### Configured roles

| Role | Model | Route evidence | Public catalog cross-check |
|---|---|---|---|
| **architect** | `cliproxyapi/claude-opus-5-5` | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: anthropic/claude-opus-5-5 (1000000/128000); LiteLLM: claude-opus-5-5 (1000000/128000) |
| **developer** | `cliproxyapi/claude-sonnet-5-5` | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: anthropic/claude-sonnet-5-5 (1000000/128000); LiteLLM: claude-sonnet-5-5 (1000000/128000) |
| **oracle** | `cliproxyapi/claude-opus-5-5` | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: anthropic/claude-opus-5-5 (1000000/128000); LiteLLM: claude-opus-5-5 (1000000/128000) |
| **qa** | `cliproxyapi/claude-sonnet-5-5` | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: anthropic/claude-sonnet-5-5 (1000000/128000); LiteLLM: claude-sonnet-5-5 (1000000/128000) |
| **release** | `cliproxyapi/claude-sonnet-5-5` | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: anthropic/claude-sonnet-5-5 (1000000/128000); LiteLLM: claude-sonnet-5-5 (1000000/128000) |
| **researcher** | `cliproxyapi/gpt-6-luna` | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: openai/gpt-6-luna (1050000/128000); LiteLLM: gpt-6-luna (922000/128000) |
| **reviewer** | `cliproxyapi/claude-opus-5-5` | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: anthropic/claude-opus-5-5 (1000000/128000); LiteLLM: claude-opus-5-5 (1000000/128000) |
| **scout** | `cliproxyapi/gemini-3.8-flash-high` | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: UNVERIFIED; LiteLLM: UNVERIFIED |
| **security** | `cliproxyapi/claude-opus-5-5` | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: anthropic/claude-opus-5-5 (1000000/128000); LiteLLM: claude-opus-5-5 (1000000/128000) |
| **sre** | `cliproxyapi/claude-sonnet-5-5` | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: anthropic/claude-sonnet-5-5 (1000000/128000); LiteLLM: claude-sonnet-5-5 (1000000/128000) |
| **summarizer** | `cliproxyapi/claude-haiku-5-5` | UNVERIFIED / unavailable | Pi.dev: UNVERIFIED; models.dev: anthropic/claude-haiku-5-5 (1000000/128000); LiteLLM: claude-haiku-5-5 (1000000/128000) |
| **tests-expert** | `cliproxyapi/gpt-6-luna` | Pi-listed; entitlement/inference/quota UNKNOWN | Pi.dev: UNVERIFIED; models.dev: openai/gpt-6-luna (1050000/128000); LiteLLM: gpt-6-luna (922000/128000) |

## 5. Pi Workflow Roles: Fit & Recommendation

| Role | Current Model:Effort | Recommended Model:Effort | Speed Tier | Context ($C$) | Output | Rationale & Context Safety |
|---|---|---|---|---:|---:|---|
| **developer** | `cliproxyapi/claude-sonnet-5-5:medium` | `cliproxyapi/claude-sonnet-5-5:medium` | Balanced / Standard | 1M | 128K | 1M context (trigger 983K), 128K max output. Surgical multi-file edits, excellent tool usage, balanced latency. |
| **oracle** | `cliproxyapi/claude-opus-5-5:high` | `cliproxyapi/claude-opus-5-5:high` | Deep Reasoning / Frontier | 1M | 128K | 1M context, 128K max output. Deep frontier reasoning for architecture plans; model family independent from developer when developer uses OpenAI. |
| **researcher** | `cliproxyapi/gpt-6-luna:xhigh` | `cliproxyapi/gpt-6-luna:xhigh` | Deep Reasoning / Frontier | 272K | 128K | 250K context, 128K max output, web tools enabled. xhigh reasoning for source conflict resolution and rigorous citations. |
| **reviewer** | `cliproxyapi/claude-opus-5-5:high` | `cliproxyapi/claude-opus-5-5:high` | Deep Reasoning / Frontier | 1M | 128K | 1M context, 128K max output. Industry-leading defect detection with low false-positive rate. Crucial for PR review gates. Failover: Gemini 4 Argon or Gemini 3.8 Flash. |
| **scout** | `cliproxyapi/gemini-3.8-flash-high:medium` | `cliproxyapi/gemini-3.8-flash-high:medium` | Flash / High Throughput | 1.0M | 65.5K | 1.0M context allows large repo scans without compaction. Medium effort provides fast traversal. Free direct provider route. |
| **architect** | `cliproxyapi/claude-opus-5-5:high` | `cliproxyapi/claude-opus-5-5:high` | Deep Reasoning / Frontier | 1M | 128K | 1M context, deep reasoning for module seams, domain modeling, and technical debt evaluations. |
| **qa** | `cliproxyapi/claude-sonnet-5-5:medium` | `cliproxyapi/claude-sonnet-5-5:medium` | Balanced / Standard | 1M | 128K | 1M context, 128K max output. High tool precision for test runners, edge-case coverage, and assertion writing. |
| **release** | `cliproxyapi/claude-sonnet-5-5:medium` | `cliproxyapi/claude-sonnet-5-5:medium` | Balanced / Standard | 1M | 128K | 1M context, verifies release artifacts, migrations, changelog consistency, and package manifests. |
| **security** | `cliproxyapi/claude-opus-5-5:high` | `cliproxyapi/claude-opus-5-5:high` | Deep Reasoning / Frontier | 1M | 128K | 1M context, high reasoning depth for trust boundaries, authentication flaws, and data-leak vectors. |
| **sre** | `cliproxyapi/claude-sonnet-5-5:medium` | `cliproxyapi/claude-sonnet-5-5:medium` | Balanced / Standard | 1M | 128K | 1M context, operational readiness analysis, Docker Compose validation, and resource constraint verification. |
| **summarizer** | `cliproxyapi/claude-haiku-5-5:low` | `cliproxyapi/claude-haiku-5-5:low` | Flash / High Throughput | N/A | N/A | 1M context, 128K max output. Pure text compression and summarization without tools; optimizes quota and speed. |
| **tests-expert** | `cliproxyapi/gpt-6-luna:high` | `cliproxyapi/gpt-6-luna:high` | Deep Reasoning / Frontier | 272K | 128K | 250K context, 128K max output. Exceptional edge-case reasoning and property testing generation. |

---

## 6. Canonical Matrix and HA Failover Hierarchy

| Role | Primary Model (CLIProxyAPI / Native) | Effort | HA Failover Group | Failover Models | Responsibility |
|---|---|---|---|---|---|
| **developer** | `cliproxyapi/claude-sonnet-5-5` | medium | `development` / `fast` | `gemini-3.8-flash-high:high`, `gemini-4-argon:medium`, `gpt-6-luna:high` | Focused surgical edits, test-driven fixes |
| **reviewer** | `cliproxyapi/claude-opus-5-5` | high | `reviewer` | `gemini-4-argon:high`, `gemini-3.8-flash-high:high`, `gpt-6-luna:high` | Code review gates, defect detection |
| **oracle** | `cliproxyapi/claude-opus-5-5` | high | `reviewer` | `gemini-4-argon:high`, `gemini-pro-agent:high`, `gpt-6-luna:high` | Second-opinion architectural challenge |
| **architect** | `cliproxyapi/claude-opus-5-5` | high | `reviewer` | `gemini-4-argon:high`, `gemini-pro-agent:high`, `gpt-6-luna:high` | Component boundaries, domain models |
| **security** | `cliproxyapi/claude-opus-5-5` | high | `reviewer` | `gemini-4-argon:high`, `gemini-pro-agent:high`, `gpt-6-luna:high` | Trust boundaries, vulnerability audit |
| **tests-expert** | `cliproxyapi/gpt-6-luna` | high | `testing` | `gemini-3.8-flash-high:high`, `gemini-4-argon:high` | Test authoring, edge-case analysis |
| **researcher** | `cliproxyapi/gpt-6-luna` | xhigh | `research` | `gemini-pro-agent:high`, `gemini-4-argon:high` | Web & codebase deep investigation |
| **scout** | `opencode-go/cat-jam-free` | medium | `scout` | `gemini-3.8-flash-high:medium`, `go/cat-jam-free:medium` | Fast repo mapping, 1M context |
| **summarizer** | `cliproxyapi/claude-haiku-5-5` | low | `summary` | `gemini-3.5-flash-lite:low`, `cat-jam-free:low` | Text summarization without tools |
| **qa** / **release** / **sre** | `cliproxyapi/claude-sonnet-5-5` | medium | `development` | `gemini-3.8-flash-high:medium` | Coverage, release, ops verification |
| **GGA** | `cliproxyapi/claude-opus-5-5` | high | `reviewer` | `gemini-3.8-flash-high:high`, `gemini-4-argon:high` | Pre-commit quality gate |

---

## 7. Guardian Angel (GGA) Code Reviewer Model

- **Configured Bridge**: `kilo`
- **Current Reviewer Role**: `cliproxyapi/claude-opus-5-5:high`
- **Recommended GGA Model**: `cliproxyapi/claude-opus-5-5:high`
- **Justification**:
  Guardian Angel must match the workflow reviewer role (Claude Opus 5.5 high via CLIProxyAPI mirror) to prevent Anthropic OAuth refresh failures.

---

## 8. Actionable Next Steps

1. **Verify Role Source Migration**: Ensure `dotenv` Issue #46 is merged so roles and settings live cleanly in `pi-ext-roles/`.
2. **Review Summarizer Optimization**: Evaluate whether switching `summarizer` from Sonnet 5.5 to `cliproxyapi/claude-haiku-5-5:low` meets text compression quality needs while speeding up turn execution.
3. **Maintain Bounded Compaction Headroom**: For projects exceeding 50,000 lines of code, configure `compaction.reserveTokens` in `settings.json` using the 85% rule from Section 2.
