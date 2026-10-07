# Claude Code model settings

Source: https://code.claude.com/docs/en/model-config (read 2026-10-07). Re-read before relying on it.

Claude Code does not read Pi's catalog. Its own settings choose the model:

| Where | Key | Notes |
| --- | --- | --- |
| `~/.claude/settings.json` or project `.claude/settings.json` | `model` | Persistent. Alias or full model ID |
| same file | `effortLevel` | `low`, `medium`, `high`, `xhigh`, `max`; a level the model does not support is lowered to its highest supported one |
| same file | `availableModels` (+ `enforceAvailableModels`) | Allowlist of aliases, version prefixes or full IDs; also gates subagents. `enforceAvailableModels` is needed to constrain the `default` model |
| env | `ANTHROPIC_MODEL` | Overrides settings. `ANTHROPIC_DEFAULT_MODEL` only supplies a default |
| env | `CLAUDE_CODE_EFFORT_LEVEL` | Wins over `effortLevel` |
| CLI / session | `--model`, `/model` | Highest precedence |

Aliases: `default`, `best`, `fable`, `sonnet`, `opus`, `haiku`, `sonnet[1m]`, `opus[1m]`, and `opusplan` (Opus in plan mode, Sonnet for execution).

Fit rules: Claude Code only runs Anthropic models, so use the Anthropic rows of `catalog.mjs` and keep the effort inside the levels listed for that model. A CLI older than the model ID warns that it does not know it (seen with `claude-sonnet-5-5` on Claude Code 2.1.281): update the CLI with the user's consent instead of falling back silently.
