// Pure read-only preview builders (MF-09, #132).
//
// Every supported mutation can be previewed with a human diff before any
// write: these builders turn already-computed state (the context-policy
// comparison and the agent-routing desired assignments) into the diff a
// later --apply would write. Nothing here reads files, spawns processes or
// writes anything; callers pass in the derived rows and the current state.
//
// Policy math is not re-derived here: context changes come from
// scripts/context-policy.mjs compareWithSettings() output, and routing
// changes come from the desired assignments agent-routing.mjs computes for
// its --apply path.
import { compareWithSettings } from "../context-policy.mjs";

const show = (value) => (value == null ? "null" : String(value));

function contextChange(item, settings) {
  const removable = item.expected == null;
  const proposed = removable ? null : item.expected;
  let reason;
  if (item.state === "match") reason = "effective reserve already matches via the global reserve; --apply writes it as an explicit per-model override";
  else if (item.state === "drift") reason = "installed reserve differs from the derived reserve";
  else if (item.state === "unknown") reason = "no installed reserve; the derived reserve would be written";
  else if (item.state === "invalid") {
    reason = item.reason ? `active reserve is invalid (${item.reason})` : "active reserve is invalid";
    if (removable) reason += "; the invalid override would be removed so the global reserve applies again";
    else reason += "; the derived reserve would replace it";
  } else reason = `state ${item.state}`;
  return {
    route: item.route,
    field: "compaction.modelOverrides.reserveTokens",
    current: item.current ?? null,
    proposed,
    reason,
    evidence: item.state,
    state: item.state,
  };
}

/**
 * Build the context-settings preview from compareWithSettings() output.
 * Accepts the checked rows directly ({checked}), as a bare array, or as
 * ({rows, settings}) in which case the comparison is taken from
 * context-policy's compareWithSettings export (never re-derived here).
 * When settings are given, the preview is the file diff --apply would
 * write: a reserve that only matches via the global fallback is still a
 * change (apply adds the explicit override), and an invalid global
 * reserve with no override is reported as untouched by apply.
 */
export function buildContextPreview(input = {}) {
  const checked = Array.isArray(input)
    ? input
    : input.checked ?? (input.rows ? compareWithSettings(input.rows, input.settings ?? {}) : []);
  const settings = Array.isArray(input) ? undefined : input.settings;
  const overrides = settings?.compaction?.modelOverrides ?? {};
  const isChange = (item) => {
    if (!settings) return item.state === "drift" || item.state === "invalid" || item.state === "unknown";
    if (item.expected != null) return overrides[item.route]?.reserveTokens !== item.expected;
    // Invalid with no override: the invalid reserve is the global one, which
    // --apply never touches — a warning, not a change.
    return item.state === "invalid" && Object.hasOwn(overrides, item.route);
  };
  const warnings = settings
    ? checked
      .filter((item) => item.expected == null && item.state === "invalid" && !Object.hasOwn(overrides, item.route))
      .map((item) => ({
        route: item.route,
        field: "compaction.modelOverrides.reserveTokens",
        current: item.current ?? null,
        proposed: item.current ?? null,
        reason: `active reserve is invalid (${item.reason ?? "invalid"}); it is the global reserve, which --apply does not change — fix settings.compaction.reserveTokens by hand`,
        evidence: item.state,
        state: item.state,
      }))
    : [];
  const changes = checked.filter(isChange).map((item) => contextChange(item, settings));
  const unchangedCount = settings
    ? checked.filter((item) => item.expected != null && overrides[item.route]?.reserveTokens === item.expected).length
    : checked.filter((item) => item.state === "match").length;
  return {
    surface: "pi settings compaction (context-policy)",
    changes,
    warnings,
    unchangedCount,
    invalidCount: checked.filter((item) => item.state === "invalid").length,
    backup: { available: true, pattern: "timestamped settings backup before atomic write" },
    rollback: "restore backup file / re-apply previous derived policy",
    quotaImpact: "none — local reserve arithmetic only, no provider/quota change",
  };
}

export function formatContextPreview(preview) {
  const lines = [
    `preview: ${preview.surface}`,
    `surface: ${preview.surface}`,
    `backup: ${preview.backup.available ? "available" : "unavailable"} — ${preview.backup.pattern}`,
    `rollback: ${preview.rollback}`,
    `quotaImpact: ${preview.quotaImpact}`,
  ];
  for (const change of preview.changes) {
    lines.push(`${change.route} ${change.field}: ${show(change.current)} -> ${show(change.proposed)} (${change.evidence})`);
  }
  for (const warning of preview.warnings ?? []) {
    lines.push(`warning: ${warning.route} ${warning.field}: ${show(warning.current)} (${warning.evidence}) ${warning.reason}`);
  }
  if (!preview.changes.length) lines.push("(no changes)");
  lines.push(`changes=${preview.changes.length} unchanged=${preview.unchangedCount} invalid=${preview.invalidCount}`);
  return lines.join("\n");
}

const formatRoute = (model, thinking) => (model == null ? null : thinking ? `${model}:${thinking}` : String(model));

