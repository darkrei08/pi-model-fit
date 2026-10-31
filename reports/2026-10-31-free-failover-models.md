# Non-proxy failover route for the HA matrix (2026-10-31)

## Decision

Exactly one route joins the tracked failover matrix: `opencode-go/gpt-6-luna`, added as the first non-proxy slot in six of seven HA groups. It is written as a bare `provider/model` id with no `:effort` suffix, matching the form adopted in `darkrei08/dotenv#94`. A suffixed entry never resolves: `resolveGroupEntryModel` passes the remainder of the id verbatim to `registry.find`, which compares `model.id === id` exactly, so `provider/model:effort` is inert and silently drops out of the chain. Every other candidate in the two catalogs is rejected below. The change is a transport-independence change, not a capability change: it carries a model family already trusted inside each chain over a provider that does not share the local CLIProxyAPI process.

Tracked matrix after the change (`pi/agent/ha-failover.example.json` in the dotenv repository):

| Group | Entries (added entry in bold) |
| --- | --- |
| development | cliproxyapi/gpt-5.6-luna, cliproxyapi/gpt-6-luna, cliproxyapi/gemini-3.8-flash-high, **opencode-go/gpt-6-luna**, opencode-go/deepseek-v4.1-flash, cliproxyapi/claude-sonnet-4-6 |
| testing | cliproxyapi/gpt-5.6-luna, cliproxyapi/gpt-6-luna, cliproxyapi/gemini-3.8-flash-high, **opencode-go/gpt-6-luna**, opencode-go/deepseek-v4.1-flash, cliproxyapi/claude-sonnet-4-6 |
| reviewer | cliproxyapi/claude-opus-4-6-thinking, cliproxyapi/gpt-6-luna, cliproxyapi/gemini-3.8-flash-high, **opencode-go/gpt-6-luna**, opencode-go/deepseek-v4.1-flash, cliproxyapi/claude-sonnet-4-6 |
| fast | cliproxyapi/claude-sonnet-4-6, cliproxyapi/gpt-6-luna, cliproxyapi/gemini-3.8-flash-high, **opencode-go/gpt-6-luna**, opencode-go/deepseek-v4.1-flash |
| research | cliproxyapi/gemini-3.8-flash-high, cliproxyapi/gpt-6-luna, **opencode-go/gpt-6-luna**, opencode-go/deepseek-v4.1-flash, cliproxyapi/claude-sonnet-4-6 |
| scout | cliproxyapi/gemini-3.8-flash-high, cliproxyapi/gpt-6-luna, **opencode-go/gpt-6-luna**, opencode-go/deepseek-v4.1-flash |
| summary | unchanged: cliproxyapi/gemini-3.5-flash-lite, cliproxyapi/gemini-3.8-flash-high, cliproxyapi/gpt-6-luna, opencode-go/deepseek-v4.1-flash |

Placement rationale:

- development, testing, fast, reviewer: inserted directly before the existing `opencode-go/deepseek-v4.1-flash` entry, so the non-proxy block stays contiguous and the gpt route is tried before the deepseek route.
- research, scout: inserted as the first non-proxy entry (position 3), because no proxy-independent Gemini route exists; the only redundancy available there is the gpt twin.
- summary: rejected. It already survives proxy loss on a cheaper non-proxy route with 384K output; a 128K-output gpt twin adds allowance spend without adding summarizer capability.

Role primaries are unchanged in all seven groups. No role binding, `enabledModels` entry or effort map changes: the added entry is a failover slot, not a primary. One canonical alias names it, `opencode-luna` in `pi/agent/pi-extensible-workflows/settings.json`, because the dotenv review rules allow an OpenCode Go direct route only where a canonical alias or the default names it.

## Catalog evidence (re-verified 2026-10-31)

`pi --list-models` (credential-filtered, 101 rows) versus the cached store `~/.pi/agent/models-store.json`:

| Provider | Live rows | Store rows |
| --- | --- | --- |
| cliproxyapi | 24 | n/a (not in store) |
| opencode-go | 33 | 30 |
| workflow | 44 | n/a |
| total | 101 | n/a |

Live-only OpenCode Go ids (three, absent from the store): `gemini-4-argon-contributor`, `longcat-2.5-preview-free`, `minimax-m3.1-flash-free`. Model-id fields carry no `:effort` suffix in either source (0 of 101 live ids contain `:`).

Candidate versus the route it displaces in the same allowance pool:

| Route | Context | Max output | Input / output per 1M | High effort |
| --- | --- | --- | --- | --- |
| opencode-go/gpt-6-luna | 1.05M | 128K | 0.10 / 0.50 (cache read 0.01) | mapped |
| opencode-go/deepseek-v4.1-flash | 1M | 384K | 0.15 / 0.60 (cache read 0.003) | mapped |

