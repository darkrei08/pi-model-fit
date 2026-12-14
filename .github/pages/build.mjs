#!/usr/bin/env node
// Build the static GitHub Pages site from the repository evidence.
// Contract: PAGES_SOURCE_DIR points at the reports directory, PAGES_OUTPUT_DIR at the output.
// Every rendered number keeps a provenance badge: catalog, local measurement, or independent benchmark.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { contextPriceScatter, coverageBars } from "./charts.mjs";
import { loadEvidence } from "./data.mjs";
import { rankMeasured, rankReason } from "./rank.mjs";
import { badge, escapeHtml, markdownToHtml, page } from "./render.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, "..", "..");

const tokens = (value) => {
  if (value === null || value === undefined) return "-";
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value % 1_000_000 === 0 ? 0 : 1)}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}K`;
  return String(value);
};
const price = (value) => (value === null || value === undefined ? "-" : value === 0 ? "free" : `$${value}`);
const pct = (value) => (value === null || value === undefined ? "-" : `${value.toFixed(1)}%`);
const sortKey = (value) => (value === null || value === undefined ? -1 : value);
const sentences = (items) => items
  .filter(Boolean)
  .map((item) => (item.endsWith(".") ? item : `${item}.`))
  .join(" ");

function provenanceCell(row) {
  if (row.benchmark) return badge("measured", "measured here");
  if (row.evidence?.inference === "NOT RUN") return badge("unknown", "catalog only");
  return badge("official", "catalog");
}

function flashCard(data) {
  const top = rankMeasured(data.routes);
  if (top.length === 0) return "";
  const items = top.map((row, index) => `<li>
  <span class="rank">${String(index + 1).padStart(2, "0")}</span>
  <span class="route">${escapeHtml(row.route)}</span>
  <span class="skip">effort ${escapeHtml(row.benchmark.effort)}</span>
  <span class="why">${escapeHtml(rankReason(row))} · ${tokens(row.context)} context</span>
</li>`).join("\n");
  return `<h2>Top three, as measured here</h2>
<p class="section-note">Ranked by tasks passed, then the independent benchmark score, then median latency, then cost. Every route below has a local run behind it; ${data.counts.routes - data.counts.measured} routes have none and cannot appear.</p>
<ol class="flash">${items}</ol>`;
}

function indexPage(data) {
  const measured = data.routes
    .filter((row) => row.benchmark)
    .sort((a, b) => b.benchmark.passes - a.benchmark.passes || (a.benchmark.median_sec ?? 0) - (b.benchmark.median_sec ?? 0))
    .slice(0, 5);
  const community = (data.community?.results ?? []).filter((row) => row.solvedPct !== null).slice(0, 5);
  const cheapest = data.routes
    .filter((row) => row.cost && row.cost.input !== null)
    .sort((a, b) => a.cost.input - b.cost.input)
    .slice(0, 5);

  const list = (rows, render) => rows.map(render).join("\n");

  return page({
    title: "Overview",
    active: "index.html",
    body: `
<h1>Model, price and limit evidence</h1>
<p class="lede">What the local gateway lists, what the official catalogs publish, what was measured on this machine, and what other people claim. Three kinds of evidence, never merged: every number carries the badge that says where it came from.</p>

<ul class="ledger">
  <li><span class="value">${data.counts.routes}</span><span class="label">routes in the ${escapeHtml(data.gatewayDate)} snapshot</span></li>
  <li><span class="value">${data.counts.go}</span><span class="label">OpenCode Go routes, ${data.counts.priced} priced</span></li>
  <li><span class="value">${data.counts.free}</span><span class="label">free routes (published 0 / 0)</span></li>
  <li><span class="value">${data.counts.measured}</span><span class="label">with a local benchmark, ${escapeHtml(data.benchmarkDate ?? "none")}</span></li>
</ul>

${flashCard(data)}

<h2>How to read a number</h2>
<div class="table-wrap"><table>
<thead><tr><th>Badge</th><th>Means</th><th>Never proves</th></tr></thead>
<tbody>
<tr><td>${badge("official", "catalog")}</td><td>A vendor or gateway catalog listed this route with these limits</td><td>entitlement, inference success, quota</td></tr>
<tr><td>${badge("measured", "measured here")}</td><td>A benchmark run on this host recorded these results</td><td>anything outside the four small tasks it ran</td></tr>
<tr><td>${badge("community", "independent benchmark")}</td><td>An independent benchmark published this result</td><td>local registration, and it was not reproduced here</td></tr>
<tr><td>${badge("unknown", "catalog only")}</td><td>The route exists and was never exercised</td><td>everything except the listing</td></tr>
</tbody></table></div>

