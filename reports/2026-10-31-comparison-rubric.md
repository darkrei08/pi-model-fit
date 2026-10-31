# Model Evaluation Rubric & Operational Verification

Practical measurement rubric for routing models in local workflows (<1h per test).

## 1. Measurement Tiers & Epistemic Limits

| Tier | Observables | Proves | Cannot Prove |
|---|---|---|---|
| **Vendor-Published** | Nominal window ($C$), list price, peak tok/s, benchmark scores. | API contract baseline. | Task completion, effective recall, stability under load. |
| **Gateway-Observable** | Cache read ratio, 429 rate, TTFT, latency, HTTP status. | Transport health, caching efficiency, backoff conformance. | Output correctness, schema validity, task success. |
| **Task-Run Revealed** | Schema parse errors, `git apply` fidelity, needle recall, test pass rate. | Operational fitness on repo edits and tool calls. | Generalizability to unseen codebases or upstream drift. |

## 2. Measurable Parameter Categories

| # | Parameter | Tier | Routing Decision | Local Measurement (<1h) | Routing Threshold | Community Evidence |
|---|---|---|---|---|---|---|
| 1 | **Tool Schema Strictness** | Task | Relegate to non-tool role (`summarizer`). | 50 mock calls with nested JSON schema. | Syntax/parse error >2% | SGLang #42260, Claude Code #82821 |
| 2 | **Effective Context Window** | Task | Cap context; set compaction trigger. | Needle probe across 16k–128k depth. | Recall <95% caps window at depth $C_e$ (<=64k) | Claude Code #42542, Kilo.ai (Feb 2025) |
| 3 | **Prompt Cache Hit Rate** | Gateway | Disqualify from developer; freeze prefix. | Ratio of `cache_read` to `prompt_tokens` (5 edits). | Hit rate <75% | Claude Code #49038, Cline #13667 |
| 4 | **TTFT & Latency** | Gateway | Route interactive (`developer`) vs batch. | `curl` measuring TTFT & tok/s (10 calls). | TTFT >3s or <25 tok/s routes to batch | Artificial Analysis (2025) |
| 5 | **Transient 429 & Backoff** | Gateway | Serialize queue vs agent fan-out. | 5 concurrent calls; check 429s & `Retry-After`. | >5% 429s without valid `Retry-After` serializes queue | Claude Code #68968, Codex #42685 (Jan 2025) |
| 6 | **Gateway Error Integrity** | Gateway | Strip client headers or invalidate route. | Probe calls with experimental headers. | HTTP 429 on invalid client header drops route | 9router #4138, Anthropic Docs (Feb 2025) |
| 7 | **Reasoning Efficiency** | Task | Cap alias effort (`low`/`medium`/`high`). | 20 coding tasks at low vs high reasoning. | Pass gain <5% with >2x CoT tokens clamps to `low` | arXiv:2506.04210, ThinkMind (2025) |
| 8 | **Patch & Diff Fidelity** | Task | Assign `editor` (diffs) vs `architect`. | Apply 20 generated diffs with `git apply`. | Diff failure >5% restricts to planner | Aider Polyglot, Aider Architect (2024) |
| 9 | **Defensive Refusal Rate** | Task | Exclude from `security`/refactoring. | 10 CVE fix and safe AST rewrite prompts. | Refusal rate >0% on safe code disqualifies | Pliny / Security community (2024–2025) |
| 10 | **Cost per Resolved Unit** | Vendor + Gateway | Select primary vs fallback alias. | Real cost per passing task from run logs. | Cost >3x for identical pass rate switches alias | Aider Architect Mode (Sep 2024) |

## 3. Misleading Vendor Signals

| Signal | Claimed vs Real | Operational Consequence | Dated Source |
|---|---|---|---|
| **Advertised vs Effective Context** | 1M–2M window claimed; recall drops and tool results are silently wiped at 32k–64k (`[Old tool result content cleared]`). | Trigger compaction at verified limit ($C_e \le 64\text{K}$), ignoring nominal window. | Claude Code #42542 (Feb 2025); Kilo.ai (Feb 2025); NoLiMa (Feb 2025). |
| **Effort Without Gain (Overthinking)** | Scaled reasoning claimed to improve code; standard coding saturates and extra CoT burns tokens without gain. | Default to `low`/`medium` reasoning; raise only when lower effort fails in evidence. | arXiv:2506.04210 (Feb 2025); ThinkMind (Jan 2025). |
| **Misdirected Provider Errors** | HTTP 429 returned for malformed client/billing headers rather than genuine rate limits. | Avoid blind retries on client bugs; strip unsupported proxy headers. | 9router #4138 (Feb 2025); Anthropic API Docs (Feb 2025). |
