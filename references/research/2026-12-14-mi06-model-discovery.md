# MI-06 — Current and deprecated model discovery

Date/access: 2026-12-14. Map #272, ticket #278. Method: PiWorkflow wave-1
agent (run 8e680892-d17e-4f6f-8e7c-2421d875d196) retrieved pi.dev provider
endpoints (the exact URLs `scripts/catalog.mjs:5,11` fetches), the OpenCode Go
native catalog, CommandCode registry/provider docs, and official
OpenAI/Google/Claude/Xiaomi pages; local caches read directly. Limitations:
`node scripts/catalog.mjs --json` and `pi --list-models` NOT RUN in that
session (no shell exposed there); CommandCode and OpenCode Go retrievals were
display-truncated in the middle sections; full agent enumeration is in the
workflow result. Parent re-verified headline counts against local files where
noted below. Funnel stages 5-10 (enabled/entitled/inference/quota/financial/
capability) are UNKNOWN or NOT RUN for every candidate — no inference was run.

## Corrigendum MI-R02 (2026-12-14, consolidation)

MI-15 defect: this artifact named domains/publishers only (0 https URLs).
Repair: `research_status` discovery is `blocked_by_policy` (hosted-keyless
off, not bypassed); direct HTTP re-fetch on 2026-12-14. URLs below are
recovered only from exact fragments in this artifact, from
`scripts/catalog.mjs`'s fetch template, or from the `mi06-*` source-index
ids added by MI-12, and each returned HTTP 200 on re-fetch unless stated.
Everything not listed here stays UNVERIFIED at artifact level.

Recovered URLs:
- Pi provider catalogs: `https://pi.dev/api/models/providers/{provider}`
  (template in `scripts/catalog.mjs`; per-provider pages as in mi07).
  Re-fetched `.../providers/google` 200: both `gemini-4-argon` and
  `gemini-4-carbon` still listed, no deprecated flag in the entry.
- OpenCode Go native catalog: `https://opencode.ai/inference/go/v1/models`
  (200). Current-content check: `glm-5.2` ABSENT, `glm-5.3` present;
  `beam-free` ABSENT, `beam-contributor` present. Standing: REMOVED in the
  current catalog (actual today); the removal date is UNKNOWN — a catalog
  snapshot does not prove when removal happened.
- OpenAI models: `https://developers.openai.com/api/docs/models` (200).
- Google models/deprecations: `https://ai.google.dev/gemini-api/docs/models`
  and `https://ai.google.dev/gemini-api/docs/deprecations#gemini-4-models`
  (200; content checked, see Argon below; base path also recorded in mi07,
  the `#gemini-4-models` anchor verified on the live page itself).
- Anthropic models: `https://platform.claude.com/docs/en/models/overview` (200).
- Xiaomi MiMo deprecations: `https://mimo.mi.com/docs/en-US/updates/deprecate`
  (200; content checked, see MiMo below).

Deprecation standing after re-fetch (announced != retired):
- Gemini Argon: ANNOUNCED deprecation VERIFIED — Google: "deprecated.
  Effective December 15, 2026, it will no longer be available to select in
  Google AI Studio. API requests automatically route to gemini-4-carbon."
  As of the 2026-12-14 fetch it was still listed (Google models page and
  pi.dev), so it was NOT yet retired at access time; Pi listing is not
  evidence of continued availability after 2026-12-15.
- MiMo V2.5 / V2.5 Pro: RETIRED VERIFIED — Xiaomi page: "retired on
  Oct 21, 2026, at 10:00 (UTC+8), and their model IDs no longer work";
  replacement is the V2.6 series.
- GLM-5.2 / beam-free on OpenCode Go: REMOVED in current catalog (above);
  removal date UNKNOWN. CommandCode listing status: UNVERIFIED here.

Explicit downgrades: CommandCode registry/deals enumeration, the OpenAI
flagship-section specifics, the Google shutdown list beyond Argon, and
the MARKET-ANNOUNCED watchlist had no in-artifact path and remain
UNVERIFIED at artifact level (traceable via mi07/source-index `mi06-*`
ids where those record a URL). The local gateway-cache path cited below
remains local-file evidence, not a URL.

## Pi registry (pi.dev, HTTP 200, 2026-12-14)

- openai-codex (11): gpt-5.6-luna/sol/terra, gpt-6-astra, gpt-6-luna, gpt-6-sol,
  gpt-6.1-sol/terra, gpt-6.2-astra/sol, gpt-6.3-astra (NEW vs 2026-12-08).
  Official OpenAI models page confirms 6.3-astra ($8/$40, 1.05M/128K), 6.2-sol,
  6.1-terra, 6-luna on the retrieved flagship section.
- anthropic (16): claude-fable-5/-5-1/-5-2, haiku-4-5 (+20251001), haiku-5-5,
  opus-4-5 (+20251101)/4-6/4-7/4-8/5/5-5, sonnet-4-6/5/5-5. Native entitlement
  unavailable locally (OAuth expired per provider-index); gateway path UNKNOWN.
