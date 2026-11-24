# CLIProxyAPI v8.0.77 / v8.0.80 to v8.1.2 deltas

Ticket: https://github.com/darkrei08/pi-model-fit/issues/42
Sources: GitHub release API for `router-for-me/CLIProxyAPI`, upstream release notes and commits, local `cliproxy-store/config/config.yaml`, `cliproxy-stack/docker-compose.yml`, `pi-model-fit/references/gateway-sync/`. Access date: 2026-11-24.

## Release chain

- v8.0.77, 2026-11-17: previously running image.
- v8.0.78 and v8.0.79: migration warning and Home Codex continuity.
- v8.0.80, 2026-11-20: last 8.0.x, auth and streaming only.
- v8.1.0, 2026-11-21: GitHub Copilot provider, preset-based in-memory catalog.
- v8.1.1, 2026-11-22: Copilot OAuth management API, unified Copilot/Devin routes, Gemini 4 Neon.
- v8.1.2, 2026-11-23: Antigravity thinking-group routing, Copilot assistant text fix, thinking budget fixes.

The current stack pins `eceasy/cli-proxy-api:v8.1.2`.

## Antigravity thinking routing

v8.1.2 publishes grouped models as `<group>-high` and `<group>-low` variants, extracts the requested level from OpenAI, Gemini and Claude request shapes, and routes to the matching variant. No local config is required because store config contains no explicit `thinking:` blocks. Usage rows will show upstream variant in `Model` and public name in `Alias`, so keeper aggregation can produce `<group>-high` and `<group>-low` rows.

## Copilot

Copilot is new and opt-in. Store config has zero `copilot` entries and remains on the old channel list, so there is no regression and no benefit until an account is linked. Management API adds Copilot OAuth only under `/v8/management`.

## Catalog shape

`/v1/models` DTO shape is unchanged. Content changed: thinking variants, Copilot/Devin channel-prefixed ids and preserved unknown Antigravity models. Local sync grew from 37 models to 38; the added id is `gemini-4-hydrogen-xhigh`. Suffixed ids such as `gemini-3.8-flash-high` already existed before v8.1.2.

## Management API

`/v0/management` remains supported. v8 adds `GET /v8/management/server/server-id` and `X-CPA-SERVER-ID` on authenticated management responses. `server.server-id` already exists in local config version 8, so no rewrite is needed.

## Migration conclusion

No migration required. Local config is already `config-version: 8` and has `server.server-id`. The upstream rule says a successful `/v8/management` write, not mere GET, migrates legacy files; this file was already written in v8 form.

## Keeper compatibility

Upstream keeper uses v8 management endpoints and requires CPA v8.0.12 or later; v8.1.2 clears that. The deployed local keeper image source is no longer on disk, so its exact version and endpoint family remain UNKNOWN. The `Model`/`Alias` change can create new per-variant usage rows.

## Backup and config sufficiency

Config and auths are covered by GitStore and `scripts/backup.sh`; `server.server-id` is preserved in versioned config. Pre-existing gaps: no backup schedule, DB backup role absent, local restic setup unresolved, `data/databasus/secret.key` and `data/plugins` outside scope, and keeper image not reproducible from source. These gaps are not introduced by v8.1.2.

## Verified versus unknown

Verified: release chain, delta config template, thinking routing code, management v8 docs, local config v8 state, pin to v8.1.2, catalog growth.
Unknown: running keeper image version, whether local `kv.db` holds Antigravity snapshots, whether deployed fork uses v0 or v8 endpoints, runtime behavior of variant ids in the keeper panel.
