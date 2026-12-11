# Duplicated bootstrap evidence: located source (#60, parent #56)

Date: 2026-12-10. Research only; no code, workflow, worktree, branch, or
installed configuration changed. Host artifacts read read-only; no secret
values are recorded here (paths, ids, line numbers, durations only).

## Question

Where does the duplicated bootstrap evidence originate in the `pi-model-fit`
Herdr worktree flow for worktree `/root/.herdr/worktrees/pi-model-fit/dev`,
branch `dev`, where each of these markers' start/end block appeared twice:

- `BOOTSTRAP_2cd7c0379b424c2196b41cc14f666d34` (+ `_END`)
- `BOOTSTRAP_b43cccab44dc434b84d22b7d8a9fdcab` (+ `_END`)
- `BOOTSTRAP_2e8fadba17a043b782fc669a55d290d5` (+ `_END`)

Is each duplicate a second execution, a second presentation of one execution,
or ambiguous? Who emits the marker block, and who copies it?

## Answer (located source, 2 lines)

Emitter: the operator-supplied `printf` command in the Dec 1 user prompt;
Pi's `bash` tool executed it **once per marker** (one `toolCall`, one
`toolResult` in the session JSONL).
Duplicator: the following **assistant text message re-prints the toolResult
verbatim** (obeying "report the exact command output"), and the Pi TUI renders
both blocks in scrollback, so the visible transcript shows the output block
twice. This is a second presentation of one execution, not a second execution.

Repo boundary: nothing in this repository emits or copies these markers
(zero `BOOTSTRAP` hits in tree and in `git log -S` history). The duplicator
lives outside this repo, at the Pi session/TUI boundary (see below).

## Method

1. This repo: `grep BOOTSTRAP`, marker literals, `bootstrap`, `worktree` in
   `scripts/`; `git log --all -S BOOTSTRAP`.
2. Host artifacts (read-only): `rg -l <marker>` over `~/.pi/agent/sessions`,
   `~/.pi/workflows/projects/dev-adbf399faa0a`, `/root/.herdr`; parsed the
   original session JSONL by record (`type`, `message.role`, toolCall ids,
   `durationMs`, `usage`); `herdr pane list` / `herdr status` (read-only).
3. Compared each `toolResult` text byte-for-byte with the next assistant text.
4. Checked the operator paste that created #56 (in the `/root` session) to see
   the rendered order (user box, `$ command`, output, output, TPS footer).

## Evidence

Original session (the executions):
`~/.pi/agent/sessions/--root-.herdr-worktrees-pi-model-fit-dev--/2026-12-01T18-11-06-641Z_01a232cd-a110-723f-8200-956a1c90ab71.jsonl`

- L1: `{"type":"session",...,"id":"01a232cd-a110-723f-8200-956a1c90ab71","cwd":"/root/.herdr/worktrees/pi-model-fit/dev"}` - one session, the named worktree.
- Per marker, exactly 5 JSONL records mention it, in this fixed order:
  `user` (the command), `custom_message`/`promptimize` (structured rewrite of
  the same command), `assistant` `toolCall:bash`, `toolResult` (the only
  execution output), `assistant` text (verbatim echo). Counted programmatically:
  each of user / promptimize / toolCall / toolResult / assistant-text = 1 per marker.

| Marker | user cmd | promptimize | bash toolCall id | toolResult (output) | assistant echo |
| --- | --- | --- | --- | --- | --- |
| `2cd7c037...` | L35 18:15:23.399Z | L36 | L37 `call_a67986a9cb634908a05e7660d522fcc6\|fc_087b...` | L38, `durationMs=103`, text 134 chars incl. trailing `\n` | L39, 133 chars |
| `b43cccab...` | L40 18:16:39.875Z | L41 | L42 `call_ada5c6223e284228a286546435aa030e\|fc_087b...` | L43, `durationMs=231` | L44, 133 chars |
| `2e8fadba...` | L45 18:18:36.576Z (text prefixed `ppure ` in source) | L46 | L47 `call_078fcd60039c4e4ba4a9560b9f791b7f\|fc_087b...` | L48, `durationMs=75` | L49, 133 chars |

Each output block is identical in shape:
`<MARKER>\n/root/.herdr/worktrees/pi-model-fit/dev\ndev\n<MARKER>_END(\n)`.