- google (24): gemini-2.5-flash/-lite/pro, 3-flash-preview, 3.1-flash-lite,
  3.1-pro-preview(+customtools), 3.5-flash/-lite, 3.6/3.7/3.8-flash,
  4-argon/-carbon/-hydrogen/-neon, deep-research previews, robotics-er-2-preview,
  gemma-4-26b/31b, *-latest aliases.
- opencode-go via Pi (32+): incl. deepseek-v4-pro, deepseek-v4.1-flash,
  glm-5.3/-flash, glm-5.4, gpt-5.6-luna, gpt-6-luna, grok-4.7, hy4/-flash,
  kimi-k3, longcat-2.5, mimo-v2.6-flash/pro, minimax-m3/m3.1-flash/m4,
  muse-ember-1.1-free (NEW), muse-spark-1.2/1.3-contributor, qwen3.7-plus,
  qwen3.8-flash/max, qwen4-max, step-5, subq-savant-1.4-free, beam-contributor.

## OpenCode Go native catalog (verified rows)

deepseek-v4.1-flash (monthly_usage $100/$200/$105, efforts low/high/max),
deepseek-v4-pro ($15/$60/$20), glm-5.3 ($200/$400/$205, featured), glm-5.4,
grok-4.7, hy4-flash ($100/$200, featured), minimax-m4 ($15/$60),
muse-spark-1.2/1.3-contributor ($60/$120, limited_regions=true, training=true),
beam-contributor ($0, limited_regions=true), subq-savant-1.4-free ($0, beta,
limited_regions=true), muse-ember-1.1-free ($0 limited-time, limited_regions=true).
limited_regions=true ⇒ Italy availability UNKNOWN (no region list retrieved).

## Local gateway cache (stage 4 only)

`/root/.pi/agent/cliproxyapi-models.json`: ~200 ids incl. namespaced long tail
(moonshotai/, Qwen/, xai/, meta/, tencent/, zai-org/, thinkingmachines/, …),
gpt-5.5, gpt-5.3-codex, effort-suffixed aliases (gemini-4-hydrogen-xhigh,
gpt-6-luna-decision). Cache presence proves nothing about entitlement,
inference or quota (MI-01). Registered maxTokens in cache (up to 4.19M) are
NOT wire limits: wire budget remains 16384 for cliproxyapi (MI-01/G1).

## Command Code (docs retrieved 2026-12-14)

Deals/free: deepseek-v4.1-flash, glm-5.3-flash, ling-3.1-flash,
glm-5.3, minimax-m3 (2x), glyph-cluster:free (1000/day), crux-alpha:free
(400/day), flint-v1.1:free (1000/day), beam-contributor:free (1000/day),
muse-ember-1.1:free (free until Dec 15, no daily limit). Registry sections
retrieved: Qwen, Amazon ergo-1.0, Subquadratic, Tencent hy3-paid/hy4 family,
ThinkingMachines inkling family, xAI grok-4.5/4.6/4.7, Xiaomi mimo-v2.6,
Z AI GLM-5..5.4, TypeSafe jev. Middle sections truncated ⇒ enumeration partial.

## Deprecated / retired (provider-scoped)

- mimo-v2.5-pro, mimo-v2.5 (2026-10-21); mimo-v2-pro/omni/flash/tts (2026-06-30)
  → mimo-v2.6 successors. Official Xiaomi deprecation page retrieved.
- gemini-4-argon: Google deprecated effective 2026-12-15, auto-routes to
  gemini-4-carbon — while Pi still lists it current (CONFLICT C1).
- Shutdown (Google previous models, not Pi-listed): gemini-2.0-flash/-lite,
  3.1-flash-lite-preview, 3-pro-preview, robotics-er-1.6-preview,
  2.5-computer-use-preview. lyria-realtime-exp shutdown 2026-12-15.
- glm-5.2 deprecated ON OPENCODE GO ONLY (410; CommandCode still lists it) → glm-5.3.
- beam-free removed on OpenCode Go → beam-contributor. kimi-k2.7-code status
  UNKNOWN (stale Nov evidence, not re-retrieved).

## MARKET-ANNOUNCED watchlist (not Pi-listed, entitlement NOT inferred)

OpenAI: gpt-6-cyber, gpt-5.6-cyber, gpt-rosalind-research, gpt-image-2.6/2.5,
gpt-live/realtime/transcribe families. Google: gemini-4-live/-translate,
3.8-live/-tts, nano-banana images, antigravity-preview-09-2026 (chat-relevant).
Preserved research-only; most are non-chat modalities.

## Conflicts

C1 argon current-in-Pi vs deprecated-at-Google (eff. 2026-12-15). C2 GLM-5.2
provider-scoped deprecation. C3 count discontinuity 2026-12-08 (52 ids) vs
2026-12-14 cache (~200 ids) — mechanism unverified. C4 registered vs wire
maxTokens. C5 effort-suffixed ids are gateway aliases (base id + effort), not
standalone models (source-index verdict).

## Would settle the unknowns

Read-only `pi --list-models` + `node scripts/catalog.mjs --json` (stages 3–5,
dated), operator-authenticated gateway GET /v1/models (cache vs live), and
MI-04/MI-07 probes under authorization (stages 6–10). Italy availability for
limited_regions models remains UNKNOWN until a region list or an Italy-account
probe is retrieved.