<h2>Best local measurements</h2>
<div class="table-wrap"><table>
<thead><tr><th>Route</th><th class="num">Tasks passed</th><th class="num">Median s</th><th class="num">Context</th></tr></thead>
<tbody>${list(measured, (row) => `<tr><td class="mono">${escapeHtml(row.route)}</td><td class="num">${row.benchmark.passes}/4</td><td class="num">${row.benchmark.median_sec ?? "-"}</td><td class="num">${tokens(row.context)}</td></tr>`)}</tbody>
</table></div>
<p class="note">Four tasks (exact, code, review, summary) with small prompts. A 4/4 here is not a coding benchmark; see <a href="benchmarks.html">Benchmarks</a> for the whole matrix.</p>

<h2>Third-party claims, highest first</h2>
<div class="table-wrap"><table>
<thead><tr><th>Model</th><th class="num">Solved</th><th class="num">Tests passed</th><th>Local route</th></tr></thead>
<tbody>${list(community, (row) => {
    const route = data.community.localRoutes?.[row.model];
    return `<tr><td>${escapeHtml(row.model)}</td><td class="num">${pct(row.solvedPct)} (${row.solved}/${row.attempted})</td><td class="num">${pct(row.testsPassedPct)}</td><td class="mono">${route ? escapeHtml(route) : '<span class="skip">not in catalog</span>'}</td></tr>`;
  })}</tbody>
</table></div>
<p class="note">${escapeHtml(sentences((data.community?.caveats ?? []).slice(0, 2)))}</p>

<h2>Cheapest published input price</h2>
<div class="table-wrap"><table>
<thead><tr><th>Route</th><th class="num">Input / 1M</th><th class="num">Output / 1M</th><th>Source</th></tr></thead>
<tbody>${list(cheapest, (row) => `<tr><td class="mono">${escapeHtml(row.route)}</td><td class="num">${price(row.cost.input)}</td><td class="num">${price(row.cost.output)}</td><td>${escapeHtml(row.priceSource ?? "-")}</td></tr>`)}</tbody>
</table></div>
<p class="note">Prices are published API rates, not subscription quota. A free route still consumes the plan allowance that serves it.</p>

${observedSection(data)}

${weeklyDeltaSection(data)}

<h2>Where the data comes from</h2>
<ul>
  <li>Gateway catalog: <code>references/gateway-sync/${escapeHtml(data.gatewayDate)}/catalog.json</code></li>
  <li>Limits and prices: <code>references/opencode-api/${escapeHtml(data.overlayDate ?? "none")}-models-overlay.json</code></li>
  <li>Local measurements: <code>references/benchmarks/${escapeHtml(data.benchmarkDate ?? "none")}/summary.json</code></li>
  <li>Third-party benchmark: <code>references/community-benchmarks/${escapeHtml(data.communityFile ?? "none")}</code></li>
</ul>
<p class="note"><b>Next</b> <a href="sources.html">Sources &amp; method</a> lists all ${data.sources.length} registered sources and what each test actually runs.</p>
`,
  });
}

function modelsPage(data) {
  const rows = data.routes.map((row) => {
    const free = row.free === null ? "unknown" : row.free ? "yes" : "no";
    const provider = row.provider ?? "unknown";
    const evidence = row.benchmark ? "measured" : row.cost ? "priced" : "listed";
    return `<tr data-route="${escapeHtml(row.route)}" data-provider="${escapeHtml(provider)}" data-free="${free}" data-evidence="${evidence}"
  data-context="${sortKey(row.context)}" data-output="${sortKey(row.maxOutput)}"
  data-input="${row.cost?.input ?? ""}" data-bench="${row.benchmark?.passes ?? -1}" data-community="${row.community?.solvedPct ?? -1}">
  <td class="mono" title="${escapeHtml(row.route)}">${escapeHtml(row.id)}</td>
  <td>${escapeHtml(provider)}</td>
  <td>${provenanceCell(row)}</td>
  <td class="num">${tokens(row.context)}</td>
  <td class="num">${tokens(row.maxOutput)}</td>
  <td class="num">${price(row.cost?.input)}</td>
  <td class="num">${price(row.cost?.output)}</td>
  <td>${row.free === null ? '<span class="skip">unknown</span>' : row.free ? "yes" : "no"}</td>
  <td class="num">${row.benchmark ? `${row.benchmark.passes}/4` : '<span class="skip">-</span>'}</td>
  <td class="num">${row.community ? pct(row.community.solvedPct) : '<span class="skip">-</span>'}</td>
