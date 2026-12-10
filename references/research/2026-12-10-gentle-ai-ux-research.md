# Gentle AI UX research for the Model Fit Console

Date: 2026-12-10
Ticket: MF-07 (#130), parent map #123 (Milestone B)
Question: how does Gentle AI organise its CLI and Bubble Tea TUI, what does
its licence allow this repository to reuse, and what should the Model Fit
Console borrow conceptually when built on Pi-native TUI APIs?

This is a dated research record. It authorises no code change, no copied
text, and no mutation of aliases, roles, settings, credentials, or provider
configuration. `npm test` was NOT RUN for this ticket: it is docs-only and
no script or extension code changed.

## Sources and pinned versions

All Gentle AI reads were made with `gh` against `main`, never anonymous
fetch guesses. Verification commands:

```sh
gh repo view Gentleman-Programming/gentle-ai --json licenseInfo,description
gh api repos/Gentleman-Programming/gentle-ai/license
gh api repos/Gentleman-Programming/gentle-ai/contents/<path> --jq '.content' | base64 -d
gh api repos/Gentleman-Programming/gentle-ai/releases/latest
gh api repos/Gentleman-Programming/gentle-ai/commits/main
```

| Item | Value recorded 2026-12-10 |
| --- | --- |
| Repository | `Gentleman-Programming/gentle-ai`, default branch `main`, primary language Go |
| `main` head read | `00e3c72bbac1` (2026-12-10T12:32:31Z), pushed 2026-12-10T15:15:29Z |
| Latest release at read time | `v5.3.0`, published 2026-12-10T13:29:36Z |
| `go.mod` | module `github.com/gentleman-programming/gentle-ai/v5`, Go 1.25.10 |
| TUI dependencies | `charmbracelet/bubbletea v1.3.10`, `bubbles v1.0.0`, `lipgloss v1.1.0`, `x/ansi v0.11.6`, `x/term v0.2.2` |
| Installed Pi harness | `pi --version` -> `1.8.0`; `@earendil-works/pi-coding-agent 1.8.0`, `@earendil-works/pi-tui 1.8.0` |
| This repository at read time | `pi-model-fit 0.4.17` (`package.json`), measured against `dev` at `20be181` |

Gentle AI docs warn that they track `main` and may include unreleased
changes (`docs/non-interactive.md`, `docs/usage.md` still link a v4.0.0
tree). Findings below describe `main` at the pinned head, not the v5.3.0
release tag.

## Licence verdict

`gh repo view ... --json licenseInfo,description` returned
`{"key":"mit","name":"MIT License"}`. The actual `LICENSE` file
(`gh api .../license`, sha `3f361df0f623aebd8be1de6f838ee808c23484de`,
https://github.com/Gentleman-Programming/gentle-ai/blob/main/LICENSE)
reads, in substance:

> MIT License — Copyright (c) 2025 Gentleman Programming. Permission is
> granted, free of charge, to use, copy, modify, merge, publish,
> distribute, sublicense, and/or sell copies, provided the copyright
> notice and this permission notice are included in all copies or
> substantial portions of the Software. The software is provided "AS IS",
> without warranty.

Consequences for this repository:

1. **Code and docs are MIT.** Copying or adapting Gentle AI code would be
   lawful only with the Gentleman Programming copyright notice and the
   permission notice carried in every copy or substantial portion, and
   with no endorsement implied. This ticket copies nothing; this research
   record is the attribution trail for the ideas cited here.
2. **Branding is not MIT.** `TRADEMARKS.md` (read via `gh`) states that
   Alan Buscaglia owns the **Gentle AI** / **Gentle-AI** / **gentle-ai**
   and **Engram** marks and logos; the MIT licence "does not grant
   permission to use project names or logos in a way that implies
   endorsement"; forks and modified distributions "must use distinct
   primary names and branding"; prior written permission is required for
   official-status implications or confusingly similar names and logos;
   truthful nominative references ("based on or compatible with") are
   permitted. The neon-rose ASCII logo (`internal/tui/styles/logo.go`),
   the Rose Pine palette (`internal/tui/styles/styles.go`), the tagline
   "Ecosystem, Frameworks, Workflows", and persona names such as
   "Gentleman" are therefore off limits as Model Fit identity, even
   though the code carrying them is MIT.
3. **Dependencies keep their own licences.** Bubble Tea, Bubbles, and
   Lipgloss are separate Charm projects; their licences were NOT read in
   this ticket. A standalone port that vendors them needs its own
   licence check (see "Standalone TUI" below).
4. This repository is already MIT (`package.json` `"license": "MIT"`,
   `SKILL.md` frontmatter). If a future ticket ever copies a substantial
   portion of Gentle AI code or text despite the clean-room default
   recommended here, it must add Gentleman Programming's notice to the
   copied file or a `NOTICE` alongside it, and must still not reuse the
   marks or logo.

Verdict: **inspect and learn freely; copy nothing without attribution;
reuse no brand assets at all.** The Console gets a distinct identity
("Model Fit Console", Pi theme tokens, no rose, no gradient logo, no
Gentle persona vocabulary).

## How Gentle AI organises its CLI

Entry point `cmd/gentle-ai/main.go` is thin: it resolves the version
(ldflags injected by GoReleaser, fallbacks `debug.BuildInfo`, then
`"dev"` — `internal/app/version.go`), calls `app.Run()`, prints
`Error: <err>` to stderr, and exits 1. For the `shell` subcommand it
propagates a nested child's exit code, or `128 + signal` when signalled,
with installation/readback failures outranking child status.

Dispatch lives in `internal/app/app.go` (`RunArgs`), help text in
`internal/app/help.go`:

- No arguments launches the interactive TUI, but only when both stdin and
  stdout are TTYs; otherwise it fails with a message naming the
  non-interactive alternatives (`--version`, `update`, `--help`).
- Platform-independent commands (`version`, `help`, `uninstall`,
  `skill-registry`, `codegraph`, `telemetry`, `review *`, legacy
  `review-*`) dispatch before any system detection or self-update.
  `review mode` is dispatched ahead of the review facade so the kill
  switch stays reachable when review authority is disabled.
- `install` is parsed and validated (`PrepareInstall`) before
  self-update may persist a cooldown or replace the binary; the parsed
  plan is reused, never reparsed. `upgrade` arguments are parsed exactly
  once, before detection, backup, or any effect, so unsupported flags
  fail with zero effects.
- Self-update runs before CLI/TUI dispatch except on TUI entry (so the
  binary is never replaced under an opening TUI) and its failures are
  non-fatal warnings.
- Remaining dispatch: `update`, `upgrade`, `install` (prints the dry-run
  render or the verify report plus manual actions), `sync` (prints the
  report, then returns the partial-sync error so automation notices a
  skipped agent), `restore`, `doctor`; unknown commands fail with
  "run 'gentle-ai help'".
- Deferred work pattern: a previous self-upgrade sets `PendingSync`;
  the next launch runs an idempotent sync before the TUI, clears the
  flag under the state lock only on success, leaves it set for retry on
  failure, and prints a post-upgrade doctor advisory either way.
  Failures never block the TUI.

Command families worth noting for a console design: `install`,
`uninstall`, `sync`, `update`, `upgrade`, `restore`, `doctor`,
`version`, plus grouped subcommands (`review start/capture-*/status/
repair/mode`, `skill-registry refresh/list`, `telemetry
status/enable/disable/preview/trigger`). Every destructive or mutating
flow has a non-interactive CLI twin with flags, `--help` per subcommand,
and an explicit dry-run (`docs/non-interactive.md`: `--dry-run` renders
the plan without executing; unknown options fail fast; unsupported
platforms exit before any work).

## The Bubble Tea application model

`internal/tui/model.go` is a single Bubble Tea model (`Model`) holding
the current `Screen`, the whole `Selection` (agents, components, skills,
per-agent model assignments), per-screen picker states, progress state,
update-check state, and injected function fields (`ExecuteFn`,
`RestoreFn`, `ListBackupsFn`, `SyncFn`, `UninstallFn`, ...). `NewModel`
seeds the selection from persisted install state so the TUI pre-selects
what the user chose last time, and precomputes the default progress
steps. `Init()` batches three commands: the update check (10s timeout,
cooldown), a concurrent advisory fetch that adds zero launch latency,
and an OpenCode presentation probe. `Update(msg)` switches on
`tea.KeyMsg`, `tea.WindowSizeMsg`, the internal `TickMsg` (100ms spinner
ticker), and typed result messages.

Screen flow is data, not scattered conditionals: `internal/tui/router.go`
declares a `linearRoutes` map of `Screen -> {Forward, Backward}` —
Welcome -> Detection -> Agents -> Persona -> Preset -> (per-agent model
picker) -> DependencyTree -> SkillPicker -> InstallReviewMode -> Review
-> Installing -> Complete, with side branches for Backups/Restore/
Delete/Rename/Pin, Upgrade, Sync, ModelConfig, CustomAgents/AgentBuilder,
Uninstall, ReviewMode, and an UpdatePrompt that appears before Welcome.
`NextScreen`/`PreviousScreen` are the only sanctioned moves.

Rendering is one pure function per screen under
`internal/tui/screens/`, fed by small view-model structs (for example
`InstallProgress{Percent, CurrentStep, Items, Logs, Done, Failed}` in
`installing.go`, `CompletePayload{...}` in `complete.go`). Shared
rendering helpers live in `common.go` (`renderOptions` with the `▸ `
cursor, checkbox `[x]`/`[ ]`, radio `(*)`/`( )`,
`RenderOperationRunning` with spinner plus "Please wait..."). Styles are
Lipgloss variables in `styles/styles.go` (Rose Pine hex values, reused
here only as a description of the source, not adopted).

The Welcome screen (`welcome.go`) is the most elaborate: a full layout
with logo, tagline, update banner, and a scrollable advisory region is
measured against the terminal (`lipgloss.Width/Height`); if it does not
fit, chrome is dropped in stages — logo first, then frame and optional
regions ("compact"), then a bounded minimum that still shows the primary
action and the help line. Menu and keys are never what gets clipped away.

## Screen navigation, selection, and async work

- Navigation keys are consistent everywhere and always printed in a help
  footer: `j/k` or arrows move, `enter` confirms, `esc` goes back,
  `q` quits on Welcome (`welcomeHelpText = "j/k: navigate • enter:
  select • q: quit"`). Sub-pickers delegate keys to their own handler
  first (`HandleModelPickerNav` and siblings) and only fall through to
  the global handler when unhandled; exiting a nested mode resets the
  cursor.
- Selection patterns: single-choice option lists (Welcome, Review's
  Install/Back, restore/delete confirms), multi-toggle checkbox lists
  (Skills, Agents, Components, Community Tools) with a windowing
  renderer (`skillPickerWindow`, `BackupMaxVisible = 10`, "Rows X-Y of
  Z"), and three-stage drill-down pickers for models: phase list ->
  provider -> model -> effort (`ModePhaseList`, `ModeProviderSelect`,
  `ModeModelSelect`, `ModeEffortSelect` in `model_picker.go`), each
  stage with its own cursor/scroll/search state and a
  `PendingAssignment` that is not finalised until effort is confirmed.
- Async work follows the Bubble Tea command pattern: a `tea.Cmd` closure
  runs off the UI goroutine and returns a typed message. Long operations
  (install pipeline, upgrade, sync, uninstall, restore, agent-builder
  generation) are launched with `tea.Batch(cmd, tickCmd(),
  progressEventCommand(...))`; progress events stream back as messages
  and update `ProgressState` (`internal/tui/progress.go`: items with
  `pending/running/succeeded/failed/skipped/rolled-back` statuses,
  percent computed over terminal states, `HasFailures`).
- Stale-result protection is explicit: runtime catalog discovery carries
  a request ID and project dir; `Update` ignores results whose ID or dir
  no longer matches (`model_picker.go`), and a cancelled generation
  ignores its late result (`AgentBuilderGeneratedMsg` checks
  `m.AgentBuilder.Generating`). Catalog failure keeps the typed error so
  the failure screen blames the real cause (timeout, oversized output,
  malformed catalog) instead of always blaming a missing binary.
- Remote-controlled text is sanitised before rendering: ANSI escapes and
  control characters are stripped from advisory messages and URLs
  (`sanitizeAdvisoryMessage`/`sanitizeAdvisoryURL` in `model.go`,
  `sanitizeLabel` in `screens/sanitize.go`) so a registry entry cannot
  forge menu content or issue terminal control sequences.
- Animation can be disabled with `GENTLE_AI_NO_ANIMATION=1`
  (`tuiAnimationsDisabled`, `TickMsg` becomes a no-op); the acceptance
  driver sets it. Text alternatives (percent, current step, status
  words) always accompany animation.

## Dry-run previews, review-before-write, and backups

- The CLI `--dry-run` path (`internal/cli/dryrun.go`, `RenderDryRun`)
  prints the resolved plan without executing: agents, unsupported
  agents, persona, preset, component order, auto-added dependencies,
  platform decision (`os= distro= package-manager= status=`), step
  counts per stage, background-subagent intent vs effective policy, and
  the dependency report. Usage is documented in `docs/non-interactive.md`.
- The TUI equivalent is the Review screen (`screens/review.go`): before
  anything is written it restates Agents, the exact persona ID that will
  land in state (description alone was judged too easy to misread),
  Preset, each component with a `selected` or `auto-dependency` badge,
  individual skill names, and unsupported agents as a warning; choices
  are Install/Back with `esc: back`. The install plan screen for the
  shell installer (`shell_plan.go`) likewise lists numbered steps and
  states it "grants no installation authority".
- Pre-install, pre-sync, pre-upgrade, and pre-uninstall snapshots are
  captured by `internal/backup` (`snapshot.go`): one
  `manifest.json` outside a `snapshot.tar.gz` archive per backup,
  recording id, creation time, creator version, source operation
  (`install`/`sync`/`upgrade`/`uninstall`, unknown sources degrade to
  "unknown source"), description, file count, a SHA-256 composite
  checksum for dedup, and per-entry original path, existed flag, mode,
  and kind (`regular`, `directory`, `symlink_directory`, legacy unknown).
  Retention (`retention.go`) keeps the newest 5 unpinned backups;
  pinned backups never count and are never pruned; checksum-identical
  consecutive snapshots are deduplicated; directories without a readable
  manifest are skipped.
- Restore is guarded (`restore.go`): every target must resolve under an
  allowed root supplied by the caller (never widened by the manifest
  itself), symlink ancestors are resolved before writing, existing
  symlink-directory entries must still point at the recorded target or
  the restore refuses, and directories are never deleted by restore.
  Deletion re-validates that the backup root is under
  `~/.gentle-ai/backups` with symlink resolution before `RemoveAll`.
  The TUI screens (`backups.go`) show source + timestamp + file count +
  version + description, support rename/pin/delete/restore with
  confirmation screens ("This will overwrite your current
  configuration.", "This action cannot be undone."), and on failure
  say "Your files were not modified." Pipeline rollback
  (`internal/pipeline/rollback.go`) runs in reverse over succeeded
  steps only when the apply stage fails.

## Doctor, errors, completion, and accessibility

- Doctor core (`internal/doctor/doctor.go`) is presentation-independent:
  stable check IDs (`state:json`, `tool:<name>`, `engram:reachable`,
  `disk:space`, ...), statuses `pass`/`warn`/`fail`, execution in
  declaration order with per-check panic isolation. Each result may
  carry a `Remedy` classified by category and action mode
  (`automatic`/`confirmation`/`manual-only`); most remedies are
  deliberately manual-only ("shell startup files are user-owned") and
  `NewRemedy` "classifies a remedy without making it executable". The
  CLI renderer (`internal/cli/doctor.go`, `renderDoctorReport`) prints
  `[ok]`/`[!!]`/`[xx]` icons, name, detail, remedy, counts, and a final
  `healthy`/`degraded`/`unhealthy` status — although `RunDoctor` still
  returns nil, so the unhealthy state relies on the printed word, a
  weakness this repo should not copy.
- Detection (`screens/detection.go`) is the first TUI screen after
  Welcome: OS/arch, shell, supported yes/no, sorted tools as
  found/not found, dependencies with versions and `(optional)` suffixes,
  required-missing as a warning, detected configs present/missing.
  Nothing is mutated to probe.
- Error presentation: the Installing screen keeps the last 5 log entries,
  the Complete screen's failure view caps each failed step's error at 15
  lines plus "... (truncated)", states whether rollback completed or
  partially completed, lists manual actions and missing dependencies
  with install hints, and ends with numbered "What to do" steps. Success
  screens report counts, manual actions, available updates with hints,
  and next steps. Exit codes: 1 generally, child status for `shell`.
- Accessibility observed in the inspected files: keyboard-first with
  vim keys and a persistent help footer; `GENTLE_AI_NO_ANIMATION=1`
  freezes spinners; viewport-adaptive degradation never clips the
  primary action; statuses are words plus icons (`[ok]`, `✓`, `✗`,
  `skipped`, `rolled back`), not colour alone; `NO_COLOR=1` appears in
  CI/sandbox environments (`internal/cli/run.go`) but no dedicated
  screen-reader mode was found in the files read. No claim is made here
  about modes outside the inspected set.

## Release packaging

`.goreleaser.yaml` builds `cmd/gentle-ai` with `CGO_ENABLED=0` for
linux/darwin on amd64/arm64, `-trimpath`, stripped binaries, and ldflags
carrying the version and the minisign public keys. Archives are tar.gz
named `<project>_<version>_<os>_<arch>` and include `LICENSE`, `README`,
review-integration docs/schemas/fixtures; two deterministic meta-archives
(provider contract, release provenance manifest) pin file mtimes to
1970-01-01. `checksums.txt` (SHA-256) is the only signed artifact,
minisigned with a trusted comment binding repo and tag, and a Homebrew
formula is published to a tap. The TUI has a real-host acceptance driver
(`docs/gentle-shell-tui-acceptance.md`, `e2e/shell-tui-acceptance.py`)
that types keys into tmux on Linux and macOS runners, captures every
screen, asserts exact installed file bytes, and reports PASS/FAIL/SKIP
per scenario. This repo's equivalent is lighter: an npm `pi-package`
with `prepublishOnly` running `package:check` and `npm test`.

## Pi-native TUI capabilities (installed harness 1.8.0)

Local sources read for this section: harness docs under
`.../pi-coding-agent/docs/` (`tui.md`, `extensions.md`, `themes.md`) and
type definitions in the installed `@earendil-works/pi-tui 1.8.0` and
`pi-coding-agent 1.8.0` packages. `pi --version` printed `1.8.0`.

Integration points, cheapest first (`docs/tui.md`):

| Need | Pi-native API |
| --- | --- |
| One-shot choice / yes-no / text / multi-line | `ctx.ui.select()`, `confirm()`, `input()`, `editor()` |
| Non-blocking feedback | `ctx.ui.notify()`, `ctx.ui.setStatus()`, `ctx.ui.setWidget()` |
| Temporary interactive screen or overlay | `ctx.ui.custom()` (optionally `overlay: true`), `blocked: {kind, message}` so the terminal shows Pi as waiting |
| Persistent header/footer/editor replacement | Corresponding `ctx.ui` component factories |

Components shipped by `@earendil-works/pi-tui` (from its `index.d.ts`
exports): `Container`, `VStack`, `HStack`, `Box`, `Spacer`, `Text`,
`Markdown`, `TruncatedText`, `Image`, `Input`, `Editor`, `SelectList`,
`SettingsList`, `ScrollView`, `Loader`, `CancellableLoader`,
`MouseRegion`, plus utilities the docs insist on reusing instead of
reinventing: `visibleWidth()`, `truncateToWidth()`, `sliceByColumn()`,
`wrapTextWithAnsi()`, `matchesKey()`/`Key`, and `CURSOR_MARKER`/
`renderFakeCursor()` with the `Focusable` contract for text inputs
(focus must propagate to children or IME windows misplace). The model is
render-to-lines at a supplied width: every line must fit the width,
cached arrays are read-only, state changes call `invalidate()` and
`tui.requestRender()`, and styling is reapplied per line. Themes come
from the active Pi theme (`theme.fg/bg/style`, semantic tokens such as
`accent`, `dim`, `success`, `warning`, `error`, `toolSuccessBg`);
`system`/`dark`/`light` themes exist, and the `system` theme builds
colours from the terminal's own palette with a stated 4.5:1 minimum
contrast for body text (`docs/themes.md`). Keybindings are injected
(`tui.select.up/down/pageUp/pageDown/confirm/cancel`,
`tui.input.*`); dialogs fire `ui_prompt_start/end` so hosts can report
"waiting for user". Guards: `ctx.mode !== "tui"` for terminal-only
features, `ctx.hasUI` for dialogs (RPC fallbacks exist). The docs are
explicit: "Do not create a second terminal renderer inside an
extension."

## Current `pi-model-fit` extension state

`extensions/pi-model-fit.ts` registers one interactive command,
`/pi-model-fit`, plus `/model-fit-apply` and a cached-only startup
refresh. The menu is a single `ctx.ui.select("Model fit", menu)` loop
with eight entries: Toolchain check, Role matrix, Subscriptions and
quotas, Observed usage vs plan windows, Cost sync, Research for a date
(prompt-template hand-off), Latest report, Back. Each read-only result
opens through `ctx.ui.custom()` into a hand-rolled component:
`frame()` draws a rounded box, `layoutText`/`clip`/`wrap` duplicate
`scripts/lib/table.mjs` (kept identical by a contract test because the
extension loads through a symlink), content loads lazily at render width
with a static `loading…` line, paging is `PAGE = 12` lines with
`↑↓`/j/k/space/b and a `page N/M` footer, and errors surface as
`ctx.ui.notify("<choice> failed: <first line>", "error")`, including a
stale-context guard for session reload. Scripts run via `node
scripts/<name>.mjs --width N` with a 30s timeout; wrapper output is
never re-wrapped at a guessed width. There is no multi-select, no
progress beyond the loading line, no confirm-before-apply screen in the
UI (apply is a separate command), no dry-run/diff preview, and no
backup surface. The date entry loops `ctx.ui.input` until a valid
`YYYY-MM-DD` date or cancel.

## Standalone TUI options, evaluated separately

| Option | What it would mean | Cost / risk |
| --- | --- | --- |
| Go + Bubble Tea binary (gentle-ai style) | A second program replicating the router/screen model, packaging via GoReleaser, signing, cross-platform builds it does not currently have (GoReleaser here covers linux/darwin only) | New Go toolchain and Charm dependencies (licences NOT read); duplicates Pi theme, keybindings, session integration; loses `ctx.ui` lifecycle, widgets, RPC fallbacks; breaks this repo's "no runtime dependencies, host Node alone" convention (`.ai/conventions.md`) |
| Node TUI library (e.g. Ink-style) inside the package | Render React/CLI components from a new entrypoint | New runtime dependency against repo convention; still needs a second renderer the Pi docs forbid inside Pi; narrower repaint/key handling than Pi's own stack |
| Pi-native embedded (recommended below) | Extend `/pi-model-fit` with `ctx.ui.custom()` screens composed from `@earendil-works/pi-tui` components | Works with the installed 1.8.0 APIs today; inherits theme, keybindings, narrow-width and fullscreen handling; scripts stay the engine |

The standalone route is rejected for the Console: its only advantage is
an independent alt-screen lifecycle, and everything else (identity,
behaviour, vocabulary) is Pi-session work in this repository.

## Recommended direction

Build the Model Fit Console as a Pi-native evolution of the existing
`/pi-model-fit` command — same scripts, same evidence states, new
screen structure borrowed conceptually (not textually) from Gentle AI:

1. **Home screen.** `SelectList`/`SettingsList` entries grouped by job:
   Toolchain (doctor), Role matrix, Subscriptions and quotas, Observed
   usage, Cost sync, Reports. Header shows Pi version and the date of
   the data being shown; footer always shows the active keys via
   injected keybindings (`tui.select.*`), never hard-coded alone.
2. **Explicit router, explicit back.** One small state machine in the
   extension (Home -> section -> detail -> back), mirroring Gentle AI's
   `linearRoutes` discipline: every screen declares Forward/Backward,
   `esc`/cancel always returns one step, nothing exits by accident.
3. **Detection before selection.** A read-only "what is true right now"
   screen first (Pi version, provider reachability, catalog freshness),
   in the spirit of Gentle AI's Detection screen and this repo's
   plan-inventory gate: reachable/unavailable/unknown stay separate.
4. **Doctor as checks with remedies.** Render pass/warn/fail with words
   plus icons, stable check names, and remedy lines classified
   manual-only by default. Unlike Gentle AI's `RunDoctor`, a failing
   check must be visible as a failure (header status + `notify`
   severity), never colour alone. Doctor stays in `scripts/doctor.mjs`;
   the Console only renders its report.
5. **Review-before-apply preview.** Any future mutating action (none is
   authorised by this ticket) gets a dry-run screen first: exact
   target, before/after values, provenance of each number, and
   Install/Back-equivalent choices, with `esc` meaning "change
   nothing". This follows this repo's standing rule: propose, never
   apply unasked.
6. **Backups as manifests, when mutation exists.** If a later ticket
   authorises writes, mirror the manifest shape conceptually: dated
   backup id, source operation, creator version, file count, checksum,
   per-entry existed/kind; confirm screens before restore and delete;
   restore refuses targets outside caller-supplied roots. Backup
   execution itself stays with the owning domain per `.ai/directives.md`
   (gateway stack owns restic backups); the Console would record and
   cite, not own.
7. **Progress with text, not just motion.** Long script runs show a
   `Loader`/`CancellableLoader`, a current-step line, and terminal
   states per step (succeeded/failed/skipped), with a generation counter
   so stale completions are discarded — the Pi equivalent of Gentle AI's
   request-ID pattern. Keep the static `loading…` fallback: no
   animation is required for correctness.
8. **Viewport degradation.** Adopt the Welcome lesson: measure at render
   width, drop optional chrome (frame, headers, footers) before ever
   clipping the primary action or help line; rows are clipped, never
   wrapped (existing extension rule, keep it). Prefer `ScrollView`/
   `SelectList` windowing over the hand-rolled `PAGE` pager where the
   component fits; keep `frame()` only where tests pin it.
9. **Sanitise borrowed strings.** Model ids, provider names, and catalog
   text rendered into the TUI get control-character stripping
   (Pi's `replaceControlCharacters`/`stripTerminalSequences` utilities)
   so upstream data cannot forge menu rows.
10. **Distinct identity.** Name "Model Fit Console"; Pi theme tokens
    only (`accent`/`dim`/`success`/`warning`/`error`); no Gentle AI
    names, logo, rose palette, tagline, or persona vocabulary anywhere
    in UI text. Documentation may cite Gentle AI factually as a
    reference, per `TRADEMARKS.md` nominative-use allowance.

## Rejected alternatives

- **Copy Gentle AI TUI code or text.** Lawful under MIT only with the
  copyright and permission notices carried along, and branding reuse is
  separately barred by `TRADEMARKS.md`. Nothing in the Gentle screens
  requires verbatim reuse; the valuable parts are patterns (router as
  data, review-before-write, manifest shape, remedy classification),
  which this record restates in this repo's own words.
- **Standalone Go/Bubble Tea binary.** Rejected above: second toolchain,
  second renderer, duplicated Pi integration, release/signing burden,
  and a convention break (no runtime dependencies) for no behaviour the
  embedded route cannot deliver.
- **A second renderer inside Pi** (raw ANSI screen management in the
  extension). Forbidden by Pi's own TUI docs and unnecessary: 1.8.0
  ships `SelectList`, `SettingsList`, `ScrollView`, loaders, and width
  utilities.
- **Colour-only or icon-only status.** Rejected: every status carries a
  word (`pass`, `warn`, `fail`, `unknown`, `unavailable`), matching
  both this repo's explicit state vocabulary and Gentle AI's
  word-plus-icon rendering.
- **Doctor that reports unhealthy but exits/returns success.**
  Gentle AI's `RunDoctor` returns nil regardless of failures; the
  Console must surface failures through status text and notify
  severity instead.
- **Web UI or daemon.** Out of scope for a skill whose contract is
  read-only-by-default CLI evidence; no new surface is justified.

## Verification and NOT RUN statements

- Verified by command: `gh repo view Gentleman-Programming/gentle-ai
  --json licenseInfo,description`; `gh api repos/.../license` (MIT text
  and sha above); every Gentle AI file cited was read through
  `gh api repos/Gentleman-Programming/gentle-ai/contents/<path>`
  (`LICENSE`, `TRADEMARKS.md`, `go.mod`, `.goreleaser.yaml`,
  `cmd/gentle-ai/main.go`, `internal/app/{app,help,version}.go`,
  `internal/tui/{model,router,progress}.go`, `internal/tui/screens/
  {common,welcome,detection,review,installing,complete,backups,
  shell_plan,model_picker,skill_picker,sanitize}.go`,
  `internal/tui/styles/{styles,logo}.go`, `internal/cli/{dryrun,doctor,
  run}.go`, `internal/doctor/doctor.go`,
  `internal/backup/{snapshot,manifest,retention,restore}.go`,
  `internal/pipeline/rollback.go`, `docs/{usage,non-interactive,
  gentle-shell-tui-acceptance}.md`).
- Verified locally: `pi --version` = 1.8.0; installed
  `@earendil-works/pi-tui` `index.d.ts` exports and Pi docs `tui.md` /
  `extensions.md` / `themes.md` under the 1.8.0 release; current menu in
  `extensions/pi-model-fit.ts`.
- NOT RUN: `npm test` (docs-only ticket, stated per ticket terms);
  no Gentle AI binary was built or executed; no Charm dependency licence
  was read; no Pi TUI screen was rendered or acceptance-driven; nothing
  was pushed, merged, tagged, or branched.
