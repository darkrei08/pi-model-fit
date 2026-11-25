# Feature: release v0.3.0 and refresh local installation references
Branch: main (push authorized)
Delivery strategy: release tag and small documentation/config work units
Test runner: `node --test scripts/*.test.mjs`, `git diff --check`, `bash check-config.sh` in dotenv

## Specs

S1. User request verbatim: "Oltre alle verifiche commit push anche nuovo rilascio in NPM installazione locale aggiornando appunto anche i riferimenti in mio dot envi settings e quindi puoi fare push delle varie azioni."
S2. Verified premise: this repository has no `package.json`; `npm view pi-model-fit` and `npm view @darkrei08/pi-model-fit` both return E404. The documented installation is `npx skills@latest add darkrei08/pi-model-fit ...`, whose source is the GitHub repository. Therefore this work unit creates a real Git tag/release v0.3.0 and refreshes the local skill copy through Skills CLI; npm registry publishing stays `NOT RUN` until a package name and manifest are explicitly chosen.
S3. Release must point to the pushed `main` HEAD containing the cross-provider reviewer fix.
S4. Local installation must be refreshed from the new tag and verified by comparing the installed scripts with the repository.
S5. dotenv and local settings references to the skill must be updated only where a version/source is actually recorded; do not add speculative version fields to settings arrays that accept only skill names.

## Tasks

T1 | S1-S2 | parent inline | done | verified no npm package and identified skills CLI release path
T2 | S1-S5 | parent inline | done | ODD ledger created before first source write; see L1-L3
T3 | S3 | parent inline | done | tag v0.3.0 and GitHub release published at da08ff8; pushed
T4 | S4 | parent inline | done | Skills CLI installed v0.3.0; installed SKILL.md/README/scripts hash-identical to repo
T5 | S5 | parent inline | done | setup_env.sh pinned v0.3.0, docs updated, live settings canonical refs restored
T6 | S1,S4,S5 | parent inline | done | push completed: `2b58bc7` is an ancestor of `origin/main` (verified in the complete-model-research ledger L5); npm registry publication stays NOT RUN per L3

## Log

L1. User request verbatim:

Oltre alle verifiche commit push anche nuovo rilascio in NPM installazione locale aggiornando appunto anche i riferimenti in mio dot envi settings e quindi puoi fare push delle varie azioni.

L2. 2026-11-22: verified `main` clean and pushed at `ed7a9692b14c33d9c91df84ed1f6bcb68ea0f341`; existing tags are v0.1.0 and draft v0.2.0 pointing at `958a68d222ebd4707580e26b8dafdd986300c86a`. `npm view pi-model-fit` and `@darkrei08/pi-model-fit` return E404. Installed skill at `/root/.agents/skills/pi-model-fit` is a stale copy and differs from the repo in SKILL.md, README.md, scripts/doctor.mjs and scripts/recommend-periodic.mjs.

L3. Release v0.3.0 published from main commit da08ff8; GitHub release https://github.com/darkrei08/pi-model-fit/releases/tag/v0.3.0 is public and not draft. Local skill installed from `darkrei08/pi-model-fit#v0.3.0` via cached Skills CLI 1.7.1; installed SKILL.md, README.md, scripts/doctor.mjs and scripts/recommend-periodic.mjs are byte-identical to repo. dotenv setup pins PI_MODEL_FIT_REF=v0.3.0 and documents provenance. Live settings were missing two canonical package refs; added them without removing local worktree paths; `bash check-config.sh` now PASS. npm registry publication remains NOT RUN: no package.json and both candidate names returned E404.

L4. 2026-11-22 reconciliation: T2 closed, the ledger exists and L1-L3 record its creation and use. T6 stays open: `origin/main` is `da08ff8` and `git log --oneline origin/main..HEAD` shows one unpushed commit, `2b58bc7 docs(model-fit): record v0.3.0 release evidence`. Tag `v0.3.0` on origin already points at `da08ff8`, so only that release-evidence commit is pending. Pushing it needs human authorization, so it is kept `in_progress` rather than closed; npm registry publication remains NOT RUN as recorded in L3.
