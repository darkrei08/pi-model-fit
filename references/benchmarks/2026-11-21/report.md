# Full model x effort benchmark report - 2026-11-21

## Scope

- Matching types were fixed before measurement in `matching-types.md`, using only `references/rubric.md:3-13`.
- Model ids and effort values came only from `references/gateway-sync/2026-11-21/catalog.json`: 37 models, 159 model x effort cases.
- Four uniform tasks were run on every case with the same command shape, 45 s timeout, no tools, no session and the CLIProxyAPI provider extension.
- No existing configuration was modified.

## Results

| Route | Effort | exact | code | review | summary | Passes | Median s | Tokens | Cost |
|---|---|---|---|---|---|---:|---:|---:|---:|
| `cliproxyapi/beam-free` | high | PASS | PASS | PASS | PASS | 4/4 | 1.78 | 2275 | 0 |
| `cliproxyapi/beam-free` | low | PASS | PASS | PASS | PASS | 4/4 | 1.54 | 2160 | 0 |
| `cliproxyapi/beam-free` | medium | PASS | PASS | PASS | PASS | 4/4 | 1.44 | 2230 | 0 |
| `cliproxyapi/claude-opus-4-6-thinking` | off | FAIL | FAIL | FAIL | FAIL | 0/4 | 45.04 | UNKNOWN | UNKNOWN |
| `cliproxyapi/claude-sonnet-4-6` | off | FAIL | FAIL | FAIL | FAIL | 0/4 | 45.05 | UNKNOWN | UNKNOWN |
| `cliproxyapi/codex-auto-review` | high | PASS | PASS | PASS | FAIL | 3/4 | 2.46 | 1770 | 0.004268 |
| `cliproxyapi/codex-auto-review` | low | PASS | PASS | PASS | FAIL | 3/4 | 2.49 | 1742 | 0.003988 |
| `cliproxyapi/codex-auto-review` | max | PASS | PASS | PASS | FAIL | 3/4 | 2.46 | 1768 | 0.004248 |
| `cliproxyapi/codex-auto-review` | medium | PASS | PASS | PASS | PASS | 4/4 | 2.31 | 1768 | 0.004248 |
| `cliproxyapi/codex-auto-review` | xhigh | PASS | PASS | PASS | FAIL | 3/4 | 2.27 | 1796 | 0.004528 |
| `cliproxyapi/deepseek-v4-pro` | high | PASS | PASS | PASS | PASS | 4/4 | 4.33 | 2418 | 0.002041 |
| `cliproxyapi/deepseek-v4-pro` | low | FAIL | PASS | PASS | PASS | 3/4 | 6.24 | 2034 | 0.001698 |
| `cliproxyapi/deepseek-v4-pro` | medium | PASS | PASS | PASS | PASS | 4/4 | 3.92 | 2375 | 0.001956 |
| `cliproxyapi/deepseek-v4.1-flash` | high | PASS | PASS | PASS | PASS | 4/4 | 1.65 | 2035 | 0 |
| `cliproxyapi/deepseek-v4.1-flash` | low | PASS | PASS | PASS | PASS | 4/4 | 1.65 | 2099 | 0 |
| `cliproxyapi/deepseek-v4.1-flash` | medium | PASS | PASS | PASS | PASS | 4/4 | 1.62 | 2015 | 0 |
| `cliproxyapi/gemini-3-flash` | high | FAIL | FAIL | FAIL | FAIL | 0/4 | 14.91 | 0 | 0 |
| `cliproxyapi/gemini-3-flash` | low | FAIL | FAIL | FAIL | FAIL | 0/4 | 45.03 | UNKNOWN | UNKNOWN |
| `cliproxyapi/gemini-3-flash` | medium | FAIL | FAIL | FAIL | FAIL | 0/4 | 14.75 | 0 | 0 |
| `cliproxyapi/gemini-3-flash` | minimal | FAIL | FAIL | FAIL | FAIL | 0/4 | 14.78 | 0 | 0 |
| `cliproxyapi/gemini-3.1-flash-image` | high | FAIL | FAIL | FAIL | FAIL | 0/4 | 45.05 | UNKNOWN | UNKNOWN |
| `cliproxyapi/gemini-3.1-flash-image` | minimal | FAIL | FAIL | FAIL | FAIL | 0/4 | 14.75 | 0 | 0 |
| `cliproxyapi/gemini-3.1-flash-lite` | high | FAIL | FAIL | FAIL | FAIL | 0/4 | 45.05 | UNKNOWN | UNKNOWN |
| `cliproxyapi/gemini-3.1-flash-lite` | low | FAIL | FAIL | FAIL | FAIL | 0/4 | 14.71 | 0 | 0 |
| `cliproxyapi/gemini-3.1-flash-lite` | medium | FAIL | FAIL | FAIL | FAIL | 0/4 | 29.2 | 0 | 0 |
| `cliproxyapi/gemini-3.1-flash-lite` | minimal | FAIL | FAIL | FAIL | FAIL | 0/4 | 14.76 | 0 | 0 |
| `cliproxyapi/gemini-3.5-flash-lite` | high | FAIL | FAIL | FAIL | FAIL | 0/4 | 14.76 | 0 | 0 |
| `cliproxyapi/gemini-3.5-flash-lite` | low | FAIL | FAIL | FAIL | FAIL | 0/4 | 45.05 | UNKNOWN | UNKNOWN |
| `cliproxyapi/gemini-3.5-flash-lite` | medium | FAIL | FAIL | FAIL | FAIL | 0/4 | 25.3 | 0 | 0 |
| `cliproxyapi/gemini-3.5-flash-lite` | minimal | FAIL | FAIL | FAIL | FAIL | 0/4 | 14.76 | 0 | 0 |
| `cliproxyapi/gemini-3.8-flash-high` | high | FAIL | FAIL | FAIL | FAIL | 0/4 | 38.95 | 0 | 0 |
| `cliproxyapi/gemini-3.8-flash-high` | low | FAIL | FAIL | FAIL | FAIL | 0/4 | 45.05 | UNKNOWN | UNKNOWN |
| `cliproxyapi/gemini-3.8-flash-high` | medium | FAIL | FAIL | FAIL | FAIL | 0/4 | 14.81 | 0 | 0 |
| `cliproxyapi/gemini-3.8-flash-tiered` | high | FAIL | FAIL | FAIL | FAIL | 0/4 | 41.24 | 0 | 0 |
| `cliproxyapi/gemini-3.8-flash-tiered` | low | FAIL | FAIL | FAIL | FAIL | 0/4 | 45.05 | UNKNOWN | UNKNOWN |
| `cliproxyapi/gemini-3.8-flash-tiered` | medium | FAIL | FAIL | FAIL | FAIL | 0/4 | 14.79 | 0 | 0 |
| `cliproxyapi/go/beam-free` | high | PASS | PASS | PASS | PASS | 4/4 | 1.64 | 2176 | 0 |
| `cliproxyapi/go/beam-free` | low | PASS | PASS | PASS | PASS | 4/4 | 2.04 | 2190 | 0 |
| `cliproxyapi/go/beam-free` | medium | PASS | PASS | PASS | PASS | 4/4 | 1.54 | 2185 | 0 |
| `cliproxyapi/go/deepseek-v4-pro` | high | FAIL | PASS | PASS | PASS | 3/4 | 4.62 | 2399 | 0 |
| `cliproxyapi/go/deepseek-v4-pro` | low | FAIL | PASS | PASS | PASS | 3/4 | 4.83 | 2039 | 0 |
| `cliproxyapi/go/deepseek-v4-pro` | medium | PASS | PASS | PASS | PASS | 4/4 | 5.7 | 2275 | 0 |
| `cliproxyapi/go/deepseek-v4.1-flash` | high | PASS | PASS | PASS | PASS | 4/4 | 1.69 | 2031 | 0 |
| `cliproxyapi/go/deepseek-v4.1-flash` | low | PASS | PASS | PASS | PASS | 4/4 | 1.92 | 2029 | 0 |
| `cliproxyapi/go/deepseek-v4.1-flash` | medium | PASS | PASS | PASS | FAIL | 3/4 | 1.75 | 2005 | 0 |
| `cliproxyapi/go/iceman-contributor-free` | high | PASS | PASS | PASS | PASS | 4/4 | 2.36 | 2066 | 0 |
| `cliproxyapi/go/iceman-contributor-free` | low | PASS | PASS | PASS | PASS | 4/4 | 3.69 | 2228 | 0 |
| `cliproxyapi/go/iceman-contributor-free` | medium | PASS | PASS | PASS | PASS | 4/4 | 2.75 | 2044 | 0 |
| `cliproxyapi/gpt-5.6-luna` | high | PASS | PASS | PASS | FAIL | 3/4 | 2.08 | 1745 | 0.000415 |
| `cliproxyapi/gpt-5.6-luna` | low | PASS | PASS | PASS | FAIL | 3/4 | 2.3 | 1747 | 0.000417 |
| `cliproxyapi/gpt-5.6-luna` | max | PASS | PASS | PASS | FAIL | 3/4 | 2.59 | 1821 | 0.000506 |
| `cliproxyapi/gpt-5.6-luna` | medium | PASS | PASS | PASS | FAIL | 3/4 | 2.24 | 1763 | 0.000437 |
| `cliproxyapi/gpt-5.6-luna` | xhigh | PASS | PASS | PASS | FAIL | 3/4 | 2.42 | 1768 | 0.000443 |
| `cliproxyapi/gpt-5.6-sol` | high | PASS | PASS | PASS | FAIL | 3/4 | 3.01 | 1744 | 0.008016 |
| `cliproxyapi/gpt-5.6-sol` | low | PASS | PASS | PASS | FAIL | 3/4 | 2.48 | 1743 | 0.007996 |
| `cliproxyapi/gpt-5.6-sol` | max | PASS | PASS | PASS | FAIL | 3/4 | 2.33 | 1745 | 0.008036 |
| `cliproxyapi/gpt-5.6-sol` | medium | PASS | PASS | PASS | FAIL | 3/4 | 2.64 | 1743 | 0.007996 |
| `cliproxyapi/gpt-5.6-sol` | ultra | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.44 | 0 | 0 |
| `cliproxyapi/gpt-5.6-sol` | xhigh | PASS | PASS | PASS | FAIL | 3/4 | 2.23 | 1743 | 0.007996 |
| `cliproxyapi/gpt-5.6-terra` | high | PASS | PASS | PASS | FAIL | 3/4 | 2.54 | 1740 | 0.00409 |
| `cliproxyapi/gpt-5.6-terra` | low | PASS | PASS | PASS | FAIL | 3/4 | 3.13 | 1742 | 0.004114 |
| `cliproxyapi/gpt-5.6-terra` | max | PASS | PASS | PASS | FAIL | 3/4 | 2.75 | 1739 | 0.004078 |
| `cliproxyapi/gpt-5.6-terra` | medium | PASS | PASS | PASS | FAIL | 3/4 | 2.58 | 1741 | 0.004102 |
| `cliproxyapi/gpt-5.6-terra` | ultra | FAIL | FAIL | FAIL | FAIL | 0/4 | 0.98 | 0 | 0 |
| `cliproxyapi/gpt-5.6-terra` | xhigh | PASS | PASS | PASS | FAIL | 3/4 | 2.36 | 1740 | 0.00409 |
| `cliproxyapi/gpt-6-astra` | high | PASS | PASS | PASS | PASS | 4/4 | 3.48 | 1748 | 0.02024 |
| `cliproxyapi/gpt-6-astra` | low | PASS | PASS | PASS | PASS | 4/4 | 3.31 | 1748 | 0.02024 |
| `cliproxyapi/gpt-6-astra` | max | PASS | PASS | PASS | FAIL | 3/4 | 6.51 | 1936 | 0.02964 |
| `cliproxyapi/gpt-6-astra` | medium | PASS | PASS | PASS | PASS | 4/4 | 3.37 | 1748 | 0.02024 |
| `cliproxyapi/gpt-6-astra` | ultra | FAIL | FAIL | FAIL | FAIL | 0/4 | 0.84 | 0 | 0 |
| `cliproxyapi/gpt-6-astra` | xhigh | PASS | PASS | PASS | FAIL | 3/4 | 4.42 | 1843 | 0.02499 |
| `cliproxyapi/gpt-6-chat-thinking` | high | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.42 | 0 | 0 |
| `cliproxyapi/gpt-6-chat-thinking` | low | FAIL | FAIL | FAIL | FAIL | 0/4 | 3.75 | 0 | 0 |
| `cliproxyapi/gpt-6-chat-thinking` | max | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.66 | 0 | 0 |
| `cliproxyapi/gpt-6-chat-thinking` | medium | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.6 | 0 | 0 |
| `cliproxyapi/gpt-6-chat-thinking` | xhigh | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.49 | 0 | 0 |
| `cliproxyapi/gpt-6-luna` | high | PASS | PASS | PASS | FAIL | 3/4 | 2.27 | 1758 | 0.000207 |
| `cliproxyapi/gpt-6-luna` | low | PASS | PASS | PASS | PASS | 4/4 | 2.16 | 1746 | 0.000201 |
| `cliproxyapi/gpt-6-luna` | max | PASS | PASS | PASS | FAIL | 3/4 | 3.66 | 1831 | 0.000244 |
| `cliproxyapi/gpt-6-luna` | medium | PASS | PASS | PASS | FAIL | 3/4 | 2.02 | 1744 | 0.0002 |
| `cliproxyapi/gpt-6-luna` | xhigh | PASS | PASS | PASS | FAIL | 3/4 | 1.99 | 1768 | 0.000212 |
| `cliproxyapi/gpt-6-sol` | high | PASS | PASS | PASS | PASS | 4/4 | 2.41 | 1749 | 0.004058 |
| `cliproxyapi/gpt-6-sol` | low | PASS | PASS | PASS | PASS | 4/4 | 2.5 | 1748 | 0.004048 |
| `cliproxyapi/gpt-6-sol` | max | PASS | PASS | PASS | PASS | 4/4 | 2.38 | 1748 | 0.004048 |
| `cliproxyapi/gpt-6-sol` | medium | PASS | PASS | PASS | PASS | 4/4 | 2.47 | 1748 | 0.004048 |
| `cliproxyapi/gpt-6-sol` | ultra | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.12 | 0 | 0 |
| `cliproxyapi/gpt-6-sol` | xhigh | PASS | PASS | PASS | FAIL | 3/4 | 2.31 | 1745 | 0.004018 |
| `cliproxyapi/gpt-6.1-sol` | high | PASS | PASS | PASS | PASS | 4/4 | 3.99 | 1790 | 0.004468 |
| `cliproxyapi/gpt-6.1-sol` | low | PASS | PASS | PASS | FAIL | 3/4 | 3.57 | 1746 | 0.004028 |
| `cliproxyapi/gpt-6.1-sol` | max | PASS | PASS | PASS | PASS | 4/4 | 7.18 | 2010 | 0.006668 |
| `cliproxyapi/gpt-6.1-sol` | medium | PASS | PASS | PASS | FAIL | 3/4 | 2.62 | 1746 | 0.004028 |
| `cliproxyapi/gpt-6.1-sol` | ultra | FAIL | FAIL | FAIL | FAIL | 0/4 | 0.83 | 0 | 0 |
| `cliproxyapi/gpt-6.1-sol` | xhigh | PASS | PASS | PASS | FAIL | 3/4 | 5.17 | 1870 | 0.005268 |
| `cliproxyapi/gpt-6.1-terra` | high | PASS | PASS | PASS | PASS | 4/4 | 2.41 | 1748 | 0.002024 |
| `cliproxyapi/gpt-6.1-terra` | low | PASS | PASS | PASS | FAIL | 3/4 | 2.46 | 1745 | 0.002009 |
| `cliproxyapi/gpt-6.1-terra` | max | PASS | PASS | PASS | FAIL | 3/4 | 5.35 | 1899 | 0.002779 |
| `cliproxyapi/gpt-6.1-terra` | medium | PASS | PASS | PASS | FAIL | 3/4 | 2.44 | 1745 | 0.002009 |
| `cliproxyapi/gpt-6.1-terra` | ultra | FAIL | FAIL | FAIL | FAIL | 0/4 | 0.94 | 0 | 0 |
| `cliproxyapi/gpt-6.1-terra` | xhigh | PASS | PASS | PASS | FAIL | 3/4 | 2.21 | 1745 | 0.002009 |
| `cliproxyapi/gpt-6.2-astra` | high | PASS | PASS | PASS | FAIL | 3/4 | 3.25 | 1748 | 0.016192 |
| `cliproxyapi/gpt-6.2-astra` | low | PASS | PASS | PASS | FAIL | 3/4 | 3.64 | 1748 | 0.016192 |
| `cliproxyapi/gpt-6.2-astra` | max | PASS | PASS | PASS | PASS | 4/4 | 6.95 | 2026 | 0.027312 |
| `cliproxyapi/gpt-6.2-astra` | medium | PASS | PASS | PASS | PASS | 4/4 | 3.29 | 1750 | 0.016272 |
| `cliproxyapi/gpt-6.2-astra` | ultra | FAIL | FAIL | FAIL | FAIL | 0/4 | 0.92 | 0 | 0 |
| `cliproxyapi/gpt-6.2-astra` | xhigh | PASS | PASS | PASS | FAIL | 3/4 | 3.54 | 1774 | 0.017232 |
| `cliproxyapi/gpt-6.2-sol` | high | PASS | PASS | PASS | PASS | 4/4 | 3.34 | 1751 | 0.004078 |
| `cliproxyapi/gpt-6.2-sol` | low | PASS | PASS | PASS | FAIL | 3/4 | 3.46 | 1748 | 0.004048 |
| `cliproxyapi/gpt-6.2-sol` | max | PASS | PASS | PASS | FAIL | 3/4 | 5.83 | 2018 | 0.006748 |
| `cliproxyapi/gpt-6.2-sol` | medium | PASS | PASS | PASS | PASS | 4/4 | 2.75 | 1754 | 0.004108 |
| `cliproxyapi/gpt-6.2-sol` | ultra | FAIL | FAIL | FAIL | FAIL | 0/4 | 0.88 | 0 | 0 |
| `cliproxyapi/gpt-6.2-sol` | xhigh | PASS | PASS | PASS | PASS | 4/4 | 2.79 | 1750 | 0.004068 |
| `cliproxyapi/gpt-image-1.5` | high | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.37 | 0 | 0 |
| `cliproxyapi/gpt-image-1.5` | low | FAIL | FAIL | FAIL | FAIL | 0/4 | 0.86 | 0 | 0 |
| `cliproxyapi/gpt-image-1.5` | max | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.33 | 0 | 0 |
| `cliproxyapi/gpt-image-1.5` | medium | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.13 | 0 | 0 |
| `cliproxyapi/gpt-image-1.5` | xhigh | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.48 | 0 | 0 |
| `cliproxyapi/gpt-image-2` | high | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.23 | 0 | 0 |
| `cliproxyapi/gpt-image-2` | low | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.26 | 0 | 0 |
| `cliproxyapi/gpt-image-2` | max | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.29 | 0 | 0 |
| `cliproxyapi/gpt-image-2` | medium | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.23 | 0 | 0 |
| `cliproxyapi/gpt-image-2` | xhigh | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.27 | 0 | 0 |
| `cliproxyapi/gpt-image-2.5` | high | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.29 | 0 | 0 |
| `cliproxyapi/gpt-image-2.5` | low | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.38 | 0 | 0 |
| `cliproxyapi/gpt-image-2.5` | max | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.52 | 0 | 0 |
| `cliproxyapi/gpt-image-2.5` | medium | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.4 | 0 | 0 |
| `cliproxyapi/gpt-image-2.5` | xhigh | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.38 | 0 | 0 |
| `cliproxyapi/gpt-image-2.5-flare` | high | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.54 | 0 | 0 |
| `cliproxyapi/gpt-image-2.5-flare` | low | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.42 | 0 | 0 |
| `cliproxyapi/gpt-image-2.5-flare` | max | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.35 | 0 | 0 |
| `cliproxyapi/gpt-image-2.5-flare` | medium | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.48 | 0 | 0 |
| `cliproxyapi/gpt-image-2.5-flare` | xhigh | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.36 | 0 | 0 |
| `cliproxyapi/gpt-image-2.5-sunburst` | high | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.25 | 0 | 0 |
| `cliproxyapi/gpt-image-2.5-sunburst` | low | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.24 | 0 | 0 |
| `cliproxyapi/gpt-image-2.5-sunburst` | max | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.57 | 0 | 0 |
| `cliproxyapi/gpt-image-2.5-sunburst` | medium | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.27 | 0 | 0 |
| `cliproxyapi/gpt-image-2.5-sunburst` | xhigh | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.22 | 0 | 0 |
| `cliproxyapi/gpt-image-2.6` | high | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.35 | 0 | 0 |
| `cliproxyapi/gpt-image-2.6` | low | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.73 | 0 | 0 |
| `cliproxyapi/gpt-image-2.6` | max | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.2 | 0 | 0 |
| `cliproxyapi/gpt-image-2.6` | medium | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.45 | 0 | 0 |
| `cliproxyapi/gpt-image-2.6` | xhigh | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.26 | 0 | 0 |
| `cliproxyapi/gpt-image-2.6-flare` | high | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.31 | 0 | 0 |
| `cliproxyapi/gpt-image-2.6-flare` | low | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.25 | 0 | 0 |
| `cliproxyapi/gpt-image-2.6-flare` | max | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.2 | 0 | 0 |
| `cliproxyapi/gpt-image-2.6-flare` | medium | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.36 | 0 | 0 |
| `cliproxyapi/gpt-image-2.6-flare` | xhigh | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.21 | 0 | 0 |
| `cliproxyapi/gpt-image-2.6-sunburst` | high | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.31 | 0 | 0 |
| `cliproxyapi/gpt-image-2.6-sunburst` | low | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.22 | 0 | 0 |
| `cliproxyapi/gpt-image-2.6-sunburst` | max | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.53 | 0 | 0 |
| `cliproxyapi/gpt-image-2.6-sunburst` | medium | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.31 | 0 | 0 |
| `cliproxyapi/gpt-image-2.6-sunburst` | xhigh | FAIL | FAIL | FAIL | FAIL | 0/4 | 1.35 | 0 | 0 |
| `cliproxyapi/gpt-oss-120b-medium` | high | FAIL | FAIL | FAIL | FAIL | 0/4 | 41.54 | 0 | 0 |
| `cliproxyapi/gpt-oss-120b-medium` | low | FAIL | FAIL | FAIL | FAIL | 0/4 | 45.05 | UNKNOWN | UNKNOWN |
| `cliproxyapi/gpt-oss-120b-medium` | max | FAIL | FAIL | FAIL | FAIL | 0/4 | 25.52 | 0 | 0 |
| `cliproxyapi/gpt-oss-120b-medium` | medium | FAIL | FAIL | FAIL | FAIL | 0/4 | 14.78 | 0 | 0 |
| `cliproxyapi/gpt-oss-120b-medium` | xhigh | FAIL | FAIL | FAIL | FAIL | 0/4 | 14.79 | 0 | 0 |
| `cliproxyapi/iceman-contributor-free` | high | PASS | PASS | PASS | PASS | 4/4 | 2.23 | 1971 | 0 |
| `cliproxyapi/iceman-contributor-free` | low | PASS | PASS | PASS | PASS | 4/4 | 3.38 | 2146 | 0 |
| `cliproxyapi/iceman-contributor-free` | medium | PASS | PASS | PASS | PASS | 4/4 | 3.38 | 2134 | 0 |

