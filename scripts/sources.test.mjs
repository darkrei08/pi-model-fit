#!/usr/bin/env node
import assert from "node:assert/strict";
import test from "node:test";
import { SOURCE_INDEX, SOURCE_URLS } from "./sources.mjs";

test("source index exposes the recurring public catalog URLs", () => {
  assert.equal(SOURCE_URLS.modelsDev, "https://models.dev/api.json");
  assert.equal(SOURCE_URLS.litellm, "https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json");
  assert.equal(SOURCE_URLS.piDevBase, "https://pi.dev/api/models/providers/");
});

test("source index keeps provider, purpose, scope, and evidence categories", () => {
  assert.ok(SOURCE_INDEX.sources.length >= 20);
  for (const source of SOURCE_INDEX.sources) {
    assert.equal(typeof source.id, "string");
    assert.equal(typeof source.provider, "string");
    assert.equal(typeof source.purpose, "string");
    assert.ok(Array.isArray(source.scope) && source.scope.length > 0);
    assert.match(source.evidenceType, /^(official_catalog|official_pricing|gateway|benchmark|community)$/);
    assert.equal(typeof source.access.primary, "string");
    assert.equal(typeof source.verification.status, "string");
  }
});

test("deployment-specific CLIProxyAPI endpoints do not commit a hostname", () => {
  const source = SOURCE_INDEX.sources.find((item) => item.id === "cliproxyapi-models-endpoint");
  assert.equal(source.url, undefined);
  assert.equal(source.urlTemplate, "${CLIPROXYAPI_MODELS_URL}");
  assert.equal(source.urlTemplateEnv, "CLIPROXYAPI_MODELS_URL");
  assert.equal(source.verification.status, "deployment_specific");
});

test("the unavailable Pi provider index remains explicit", () => {
  const source = SOURCE_INDEX.sources.find((item) => item.id === "pi-dev-provider-index");
  assert.equal(source.verification.status, "unavailable");
  assert.equal(source.verification.httpStatus, 501);
});