function normalizeDesired(entry) {
  const agent = entry.agent ?? entry.group ?? entry.role ?? null;
  const projected = entry.projected ?? null;
  const proposedModel = projected?.model ?? entry.proposedModel ?? entry.desiredModel ?? entry.model ?? null;
  const proposedThinking = projected?.thinking ?? entry.proposedThinking ?? entry.thinking ?? null;
  return { agent, role: entry.role ?? agent, proposedModel, proposedThinking, raw: entry };
}

function currentRoute(current, hasCurrent, entry, agent) {
  if (hasCurrent) {
    const saved = agent == null ? undefined : current?.[agent];
    if (typeof saved === "string") return { model: saved, thinking: null, rawEntry: { model: saved } };
    return { model: saved?.model ?? null, thinking: saved?.thinking ?? saved?.effort ?? null, rawEntry: saved ?? null };
  }
  const gentle = entry.gentle ?? {};
  return { model: gentle.model ?? null, thinking: gentle.thinking ?? null, rawEntry: null };
}

// Mirror of agent-routing's projectEntry: the saved entry apply writes
// keeps only model, thinking (when projected) and a previous tier.
function projectedEntry(previous, proposedModel, proposedThinking) {
  return {
    model: proposedModel,
    ...(proposedThinking ? { thinking: proposedThinking } : {}),
    ...(previous?.tier ? { tier: previous.tier } : {}),
  };
}

/**
 * Build the gentle-pi models.json preview. `current` is the saved routing
 * map the --apply path would rewrite (agent -> {model, thinking}); `desired`
 * is the list of desired assignments (agent-routing report rows, or plain
 * {agent, role, projected|proposedModel} entries). An assignment is a
 * change when the entry --apply would write differs from the saved entry
 * — including effort->thinking normalization or dropped fields, not only
 * a model/thinking difference.
 *
 * The routing script computes no quota impact per assignment, so a change
 * carries 'unknown — see quota command' unless the desired entry itself
 * carries a quotaImpact (or an evidence string mentioning quota).
 */
export function buildRoutingPreview({ current, desired = [] } = {}) {
  const hasCurrent = current !== undefined && current !== null;
  const changes = [];
  let unchangedCount = 0;
  for (const entry of desired) {
    if (!entry || typeof entry !== "object") continue;
    const { agent, role, proposedModel, proposedThinking, raw } = normalizeDesired(entry);
    if (!agent || proposedModel == null) continue;
    const cur = currentRoute(current, hasCurrent, raw, agent);
    const currentModel = formatRoute(cur.model, cur.thinking);
    const shownProposed = formatRoute(proposedModel, proposedThinking);
    const nextEntry = projectedEntry(hasCurrent ? cur.rawEntry : null, proposedModel, proposedThinking);
    const entryChanged = hasCurrent && JSON.stringify(nextEntry) !== JSON.stringify(cur.rawEntry);
    if (!entryChanged && currentModel === shownProposed) {
      unchangedCount += 1;
      continue;
    }
    const quotaImpact = typeof raw.quotaImpact === "string" && raw.quotaImpact
      ? raw.quotaImpact
      : typeof raw.evidence === "string" && /quota/i.test(raw.evidence)
        ? raw.evidence
        : "unknown — see quota command";
    const evidenceBits = [];
    if (raw.status) evidenceBits.push(`status=${raw.status}`);
    if (raw.gentle?.source) evidenceBits.push(`source=${raw.gentle.source}`);
    if (typeof raw.evidence === "string" && raw.evidence) evidenceBits.push(raw.evidence);
    changes.push({
      agent,
      role,
      group: agent,
      currentModel,
      proposedModel: shownProposed,
      reason: cur.model == null ? "no saved route; the projected route would be written" : entryChanged && cur.model === proposedModel ? "apply rewrites the saved entry (effort/tier normalization); the effective route is unchanged" : "projected route differs from the saved route in models.json",
      evidence: evidenceBits.length ? evidenceBits.join(" ") : "desired assignment computed by agent-routing --apply path",
      quotaImpact,
    });
  }
  return {
    surface: "gentle-pi models.json role assignments",
    changes,
    unchangedCount,
    backup: { available: true, pattern: ".bak sibling created on apply" },
    rollback: "restore .bak",
  };
}

export function formatRoutingPreview(preview) {
  const lines = [
    `preview: ${preview.surface}`,
    `surface: ${preview.surface}`,
    `backup: ${preview.backup.available ? "available" : "unavailable"} — ${preview.backup.pattern}`,
    `rollback: ${preview.rollback}`,
  ];
  for (const change of preview.changes) {
    lines.push(`${change.agent} (${change.role}): ${show(change.currentModel)} -> ${show(change.proposedModel)} (${change.evidence}) quotaImpact=${change.quotaImpact}`);
  }
  if (!preview.changes.length) lines.push("(no changes)");
  lines.push(`changes=${preview.changes.length} unchanged=${preview.unchangedCount ?? 0}`);
  return lines.join("\n");
}