</tr>`;
  }).join("\n");

  const columns = [
    ["route", "Route", ""],
    ["provider", "Provider", ""],
    ["evidence", "Evidence", ""],
    ["context", "Context", "num"],
    ["output", "Max output", "num"],
    ["input", "In $/1M", "num"],
    ["output-price", "Out $/1M", "num"],
    ["free", "Free", ""],
    ["bench", "Local bench", "num"],
    ["community", "Community", "num"],
  ];
  const head = columns.map(([key, label, cls], position) =>
    `<th class="${cls}" data-key="${key}"><button type="button" data-sort="${position}">${escapeHtml(label)}</button></th>`,
  ).join("");

  const script = `<script>
(function () {
  const table = document.querySelector("#models");
  const body = table.tBodies[0];
  const rows = Array.from(body.rows);
  const search = document.querySelector("#filter-search");
  const provider = document.querySelector("#filter-provider");
  const evidence = document.querySelector("#filter-evidence");
  const free = document.querySelector("#filter-free");
  const count = document.querySelector("#filter-count");
  const pickPanel = document.querySelector("#pick-panel");
  const pickList = document.querySelector("#pick-list");
  const pickCount = document.querySelector("#pick-count");
  const picked = new Set((new URLSearchParams(location.search).get("pick") || "").split(",").filter(Boolean));
  const state = new URLSearchParams(location.search);

  search.value = state.get("q") || "";
  provider.value = state.get("provider") || "";
  evidence.value = state.get("evidence") || "";
  free.checked = state.get("free") === "1";

  for (const box of pickList.querySelectorAll("input")) box.checked = picked.has(box.value);
  if (picked.size > 0) pickPanel.open = true;
  pickCount.textContent = picked.size === 0 ? "none selected" : picked.size + " selected";

  function apply() {
    const q = search.value.trim().toLowerCase();
    let shown = 0;
    for (const row of rows) {
      const okQuery = !q || row.dataset.route.toLowerCase().includes(q) || row.dataset.provider.toLowerCase().includes(q);
      const okProvider = !provider.value || row.dataset.provider === provider.value;
      const okPicked = picked.size === 0 || picked.has(row.dataset.route);
      const okEvidence = !evidence.value || row.dataset.evidence === evidence.value;
      const okFree = !free.checked || row.dataset.free === "yes";
      const visible = okQuery && okProvider && okEvidence && okFree && okPicked;
      row.hidden = !visible;
      if (visible) shown += 1;
    }
    count.textContent = shown + " of " + rows.length + " routes";
    const next = new URLSearchParams();
    if (q) next.set("q", search.value.trim());
    if (provider.value) next.set("provider", provider.value);
    if (evidence.value) next.set("evidence", evidence.value);
    if (picked.size > 0) next.set("pick", [...picked].join(","));
    if (free.checked) next.set("free", "1");
    const query = next.toString();
    history.replaceState(null, "", query ? "?" + query : location.pathname);
  }

  function sortBy(index, direction) {
    const numericKeys = { 3: "context", 4: "output", 8: "bench", 9: "community" };
    const key = (row) => {
      const datasetKey = numericKeys[index];
      if (datasetKey) return Number(row.dataset[datasetKey] ?? -1);
      if (index === 5) return Number(row.dataset.input || -1);
      if (index === 6) return Number(row.cells[6].textContent.replace(/[^0-9.]/g, "") || -1);
      return row.cells[index].textContent.trim().toLowerCase();
    };
    const keyed = rows.map((row, position) => ({ row, key: key(row), position }));
    keyed.sort((a, b) => a.key < b.key ? -direction : a.key > b.key ? direction : a.position - b.position);
    for (const { row } of keyed) body.appendChild(row);
  }

  table.tHead.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-sort]");
    if (!button) return;
    const index = Number(button.dataset.sort);
    const current = Number(button.closest("th").dataset.direction || "0");
    const direction = current === 1 ? -1 : 1;
    for (const th of table.tHead.rows[0].cells) th.dataset.direction = "0";
    button.closest("th").dataset.direction = String(direction);
    sortBy(index, direction);
  });

  for (const control of [search, provider, evidence, free]) control.addEventListener("input", apply);

  pickList.addEventListener("change", (event) => {
    const box = event.target.closest("input[type=checkbox]");
    if (!box) return;
    if (box.checked) picked.add(box.value); else picked.delete(box.value);
    pickCount.textContent = picked.size === 0 ? "none selected" : picked.size + " selected";
    apply();
  });
  const bulk = (test) => {
    picked.clear();
    for (const box of pickList.querySelectorAll("input")) {
      const row = rows.find((candidate) => candidate.dataset.route === box.value);
      box.checked = Boolean(row && test(row));
      if (box.checked) picked.add(box.value);
    }
    pickCount.textContent = picked.size === 0 ? "none selected" : picked.size + " selected";
    apply();
  };
  document.querySelector("#pick-measured").addEventListener("click", () => bulk((row) => row.dataset.bench !== "-1"));
  document.querySelector("#pick-free").addEventListener("click", () => bulk((row) => row.dataset.free === "yes"));
  document.querySelector("#pick-none").addEventListener("click", () => bulk(() => false));
  document.querySelector("#filter-reset").addEventListener("click", () => {
    search.value = ""; provider.value = ""; evidence.value = ""; free.checked = false;
    bulk(() => false); apply(); search.focus();
  });
  apply();
})();
</script>`;

  const picker = data.routes
    .map((row) => `<label class="pick"><input type="checkbox" value="${escapeHtml(row.route)}"> <span class="mono">${escapeHtml(row.id)}</span></label>`)
    .join("\n");

  return page({
    title: "Models",
    active: "models.html",
    script,
    body: `