## Type to model + effort mapping

- scout: `cliproxyapi/gpt-6-luna:low` (required tasks passed, total 4/4, median 2.16 s, tokens 1746, cost 0.000201). Alternatives: `cliproxyapi/codex-auto-review:medium`, `cliproxyapi/gpt-6-sol:max`, `cliproxyapi/gpt-6.1-terra:high`, `cliproxyapi/gpt-6-sol:high`
- developer: `cliproxyapi/gpt-6-luna:xhigh` (required tasks passed, total 3/4, median 1.99 s, tokens 1768, cost 0.000212). Alternatives: `cliproxyapi/gpt-6-luna:medium`, `cliproxyapi/gpt-5.6-luna:high`, `cliproxyapi/gpt-6-luna:low`, `cliproxyapi/gpt-6.1-terra:xhigh`
- tests-expert: `cliproxyapi/gpt-6-luna:xhigh` (required tasks passed, total 3/4, median 1.99 s, tokens 1768, cost 0.000212). Alternatives: `cliproxyapi/gpt-6-luna:medium`, `cliproxyapi/gpt-5.6-luna:high`, `cliproxyapi/gpt-6-luna:low`, `cliproxyapi/gpt-6.1-terra:xhigh`
- reviewer: `cliproxyapi/gpt-6-luna:xhigh` (required tasks passed, total 3/4, median 1.99 s, tokens 1768, cost 0.000212). Alternatives: `cliproxyapi/gpt-6-luna:medium`, `cliproxyapi/gpt-5.6-luna:high`, `cliproxyapi/gpt-6-luna:low`, `cliproxyapi/gpt-6.1-terra:xhigh`
- researcher: `cliproxyapi/gpt-6-luna:low` (required tasks passed, total 4/4, median 2.16 s, tokens 1746, cost 0.000201). Alternatives: `cliproxyapi/codex-auto-review:medium`, `cliproxyapi/gpt-6-sol:max`, `cliproxyapi/gpt-6.1-terra:high`, `cliproxyapi/gpt-6-sol:high`
- architect-group: `cliproxyapi/gpt-6-luna:xhigh` (required tasks passed, total 3/4, median 1.99 s, tokens 1768, cost 0.000212). Alternatives: `cliproxyapi/gpt-6-luna:medium`, `cliproxyapi/gpt-5.6-luna:high`, `cliproxyapi/gpt-6-luna:low`, `cliproxyapi/gpt-6.1-terra:xhigh`
- summarizer: `cliproxyapi/gpt-6-luna:low` (required tasks passed, total 4/4, median 2.16 s, tokens 1746, cost 0.000201). Alternatives: `cliproxyapi/codex-auto-review:medium`, `cliproxyapi/gpt-6-sol:max`, `cliproxyapi/gpt-6.1-terra:high`, `cliproxyapi/gpt-6-sol:high`

