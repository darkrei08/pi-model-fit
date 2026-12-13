// Cache freshness policy (MF-05, #128): one pure classification of what is
// cached in this repo, how long each datum class may be reused, and whether
// stale evidence may feed a new automatic routing decision. No cache system
// of its own: the existing stores keep their formats and TTLs.
//
// Cache audit (from source, 2026-12-10):
//
//   store / datum                                   class                    freshness today
//   ----------------------------------------------  -----------------------  -------------------------------
//   preflight file cache                            live runtime             generatedAt/expiresAt in the
//   (~/.cache/pi-model-fit/preflight.json,          availability             file; TTL DEFAULT_TTL_MS
//    scripts/preflight.mjs)                                                   (15 min, preflight.mjs:13);
//                                                                             probe bounded by
//                                                                             DEFAULT_TIMEOUT_MS (30 s)
//   inventory-snapshot in-process Map memo          live runtime             process lifetime; same
//   (lib/inventory-snapshot.mjs)                    availability             datum as the file cache,
//                                                                             single-flight, rejection evicts
//   plan detection (plan.mjs / plan-status.mjs)     subscription             live per operation (local
//                                                 entitlement              OAuth + one 10 s fetch);
//                                                                             nothing persisted
//   references/plan-allowances.json                 quota                    static file, capturedAt
//                                                 (published allowances)   2026-11-22; read fresh from
//                                                                             disk each run, datum is old
//   sources.mjs loadCatalogs() (models.dev,         research metadata        live fetch per operation,
//   LiteLLM, pi.dev)                                                           20 s timeout; no file cache
//   references/source-index.json,                   research metadata        committed files, no TTL
//   references/research/*.md, provider/model                                       in repo
//   indexes
//   benchmark snapshots (benchmark.mjs output,      static benchmark         committed/generated files
//   ingest-benchmarks.mjs upstreams fetchedAt,                               with captured/generated stamps,
//   references/model-observations.json)                                        no TTL in repo
//   catalog.mjs seen.json baseline                  configuration state      local file, no timestamp/TTL;
//                                                                             written only with --update
//   threshold-policy.json, role/settings files      configuration state      read per operation, no cache
//   session prompt-prefix telemetry                 research metadata        provider-side prefix cache
//   (cache-audit.mjs: usage cacheRead/cacheWrite)   (observed telemetry)     observed in session entries;
//                                                                             invalidated by model, tool,
//                                                                             system, compaction events
//
// Not caches: token cacheRead/cacheWrite counters in usage accounting, and
// the 30m/12h cache-write price tiers in opencode-overlay.mjs (a pricing
// dimension). The extension session_start path reuses the preflight datum
// above (cacheOnly), so it is covered by the live-availability rule.
import { DEFAULT_TTL_MS } from "../preflight.mjs";

// Live availability TTL is the preflight constant (scripts/preflight.mjs
// DEFAULT_TTL_MS). Do not invent a second number here.
export const LIVE_AVAILABILITY_TTL_MS = DEFAULT_TTL_MS;

export const CACHE_CLASSES = [
  "live-availability",
  "subscription-entitlement",
  "quota",
  "research-metadata",
  "static-benchmark",
  "configuration-state",
  "unknown",
];

export const INVALIDATION_REASONS = [
  "expired",
  "invalidated-by-refresh",
  "missing",
  "corrupt/unreadable",
];

const KIND_TO_CLASS = {
  "live-availability": "live-availability",
  availability: "live-availability",
  "live-runtime-availability": "live-availability",
  catalog: "live-availability",
  preflight: "live-availability",
  "subscription-entitlement": "subscription-entitlement",
  entitlement: "subscription-entitlement",
  plan: "subscription-entitlement",
  "quota": "quota",
  allowance: "quota",
  allowances: "quota",
  "research-metadata": "research-metadata",
  research: "research-metadata",
  metadata: "research-metadata",
  sources: "research-metadata",
  telemetry: "research-metadata",
  "session-prefix": "research-metadata",
  "prompt-prefix": "research-metadata",
  "static-benchmark": "static-benchmark",
  benchmark: "static-benchmark",
  benchmarks: "static-benchmark",
  "configuration-state": "configuration-state",
  configuration: "configuration-state",
  config: "configuration-state",
  settings: "configuration-state",
};

export function classifyCacheClass(kind) {
  const normalized = String(kind ?? "").trim().toLowerCase().replace(/_/g, "-");
  return KIND_TO_CLASS[normalized] ?? "unknown";
}

// TTL for a class: live availability reuses the preflight TTL; caller-supplied
// ttlMs wins where given; research/static/configuration have no repo TTL
// (null = no expiry), and unknown never expires into usability.
export function ttlForClass(cacheClass, ttlMs) {
  const cls = classifyCacheClass(cacheClass);
  if (Number.isFinite(ttlMs) && ttlMs > 0) return ttlMs;
  return cls === "live-availability" ? LIVE_AVAILABILITY_TTL_MS : null;
}

const toMs = (value) => {
  if (value == null) return null;
  if (value instanceof Date) { const ms = value.getTime(); return Number.isFinite(ms) ? ms : null; }
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const ms = Date.parse(String(value));
  return Number.isFinite(ms) ? ms : null;
};

const ROUTING_CLASSES = new Set(["live-availability", "subscription-entitlement", "quota"]);

