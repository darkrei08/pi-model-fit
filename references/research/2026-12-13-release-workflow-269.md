# Ticket #269 (IMP-04): staged-aware resumable release workflow

Date: 2026-12-13. Scope: `.github/workflows/publish.yml` (v0.7.1) brought to the
same staged-aware, resumable release contract as pi-herdr-orchestration #330.
This is a separate work unit from sibling #255 (disjoint files, untouched).

## Reference status: VERIFIED

Local reference found and read before implementing (not copied blindly):
`/root/git/personale/pi.dev/pi-herdr-orchestration/.worktrees/renamebin/` —
`scripts/release-classify.mjs`, `scripts/release-classify.test.mjs`,
`.github/workflows/publish.yml`, `.github/workflows/reconcile.yml`,
`docs/releasing.md`. Adaptations for this repo: classifier lives at
`scripts/lib/release-classify.mjs` and guards entry with the existing
`isEntrypoint` helper; tag push is always `direct` (no repository variable);
checks are `npm run package:check` + `npm test`; actions stay on the majors
already used here (`actions/checkout@v4`, `actions/setup-node@v4`); release
title is `$TAG: pi-model-fit Release`; constant concurrency group
`npm-publish` preserved.

## Defect -> fix mapping

| # | Defect (before) | Fix (now) |
| --- | --- | --- |
| 1 | Direct-only publish, no staged mode, no awaiting-operator state, no `--provenance` | `workflow_dispatch` inputs `tag` + `mode` (`direct`\|`staged`); tag push = direct. Staged mode runs `npm stage publish <tarball> --access public --provenance` and ends in `AWAITING_OPERATOR_2FA` with no GitHub Release. Direct mode also passes `--provenance`. |
| 2 | `npm view` fail-open gate: any error counted as unpublished; no `dist.shasum` comparison | Tarball built once with `npm pack`, fingerprinted (sha1/sha512) by `scripts/lib/release-classify.mjs fingerprint`. Every view outcome is classified; skip-if-published only when the registry `dist.shasum` equals the local sha1. Mismatch or inconclusive evidence = `BLOCKED_UNVERIFIED`, never a silent skip. |
| 3 | Checkout without peeled-tag binding | `fetch-depth: 0`; strict `vMAJOR.MINOR.PATCH` tag; tag push asserts `HEAD == github.sha == <tag>^{commit}`; dispatch fetches the tag and detaches at the peeled commit, asserting HEAD equals it. Tag must equal `v<package.json version>`. |
| 4 | No npm >= 11.15 pin | `actions/setup-node@v4` with `registry-url: https://registry.npmjs.org`, then `npm install --global "npm@^11.15.0"` before any trusted-publishing/stage command. |
| 5 | No resumable state capture, no failure classification, tarball polling incompatible with staged approval | Stage id captured from submit output and written to the job summary; pre/post classification via the helper; bounded visibility poll (6 attempts) only in direct mode, single view in staged mode; classification states below. |

Preserved good properties: publish before GitHub Release;
`environment: npm-publish`; tag == `v<version>` verification; constant
concurrency group `npm-publish`, `cancel-in-progress: false`; top-level
permissions `contents: write` + `id-token: write`.

## State machine

States: `ARTIFACT_BUILT`, `PUBLICATION_REQUESTED`, `NPM_STAGED`,
`AWAITING_OPERATOR_2FA`, `NPM_PUBLISHED`, `ARTIFACT_VERIFIED`,
`GITHUB_RELEASE_FINALIZED`, `RELEASE_COMPLETE`, `BLOCKED_UNVERIFIED`,
`PUBLICATION_FAILED`.

Flow (publish workflow):

1. `ARTIFACT_BUILT` — tarball packed once at the peeled commit and
   fingerprinted (sha1 = registry `dist.shasum`, sha512 integrity).
2. Pre-submit classification of `npm view <name>@<version> dist.shasum`:
   `E404` -> `PUBLICATION_REQUESTED`; published with matching shasum ->
   `NPM_PUBLISHED` (idempotent rerun, no resubmit); mismatch, 5xx, network or
   auth view errors -> `BLOCKED_UNVERIFIED` and the run refuses to submit.
3. Submit (only from `PUBLICATION_REQUESTED`): direct
   `npm publish <tarball> --access public --provenance`, or staged
   `npm stage publish <tarball> --access public --provenance` (stage id
   recorded in outputs and job summary). Auth/OIDC submit errors ->
   `PUBLICATION_FAILED`.
4. Post-submit classification: direct mode polls the registry view up to
   6 times; staged mode views once. Staged submit `ok`, or staged rerun
   `E409` conflict, with registry still `E404` -> `AWAITING_OPERATOR_2FA`
   (`NPM_STAGED` is the same evidence seen from the registry side) and the
   run ends successfully with no GitHub Release. `E409` alone is never
   success proof outside that staged evidence. A staged outcome with a
   non-`E404` view (5xx/network/auth) -> `BLOCKED_UNVERIFIED`.
5. `NPM_PUBLISHED` (view succeeds and `dist.shasum` == local sha1) ->
   reclassification with `artifactVerified: true` -> `ARTIFACT_VERIFIED`.
6. Only then `GITHUB_RELEASE_FINALIZED` (create or edit the release for the
   tag, `--verify-tag` on create) -> `RELEASE_COMPLETE`.

