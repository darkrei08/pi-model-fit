# pi-model-fit

pi-model-fit evaluates model routes, effort levels, context budgets, and evidence gates for Pi workflows. This glossary fixes the vocabulary used by the provider-inventory decision.

## Inventory

**CPA**:
The CLIProxyAPI deployment whose authenticated read endpoints expose configured accounts and models.
_Avoid_: gateway, proxy, CLI proxy API deployment

**CPA Inventory**:
The versioned set of provider, account, model, status, and model-support fields read from CLIProxyAPI.
_Avoid_: account list, provider list, gateway snapshot

**User-Declared Inventory**:
A provider inventory supplied by the human when CLIProxyAPI is unavailable or not deployed.
_Avoid_: assumed inventory, manual guess

**CPA Credential**:
An account or authentication record owned by CLIProxyAPI and identified by a credential name or `auth_index`.
_Avoid_: API key, token, secret

**auth_index**:
The opaque numeric or string index CLIProxyAPI uses to distinguish credentials inside requests and usage records.
_Avoid_: user id, account id

**Visible Account Label**:
The only account identifier permitted in pi-model-fit reports: the credential name when present, otherwise `auth_index`.
_Avoid_: email, username, account id

## Evidence

**Canonical CPA Field**:
A CLIProxyAPI or Keeper field admitted to the canonical schema with a field ID, source, access date, and confidence.
_Avoid_: raw field, raw response body, cached value

**Model Support**:
The set of models a credential can route to according to a CLIProxyAPI model-support endpoint.
_Avoid_: entitlement, quota, availability

**Credential Status**:
The observed CLIProxyAPI state of a credential, including disabled, unavailable, or runtime-only flags.
_Avoid_: account health, model health

**Usage Record**:
A time-bounded Keeper observation of model or credential consumption.
_Avoid_: quota, allowance, entitlement

**Pricing Record**:
A time-bounded price observation sourced from CLIProxyAPI, Keeper, or a vendor catalog.
_Avoid_: bill, invoice, charged amount

**Keeper Version**:
The version reported by CPA Usage Keeper through its version endpoint.
_Avoid_: deployment name, container tag

**Evidence Gate**:
One of the independent states that must be proven before a route is trusted: Pi-listed, catalog-listed, entitled, inference-verified, or quota-verified.
_Avoid_: available, healthy, compatible

**Evidence Dispute**:
A recorded disagreement between an observed CLIProxyAPI state and a user-declared inventory, with the observed state winning for the current report.
_Avoid_: conflict resolution, override

## Effort intelligence

**Executable Configuration**:
One candidate unit: provider route, exact model, native reasoning effort, context configuration and harness profile that can actually be requested.
_Avoid_: model score, model ranking

**Effort Capability Registry**:
The normalized reasoning controls a route supports (values, default, minimum, maximum, disableable, adaptive, explicit budget), each with its source and provenance.
_Avoid_: effort list, effort map

**Recommendation**:
The chosen executable configuration with its alternatives, confidence and explanation, produced deterministically from dated evidence and an explicit policy.
_Avoid_: best model, winner

**Unknown**:
A fact that was not observed. It is reported as unknown and never replaced by a default.
_Avoid_: assumed, default

**Unavailable**:
A fact observed to be absent or unreachable at a stated date and source, such as a route with no live credential.
_Avoid_: broken, missing