<h1>Every route the gateway lists</h1>
<p class="lede">${data.counts.routes} routes from the ${escapeHtml(data.gatewayDate)} snapshot. Context and output come from the official OpenCode catalog where a value exists; the local benchmark is four small tasks; the community column is an independent benchmark run published by someone else.</p>

<div class="controls">
  <label>Search routes<input id="filter-search" type="search" placeholder="deepseek, go/, kimi" autocomplete="off"></label>
  <label>Provider<select id="filter-provider">
    <option value="">All</option>
    ${[...new Set(data.routes.map((row) => row.provider))].sort().map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join("")}
  </select></label>
  <label>Evidence<select id="filter-evidence">
    <option value="">All</option>
    <option value="measured">measured here</option>
    <option value="priced">catalog + price</option>
    <option value="listed">listing only</option>
  </select></label>
  <label class="toggle">Free only<input id="filter-free" type="checkbox"></label>
  <button type="button" id="filter-reset">Reset</button>
  <span class="count" id="filter-count">${data.counts.routes} of ${data.counts.routes} routes</span>
</div>

<details class="picker" id="pick-panel">
  <summary>Pick specific routes <span class="skip">(${data.counts.routes})</span></summary>
  <div class="pick-actions">
    <button type="button" id="pick-measured">Measured only</button>
    <button type="button" id="pick-free">Free only</button>
    <button type="button" id="pick-none">Clear selection</button>
    <span class="count" id="pick-count">none selected</span>
  </div>
  <div class="pick-list" id="pick-list">${picker}</div>
</details>

<div class="table-wrap">
<table id="models">
  <thead><tr>${head}</tr></thead>
  <tbody>${rows}</tbody>
</table>
</div>
<p class="note">Sort by a column header. <code>-</code> means the source publishes no value: a missing output ceiling is not zero, and a route with no local benchmark was never exercised here.</p>

<h2>Context against published price</h2>
${contextPriceScatter(data.routes)}
`,
  });
}

function benchmarksPage(data) {
  const localRows = data.routes
    .filter((row) => row.benchmark)
    .sort((a, b) => b.benchmark.passes - a.benchmark.passes || (a.benchmark.median_sec ?? 0) - (b.benchmark.median_sec ?? 0))
    .map((row) => {
      const tasks = row.benchmark.tasks ?? {};
      const cell = (name) => tasks[name] === "PASS"
        ? '<span class="pass">pass</span>'
        : tasks[name] ? `<span class="fail">${escapeHtml(tasks[name].toLowerCase())}</span>` : '<span class="skip">-</span>';
      return `<tr><td class="mono">${escapeHtml(row.route)}</td><td>${escapeHtml(row.benchmark.effort)}</td>
<td>${cell("exact")}</td><td>${cell("code")}</td><td>${cell("review")}</td><td>${cell("summary")}</td>
<td class="num">${row.benchmark.passes}/4</td><td class="num">${row.benchmark.median_sec ?? "-"}</td>
<td class="num">${row.benchmark.total_tokens ?? "-"}</td><td class="num">${price(row.benchmark.total_cost)}</td></tr>`;
    }).join("\n");

  const community = data.community;
  const communityRows = (community?.results ?? []).map((row) => {
    const route = community.localRoutes?.[row.model];
    const inCatalog = route && data.routes.some((candidate) => candidate.id === route);
    return `<tr><td>${escapeHtml(row.model)}</td>
