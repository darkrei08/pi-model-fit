# Online model research - 2026-11-22

## Scope and evidence rules

This pass completed the online research left open by the 2026-11-22 data-search gate. The gate was restored first: Bladebro v4.8.3 installed with SHA-256 verification, Agent Reach enabled, `doctor` verdict `full`, and both data-search-stack branches published. Research used 28 saved source records (25 official/gateway and 3 weak/community); every URL and access date is in `references/source-index.json` and `references/source-index.md`.

Vendor documentation is a claim about the vendor API. It is not proof of CLIProxyAPI entitlement, gateway quota, account access, or inference success. No provider inference call was made in this pass. `references/comparison-canon.md`, role settings and live configuration were not changed. Social signals are marked WEAK and never override official evidence.

## Per-model research table

| Model | Official source | Context | Max output | Effort / reasoning | Public price per 1M | Status | Evidence | Confidence |
|---|---|---:|---:|---|---|---|---|---|
| `glm-5.3` | docs.z.ai/guides/llm/glm-5.3 | 1M | 128K | low/high/max, default max, reasoning always on | $1.40 in / $4.40 out / $0.26 cached | current flagship, text-only | official docs + pricing | high |
| `glm-5.3-flash` | docs.z.ai/guides/vlm/glm-5.3-flash | 1M | 128K | low/high/max, thinking cannot be disabled | $0.15 / $0.50 / $0.03 cached | current, multimodal | official | high |
| `mimo-v2.6-flash` | mimo.mi.com/docs/en-US/quick-start/summary/model | 1M | 128K | deep thinking; named levels NOT FOUND | NOT FOUND | current; V2.5 retired 2026-10-21 | official | high for limits |
| `mimo-v2.6-pro` | same MiMo model list | 1M | 128K | deep thinking; named levels NOT FOUND | NOT FOUND | current flagship | official | high for limits |
| `kimi-k3.1-pro` | platform.kimi.ai/docs/guide/kimi-k3-1-pro-quickstart | 1,048,576 | 131,072 default, up to 1,048,576 | low/high/max, default max, always thinking | $2 / $10 / $0.20 cached | current flagship, open weights | official | high |
| `kimi-k2.7-code` | platform.kimi.ai/docs/models + docs/pricing/chat | 262,144 | NOT FOUND | NOT FOUND | $0.95 / $4 / $0.19 cached | legacy; closed to new users since 2026-10-31, retirement expected late Dec 2026 | official | high |
| `kimi-k3` | platform.kimi.ai/docs/guide/kimi-k3-quickstart | 1,048,576 | 131,072 default, up to 1,048,576 | low/high/max | $3 / $15 / $0.30 cached | previous-gen flagship, available | official | high |
| `qwen3.7-plus` | alibabacloud.com/help/en/model-studio/qwen3-7-plus | 1,000,000 | 131,072 (CoT 262,144) | thinking mode; named levels NOT FOUND | $0.40 / $1.60 to 256K; $1.20 / $4.80 to 1M | available | official | high |
| `qwen3.8-max` | alibabacloud.com/help/en/model-studio/qwen3-8-max | 1,000,000 | 131,072 | thinking mode; named levels NOT FOUND | $2 / $6 | available, 2.4T MoE, native video/image | official | high |
| `qwen3.8-flash` | alibabacloud.com/help/en/model-studio/qwen3-8-flash | 1,000,000 | 131,072 | thinking mode; named levels NOT FOUND | $0.15 / $0.47 | available | official | high; conflicts with canon effort cells |
| `qwen4-max` | alibabacloud.com/help/en/model-studio/qwen4-max | 1,000,000 | 131,072 non-thinking / 262,144 thinking | low/high/xhigh, default high | $1.50 / $4.50 | available | official | high |
| `minimax-m3` | platform.minimax.io/docs/pricing/overview + text-generation | 1,000,000 shared | NOT FOUND | thinking OFF by default; `adaptive` enables it; no effort tuning | $0.30 / $1.20 to 512K input; $0.60 / $2.40 above | available | official | high except output |
| `minimax-m3.1-flash` | platform.minimax.io/docs/guides/text-generation | 1,000,000 shared | NOT FOUND | low/medium/high/xhigh/max, default max, thinking mandatory | $0.15 / $0.60 / $0.015 cached | GA | official | high except output |
| `longcat-2.0` | longcat.ai/platform/docs | NOT FOUND | NOT FOUND | NOT FOUND | $0.75 / $2.95 list; $0.30 / $1.20 promo (unverified page) | not on current supported list | official docs, pricing NOT RECOVERED | medium |
| `longcat-2.5-free` | longcat.ai/platform/docs + pi.dev route | 1M | 256K | NOT FOUND | $0 on Go route | current | official + route | high for limits |
| `step-5-preview` | platform.stepfun.ai/docs/en/guides/models/step-5-preview | 1M | 64K | low/medium/high | NOT FOUND | current flagship, text+image+video | official | high except price |
| `hy4` | tencentcloud.com/document/product/1300/80695 | 1M (960K in) | 64K | NOT FOUND | NOT FOUND | current official release, adds vision | official | high |
| `hy4-preview` | same Tencent doc | 1M (960K in) | 64K | NOT FOUND | NOT FOUND | preview | official | high |
| `hy4-flash-free` | pi.dev/models/opencode-go/hy4-flash-free + vendor page | 1,048,576 route | 65,536 route | route exposes off/high only; vendor levels NOT FOUND | $0 on route | current | official + route | medium |
| `hy3` | same Tencent doc | 256K (192K in) | 128K | NOT FOUND | NOT FOUND | previous generation | official | high |
| `grok-4.7` | docs.x.ai/developers/models/grok-4.7.md | 500,000 | NOT FOUND | low/medium/high/xhigh, default high | $2 / $6 under 200K prompt; $4 / $12 at or above; cache $0.50 / $1.00 | flagship, knowledge cutoff May 2026 | official | high; canon output unsupported |
| `beam-free` | reflection.ai/beam-model-card + pi.dev route | 1,048,576 | 131,072 route; default `max_tokens` 32,768 | max/xhigh/high/medium/low, default max, reasoning mandatory | $0 route; vendor price NOT VERIFIED | current | official + route | high for limits |
| `iceman-contributor-free` | pi.dev/models/opencode-go/iceman-contributor-free | 262,144 | 131,072 | reasoning yes; levels NOT FOUND | $0 route | stealth codename, lab undisclosed | route catalog only | low |
| `gemini-4-argon` | aistudio.google.com/docs/models/gemini-4-argon + pricing + thinking | 1,048,576 unified | 65,536 default; 32,768 non-streaming; up to 1,048,576 long decode | low/medium/high, default medium | $2 / $10 until 2026-11-30, then $4 / $20 | stable | official | high |

