# Pi Model Fit Benchmark Snapshot (2026-10-21)

Generated: `2026-10-21T16:44:53.860Z`

Static route and context checks only; inference, latency, quota, and token consumption are not probed.

## Route evidence

| Route | Pi-listed | Entitled | Inference | Quota | Context safety |
|---|---|---|---|---|---|
| `anthropic/claude-sonnet-5-5:medium` | PASS | UNKNOWN | NOT RUN | UNKNOWN | PASS |
| `openai-codex/gpt-6-luna:medium` | PASS | UNKNOWN | NOT RUN | UNKNOWN | PASS |
| `anthropic/claude-opus-4-6-thinking:medium` | FAIL | UNKNOWN | NOT RUN | UNKNOWN | UNKNOWN |
| `openai-codex/gpt-6.1-sol:medium` | PASS | UNKNOWN | NOT RUN | UNKNOWN | PASS |
| `openai-codex/gpt-6-astra:medium` | PASS | UNKNOWN | NOT RUN | UNKNOWN | PASS |
| `cliproxyapi/claude-sonnet-5-5:medium` | FAIL | UNKNOWN | NOT RUN | UNKNOWN | UNKNOWN |
| `cliproxyapi/gpt-6-luna:medium` | PASS | UNKNOWN | NOT RUN | UNKNOWN | PASS |
| `cliproxyapi/claude-opus-4-6-thinking:medium` | PASS | UNKNOWN | NOT RUN | UNKNOWN | PASS |
| `cliproxyapi/gpt-6.1-sol:medium` | PASS | UNKNOWN | NOT RUN | UNKNOWN | PASS |
| `cliproxyapi/gpt-6-astra:medium` | PASS | UNKNOWN | NOT RUN | UNKNOWN | PASS |
| `opencode-go/cat-jam-free:medium` | PASS | UNKNOWN | NOT RUN | UNKNOWN | PASS |
| `cliproxyapi/go/cat-jam-free:medium` | FAIL | UNKNOWN | NOT RUN | UNKNOWN | UNKNOWN |
| `cliproxyapi/go/deepseek-v4.1-flash:medium` | FAIL | UNKNOWN | NOT RUN | UNKNOWN | UNKNOWN |
| `cliproxyapi/go/longcat-2.5-preview-free:medium` | FAIL | UNKNOWN | NOT RUN | UNKNOWN | UNKNOWN |
| `cliproxyapi/go/step-5-preview-free:medium` | FAIL | UNKNOWN | NOT RUN | UNKNOWN | UNKNOWN |
| `cliproxyapi/claude-haiku-5-5:medium` | FAIL | UNKNOWN | NOT RUN | UNKNOWN | UNKNOWN |
| `cliproxyapi/gemini-3.8-flash-high:medium` | PASS | UNKNOWN | NOT RUN | UNKNOWN | PASS |
| `cliproxyapi/gemini-3.5-flash-lite:medium` | PASS | UNKNOWN | NOT RUN | UNKNOWN | PASS |
| `cliproxyapi/gemini-pro-agent:medium` | FAIL | UNKNOWN | NOT RUN | UNKNOWN | UNKNOWN |
| `opencode-go/gemini-4-argon-contributor:medium` | PASS | UNKNOWN | NOT RUN | UNKNOWN | PASS |
| `cliproxyapi/claude-opus-4-6-thinking` | PASS | UNKNOWN | NOT RUN | UNKNOWN | PASS |
| `cliproxyapi/claude-sonnet-5-5` | FAIL | UNKNOWN | NOT RUN | UNKNOWN | UNKNOWN |
| `cliproxyapi/gpt-6-luna` | PASS | UNKNOWN | NOT RUN | UNKNOWN | PASS |
| `opencode-go/cat-jam-free` | PASS | UNKNOWN | NOT RUN | UNKNOWN | PASS |
| `cliproxyapi/claude-haiku-5-5` | FAIL | UNKNOWN | NOT RUN | UNKNOWN | UNKNOWN |

## Benchmark dimensions

| Dimension | Status | Method or reason |
|---|---|---|
| correctness | PASS | exact route shape, provider identity, and Pi listing separation |
| contextSafety | UNKNOWN | context >= 200K, max output >= 32K, reserve >= max(maxOut, 16384) |
| efficiency | NOT RUN | requires an authorized inference workload |
| latency | NOT RUN | requires an authorized inference workload |
| inference | NOT RUN | no inference request was authorized |
| consumption | UNKNOWN | provider quota and billing boundaries are not exposed |

## Historical comparison

Previous local versions:
- 2026-10-19
- 2026-10-17

Missing prior versions: 0