<td class="num">${row.solved === null ? '<span class="skip">excluded</span>' : `${row.solved}/${row.attempted}`}</td>
<td class="num">${pct(row.solvedPct)}</td><td class="num">${pct(row.testsPassedPct)}</td>
<td class="mono">${inCatalog ? escapeHtml(route) : route ? `<span class="skip">${escapeHtml(route)} (not listed)</span>` : '<span class="skip">not in catalog</span>'}</td></tr>`;
  }).join("\n");

  return page({
    title: "Benchmarks",
    active: "benchmarks.html",
    body: `
<h1>Two benchmarks, two different questions</h1>
<p class="lede">The left side is what this repository measured: four small tasks, run locally through the gateway. The right side is what someone else measured: 15 competitive-programming problems, executed against hidden tests, not reproduced here. They do not rank the same thing.</p>

<h2>${badge("measured", "measured here")} Local run, ${escapeHtml(data.benchmarkDate ?? "none")}</h2>
<p>Best effort per route, ${data.counts.measured} of ${data.counts.routes} routes exercised. Tasks are <code>exact</code> (reply with exactly OK), <code>code</code>, <code>review</code> and <code>summary</code>.</p>
<div class="table-wrap"><table>
<thead><tr><th>Route</th><th>Effort</th><th>Exact</th><th>Code</th><th>Review</th><th>Summary</th><th class="num">Passed</th><th class="num">Median s</th><th class="num">Tokens</th><th class="num">Cost</th></tr></thead>
<tbody>${localRows || '<tr><td colspan="10" class="empty">No benchmark summary found.</td></tr>'}</tbody>
</table></div>
<p class="note">A route that fails one task is not useless, and a 4/4 does not survive a harder prompt: this measures that the route answers correctly at all, at a known cost.</p>

<h2>${badge("community", "independent benchmark")} ${escapeHtml(community?.author ?? "someone else")} on Codeforces 2400-3400</h2>
<p>${escapeHtml(community?.method?.taskSet ?? "")}. ${escapeHtml(community?.method?.grading ?? "")}.</p>
<div class="table-wrap"><table>
<thead><tr><th>Model</th><th class="num">Solved</th><th class="num">Solved %</th><th class="num">Tests passed</th><th>Local route</th></tr></thead>
<tbody>${communityRows || '<tr><td colspan="5" class="empty">No community benchmark recorded.</td></tr>'}</tbody>
</table></div>
${independentSection(data)}

<h3>Why this is not a ranking</h3>
<ul>${(community?.caveats ?? []).map((caveat) => `<li>${escapeHtml(caveat)}</li>`).join("")}</ul>
<p class="note">Recorded at <code>${escapeHtml(community?.url ?? "")}</code> on ${escapeHtml(community?.accessedAt ?? "")}. Five of the ten names have no route in the local catalog, so the table shows what the local gateway cannot reach, not what it refuses to run.</p>
`,
  });
}

function weeklyDeltaSection(data) {
  const delta = data.weeklyDelta;
  if (!delta) return "";
  const classRows = Object.entries(delta.deltaClassCounts).map(([cls, count]) => `<tr><td class="mono">${escapeHtml(cls)}</td><td class="num">${count}</td></tr>`).join("\n");
  const researchRows = delta.researchNeeded.map((entry) => `<tr><td class="mono">${escapeHtml(entry.id)}</td><td>${escapeHtml(entry.reason)}</td></tr>`).join("\n");
  const degraded = delta.degraded.length ? `<p class="note">Degraded (${delta.degraded.length}):</p>\n<ul>${delta.degraded.map((entry) => `<li>${escapeHtml(entry)}</li>`).join("")}</ul>` : "";
  return `<h2>Weekly changes</h2>
