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

- One shared resolver `scripts/lib/runtime-discovery.mjs`: full semver
  precedence of release dirs (release > prerelease, numeric prerelease
  identifiers compared numerically, build metadata ignored), a candidate
  release must satisfy ALL required probes (partial installs fall through
  to the next release), `PI_RUNTIME_NM` override preserved verbatim,
  resolved Pi/pi-ai versions reported via TAP diagnostics, temp-dir cleanup
  and env preservation helpers. No mutable module state; `node --test`
  isolates harness files in subprocesses.
- Mandatory runtime mode: `PI_MODEL_FIT_REQUIRE_RUNTIME=1` turns a missing
  runtime into a failure in both harnesses. Ordinary `npm test` stays
  portable (skips). A dedicated `runtime` CI job in `.github/workflows/ci.yml`
  installs pinned Pi 1.10.0 + pi-vcc 0.13.1 + cliproxyapi 1.5.1 (Pi also
  pinned into the providers prefix in the same install invocation, so
  pi-vcc peer resolution cannot float latest) and runs the runtime-
  discovery unit tests plus both harnesses with the flag on every PR to
  `dev`.
- Defect vs contract separation: the no-model resolution is a version-pinned
  DEFECT-REPRO test (cliproxyapi <= 1.5.1); the desired with-model trigger
  (272000 window, 128000 override, trigger 144000) is a CONTRACT test that
  is an explicit counted `t.skip` (CONTRACT-BLOCKED upstream #62, never a
  plain pass) while the pin holds — in ordinary and mandatory modes — and
  flips to conforming when the upstream fix lands. An unknown/unreadable
  cliproxyapi version fails closed (`assert.fail`) in both DEFECT-REPRO and
  CONTRACT; unknown is never compared as <= the pin. Wire-budget assertions are labelled CONTRACT,
  CONSISTENCY (expectation derived from `clampMaxTokensToContext` itself), or
  OBSERVED-DEFECT pins (negative maxTokens on the wire, anthropic-messages
  zero divergence).
- WS-reset sensitivity: H1 is backed by a real-handler negative control
  (absent resolvable session id records exactly `[]`; wrong session id
  records exactly `["sess-wrong"]`, both observed through the installed
  `session_compact` handler). The wrong-id expectation is the sensitivity
  anchor: a handler that stopped calling the reset leaves `[]` and fails.
  The first delivery's unwired-recorder mutation claim is superseded and
  removed as tautological. External sensitivity was verified on a `/tmp`
  copy of the harness with the `session_compact` invocation removed: H1
  went red (`[]` vs `["sess-99"]`, exit 1); the copy was deleted after.
- Egress honesty: harnesses state their guarantee boundary precisely —
  injected fetch / stubbed transport on exercised paths only, no general
  network-block claim.

## Consequences

- Upstream fixes are detected as FIXED-DETECTED / pin flips, not regressions.
- CI cannot silently skip runtime coverage on PRs to `dev`; the pinned
  installs make the gate reproducible.
