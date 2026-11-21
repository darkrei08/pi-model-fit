# Pi permissions and project-trust proposal

Status: proposal only. This repository does not change host permissions, trust decisions, credentials, or sandbox policy.

## Verified current state

- `pi --help` exposes `--approve` (`-a`) and `--no-approve` (`-na`); `--approve` trusts project-local resources for one process.
- Pi's installed security documentation states that project trust controls resource loading, not filesystem, process, network, or extension permissions.
- `~/.pi/agent/trust.json` currently contains one unrelated trusted project; this repository is not persistently trusted.
- `~/.pi/agent/settings.json` has no explicit `defaultProjectTrust`, so the installed default remains `ask`.
- Pi's enabled tool list is controlled by `--tools`; this is an allowlist, not an operating-system sandbox.

## Recommended least-privilege modes

### Interactive development in this repository

Use one explicit trust decision for the current process:

```bash
cd /root/git/personale/pi.dev/pi-model-fit
pi --approve
```

Use `/trust` only after reviewing project-local packages, extensions, skills, MCP configuration, and instructions. Do not set global `defaultProjectTrust: "always"` for all projects.

### Read-only inventory and benchmark runs

Keep project trust off unless the command needs project resources, and restrict tools where supported:

```bash
pi --no-approve --tools 'read,grep,find,bash'
```

The exact tool names and patterns are version-specific; verify them with `pi --help` before automation. The benchmark scripts themselves do not need an inference request and do not alter provider configuration.

### Untrusted or unattended work

Run Pi inside a container or VM with only the repository and required services mounted. Keep `auth.json`, provider sockets, Docker control sockets, and unrelated host paths outside the environment. Project trust and `--tools` do not provide a sandbox.

## Do not do automatically

- Do not set `defaultProjectTrust` to `always` globally.
- Do not add this repository to `trust.json` without a separate human decision.
- Do not broaden `--tools` or load third-party extensions to overcome `Permissions: NORMAL`.
- Do not expose provider credentials or Docker sockets to SkillOpt or benchmark subprocesses.
- Do not interpret `--approve` as approval for commits, pushes, merges, inference probes, or provider configuration changes.

## Decision needed

If a broader permission mode is still desired, choose one explicit boundary first: one-process project trust, a project-local trust entry, a restricted OS user, or a container/VM. The safest default is one-process `--approve` for reviewed interactive work and container isolation for unattended work.