## Contradictions and unknowns

- `grok-4.7`: canon carries 500K max output, but the xAI model page documents 500,000 context and no max-output figure. Treat the canon output cell as UNSUPPORTED until an API reference or live probe settles it.
- `qwen3.8-flash`, `qwen3.7-plus`, `qwen3.8-max`: Alibaba documents thinking mode but no named effort values. The canon effort cells for these rows are UNSUPPORTED. `qwen4-max` is the only Qwen row with published low/high/xhigh mappings.
- Binary-unit labels are not contradictions: 131K = 128Ki, 66K = 64Ki, 262K = 256Ki, 1049K = 1M. GLM, MiMo, StepFun, Hy and LongCat differences are convention, not disagreement. Gemini's 33K route cell maps to the 32,768 non-streaming cap.
- Time-bound prices: `gemini-4-argon` doubles on 2026-12-01; LongCat promotional prices are not backed by a recoverable vendor pricing page. Any canon price cell must carry the date.
- Availability caveats: `kimi-k2.7-code` is closed to new users; `minimax-m3` has thinking off by default; `longcat-2.0` is absent from the current supported list; `hy4-flash-free`, `beam-free` and `iceman-contributor-free` are $0 OpenCode Go channels rather than vendor SKUs.
- 27 fields remain UNKNOWN, mostly max output and named effort levels for MiMo, MiniMax, Tencent Hy, LongCat and iceman, plus prices for StepFun, Tencent Hy and MiMo.

## Relevance to the pending canonical decisions

- 32K output floor: every vendor that publishes a max output is at or above 32,768. The floor is only touched, not cleared, by `gemini-4-argon` non-streaming and `beam-free` default `max_tokens`; both need an explicit raised output budget.
- Long-output headroom: Kimi up to 1,048,576, LongCat-2.5 262,144, Qwen4-Max thinking 262,144, GLM/MiMo/Gemini long decode about 131K, Beam 131K, Hy3 131K. This supports using a direct provider route where the gateway route caps output.
- Control roles: mandatory-reasoning vendors cannot run `off`. `gemini-4-argon` publishes low/medium/high and 65,536 streaming output, making it a credible opposite-provider control candidate; gateway entitlement and quota still require live verification.
- Do not treat this research as a recommendation application. Canonical changes remain separate work units.

## Unverified / blocked

Vendor prices for StepFun, Tencent Hy and Reflection were not read. LongCat-2.0 limits, `grok-4.7` max output and `iceman` model identity remain unverified. The Reddit body is behind a JS challenge and is excluded; the two X posts are prior BrowserOS observations and are WEAK promotional signals only. No artificialanalysis per-model rows for these 24 ids were opened in this pass, so no independent benchmark number is claimed here.
