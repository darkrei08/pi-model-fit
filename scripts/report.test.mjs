import test from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const repoRoot = join(import.meta.dirname, "..");
const reportOutDir = () => mkdtempSync(join(repoRoot, "reports", ".tmp-report-test-"));

test("report derives role and matrix recommendations from current runtime routes", () => {
  const dir = reportOutDir();
  const runtimeDir = mkdtempSync(join(tmpdir(), "pi-model-fit-runtime-"));
  const piDir = join(runtimeDir, "agent");
  const rolesDir = join(piDir, "pi-ext-roles", "roles");
  const binDir = join(runtimeDir, "bin");
  const output = join(dir, "report.md");
  try {
    mkdirSync(rolesDir, { recursive: true });
    mkdirSync(binDir, { recursive: true });
    writeFileSync(join(rolesDir, "developer.md"), "---\nmodel: cliproxyapi/go/deepseek-v4.1-flash\n---\n");
    writeFileSync(join(rolesDir, "tests-expert.md"), "---\nmodel: opencode-go/deepseek-v4.1-flash\n---\n");
    writeFileSync(join(rolesDir, "architect.md"), "---\nmodel: cliproxyapi/go/deepseek-v4-pro\n---\n");
    writeFileSync(join(rolesDir, "reviewer.md"), "---\nmodel: cliproxyapi/gpt-6-sol\n---\n");
    writeFileSync(join(piDir, "pi-ext-roles", "settings.json"), JSON.stringify({ modelAliases: { "reviewer-model": "cliproxyapi/gpt-6-sol" } }));
    writeFileSync(join(piDir, "auth.json"), JSON.stringify({ "google-antigravity": {} }));
    // Non-secret GGA metadata lives beside the Pi config; the fixture supplies its
    // own so the test never depends on the developer's untracked `.gga`.
    writeFileSync(join(piDir, ".gga"), 'PROVIDER="kilo:reviewer-model"\n');
    writeFileSync(join(piDir, "pi-ha-role-groups.json"), JSON.stringify({
      roleGroups: { developer: "development", "tests-expert": "testing", architect: "architecture", reviewer: "review" },
    }));
    writeFileSync(join(piDir, "ha.json"), JSON.stringify({
      groups: {
        development: { entries: [{ id: "cliproxyapi/go/deepseek-v4.1-flash" }] },
        testing: { entries: [{ id: "opencode-go/deepseek-v4.1-flash" }] },
        architecture: { entries: [{ id: "cliproxyapi/go/deepseek-v4-pro" }, { id: "cliproxyapi/gpt-6-sol" }] },
        review: { entries: [{ id: "cliproxyapi/gpt-6-sol" }] },
      },
    }));
    const pi = join(binDir, "pi");
    writeFileSync(pi, [
      "#!/usr/bin/env bash",
      "cat <<'OUT'",
      "provider model context max-out thinking images",
      "cliproxyapi go/deepseek-v4.1-flash 1000000 64000 yes no",
      "opencode-go deepseek-v4.1-flash 384000 64000 yes no",
      "cliproxyapi gemini-4-hydrogen-xhigh 1000000 64000 yes no",
      "cliproxyapi go/deepseek-v4-pro 1000000 64000 yes no",
      "cliproxyapi gpt-6-sol 1000000 64000 yes no",
      "OUT",
    ].join("\n"));
    chmodSync(pi, 0o755);
    const bridge = join(binDir, "kilo");
    writeFileSync(bridge, [
      "#!/usr/bin/env bash",
      "[ \"$1\" = \"--list-models\" ] || exit 2",
      "cat <<'OUT'",
      "provider model context max-out thinking images",
      "cliproxyapi gpt-6-sol 1000000 64000 yes no",
      "OUT",
    ].join("\n"));
    chmodSync(bridge, 0o755);
    const result = spawnSync(process.execPath, ["scripts/report.mjs", "--out", output], {
      encoding: "utf8",
      timeout: 180_000,
      env: {
        ...process.env,
        PATH: `${binDir}:${process.env.PATH}`,
        PI_CODING_AGENT_DIR: piDir,
        PI_MODEL_PREFLIGHT_HA_CONFIG: join(piDir, "ha.json"),
        PI_MODEL_PREFLIGHT_CACHE: join(runtimeDir, "preflight.json"),
        GGA_PROVIDER: "",
      },
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const report = readFileSync(output, "utf8");
    const sourceSection = report.slice(report.indexOf("## 0."), report.indexOf("| Provider route"));
    const sourceRows = sourceSection.match(/^\| `[^`]+` \| (?:verified|partially_verified|unavailable|deployment_specific) \|/gm) ?? [];
    const sourceCount = JSON.parse(readFileSync(join(repoRoot, "references", "source-index.json"), "utf8")).sources.length;
    assert.equal(sourceRows.length, sourceCount);
    assert.doesNotMatch(sourceSection, /\| ok \|/);
    assert.match(report, /\| `google-antigravity` \| configured \| 1 \| available in Pi \|/);
    assert.match(report, /The requested Google Antigravity route is available in Pi according to the local Pi inventory/);
    const roleSections = report.slice(report.indexOf("## 5."), report.indexOf("## 6."));
    const haSections = report.slice(report.indexOf("## 6."), report.indexOf("## 8."));
    assert.ok(roleSections.includes("cliproxyapi/go/deepseek-v4.1-flash"));
    assert.ok(haSections.includes("cliproxyapi/gpt-6-sol"));
    assert.match(roleSections, /cliproxyapi\/go\/deepseek-v4\.1-flash/);
    assert.match(haSections, /cliproxyapi\/go\/deepseek-v4-pro/);
    assert.match(roleSections, /opencode-go\/deepseek-v4\.1-flash/);
    assert.match(roleSections, /Billing domain/);
    assert.match(roleSections, /\| \*\*reviewer\*\* \| .* \| openai-codex \| UNKNOWN \|/);
    assert.doesNotMatch(roleSections, /cliproxyapi\/(?:claude-sonnet-4-6|gemini-3\.8-flash-tiered|gemini-3\.5-flash-lite)/);
    assert.doesNotMatch(roleSections, /claude-(?:sonnet|opus)-5-5|cat-jam-free|gemini-pro-agent/);
    assert.doesNotMatch(report, /:(?:off|minimal|low|medium|high|xhigh|max):UNKNOWN/);
    assert.doesNotMatch(report, /All configured groups are reachable/);
    assert.match(report, /## 8\. Comparison/);
    assert.match(report, /## 9\. Open items/);
    assert.match(report, /entitlement, inference, and quota UNKNOWN/);
    assert.match(report, /\*\*GGA Configuration Source\*\*: `\.gga PROVIDER metadata`/);
    assert.match(report, /\*\*Effective GGA Route\*\*: `cliproxyapi\/gpt-6-sol`/);
    assert.match(report, /\*\*GGA Availability\*\*: \*\*Bridge-listed\*\*/);
    assert.match(report, /\*\*Recommended GGA Model\*\*: `cliproxyapi\/gpt-6-sol`/);
    assert.match(report, /`parameter-index\.json`/);
    assert.doesNotMatch(report, /FILE_PATTERNS|EXCLUDE_PATTERNS|RULES_FILE/);
    assert.doesNotMatch(report, /\| .* \| ok \|/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(runtimeDir, { recursive: true, force: true });
  }
});

test("report follows the runtime role binding, normalizes suffixed role routes, and preserves GGA xhigh", () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-model-fit-fixture-"));
  const agentDir = join(dir, "agent");
  const rolesDir = join(agentDir, "pi-ext-roles", "roles");
  const binDir = join(dir, "bin");
  const outDir = reportOutDir();
  const output = join(outDir, "report.md");
  try {
    mkdirSync(rolesDir, { recursive: true });
    mkdirSync(binDir, { recursive: true });
    writeFileSync(join(rolesDir, "reviewer.md"), "---\nmodel: cliproxyapi/gpt-6.2-sol:high\n---\n");
    writeFileSync(join(rolesDir, "architect.md"), "---\nmodel: cliproxyapi/gpt-6.1-sol:medium\n---\n");
    writeFileSync(join(agentDir, "pi-ext-roles", "settings.json"), JSON.stringify({ modelAliases: {} }));
    writeFileSync(join(agentDir, "pi-ha-role-groups.json"), JSON.stringify({ roleGroups: { reviewer: "reviewer", architect: "custom" } }));
    const haPath = join(dir, "ha.json");
    writeFileSync(haPath, JSON.stringify({
      groups: {
        reviewer: { entries: [{ id: "cliproxyapi/gpt-6.2-sol:medium" }, { id: "cliproxyapi/review-fb" }] },
        custom: { entries: [{ id: "cliproxyapi/gpt-6.1-sol" }, { id: "cliproxyapi/custom-fb" }] },
      },
    }));
    writeFileSync(join(binDir, "pi"), [
      "#!/usr/bin/env bash",
      "cat <<'OUT'",
      "provider model context max-out thinking images",
      "cliproxyapi gpt-6.2-sol 1050000 128000 yes no",
      "cliproxyapi gpt-6.1-sol 1050000 128000 yes no",
      "cliproxyapi review-fb 400000 64000 yes no",
      "cliproxyapi custom-fb 400000 64000 yes no",
      "opencode-go grok-4.7 500000 500000 yes no",
      "opencode-go tight-headroom 100000 90000 yes no",
      ...Array.from({ length: 26 }, (_, index) => `cliproxyapi extra-model-${index} 1050000 128000 yes no`),
      "OUT",
    ].join("\n"));
    chmodSync(join(binDir, "pi"), 0o755);
    const result = spawnSync(process.execPath, ["scripts/report.mjs", "--out", output], {
      encoding: "utf8",
      timeout: 180_000,
      env: {
        ...process.env,
        PATH: `${binDir}:${process.env.PATH}`,
        PI_CODING_AGENT_DIR: agentDir,
        PI_MODEL_PREFLIGHT_HA_CONFIG: haPath,
        PI_MODEL_PREFLIGHT_CACHE: join(dir, "preflight.json"),
        GGA_PROVIDER: "kilo:cliproxyapi/gpt-6-sol:xhigh",
      },
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const report = readFileSync(output, "utf8");
    assert.match(report, /\| \*\*architect\*\* \| `cliproxyapi\/gpt-6\.1-sol:medium` \| `custom` \| cliproxyapi\/custom-fb/);
    assert.match(report, /\| \*\*reviewer\*\* \| `cliproxyapi\/gpt-6\.2-sol:high` \| `reviewer` \| cliproxyapi\/review-fb/);
    assert.match(report, /\| \*\*reviewer\*\* \| `cliproxyapi\/gpt-6\.2-sol` \| Pi-listed;/);
    assert.match(report, /\*\*Current Reviewer Role\*\*: `cliproxyapi\/gpt-6\.2-sol:high`/);
    assert.match(report, /\*\*GGA Configuration Source\*\*: `GGA_PROVIDER override`/);
    assert.match(report, /\*\*Effective GGA Route\*\*: `cliproxyapi\/gpt-6-sol:xhigh`/);
    assert.match(report, /\*\*Configured GGA Provider\*\*: `cliproxyapi`/);
    assert.match(report, /\*\*Configured GGA Model\*\*: `gpt-6-sol`/);
    assert.match(report, /\*\*Configured GGA Effort\*\*: `xhigh`/);
    assert.match(report, /\*\*GGA Availability\*\*: \*\*UNKNOWN\*\*/);
    assert.match(report, /\*\*Recommended GGA Model\*\*: no substitution authorized/);
    assert.doesNotMatch(report, /\| .* \| ok \|/);
    assert.match(report, /## 8\. Comparison/);
    assert.match(report, /## 9\. Open items/);
    assert.match(report, /\*\*Per-route Reserve\*\*:.*maxTokens/);
    const budgetStart = report.indexOf("### Context Budget Analysis Table");
    const budgetEnd = report.indexOf("\n---\n", budgetStart);
    const budgetRows = report.slice(budgetStart, budgetEnd).split("\n").filter((line) => line.startsWith("| `"));
    assert.ok(budgetRows.length > 25);
    assert.match(report, /Zero input headroom/);
    assert.match(report, /Insufficient input headroom/);
    assert.match(report, /grok-4\.7: zero input headroom/);
    assert.match(report, /tight-headroom: insufficient input headroom/);
    for (const row of budgetRows) {
      const columns = row.split("|").map((column) => column.trim());
      const context = Number(columns[2]);
      const maxOutput = Number(columns[3]);
      const trigger = Number(columns[4].replace(/,/g, "").split(" ")[0]);
      const reserve = Math.max(maxOutput, 16_384);
      assert.ok(reserve >= Math.max(maxOutput, 16_384));
      assert.equal(trigger, context - reserve);
    }
    assert.doesNotMatch(report, /:(?:off|minimal|low|medium|high|xhigh|max):UNKNOWN/);

    const jsonOutput = join(outDir, "report.json");
    const jsonResult = spawnSync(process.execPath, ["scripts/report.mjs", "--json", "--out", jsonOutput], {
      encoding: "utf8",
      timeout: 180_000,
      env: {
        ...process.env,
        PATH: `${binDir}:${process.env.PATH}`,
        PI_CODING_AGENT_DIR: agentDir,
        PI_MODEL_PREFLIGHT_HA_CONFIG: haPath,
        PI_MODEL_PREFLIGHT_CACHE: join(dir, "preflight.json"),
        GGA_PROVIDER: "kilo:cliproxyapi/gpt-6-sol:xhigh",
      },
    });
    assert.equal(jsonResult.status, 0, jsonResult.stderr || jsonResult.stdout);
    const snapshot = JSON.parse(readFileSync(jsonOutput, "utf8"));
    assert.equal(snapshot.ggaReviewer.currentRole.model, "cliproxyapi/gpt-6.2-sol");
    assert.equal(snapshot.ggaReviewer.effectiveRoute, "cliproxyapi/gpt-6-sol:xhigh");
    assert.equal(snapshot.ggaReviewer.configuredEffort, "xhigh");
    assert.equal(snapshot.ggaReviewer.recommendedModel, null);
    assert.equal(snapshot.ggaReviewer.availability, "UNKNOWN");
    assert.equal(snapshot.registries.parameterIndex.indexId, "pi-model-fit-parameter-index");
    const reviewerRoute = snapshot.benchmark.routes.find((row) => row.source === "role:reviewer");
    assert.equal(reviewerRoute.route, "cliproxyapi/gpt-6.2-sol:high");
    assert.equal(reviewerRoute.model, "cliproxyapi/gpt-6.2-sol");
    assert.equal(reviewerRoute.effort, "high");
    assert.equal(reviewerRoute.evidence.piListed, "PASS");
    const inventoryRole = snapshot.inventory.roles.find((role) => role.role === "reviewer");
    assert.equal(inventoryRole.available, true);
    assert.equal(inventoryRole.context, "1050000");
    assert.equal(inventoryRole.effort, "high");
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(outDir, { recursive: true, force: true });
  }
});

test("report refuses an output path outside a git worktree or installed skill directory", () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-model-fit-outside-"));
  const output = join(dir, "report.md");
  try {
    const result = spawnSync(process.execPath, [join(repoRoot, "scripts", "report.mjs"), "--out", output], {
      encoding: "utf8",
      timeout: 180_000,
    });
    assert.notEqual(result.status, 0, "report must refuse an output path outside every allowed root");
    assert.match(result.stderr, /outside a git worktree or installed skill directory/);
    assert.equal(existsSync(output), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("report writes the default report inside the repository report directory", () => {
  const date = new Date().toISOString().slice(0, 10);
  const expected = join(repoRoot, "reports", `${date}.md`);
  const original = existsSync(expected) ? readFileSync(expected) : null;
  try {
    const result = spawnSync(process.execPath, [join(repoRoot, "scripts", "report.mjs")], {
      encoding: "utf8",
      timeout: 180_000,
      cwd: tmpdir(),
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(result.stdout, new RegExp(`Report written to ${expected.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    assert.equal(existsSync(expected), true);
  } finally {
    //NOTE: a dated report is tracked state; restore it so a suite run leaves the worktree clean.
    if (original) writeFileSync(expected, original);
    else rmSync(expected, { force: true });
  }
  if (original) assert.deepEqual(readFileSync(expected), original, "the suite must leave a preexisting dated report byte-identical");
});
