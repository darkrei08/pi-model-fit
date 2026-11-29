# Provider inventory source of truth

Status: accepted

pi-model-fit needs a provider and connected-account inventory before it can associate models and effort levels against the canonical comparison parameters. CLIProxyAPI v8 exposes account and model state through authenticated read endpoints, but deployments are optional and user-declared providers must still produce a useful report.

We decide that `GET /v8/management/credentials` is authoritative for account inventory and `GET /v1/models` is authoritative for model inventory when the user supplies a CLIProxyAPI base URL and scoped credentials. When CLIProxyAPI is unavailable, the report uses a user-declared inventory, marks it as `user-declared`, and keeps missing entitlement, quota, and inference gates as separate `UNKNOWN` values with reasons. A CLIProxyAPI observation of `disabled` or `unavailable` wins for the current report; the conflicting user declaration remains as a lower-confidence provenance record.

All CLIProxyAPI and Keeper fields are canonical, but canonical means a versioned schema with source, access date, and confidence, not raw response bodies. Reports display only a visible account label: the credential name when present, otherwise `auth_index` as a technical label. Emails, keys, cookies, tokens, `$TOKEN$` values, and raw billing bodies are never written to reports or memory. The parameter index must be extended with explicit CPA/Keeper field IDs; status, usage, and pricing remain time-bounded observations rather than permanent route facts. This decision is recorded here and in `GLOSSARY.md`; it does not change aliases, routes, credentials, or provider configuration.
