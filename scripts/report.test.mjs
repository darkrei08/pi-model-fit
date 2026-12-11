import test from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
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

test("report refuses an output path outside the user reports dir, a git worktree, or the installed skill directory", () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-model-fit-outside-"));
  const output = join(dir, "report.md");
  try {
    const result = spawnSync(process.execPath, [join(repoRoot, "scripts", "report.mjs"), "--out", output], {
      encoding: "utf8",
      timeout: 180_000,
    });
    assert.notEqual(result.status, 0, "report must refuse an output path outside every allowed root");
    assert.match(result.stderr, /outside the user reports dir, a git worktree, or the installed skill directory/);
    assert.equal(existsSync(output), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("report refuses an --out path that symlinks outside every allowed root", () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-model-fit-symlink-"));
  const link = join(repoRoot, "reports", `.tmp-report-link-${process.pid}`);
  const output = join(link, "report.md");
  try {
    symlinkSync(dir, link, "dir");
    const result = spawnSync(process.execPath, [join(repoRoot, "scripts", "report.mjs"), "--out", output], {
      encoding: "utf8",
      timeout: 180_000,
    });
    assert.notEqual(result.status, 0, "report must refuse a symlinked --out escaping every allowed root");
    assert.equal(existsSync(output), false);
  } finally {
    try { unlinkSync(link); } catch { /* already gone */ }
    rmSync(dir, { recursive: true, force: true });
  }
});

test("report refuses a dangling-symlink --out and a symlinked .json sibling", () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-model-fit-dangling-"));
  const dangling = join(repoRoot, "reports", `.tmp-report-dangling-${process.pid}.md`);
  const mdWithBadJson = join(repoRoot, "reports", `.tmp-report-json-${process.pid}.md`);
  const jsonLink = mdWithBadJson.replace(/\.md$/, ".json");
  const outsideTarget = join(dir, "outside.md");
  const outsideJson = join(dir, "outside.json");
  try {
    symlinkSync(outsideTarget, dangling);
    const r1 = spawnSync(process.execPath, [join(repoRoot, "scripts", "report.mjs"), "--out", dangling], { encoding: "utf8", timeout: 180_000 });
    assert.notEqual(r1.status, 0, "a dangling symlink escaping the allowed roots must be refused");
    assert.equal(existsSync(outsideTarget), false);
    symlinkSync(outsideJson, jsonLink);
    const r2 = spawnSync(process.execPath, [join(repoRoot, "scripts", "report.mjs"), "--json", "--out", mdWithBadJson], { encoding: "utf8", timeout: 180_000 });
    assert.notEqual(r2.status, 0, "a .json sibling symlink escaping the allowed roots must be refused");
    assert.equal(existsSync(outsideJson), false);
    assert.equal(existsSync(mdWithBadJson), false);
  } finally {
    for (const link of [dangling, jsonLink]) { try { unlinkSync(link); } catch { /* already gone */ } }
    rmSync(dir, { recursive: true, force: true });
  }
});

test("report writes the default report inside the user reports dir, not the package reports directory", () => {
  const date = new Date().toISOString().slice(0, 10);
  const reportsDir = mkdtempSync(join(tmpdir(), "pi-model-fit-default-reports-"));
  const expected = join(reportsDir, `${date}.md`);
  const packageExpected = join(repoRoot, "reports", `${date}.md`);
  const packageOriginal = existsSync(packageExpected) ? readFileSync(packageExpected) : null;
  try {
    const result = spawnSync(process.execPath, [join(repoRoot, "scripts", "report.mjs")], {
      encoding: "utf8",
      timeout: 180_000,
      cwd: tmpdir(),
      env: { ...process.env, PI_MODEL_FIT_REPORTS_DIR: reportsDir },
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(result.stdout, new RegExp(`Report written to ${expected.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    assert.equal(existsSync(expected), true);
    assert.equal(packageOriginal ? readFileSync(packageExpected).equals(packageOriginal) : !existsSync(packageExpected), true, "the package reports/ directory must stay untouched");
  } finally {
    rmSync(reportsDir, { recursive: true, force: true });
  }
});

test("report freezes live inputs and --from-evidence replays byte-identically offline", () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-model-fit-replay-"));
  const agentDir = join(dir, "agent");
  const rolesDir = join(agentDir, "pi-ext-roles", "roles");
  const binDir = join(dir, "bin");
  const reportsDir = join(dir, "reports");
  const output = join(reportsDir, "original.md");
  const replayOutput = join(reportsDir, "replay.md");
  try {
    mkdirSync(rolesDir, { recursive: true });
    mkdirSync(binDir, { recursive: true });
    mkdirSync(reportsDir, { recursive: true });
    writeFileSync(join(rolesDir, "reviewer.md"), "---\nmodel: cliproxyapi/gpt-6-sol\n---\n");
    writeFileSync(join(rolesDir, "developer.md"), "---\nmodel: cliproxyapi/go/deepseek-v4.1-flash\n---\n");
    writeFileSync(join(agentDir, "pi-ext-roles", "settings.json"), JSON.stringify({ modelAliases: { "reviewer-model": "cliproxyapi/gpt-6-sol" } }));
    writeFileSync(join(agentDir, ".gga"), 'PROVIDER="kilo:reviewer-model"\n');
    writeFileSync(join(agentDir, "pi-ha-role-groups.json"), JSON.stringify({ roleGroups: { reviewer: "review", developer: "development" } }));
    const haPath = join(dir, "ha.json");
    writeFileSync(haPath, JSON.stringify({
      groups: {
        review: { entries: [{ id: "cliproxyapi/gpt-6-sol" }] },
        development: { entries: [{ id: "cliproxyapi/go/deepseek-v4.1-flash" }] },
      },
    }));
    writeFileSync(join(binDir, "pi"), [
      "#!/usr/bin/env bash",
      "cat <<'OUT'",
      "provider model context max-out thinking images",
      "cliproxyapi gpt-6-sol 1000000 64000 yes no",
      "cliproxyapi go/deepseek-v4.1-flash 1000000 64000 yes no",
      "OUT",
    ].join("\n"));
    chmodSync(join(binDir, "pi"), 0o755);
    writeFileSync(join(binDir, "kilo"), [
      "#!/usr/bin/env bash",
      "[ \"$1\" = \"--list-models\" ] || exit 2",
      "cat <<'OUT'",
      "provider model context max-out thinking images",
      "cliproxyapi gpt-6-sol 1000000 64000 yes no",
      "OUT",
    ].join("\n"));
    chmodSync(join(binDir, "kilo"), 0o755);
    const liveEnv = {
      ...process.env,
      PATH: `${binDir}:${process.env.PATH}`,
      PI_CODING_AGENT_DIR: agentDir,
      PI_MODEL_PREFLIGHT_HA_CONFIG: haPath,
      PI_MODEL_PREFLIGHT_CACHE: join(dir, "preflight.json"),
      PI_MODEL_FIT_REPORTS_DIR: reportsDir,
      GGA_PROVIDER: "",
    };
    const live = spawnSync(process.execPath, [join(repoRoot, "scripts", "report.mjs"), "--out", output], {
      encoding: "utf8", timeout: 180_000, env: liveEnv,
    });
    assert.equal(live.status, 0, live.stderr || live.stdout);
    const inputsDir = join(reportsDir, `inputs-${new Date().toISOString().slice(0, 10)}`);
    for (const name of ["metadata.json", "snapshot.json", "catalogs.json", "preflight-cache.json"]) {
      assert.equal(existsSync(join(inputsDir, name)), true, `frozen input ${name} must exist`);
    }
    const original = readFileSync(output);
    // Sabotage every live input: empty PATH bin, empty pi dir, no preflight
    // cache, different GGA override. Replay must still match byte-for-byte,
    // which proves no live probe, fetch, or bridge call fed the report.
    const emptyBin = join(dir, "empty-bin");
    const emptyAgent = join(dir, "empty-agent");
    mkdirSync(emptyBin, { recursive: true });
    mkdirSync(emptyAgent, { recursive: true });
    const replay = spawnSync(process.execPath, [join(repoRoot, "scripts", "report.mjs"), "--from-evidence", inputsDir, "--out", replayOutput], {
      encoding: "utf8", timeout: 180_000,
      env: {
        ...process.env,
        PATH: emptyBin,
        PI_CODING_AGENT_DIR: emptyAgent,
        PI_MODEL_PREFLIGHT_HA_CONFIG: join(dir, "missing-ha.json"),
        PI_MODEL_PREFLIGHT_CACHE: join(dir, "missing-preflight.json"),
        PI_MODEL_FIT_REPORTS_DIR: reportsDir,
        GGA_PROVIDER: "kilo:bogus/model",
      },
    });
    assert.equal(replay.status, 0, replay.stderr || replay.stdout);
    assert.equal(readFileSync(replayOutput).equals(original), true, "frozen replay must be byte-identical to the snapshot-fed original");
    // A second live run the same day must not overwrite the first snapshot.
    const secondOutput = join(reportsDir, "second.md");
    const second = spawnSync(process.execPath, [join(repoRoot, "scripts", "report.mjs"), "--out", secondOutput], {
      encoding: "utf8", timeout: 180_000, env: liveEnv,
    });
    assert.equal(second.status, 0, second.stderr || second.stdout);
    const inputsDirs = readdirSync(reportsDir).filter((name) => name.startsWith("inputs-")).sort();
    assert.ok(inputsDirs.length >= 2, `second same-day run must freeze beside the first, got: ${inputsDirs.join(", ")}`);
    assert.equal(existsSync(join(inputsDir, "snapshot.json")), true, "first frozen snapshot must survive the second run");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("report --from-evidence fails closed when the evidence dir is missing", () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-model-fit-noevidence-"));
  const output = join(dir, "report.md");
  try {
    const result = spawnSync(process.execPath, [join(repoRoot, "scripts", "report.mjs"), "--from-evidence", join(dir, "inputs-2099-01-01"), "--out", output], {
      encoding: "utf8", timeout: 180_000,
    });
    assert.notEqual(result.status, 0, "missing evidence must fail closed");
    assert.match(result.stderr, /--from-evidence.*missing metadata\.json.*cannot replay offline/);
    assert.equal(existsSync(output), false);
    const incompleteDir = join(dir, "inputs-incomplete");
    mkdirSync(incompleteDir, { recursive: true });
    writeFileSync(join(incompleteDir, "metadata.json"), JSON.stringify({ dateStr: "2099-01-01" }));
    writeFileSync(join(incompleteDir, "snapshot.json"), "{}");
    writeFileSync(join(incompleteDir, "catalogs.json"), "{}");
    const incomplete = spawnSync(process.execPath, [join(repoRoot, "scripts", "report.mjs"), "--from-evidence", incompleteDir, "--out", output], {
      encoding: "utf8", timeout: 180_000,
    });
    assert.notEqual(incomplete.status, 0, "incomplete evidence must fail closed");
    assert.match(incomplete.stderr, /metadata\.json lacks dateStr\/timestamp\/nodeVersion/);
    assert.equal(existsSync(output), false);
    const bare = spawnSync(process.execPath, [join(repoRoot, "scripts", "report.mjs"), "--from-evidence"], {
      encoding: "utf8", timeout: 180_000,
    });
    assert.notEqual(bare.status, 0, "--from-evidence without a directory must fail closed, not run live");
    assert.match(bare.stderr, /--from-evidence.*missing evidence directory argument/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