The gpt route is 33% cheaper on input and 17% cheaper on output at the Go allowance rate, at the cost of 8x less max output and no cache-read advantage worth claiming at these token counts.

## Liveness evidence

Probes were run during the approving review of the same day, with a single-prompt completion per route:

| Route | Result |
| --- | --- |
| cliproxyapi/gpt-6-luna:high | answered OK |
| opencode-go/gpt-6-luna:high | answered OK |
| opencode-go/deepseek-v4.1-flash:high | answered OK |
| openai-codex/gpt-6-luna:high | `Use /login` |
| anthropic/claude-opus-4-6:high | `Use /login` |

Reachability in this report means an answer, not catalog presence. Catalog presence is recorded above only as a visibility fact.

## Blocker: suffixed entry ids do not resolve

`pi-high-availability` resolves a group entry with `resolveGroupEntryModel`, which slices `entryId` at `/` and passes the remainder verbatim to `registry.find(provider, modelId)`; `ModelRegistry.find` reaches `pi-ai` `models.js`, which matches `model.id === id` exactly. `registry.getAll()` fallback is provider-only. Nothing strips `:level`.

Consequences, verified against source and one runtime log:

- All seven pre-existing tracked entries originally carried `:off|:medium|:high`, so the fallback chain as written did not resolve on lookup. Session `2026-10-24T14-17-48` records `[HA] Entry cliproxyapi/gpt-6-astra:medium: model not found in registry (even after credential switch)` followed by `all fallback options exhausted`.
- `darkrei08/dotenv#94` fixes this on the matrix side by dropping suffixes from every entry, so the six insertions are written bare and do resolve on lookup; the effort level is carried by the alias and effort map instead of the entry id. The resolver defect remains upstream, which is why the entry ids stay bare here rather than gaining a working suffix.

`enabledModels` is not a gate: session validation checks model auth only, and `--list-models` reports credential-filtered availability, which is why 33 OpenCode Go ids are listed while the live settings enable two.

The preflight matrix's `state: reachable` is catalog visibility, and `chooseFallback` only fires when the current entry is not catalog-visible, so preflight never selects this or any other route. It is not liveness evidence.

## Rejected

- `anthropic/*`, `openai-codex/*`: not Pi-listed today and probed `Use /login`. The HA credential store holds its own tokens, injected only during failover, and the Anthropic access tokens expired between 2026-09-23 and 2026-10-05. No ad-hoc credential exceptions.
- `google/*`, `google-antigravity/*`: no `google` credential in `auth.json`; `google-antigravity` reports a sentinel oauth with zero models. Unroutable.
- `opencode-go/deepseek-v4-pro`: same vendor, same api_key, same allowance pool as the deepseek entry already present, ZDR ends today and peak pricing doubles. No new failure domain.
- `gemini-4-argon` (both providers), `beam-free`, `iceman-contributor-free`, `muse-spark-*-contributor`: time-limited, region-limited or data-training promotions. A terminal entry that is guaranteed to fail masks the exhausted state instead of recovering from it, and a paid contributor route is not free failover.
- `glm-5.3`, `glm-5.3-flash`, `kimi-k3*`, `qwen3.8-*`, `grok-4.7`, `minimax-m3*`, `claude-haiku-5-5`, `gpt-oss-120b-medium`, `gpt-6-sol`, `gpt-6-astra`: Pi-listed and stable, but the available reports carry price and context only, with no capability evidence and no existing chain position to inherit. There is nothing to justify a failover slot.

## Open items

1. Suffix resolution: the matrix now writes entries without a suffix (`darkrei08/dotenv#94`), which is the adopted workaround. The upstream fix is still wanted so a suffix can carry the thinking level instead of a separate effort map; until it lands, a suffixed entry stays inert.
2. `openai-codex/gpt-6-luna`: the highest-value future addition (independent provider, token valid to 2026-11-02) and the only rejection that is purely evidentiary. Reopen after a real `pi` login.
3. reviewer still depends on the local proxy for its Opus primary; a second proxy-independent reviewer route needs capability data the catalogs do not contain.

## Not verified

- No end-to-end failover was triggered; suffix resolution is proven from source and one historical runtime log, not from a fresh failure.
- The codex token was not refreshed, and proxy upstream account health was not probed.

## Delivery state

The dotenv side is pushed and open as `darkrei08/dotenv#94` (`fix/model-alias-matrix-sync`), with the bare-id matrix in `pi/agent/ha-failover.example.json`; the matrix test and `check-config.sh` pass there. The GGA hub's fourth-round objection to the matrix test's provider allowlist still stands unapplied, because restricting it to `cliproxyapi` would reject the tracked `opencode-*` aliases this matrix depends on.