<p class="section-note">Latest weekly evidence delta on ${escapeHtml(delta.date)}: ${delta.researchNeeded.length} items need research. Only ids, reasons, change classes and counts recorded in the artifact are shown.</p>
<div class="table-wrap"><table>
<thead><tr><th>Change class</th><th class="num">Count</th></tr></thead>
<tbody>${classRows || '<tr><td colspan="2" class="empty">No change classes recorded.</td></tr>'}</tbody>
</table></div>
<h3>Research needed (${delta.researchNeeded.length})</h3>
<div class="table-wrap"><table>
<thead><tr><th>Id</th><th>Reason</th></tr></thead>
<tbody>${researchRows || '<tr><td colspan="2" class="empty">None.</td></tr>'}</tbody>
</table></div>
${degraded}
<p class="note"><b>Source</b> <code>references/weekly-delta/${escapeHtml(delta.file)}</code>.</p>`;
}

function observedSection(data) {
  const observed = data.observed;
  if (!observed || (observed.models ?? []).length === 0) return "";
  const rows = observed.models.slice(0, 6).map((row) => `<tr>
  <td class="mono">${escapeHtml(row.model)}</td>
  <td class="num">${row.sessions}</td>
  <td class="num">${tokens(row.inputTokens)}</td>
  <td class="num">${tokens(row.outputTokens)}</td>
  <td class="num">${row.costUsd === 0 ? "free" : `$${row.costUsd.toFixed(4)}`}</td>
  <td>${escapeHtml(row.harnesses.join(", "))}</td>
</tr>`).join("\n");
  const total = observed.models.reduce((sum, row) => sum + row.costUsd, 0);
  return `<h2>Observed spend, last ${observed.windowDays} days</h2>
<p class="section-note">Read from the Beacon endpoint log on this host: what these routes actually cost, against the published prices above. ${observed.models.length} models, $${total.toFixed(4)} total. A session that ran on another machine is not counted.</p>
<div class="table-wrap"><table>
<thead><tr><th>Model</th><th class="num">Sessions</th><th class="num">Input</th><th class="num">Output</th><th class="num">Cost</th><th>Harness</th></tr></thead>
<tbody>${rows}</tbody>
</table></div>
<p class="note"><b>Source</b> <code>references/observed-usage/${escapeHtml(data.observedFile ?? "none")}</code>, regenerated by <code>node scripts/observed-usage.mjs</code>.</p>`;
}

function sourcesPage(data) {
  const evidenceTypes = [...new Set(data.sources.map((source) => source.evidenceType))].sort();
  const rows = data.sources.map((source) => {
    const status = source.verification?.status ?? "unknown";
    const statusClass = status === "verified" ? "pass" : status === "unreachable" || status === "failed" ? "fail" : "skip";
    return `<tr data-type="${escapeHtml(source.evidenceType)}" data-search="${escapeHtml(`${source.provider} ${source.id} ${source.purpose}`.toLowerCase())}">
<td class="mono">${escapeHtml(source.provider)}</td>
<td>${escapeHtml(source.purpose)}</td>
<td>${escapeHtml(source.evidenceType.replaceAll("_", " "))}</td>
<td class="${statusClass}">${escapeHtml(status)}${source.verification?.checkedAt ? ` <span class="skip">${escapeHtml(source.verification.checkedAt)}</span>` : ""}</td>
<td>${escapeHtml(source.refresh ?? "-")}</td>
<td>${source.url ? `<a href="${escapeHtml(source.url)}" rel="noreferrer noopener">${escapeHtml(source.url.replace(/^https?:\/\//, ""))}</a>` : '<span class="skip">no url</span>'}</td>
</tr>`;
  }).join("\n");

  const script = `<script>
(function () {
  const rows = Array.from(document.querySelectorAll("#sources tbody tr"));
  const search = document.querySelector("#source-search");
  const type = document.querySelector("#source-type");
  const count = document.querySelector("#source-count");
  function apply() {
    const q = search.value.trim().toLowerCase();
    let shown = 0;
    for (const row of rows) {
      const ok = (!q || row.dataset.search.includes(q)) && (!type.value || row.dataset.type === type.value);
      row.hidden = !ok;
      if (ok) shown += 1;
    }
    count.textContent = shown + " of " + rows.length + " sources";
  }
  search.addEventListener("input", apply);
  type.addEventListener("input", apply);
  apply();
})();
</script>`;

  return page({
    title: "Sources & method",
    active: "sources.html",
    script,
    body: `
<h1>Where every number comes from, and what the tests actually run</h1>
<p class="lede">Three kinds of evidence, three different pipelines. This page names the script, the command and the file behind each one, then lists every registered source with its verification date and its caveat.</p>

<h2>Evidence coverage</h2>
${coverageBars(data.counts)}

