# CLIProxyAPI OpenCode Go control check (2026-10-17)

Command:

```sh
node scripts/opencode-go-fit.mjs --url "$CLIPROXYAPI_MODELS_URL" --token-env CLIPROXYAPI_TOKEN --json
```

The command reads the local Docker Compose gateway only when an endpoint is explicitly configured. The token is read from the named environment variable and is never printed. It reports catalog suitability only; it does not send inference requests and does not change Pi consumer defaults.

Deterministic state checks from `node scripts/opencode-go-fit.test.mjs`:

| Injected gateway condition | Reported state | Credential output |
|---|---|---|
| No endpoint configured | `NOT RUN` | none |
| Endpoint configured without token | `UNVERIFIED` | none |
| HTTP 401 with configured token | `UNAUTHORIZED` | none |
| HTTP 200 with `data: []` | `EMPTY` | none |
| HTTP 200 with invalid JSON | `MALFORMED` | none |
| HTTP 200 with valid and malformed entries | `MALFORMED` | none |
| HTTP 200 with no free OpenCode Go entries | `NO_FREE_MODELS` | none |
| Connection failure | `UNAVAILABLE` | none |
| Valid catalog | `OK` | endpoint query and token redacted |

The valid fixture includes a free provider-tagged `cat-jam-free` entry, a paid OpenCode entry, and a non-OpenCode entry. The check confirms that provider/provider_id metadata is retained for filtering, only the free OpenCode Go entry is scored, its context/output/modalities/reasoning metadata is retained, and role recommendations remain marked `inferenceStatus: NOT RUN`.
