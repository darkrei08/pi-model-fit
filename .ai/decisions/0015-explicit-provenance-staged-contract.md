# 0015 - Explicit --provenance under the staged-aware release contract (#269)

## Status

Supersedes the pin decision of
[0014-publish-provenance-via-trusted-publishing.md](./0014-publish-provenance-via-trusted-publishing.md).
The factual basis of 0014 stands (trusted publishing auto-generates
provenance attestations; the flag is redundant for attestation
generation). Only the pin is reversed.

## Context

#269 (IMP-04) rewrote `.github/workflows/publish.yml` as a staged-aware,
resumable contract (direct|staged modes, peeled-tag binding, npm
>=11.15 pin, shasum classification, reconcile workflow). The ticket
requires explicit `--provenance` on both submit paths so the direct and
staged command lines are uniform and auditable, and so the staged path
(`npm stage publish`) carries the same attestation intent as direct
publish. The old pins (`doesNotMatch /--provenance/`, `npm publish
--access public` literal, reusable-action delegation) in
`scripts/publish-workflow.test.mjs` and `scripts/reusable-action.test.mjs`
were updated at integration on 2026-12-13.

## Decision

Pass `--provenance` explicitly on `npm publish` and `npm stage publish`
in publish.yml. This is redundant-but-harmless under OIDC trusted
publishing (0014 basis 1-4 unchanged); the flag documents intent and
keeps both modes on one auditable command shape. Trusted publishing
remains the mechanism (id-token: write, npm-publish environment, no
token secrets); no publishing behaviour beyond the flag changes.

## Consequences

- 0014's revisit triggers are recorded as superseded-by-contract: the
  flag addition is a deliberate, reviewed change (the outcome 0014's
  pin comment anticipated), driven by #269 rather than by an attestation
  failure.
- Reconcile workflow never mutates npm; GitHub Release finalizes only
  after NPM_PUBLISHED + dist.shasum match (BLOCKED_UNVERIFIED on
  mismatch). E409 alone is never success proof.
- Known minor gaps accepted at integration (verifier c76c3206):
  NPM_STAGED is classified but never emitted as a state, and reconcile
  relabels a never-staged missing package as AWAITING_OPERATOR_2FA
  (exits 0, creates no release). Follow-up if the overstatement matters.
