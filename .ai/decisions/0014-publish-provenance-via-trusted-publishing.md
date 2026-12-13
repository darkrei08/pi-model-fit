# 0014 - npm provenance comes from trusted publishing; no explicit --provenance flag (#203)

> SUPERSEDED (pin only) by [0015-explicit-provenance-staged-contract.md](./0015-explicit-provenance-staged-contract.md) via #269 on 2026-12-13: publish.yml now passes --provenance explicitly on both publish paths. The factual basis below (trusted publishing auto-generates attestations) still stands.

## Context

`.github/workflows/publish.yml` publishes on `v*` tags with OIDC trusted
publishing (`permissions.id-token: write`, `npm-publish` environment,
`npm publish --access public`, no `NPM_TOKEN`) and does not pass
`--provenance`. `scripts/publish-workflow.test.mjs` pins that absence with
`assert.doesNotMatch(workflow, /--provenance/)` (#199 Wave F / #203).

Question: is the pin still right, or must the workflow align with the
scaffold standard of passing `--provenance` explicitly?

## Decision: keep the pin (trusted publishing already attests provenance)

Explicit `--provenance` is redundant for this setup, not required. The
workflow and the test pin stay unchanged apart from a rationale comment in
the test citing this ADR.

## Basis (primary sources, checked 2026-12-13)

1. npm docs, "Generating provenance statements"
   (https://docs.npmjs.org/generating-provenance-statements/): states
   verbatim "If you use trusted publishing, provenance attestations are
   automatically generated for your packages without requiring the
   --provenance flag." The same page lists the manual prerequisites for
   the non-trusted-publishing path (id-token permission, GitHub-hosted
   runner, `--provenance` flag), which this workflow's trusted-publishing
   setup supersedes. It also defines the two attestation kinds: provenance
   and publish attestations.
2. npm CLI docs, `npm publish` (https://docs.npmjs.org/cli/v11/commands/npm-publish/):
   the `provenance` config says that when `provenance-file` is set it takes
   precedence and "automatic provenance generation (including via trusted
   publishing/OIDC) is skipped" -- confirming automatic generation exists
   in trusted-publishing flows independent of the flag.
3. npm trusted-publishing docs (https://docs.npmjs.org/trusted-publishers/):
   OIDC authentication supports `npm publish`; this workflow meets the
   documented setup (id-token: write, npm-publish environment, matching
   public `repository` in `package.json`, `publishConfig.access: public`).
4. Live registry evidence for this package (read-only `npm view`):
   - `pi-model-fit@0.7.0` (and 0.4.17, 0.5.0, 0.6.0, 0.6.1) publish with
     `dist.attestations.provenance.predicateType =
     https://slsa.dev/provenance/v1`, although the workflow at every one
     of those tags ran exactly `npm publish --access public` (verified
     with `git show <tag>:.github/workflows/publish.yml`).
   - `_npmUser` for 0.7.0 is `GitHub Actions <npm-oidc-no-reply@github.com>`,
     i.e. the trusted-publishing OIDC identity, so the attestations were
     produced by this OIDC flow, not by a token publish.
   - `pi-model-fit@0.4.5` has no `dist.attestations`. RELEASE_NOTES v0.4.5
     records that npm rejected provenance at v0.4.4 "because the GitHub
     source repository is private". The repository is public now
     (`visibility: public`), and every checked version from 0.4.17 on attests, so
     the 0.4.5 gap is explained by that earlier private-repo state, not by
     a missing flag on the current setup.
5. Release ownership constraint (CONTRIBUTING.md): maintainers own
   releases; this decision changes no publishing behaviour and performs
   no publish, tag or release write.

## Consequences

- `publish.yml` unchanged: `npm publish --access public` under trusted
  publishing, which auto-generates provenance + publish attestations.
- The test pin stays and gains a rationale comment citing this ADR, so a
  future `--provenance` addition is a deliberate, reviewed change.
- Revisit triggers: trusted publishing is removed or replaced by token
  publishing; a published version shows no `dist.attestations` while the
  repository is public; npm docs retract the automatic-generation note.