<h2>How each kind of evidence is produced</h2>
<div class="table-wrap"><table>
<thead><tr><th>Evidence</th><th>Produced by</th><th>Command</th><th>Stored at</th><th>Proves</th></tr></thead>
<tbody>
<tr><td>${badge("official", "catalog")}</td><td>Live CLIProxyAPI model list</td><td class="mono">node scripts/cliproxyapi-sync.mjs</td><td class="mono">references/gateway-sync/${escapeHtml(data.gatewayDate)}/catalog.json</td><td>the route is listed by the gateway that serves it</td></tr>
<tr><td>${badge("official", "catalog")}</td><td>models.dev price payload</td><td class="mono">node scripts/cliproxyapi-sync.mjs</td><td class="mono">references/gateway-sync/${escapeHtml(data.gatewayDate)}/catalog.json</td><td>a published per-million rate for that model id (derived summary; the raw models.dev payload stays local)</td></tr>
<tr><td>${badge("official", "catalog")}</td><td>Official OpenCode limits, mapped to Pi</td><td class="mono">node scripts/opencode-overlay.mjs</td><td class="mono">references/opencode-api/${escapeHtml(data.overlayDate ?? "none")}-models-overlay.json</td><td>the context and output ceiling the vendor publishes</td></tr>
<tr><td>${badge("measured", "measured here")}</td><td>Four-task probe through the local gateway</td><td class="mono">harness not committed; only its output is</td><td class="mono">references/benchmarks/${escapeHtml(data.benchmarkDate ?? "none")}/summary.json</td><td>the route answered these four prompts correctly, at this cost and latency</td></tr>
<tr><td>${badge("community", "independent benchmark")}</td><td>${escapeHtml(data.community?.author ?? "someone else")}, recorded as published</td><td class="mono">references/community-benchmarks/${escapeHtml(data.communityFile ?? "none")}</td><td class="mono">json + md</td><td>what that author reported, not what this machine can do</td></tr>
</tbody></table></div>

<h2>The four local tasks</h2>
<p>Same command shape for every route: one prompt, 45 second timeout, no tools, no session, the CLIProxyAPI provider extension. A pass requires the answer, not an approximation of it.</p>
<div class="table-wrap"><table>
<thead><tr><th>Task</th><th>What it asks</th><th>Pass condition</th><th>What it cannot tell you</th></tr></thead>
<tbody>
<tr><td class="mono">exact</td><td>Reply with exactly <code>OK</code> and nothing else</td><td>byte-equal reply, no preamble, no markdown</td><td>anything about reasoning</td></tr>
<tr><td class="mono">code</td><td>A short code question answered in one reply</td><td>the expected answer appears in the reply</td><td>whether it can edit a repository or run tests</td></tr>
<tr><td class="mono">review</td><td>A small snippet to review, one defect planted</td><td>the planted defect is named</td><td>whether it finds real defects in a large diff</td></tr>
<tr><td class="mono">summary</td><td>A short text to summarise</td><td>the key fact is preserved</td><td>long-context summarisation quality</td></tr>
</tbody></table></div>
<p class="note"><b>Limit</b> The exact prompt strings are not committed, so this table describes what each task measures rather than reproducing it verbatim. Treat a 4/4 as "the route answers at all, cheaply and fast", never as a coding score.</p>

<h2>The independent benchmark</h2>
<p>${escapeHtml(data.community?.method?.taskSet ?? "No independent benchmark recorded.")} ${escapeHtml(data.community?.method?.grading ?? "")}</p>
<ul>${(data.community?.caveats ?? []).map((caveat) => `<li>${escapeHtml(caveat)}</li>`).join("")}</ul>

<h2>Registered sources</h2>
<p class="section-note">${data.sources.length} sources, registry updated ${escapeHtml(data.sourcesUpdatedAt ?? "unknown")}. A source is listed here only if a number in the repository traces back to it.</p>
<div class="controls">
  <label>Search sources<input id="source-search" type="search" placeholder="openai, price, context" autocomplete="off"></label>
  <label>Evidence type<select id="source-type">
    <option value="">All</option>
    ${evidenceTypes.map((type) => `<option value="${escapeHtml(type)}">${escapeHtml(type.replaceAll("_", " "))}</option>`).join("")}
  </select></label>
  <span class="count" id="source-count">${data.sources.length} of ${data.sources.length} sources</span>