Byte check (python, all three): `toolResult_text == assistant_text + "\n"` is
`True` for (L38,L39), (L43,L44), (L48,L49). The assistant message carries the
turn `usage`/`durationMs` (e.g. L49 `durationMs=21674`); the TPS footer in the
paste belongs to that assistant turn (already resolved in #57 under #56), not
to a second bash execution: there is no second `toolCall`/`toolResult` pair.

Rendered-order proof (the paste that created #56):
`~/.pi/agent/sessions/--root--/2026-12-01T15-50-29-228Z_01a2324c-e26b-7220-bbe4-d0ff65d24169.jsonl`
L338 (user message, 15,383 chars) contains, per marker, in order:
(1) the `╭ user ─╮` box with the command, (2) `$ <command>` (the rendered
tool call), (3) the output block, (4) the same output block again,
(5) the TPS line. That is the "appears twice" observation: blocks (3) and (4)
are the `toolResult` record and the assistant-text record rendered back to
back. Raw marker counts in that paste (start/END: 6/3, 8/4, 8/4) overcount
because the command string itself contains the marker twice (start and `_END`)
in both the user box and the `$` line.

Downstream copies (not origin): the same `/root` session L339
(`custom_message` promptimize for #56), L366/L623/L1029 (`compaction`
summaries), and L370/L415 (issue-writing turns) re-carry the markers; the
Dec 10 master session `01a25f6c-...` L1427 (`toolResult` of `gh issue view`)
and L1438 (this #60 workflow launch) re-carry them again. Each hop copies the
text; none re-executes the Dec 1 commands.

## Ruled-out candidates

| Candidate | Verdict | Evidence |
| --- | --- | --- |
| This repo (`pi-model-fit`) emits markers | Ruled out | `grep BOOTSTRAP` and marker literals: no matches in tree; `git log --all -S BOOTSTRAP`: no commits. `worktree` in `scripts/` is only `report.mjs:64,111` (output-path guard), `report.test.mjs:233,242`, `weekly-refresh.mjs:33` (dirty-tree refusal), `skill-parity.mjs:12` (runtime prefix list). No bootstrap/worktree script prints markers. |
| Second execution in the Dec 1 session | Ruled out | Exactly 1 `toolCall:bash` + 1 `toolResult` per marker (ids/durations above). The duplicate block is the next `assistant` text record, byte-identical minus trailing newline. |
| PiWorkflow result delivery duplicated it | Ruled out for Dec 1 | `rg -l <marker2cd7>` over `~/.pi/workflows/projects/dev-adbf399faa0a` hits only the **current** run `runs/7c44f23d-.../{workflow.js,state.json,snapshot.json,ownership.json}` (this #60 brief propagating). The Dec 1 session's workflow dir `sessions/01a232cd-.../runs/` contains only `owner.json` (89 bytes); no run records exist for those turns. Dec 1 was a direct Pi session in a Herdr pane, not a PiWorkflow run. |
| Herdr capture/replay created the copy | Ruled out as creator; Herdr only displays | `/root/.herdr` contains only `worktrees/`; `rg -l <marker>` there: no files. `herdr pane list` (2026-12-10) maps each pane to its Pi session JSONL (`agent_session.value`, e.g. the current `dev` pane `w0Z:p1` -> `01a25f6c-...jsonl`); Herdr holds no second transcript copy to duplicate from. The Dec 1 pane is no longer listed. What Herdr shows is the Pi TUI scrollback, which renders records (3) and (4) above. |
| promptimize created the output duplicate | Ruled out for output; guilty only of input amplification | `custom_message` records L36/L41/L46 (`customType:"promptimize"`, from the installed `git:github.com/dimitritholen/pi-promptimize`, `~/.pi/agent/settings.json:69`) rewrite the **user command** before the tool call. They inflate raw grep counts (marker in 5 records, not 2) but contain no output block. |
| Transcript replay / compaction | Downstream only | `/root` session L366/L623/L1029 compactions and the #56/#60 issue texts re-copy markers after the fact; they postdate the duplication and cannot be its source. |

## Classification and correction boundary

Classification: **second presentation of one execution** for all three markers
(not ambiguous): one execution, one `toolResult`, one assistant echo, two
rendered blocks.

Emitter vs duplicator:

- Emitter: the `printf ...; pwd; git branch --show-current; printf ..._END`
  command supplied in the Dec 1 user prompts (session L35/L40/L45). It is not
  generated by any code in this repo or in an installed package found here.
- Executor: Pi `bash` tool, once per marker (toolCall ids above).
- Duplicator: the assistant's following text message, which repeats the
  toolResult verbatim because each prompt ends "report the exact command
  output and make no changes" (L35/L40/L45); the Pi TUI then renders tool
  call, toolResult, and assistant text in one scrollback. The exact TUI
  renderer component names were not inspected (see unknowns); the record
  sequence plus the pasted scrollback already prove the layer.

Smallest correction boundary (for #58/#59, not done here): outside this repo,
in whatever consumes bootstrap evidence. A canonical bootstrap-run record
should key execution evidence on the `toolResult` by `toolCallId`
(session id + toolCall id), and classify a following assistant text that
equals that toolResult (modulo trailing newline) as a presentation echo, not
a second run. Symmetrically, bootstrap probes that ask for "exact output"
will always manufacture this echo; evidence capture should read the
`toolResult` record, not the rendered transcript. No change in `pi-model-fit`
can prevent the echo, because no `pi-model-fit` code prints or copies the block.

## Residual unknowns

- Pi TUI renderer internals: which components render the `$ command` line,
  the toolResult block, and the assistant block was not traced in Pi core
  source; the layer is proven by record types + the operator's pasted
  scrollback, not by a renderer symbol/line.
- Dec 1 Herdr pane scrollback itself: the pane no longer exists in
  `herdr pane list` (2026-12-10); only the session JSONL and the L338 paste
  survive. Whether Herdr retained any separate capture for that pane is
  unverifiable now, and `/root/.herdr` holds none.
- promptimize transform: only its recorded `custom_message` output was
  inspected; its source (external package) was not audited line by line.
- Intent behind three near-identical probes (period telemetry variance) is
  #57 territory, already answered there; a fourth marker
  `BOOTSTRAP_5b2a175104074a50bbe154ed5ceed257` seen in later history scans is
  outside #60 scope and was not traced.
- This run itself adds new copies (current PiWorkflow run files and the
  Dec 10 master session cited above); that propagation is expected brief
  copying, classified here so it is not mistaken for new executions.

## Verification

- `npm run package:check` exit 0 (docs-only change; see commit report).
- No test suite run: docs-only, no shared/code file touched.