## Reconciliation with the per-model effort rule

- Rule 3 in `matching-types.md` is authoritative for a type assignment: required tasks first, then median time, cost, tokens and id.
- Rule 4 is authoritative for the suitable effort of a single model: most passing tasks, then the same tie-breakers. For `gpt-6-luna` it selects `low` (4/4) over `xhigh` (3/4).
- Therefore `xhigh` appears as a type-specific choice for code/review/architect groups because it is faster on the required tasks, while `low` remains the general per-model effort. Both statements come from the same measurements and are not interchangeable.

## Proposed configuration change, not applied

- Apply type-specific efforts only after a human decision; this task does not change config.
- `cliproxyapi/codex-auto-review` is a catalog id but a non-general internal review route; the fixed ranking did not exclude it, so treat its presence in alternatives as a policy question, not a recommendation.

## Files

- Created: `matching-types.md`, `raw.jsonl`, `results.json`, `summary.json`, `summary.md`, `mapping.json`, `timeout-recheck.jsonl`, `report.md`.
- Modified outside this directory: `references/source-index.md`, `references/source-index.json`, `odd/tasks/sol-model-effort-benchmark-20261121.md`.

## Not verified

- 31 timeout observations remained after sequential recheck; they are classified as blocked, not as quality measurements.
- Missing token/cost values are reported as UNKNOWN, never as zero.
- The summary pass condition requires the literal word "gateway"; several valid one-sentence summaries used "CLIProxyAPI" instead and were marked FAIL by the fixed rule. Summarizer/researcher/scout mappings inherit this limitation.
- `ultra` is in the gateway catalog but not in the route normalizer; the CLI returned a custom-model warning and an error stop reason. It is recorded as a failed measured case.
- No capability beyond the four fixed prompts was measured: tools, long context, structured output and real repository work remain unverified.
- Official sites are saved in the source index as canonical inputs; Arena, X and unread Reddit bodies are marked NOT OPENED/NOT READ and excluded from evidence.