</div>
<div class="table-wrap"><table id="sources">
<thead><tr><th>Provider</th><th>What it supplies</th><th>Type</th><th>Verified</th><th>Refresh</th><th>URL</th></tr></thead>
<tbody>${rows || '<tr><td colspan="6" class="empty">No source registry found.</td></tr>'}</tbody>
</table></div>
<p class="note"><b>Read the caveat column in the JSON</b> Each entry carries a caveat that says what the source cannot prove. <code>references/source-index.json</code> is the machine-readable version of this table.</p>
`,
  });
}

function independentSection(data) {
  const independent = data.independent;
  const models = (independent?.models ?? []).filter((model) => model.scores.length > 0);
  if (models.length === 0) return "";
  const rows = models.flatMap((model) =>
    model.scores.map((score) => `<tr>
  <td class="mono">${escapeHtml(model.routes[0])}</td>
  <td>${escapeHtml(score.source)}</td>
  <td class="mono">${escapeHtml(score.metric)}</td>
  <td class="num">${Math.abs(score.value) >= 100 ? Math.round(score.value) : Number(score.value.toFixed(3))}</td>
  <td>${escapeHtml(score.observedAt ?? "-")}</td>
  <td>${score.sourceUrl ? `<a href="${escapeHtml(score.sourceUrl)}" rel="noreferrer noopener">source</a>` : '<span class="skip">-</span>'}</td>
</tr>`)).join("\n");
  const upstreams = [...new Set(models.flatMap((model) => model.scores.map((score) => score.source)))].sort();
  return `<h2>${badge("community", "independent benchmark")} Matched to local routes, ${escapeHtml(independent.datasetGeneratedAt?.slice(0, 10) ?? "unknown")}</h2>
<p class="section-note">${models.length} of ${data.counts.routes} routes have a row in an independent benchmark. Aggregated by llmbenchmark.ai from ${upstreams.length} upstreams (${escapeHtml(upstreams.join(", "))}); each row keeps its own metric, date and source link, and no score is merged into a rank.</p>
<div class="table-wrap"><table>
<thead><tr><th>Local route</th><th>Upstream</th><th>Metric</th><th class="num">Value</th><th>Observed</th><th>Link</th></tr></thead>
<tbody>${rows}</tbody>
</table></div>
<p class="note"><b>Why no rank</b> An Elo from Arena, a pass rate from Vals and a GDPval score from the Artificial Analysis API measure different things; averaging them would invent a number nobody published. Volume metrics (votes, tokens, training FLOPs) are filtered out at ingest.</p>`;
}

function reportsPage(data, rendered) {
  const items = data.reports.map((name) => {
    const htmlName = `${name.slice(0, -3)}.html`;
    const meta = rendered.get(name);
    return `<li><a href="${escapeHtml(htmlName)}">${escapeHtml(name)}</a> <span class="skip">${meta ? `${meta.lines} lines` : ""}</span></li>`;
  }).join("\n");
  return page({
    title: "Reports",
    active: "reports.html",
    body: `
<h1>Dated reports</h1>
<p class="lede">${data.reports.length} reports from <code>reports/</code>, newest first. Each one is a snapshot of the evidence on its date: a later report supersedes an earlier claim, and none of them is a live feed.</p>
<ul>${items}</ul>
`,
  });
}

function reportPage(name, markdown) {
  return page({
    title: name,
    active: "reports.html",
    body: `<p><a href="reports.html">All reports</a></p><h1>${escapeHtml(name)}</h1><article class="report">${markdownToHtml(markdown)}</article>`,
  });
}

export function build({ sourceDir, outputDir, root = ROOT } = {}) {
  if (!sourceDir || !outputDir) throw new Error("PAGES_SOURCE_DIR and PAGES_OUTPUT_DIR are required");
  const data = loadEvidence(root);
  mkdirSync(outputDir, { recursive: true });

  const written = [];
  const write = (name, content) => {
    writeFileSync(join(outputDir, name), content);
    written.push(name);
  };

  const rendered = new Map();
  for (const name of data.reports) {
    const markdown = readFileSync(join(sourceDir, name), "utf8");
    rendered.set(name, { lines: markdown.split("\n").length });
    write(`${name.slice(0, -3)}.html`, reportPage(name, markdown));
  }

  write("index.html", indexPage(data));
  write("models.html", modelsPage(data));
  write("benchmarks.html", benchmarksPage(data));
  write("sources.html", sourcesPage(data));
  write("reports.html", reportsPage(data, rendered));
  write(".nojekyll", "");

  return { written, data };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const sourceDir = process.env.PAGES_SOURCE_DIR;
  const outputDir = process.env.PAGES_OUTPUT_DIR;
  const { written, data } = build({
    sourceDir: sourceDir ? resolve(ROOT, sourceDir) : undefined,
    outputDir: outputDir ? resolve(outputDir) : undefined,
  });
  console.log(`pages build: ${written.length} files, ${data.counts.routes} routes, ${data.reports.length} reports`);
}
