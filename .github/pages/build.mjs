#!/usr/bin/env node
// Build the static GitHub Pages site from the repository evidence.
// Contract: PAGES_SOURCE_DIR points at the reports directory, PAGES_OUTPUT_DIR at the output.
// Every rendered number keeps a provenance badge: catalog, local measurement, or third party.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEvidence } from "./data.mjs";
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

<div class="grid">
  <div class="card"><div class="stat">${data.counts.routes}</div><div class="stat-label">routes in the ${escapeHtml(data.gatewayDate)} gateway snapshot</div></div>
  <div class="card"><div class="stat">${data.counts.go}</div><div class="stat-label">OpenCode Go routes, ${data.counts.priced} priced</div></div>
  <div class="card"><div class="stat">${data.counts.free}</div><div class="stat-label">free routes (published cost 0 / 0)</div></div>
  <div class="card"><div class="stat">${data.counts.measured}</div><div class="stat-label">routes with a local benchmark (${escapeHtml(data.benchmarkDate ?? "none")})</div></div>
</div>

<h2>How to read a number</h2>
<div class="table-wrap"><table>
<thead><tr><th>Badge</th><th>Means</th><th>Never proves</th></tr></thead>
<tbody>
<tr><td>${badge("official", "catalog")}</td><td>A vendor or gateway catalog listed this route with these limits</td><td>entitlement, inference success, quota</td></tr>
<tr><td>${badge("measured", "measured here")}</td><td>A benchmark run on this host recorded these results</td><td>anything outside the four small tasks it ran</td></tr>
<tr><td>${badge("community", "third party")}</td><td>Someone else published this result</td><td>local registration, and it was not reproduced here</td></tr>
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

<h2>Where the data comes from</h2>
<ul>
  <li>Gateway catalog: <code>references/gateway-sync/${escapeHtml(data.gatewayDate)}/catalog.json</code></li>
  <li>Limits and prices: <code>references/opencode-api/${escapeHtml(data.overlayDate ?? "none")}-models-overlay.json</code></li>
  <li>Local measurements: <code>references/benchmarks/${escapeHtml(data.benchmarkDate ?? "none")}/summary.json</code></li>
  <li>Third-party benchmark: <code>references/community-benchmarks/${escapeHtml(data.communityFile ?? "none")}</code></li>
</ul>
`,
  });
}

function modelsPage(data) {
  const rows = data.routes.map((row) => {
    const free = row.free === null ? "unknown" : row.free ? "yes" : "no";
    const provider = row.provider ?? "unknown";
    return `<tr data-route="${escapeHtml(row.route)}" data-provider="${escapeHtml(provider)}" data-free="${free}"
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
  const free = document.querySelector("#filter-free");
  const count = document.querySelector("#filter-count");
  const state = new URLSearchParams(location.search);

  search.value = state.get("q") || "";
  provider.value = state.get("provider") || "";
  free.checked = state.get("free") === "1";

  function apply() {
    const q = search.value.trim().toLowerCase();
    let shown = 0;
    for (const row of rows) {
      const okQuery = !q || row.dataset.route.toLowerCase().includes(q) || row.dataset.provider.toLowerCase().includes(q);
      const okProvider = !provider.value || row.dataset.provider === provider.value;
      const okFree = !free.checked || row.dataset.free === "yes";
      const visible = okQuery && okProvider && okFree;
      row.hidden = !visible;
      if (visible) shown += 1;
    }
    count.textContent = shown + " of " + rows.length + " routes";
    const next = new URLSearchParams();
    if (q) next.set("q", search.value.trim());
    if (provider.value) next.set("provider", provider.value);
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

  for (const control of [search, provider, free]) control.addEventListener("input", apply);
  document.querySelector("#filter-reset").addEventListener("click", () => {
    search.value = ""; provider.value = ""; free.checked = false; apply(); search.focus();
  });
  apply();
})();
</script>`;

  return page({
    title: "Models",
    active: "models.html",
    script,
    body: `
<h1>Every route the gateway lists</h1>
<p class="lede">${data.counts.routes} routes from the ${escapeHtml(data.gatewayDate)} snapshot. Context and output come from the official OpenCode catalog where a value exists; the local benchmark is four small tasks; the community column is a third party's competitive-programming run.</p>

<div class="controls">
  <label>Search routes<input id="filter-search" type="search" placeholder="deepseek, go/, kimi" autocomplete="off"></label>
  <label>Provider<select id="filter-provider">
    <option value="">All</option>
    ${[...new Set(data.routes.map((row) => row.provider))].sort().map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join("")}
  </select></label>
  <label>Free only<input id="filter-free" type="checkbox"></label>
  <button type="button" id="filter-reset">Reset</button>
  <span class="count" id="filter-count">${data.counts.routes} of ${data.counts.routes} routes</span>
</div>

<div class="table-wrap">
<table id="models">
  <thead><tr>${head}</tr></thead>
  <tbody>${rows}</tbody>
</table>
</div>
<p class="note">Sort by a column header. <code>-</code> means the source publishes no value: a missing output ceiling is not zero, and a route with no local benchmark was never exercised here.</p>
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

<h2>${badge("community", "third party")} ${escapeHtml(community?.author ?? "someone else")} on Codeforces 2400-3400</h2>
<p>${escapeHtml(community?.method?.taskSet ?? "")}. ${escapeHtml(community?.method?.grading ?? "")}.</p>
<div class="table-wrap"><table>
<thead><tr><th>Model</th><th class="num">Solved</th><th class="num">Solved %</th><th class="num">Tests passed</th><th>Local route</th></tr></thead>
<tbody>${communityRows || '<tr><td colspan="5" class="empty">No community benchmark recorded.</td></tr>'}</tbody>
</table></div>
<h3>Why this is not a ranking</h3>
<ul>${(community?.caveats ?? []).map((caveat) => `<li>${escapeHtml(caveat)}</li>`).join("")}</ul>
<p class="note">Recorded at <code>${escapeHtml(community?.url ?? "")}</code> on ${escapeHtml(community?.accessedAt ?? "")}. Five of the ten names have no route in the local catalog, so the table shows what the local gateway cannot reach, not what it refuses to run.</p>
`,
  });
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