Reconcile workflow (`.github/workflows/reconcile-release.yml`, dispatch-only,
inputs `tag` + `mode`): binds the peeled tag, rebuilds and fingerprints the
tarball, classifies the registry without ever mutating npm (no publish, no
stage, no approval). `PUBLICATION_REQUESTED` in staged mode is reported as
`AWAITING_OPERATOR_2FA` and exits 0 without a release; in direct mode it is
`BLOCKED_UNVERIFIED`. Only `NPM_PUBLISHED` + shasum match finalizes the
GitHub Release (`ARTIFACT_VERIFIED` -> `GITHUB_RELEASE_FINALIZED` ->
`RELEASE_COMPLETE`). OIDC tokens cannot approve stages (`npm stage list` /
approve need a maintainer session with 2FA); nothing here bypasses 2FA.

## Classification helper contract

`scripts/lib/release-classify.mjs` exports `classifyRelease(input)` and
`fingerprintFile(path)`, plus a CLI (`classify <input.json>` /
`fingerprint <tarball>`) that both workflows invoke after checkout, so the
logic lives in exactly one place. Inputs: `mode`, `viewExit`, `viewShasum`,
`viewErrorCode`, `localSha1`, `submitExit`, `submitKind`
(`publish`|`stage`|`none`|`skipped-existing`), `submitOutcome`
(`ok`|`conflict`|`auth-failed`|`failed`), `submitErrorCode`,
`artifactVerified`. Covered by `scripts/release-classify.test.mjs` (21 tests:
published match/mismatch/missing-shasum, staged ok, staged E409 rerun,
staged ok with 5xx/network view, direct E409, direct still-404, missing,
auth/OIDC failure, 5xx/auth view, fingerprint-only, unknown mode/outcome,
fingerprint hashing, CLI round-trip).

## Scratch-package proof (verified vs operator-blocked)

Throwaway package `pi-model-fit-scratch-269@0.0.1` built in a `/tmp` scratch
dir with local npm 12.2.3 (satisfies >= 11.15). The real `pi-model-fit`
package was never staged or published; the scratch stage was never approved.

Verified with real registry evidence:

- `npm pack` shasum `059f45fa0d63f62e407880bdb85172168642ccf3` equals the
  helper's `fingerprint` sha1 for the same tarball.
- Real `npm view pi-model-fit-scratch-269@0.0.1 dist.shasum` -> `E404`
  (exit 1); classifier on that evidence -> `PUBLICATION_REQUESTED`.
- `npm stage publish ./pi-model-fit-scratch-269-0.0.1.tgz --access public`
  (without `--provenance`: local CLI has no OIDC provider, `EUSAGE
  Automatic provenance generation not supported for provider: null`; in
  GitHub Actions the OIDC `--provenance` path is the workflow's) ->
  `+ pi-model-fit-scratch-269@0.0.1 (staged with id 0ac73f84-f6f5-4b8d-a995-d1fbf6ce2642)`.
- Registry view after staging still `E404`; classifier with the real
  stage-ok evidence -> `AWAITING_OPERATOR_2FA`, no publication, no release.
- Idempotent rerun: second `npm stage publish` -> `E409 Cannot stage
  previously published version "0.0.1"`; classifier with conflict evidence
  and view `E404` -> `AWAITING_OPERATOR_2FA` (not published).
- Read-only `npm stage list pi-model-fit-scratch-269` shows status
  `validating`, staged by `darkrei08`, shasum matching the local tarball.
- Mismatch input (registry shasum of zeroes vs local) -> `BLOCKED_UNVERIFIED`.
- Scratch dir removed after the proof (`rm -rf` of the mktemp directory).

Operator-blocked / not run: approving the scratch stage (needs maintainer
2FA approval on npmjs.com; intentionally not done), direct publish of the
scratch package, any publish/stage/approve of the real `pi-model-fit`,
GitHub Release creation for any tag, and the end-to-end GitHub Actions run
of the new workflows (no tag push performed; workflows validated by YAML
parse + classifier tests + this local scratch equivalence).

## Verification commands

- `node --test scripts/release-classify.test.mjs` — see report (21 tests).
- `npm run package:check` — see report.
- `python3 -c "import yaml,sys; [yaml.safe_load(open(f)) for f in sys.argv[1:]]; print('yaml ok')" .github/workflows/publish.yml .github/workflows/reconcile-release.yml`
- `git diff --check`
- `actionlint`: not installed on this host; the YAML parse above substitutes.

Full `npm test` runs inside the publish workflow at every release; locally
this ticket ran the classifier suite plus `package:check` (see report for
exactly what ran).

## Existing tests pinning the superseded workflow (NOT updated: outside allowed files)

Full `npm test` was run anyway for evidence: 715 tests, 709 pass, 5 fail,
1 skipped. All 5 failures are assertions in two files that pin the old
workflow contract and are outside this ticket's allowed-files list, so they
were not edited:

- `scripts/publish-workflow.test.mjs` (4 tests): expects tag-only trigger
  without dispatch inputs, `uses: ./` reusable action, literal
  `npm publish --access public`, registry-skip step outputs
  (`publish=false`, `steps.package-status.outputs.publish`), release via
  `gh release view "$GITHUB_REF_NAME"` / `--generate-notes`, and
  `doesNotMatch --provenance` per ADR 0014 (#203: trusted publishing
  auto-generates provenance). This ticket's contract explicitly requires
  `--provenance` and the staged/dispatch modes, superseding that assertion.
- `scripts/reusable-action.test.mjs` (1 test): expects the workflow to use
  `./` and forbids inline `setup-node`, `npm@11.5.1` re-pin,
  `npm run package:check` and `npm test` steps. The new workflow inlines
  `setup-node` + `npm@^11.15.0` + checks because the reusable action pins
  npm 11.5.1 (< 11.15, defect #4).

Action for the master when integrating: update those two test files to the
new contract (or retire the reusable action's role in publishing) in the
integration commit; the classifier suite and `package:check` are green as-is.
