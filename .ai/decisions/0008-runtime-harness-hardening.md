# 0008 - Runtime harness hardening (CP-R04, #222)

Status: accepted, delivered on the CP-R04 worktree branch (not yet merged).

## Context

CP-R02 (#212) and CP-R03 (#213) harnesses duplicated runtime discovery with
lexicographic release sorting, leaked temp dirs and `PI_VCC_CONFIG_PATH`, and
encoded upstream defects (cliproxyapi provider 1.5.1 resolving compaction
settings without the model, upstream router-for-me/pi-cliproxyapi-provider#62)
as if they were contracts. The WebSocket-reset assertion reused state set by
the preceding overflow step, so a missing second callback still passed.

## Decision

- One shared resolver `scripts/lib/runtime-discovery.mjs`: numeric semver
  ordering of release dirs, `PI_RUNTIME_NM` override preserved verbatim,
  resolved Pi/pi-ai versions reported via TAP diagnostics, temp-dir cleanup
  and env preservation helpers. No mutable module state; `node --test`
  isolates harness files in subprocesses.
- Mandatory runtime mode: `PI_MODEL_FIT_REQUIRE_RUNTIME=1` turns a missing
  runtime into a failure in both harnesses. Ordinary `npm test` stays
  portable (skips). A dedicated `runtime` CI job in `.github/workflows/ci.yml`
  installs pinned Pi 1.10.0 + pi-vcc 0.13.1 + cliproxyapi 1.5.1 and runs both
  harnesses with the flag on every PR to `dev`.
- Defect vs contract separation: the no-model resolution is a version-pinned
  DEFECT-REPRO test (cliproxyapi <= 1.5.1); the desired with-model trigger
  (272000 window, 128000 override, trigger 144000) is a CONTRACT test that
  reports CONTRACT-BLOCKED while the pin holds and flips to conforming when
  the upstream fix lands. Wire-budget assertions are labelled CONTRACT,
  CONSISTENCY (expectation derived from `clampMaxTokensToContext` itself), or
  OBSERVED-DEFECT pins (negative maxTokens on the wire, anthropic-messages
  zero divergence).
- Egress honesty: harnesses state their guarantee boundary precisely —
  injected fetch / stubbed transport on exercised paths only, no general
  network-block claim.

## Consequences

- Upstream fixes are detected as FIXED-DETECTED / pin flips, not regressions.
- CI cannot silently skip runtime coverage on PRs to `dev`; the pinned
  installs make the gate reproducible.