// Assess one datum. Pure: pass `now` for determinism.
//   generatedAt        ISO string / epoch ms / Date, or null when age is unknown
//   now                reference time (default Date.now())
//   ttlMs / expiresAt  explicit expiry; otherwise the class TTL applies
//   class / kind       datum class or alias understood by classifyCacheClass
//   missing            datum absent entirely -> state "missing"
//   corrupt            datum present but unreadable -> invalidationReason
//                      "corrupt/unreadable", never reusable
//   invalidated        datum invalidated by a refresh/event ->
//                      invalidationReason "invalidated-by-refresh"
//   acquiredInThisOperation / sameOperation
//                      quota and entitlement evidence is reusable for a new
//                      automatic routing decision only when freshly acquired
//                      in this operation (flag) or at age exactly 0.
export function assessFreshness({
  generatedAt = null,
  now = Date.now(),
  ttlMs,
  expiresAt = null,
  class: cacheClass,
  kind,
  missing = false,
  corrupt = false,
  invalidated = false,
  acquiredInThisOperation = false,
  sameOperation,
} = {}) {
  const cls = classifyCacheClass(cacheClass ?? kind);
  const done = acquiredInThisOperation || sameOperation === true;
  const base = { class: cls, ageMs: null, expiresAt: null, reusableForRouting: false };

  if (missing) return { ...base, state: "missing", reason: "missing", invalidationReason: "missing" };
  if (corrupt) return { ...base, state: "unknown", reason: "corrupt/unreadable", invalidationReason: "corrupt/unreadable" };

  const generatedMs = toMs(generatedAt);
  const expiresMs = toMs(expiresAt)
    ?? (generatedMs !== null && ttlForClass(cls, ttlMs) !== null ? generatedMs + ttlForClass(cls, ttlMs) : null);
  const expiresIso = expiresMs !== null ? new Date(expiresMs).toISOString() : null;

  const nowMs = toMs(now);
  if (nowMs === null) return { ...base, expiresAt: expiresIso, state: "unknown", reason: "unknown-now", invalidationReason: null };

  if (generatedMs === null) {
    // No verifiable age. Only an explicit same-operation acquisition claim
    // (e.g. a live plan probe that records no timestamp) counts as fresh.
    if (done && ROUTING_CLASSES.has(cls) && !invalidated) {
      return { ...base, expiresAt: expiresIso, state: "fresh", reusableForRouting: true, reason: "acquired-in-this-operation", invalidationReason: null };
    }
    return { ...base, expiresAt: expiresIso, state: "unknown", reason: "unknown-age", invalidationReason: null };
  }

  const ageMs = nowMs - generatedMs;
  if (ageMs < 0) return { ...base, ageMs, expiresAt: expiresIso, state: "unknown", reason: "generated-in-future", invalidationReason: null };

  if (invalidated) return { ...base, ageMs, expiresAt: expiresIso, state: "stale", reason: "invalidated-by-refresh", invalidationReason: "invalidated-by-refresh" };

  if (cls === "unknown") return { ...base, ageMs, expiresAt: expiresIso, state: "unknown", reason: "unknown-class", invalidationReason: null };

  // Quota / entitlement: never reusable for a new automatic routing decision
  // unless freshly acquired in this operation.
  if (cls === "quota" || cls === "subscription-entitlement") {
    if (done || ageMs === 0) {
      return { ...base, ageMs, expiresAt: expiresIso, state: "fresh", reusableForRouting: true, reason: done ? "acquired-in-this-operation" : "age-zero", invalidationReason: null };
    }
    return { ...base, ageMs, expiresAt: expiresIso, state: "stale", reason: "not-acquired-in-this-operation", invalidationReason: null };
  }

  if (expiresMs !== null && nowMs >= expiresMs) {
    return { ...base, ageMs, expiresAt: expiresIso, state: "stale", reason: "expired", invalidationReason: "expired" };
  }

  const fresh = expiresMs === null || nowMs < expiresMs;
  return {
    ...base,
    ageMs,
    expiresAt: expiresIso,
    state: fresh ? "fresh" : "stale",
    reusableForRouting: fresh && cls === "live-availability",
    reason: expiresMs === null ? "no-ttl-for-class" : "within-ttl",
    invalidationReason: fresh ? null : "expired",
  };
}

export const assessCacheFreshness = assessFreshness;

// Quota-entry freshness (single owner, #19): a quota-remaining entry is fresh
// for this operation only via its explicit markers (reusableForRouting/fresh
// true, acquiredInThisOperation/sameOperation, or a nested freshness verdict);
// an explicit stale marker beats the caller flag. The selector gate 7, the
// fit-intents quota gate, and the registry move gate all reuse this rule.
export function quotaEntryFresh(entry, quotaFreshThisOperation) {
  if (!entry || typeof entry !== "object") return false;
  // W5 B: an explicit stale marker on the entry itself (snapshot fallback)
  // beats every acquired/caller flag — stale evidence is never fresh.
  if (entry.stale === true) return false;
  if (entry.reusableForRouting === false || entry.fresh === false) return false;
  if (entry.freshness && typeof entry.freshness === "object" && entry.freshness.reusableForRouting === false) return false;
  if (entry.reusableForRouting === true || entry.fresh === true) return true;
  if (entry.acquiredInThisOperation === true || entry.sameOperation === true) return true;
  if (entry.freshness && typeof entry.freshness === "object" && entry.freshness.reusableForRouting === true) return true;
  return quotaFreshThisOperation === true;
}
