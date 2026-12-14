import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "../.github/pages/build.mjs";
import { escapeHtml, markdownToHtml } from "../.github/pages/render.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = mkdtempSync(join(tmpdir(), "pi-model-fit-pages-"));
const result = build({ sourceDir: join(ROOT, "reports"), outputDir: output, root: ROOT });
const read = (name) => readFileSync(join(output, name), "utf8");
const pages = { index: read("index.html"), models: read("models.html"), benchmarks: read("benchmarks.html"), sources: read("sources.html"), reports: read("reports.html") };

test.after(() => rmSync(output, { recursive: true, force: true }));

test("the build writes the four entry pages and one page per report", () => {
  const written = new Set(result.written);
  for (const name of ["index.html", "models.html", "benchmarks.html", "sources.html", "reports.html", ".nojekyll"]) {
    assert.ok(written.has(name), `missing ${name}`);
  }
  assert.equal(result.data.reports.length, readdirSync(join(ROOT, "reports")).filter((name) => name.endsWith(".md")).length);
  for (const report of result.data.reports) assert.ok(written.has(`${report.slice(0, -3)}.html`), `missing page for ${report}`);
});

test("every route in the catalog becomes exactly one table row", () => {
  assert.equal(result.data.counts.routes, result.data.routes.length);
  assert.ok(result.data.counts.routes > 50, "expected a real catalog, not a fixture");
  assert.equal((pages.models.match(/data-route="/g) ?? []).length, result.data.counts.routes);
});

test("provenance is explicit and never merged", () => {
  // A route measured locally, a route with only a catalog row, and a community claim must
  // stay distinguishable in the markup rather than collapse into one number.
  assert.match(pages.models, /badge measured/);
  assert.match(pages.models, /badge unknown/);
  assert.match(pages.benchmarks, /badge community/);
  const claimed = result.data.routes.filter((row) => row.community);
  assert.ok(claimed.length >= 1, "expected at least one community-matched route");
  for (const row of claimed) {
    assert.ok(row.community.solvedPct !== null, "a community row without a score is not a match");
    assert.ok(row.id.length > 0);
  }
});

test("the site never ships a credential, an external script, or a javascript URL", () => {
  for (const [name, html] of Object.entries(pages)) {
    assert.doesNotMatch(html, /oc_sk_|sk-[A-Za-z0-9]{10,}|Bearer\s+[A-Za-z0-9._-]{10,}/, `${name} leaks a credential pattern`);
    assert.doesNotMatch(html, /<script[^>]+src=/i, `${name} loads an external script`);
    assert.doesNotMatch(html, /javascript:/i, `${name} contains a javascript: URL`);
    assert.doesNotMatch(html, /https?:\/\/cdn\./i, `${name} references a CDN`);
  }
});

test("internal links point at files the build actually wrote", () => {
  const written = new Set(result.written);
  for (const [name, html] of Object.entries(pages)) {
    for (const [, href] of html.matchAll(/href="([^"#?]+)"/g)) {
      if (/^(https?:|mailto:)/.test(href)) continue;
      assert.ok(written.has(href), `${name} links to ${href}, which was not written`);
    }
  }
});

test("the flash card ranks only measured routes, in the documented order", () => {
  const card = pages.index.slice(pages.index.indexOf('<ol class="flash">'), pages.index.indexOf("</ol>", pages.index.indexOf('<ol class="flash">')));
  const routes = [...card.matchAll(/<span class="route">([^<]+)<\/span>/g)].map((match) => match[1]);
  assert.equal(routes.length, 3, "the card shows exactly three routes");
  const ranked = routes.map((route) => result.data.routes.find((row) => row.route === route));
  for (const row of ranked) assert.ok(row?.benchmark, `${row?.route} has no local run and cannot be ranked`);
  for (let index = 1; index < ranked.length; index += 1) {
    const previous = ranked[index - 1].benchmark.passes;
    assert.ok(previous >= ranked[index].benchmark.passes, "passes must not increase down the card");
  }
});

test("charts are generated SVG with finite coordinates and no third-party script", () => {
  const svg = pages.models.slice(pages.models.indexOf("<svg"), pages.models.indexOf("</svg>"));
  assert.ok(svg.length > 500, "expected a rendered scatter");
  assert.ok(!/NaN|Infinity|undefined/.test(svg), "a chart coordinate is not a finite number");
  assert.ok((svg.match(/<circle/g) ?? []).length > 10, "expected a dot per priced route");
  // A logarithmic price axis cannot place a free route; those must not be plotted at zero.
  const priced = result.data.routes.filter((row) => row.cost && row.cost.input > 0 && row.context);
  assert.equal((svg.match(/<circle/g) ?? []).length, priced.length);
  assert.ok(!/<script[^>]+src=/.test(pages.models), "charts must not pull a library from a CDN");
});

test("the sources page lists every registered source and its verification state", () => {
  const registered = result.data.sources;
  assert.ok(registered.length > 50, "expected the real registry, not a fixture");
  assert.equal((pages.sources.match(/<tr data-type="/g) ?? []).length, registered.length);
  for (const source of registered) assert.ok(pages.sources.includes(escapeHtml(source.provider)), `missing ${source.provider}`);
  assert.match(pages.sources, /The four local tasks/);
  assert.match(pages.sources, /harness not committed/, "the page must not imply a committed harness");
});

test("the picker offers one checkbox per route and survives a shareable URL", () => {
  const boxes = [...pages.models.matchAll(/<label class="pick"><input type="checkbox" value="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(boxes.length, result.data.counts.routes, "every route needs a checkbox");
  assert.equal(new Set(boxes).size, boxes.length, "a route must not appear twice in the picker");
  for (const route of boxes) assert.ok(result.data.routes.some((row) => row.route === route), `unknown route ${route}`);
  assert.match(pages.models, /id="pick-list"/);
  assert.match(pages.models, /new URLSearchParams\(location\.search\)\.get\("pick"\)/);
});

test("the reports index lists every report and each page renders its markdown", () => {
  for (const report of result.data.reports) {
    assert.ok(pages.reports.includes(`${report.slice(0, -3)}.html`), `reports.html does not link ${report}`);
  }
  const newest = result.data.reports[0];
  const rendered = read(`${newest.slice(0, -3)}.html`);
  assert.match(rendered, /<article class="report">/);
  assert.doesNotMatch(rendered, /<pre>[^<]*^#/m, "raw markdown leaked into a pre block");
});

function weeklyDeltaFixtureRoot(deltaFiles) {
  const root = mkdtempSync(join(tmpdir(), "pi-model-fit-pages-delta-"));
  mkdirSync(join(root, "references", "gateway-sync", "2026-01-01"), { recursive: true });
  writeFileSync(join(root, "references", "gateway-sync", "2026-01-01", "catalog.json"), JSON.stringify({ rows: [] }));
  mkdirSync(join(root, "references", "benchmarks"), { recursive: true });
  mkdirSync(join(root, "reports"), { recursive: true });
  if (deltaFiles) for (const [name, doc] of Object.entries(deltaFiles)) {
    mkdirSync(join(root, "references", "weekly-delta"), { recursive: true });
    writeFileSync(join(root, "references", "weekly-delta", name), JSON.stringify(doc));
  }
  return root;
}

test("weekly delta: latest artifact renders a Weekly changes section; absent artifact omits it", () => {
  const older = { generatedAt: "2026-01-08T00:00:00.000Z", researchNeeded: [{ id: "old-model", reason: "stale-source" }], degraded: [], delta: { summary: { added: 9 }, changes: [] } };
  const latest = {
    generatedAt: "2026-01-15T10:00:00.000Z",
    researchNeeded: [{ id: "model-a", reason: "stale-source" }, { id: "model-b", reason: "confirmed-change" }],
    degraded: ["delta: previous allowances unavailable: boom"],
    delta: { summary: { added: 1, "confirmed-change": 2, unchanged: 5 }, changes: [{ section: "models", id: "model-a", class: "added" }] },
  };
  const root = weeklyDeltaFixtureRoot({ "2026-01-08.json": older, "2026-01-15.json": latest });
  const out = mkdtempSync(join(tmpdir(), "pi-model-fit-pages-out-"));
  try {
    const built = build({ sourceDir: join(root, "reports"), outputDir: out, root });
    assert.equal(built.data.weeklyDelta.file, "2026-01-15.json");
    assert.equal(built.data.weeklyDelta.date, "2026-01-15");
    assert.deepEqual(built.data.weeklyDelta.researchNeeded, latest.researchNeeded);
    assert.deepEqual(built.data.weeklyDelta.deltaClassCounts, { added: 1, "confirmed-change": 2, unchanged: 5 });
    assert.deepEqual(built.data.weeklyDelta.degraded, latest.degraded);
    const index = readFileSync(join(out, "index.html"), "utf8");
    assert.match(index, /Weekly changes/);
    assert.match(index, /2026-01-15/);
    assert.match(index, /model-a/);
    assert.match(index, /stale-source/);
    assert.match(index, /model-b/);
    assert.match(index, /confirmed-change/);
    assert.match(index, /added/);
    assert.doesNotMatch(index, /old-model/, "only the latest delta artifact is rendered");
    assert.doesNotMatch(index, /<script[^>]+src=/i);
  } finally { rmSync(root, { recursive: true, force: true }); rmSync(out, { recursive: true, force: true }); }
  const bare = weeklyDeltaFixtureRoot(null);
  const bareOut = mkdtempSync(join(tmpdir(), "pi-model-fit-pages-out-"));
  try {
    const built = build({ sourceDir: join(bare, "reports"), outputDir: bareOut, root: bare });
    assert.equal(built.data.weeklyDelta, null);
    assert.doesNotMatch(readFileSync(join(bareOut, "index.html"), "utf8"), /Weekly changes/);
  } finally { rmSync(bare, { recursive: true, force: true }); rmSync(bareOut, { recursive: true, force: true }); }
});

test("the markdown reader escapes HTML and keeps tables and code fences", () => {
  assert.equal(escapeHtml('<img src=x onerror="alert(1)">'), "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  const html = markdownToHtml([
    "# Title",
    "",
    "| A | B |",
    "| --- | --- |",
    "| 1 | <script> |",
    "",
    "```",
    "const a = 1 < 2;",
    "```",
    "",
    "- one",
    "- two",
  ].join("\n"));
  assert.match(html, /<h2>Title<\/h2>/);
  assert.match(html, /<table><thead><tr><th>A<\/th><th>B<\/th><\/tr><\/thead>/);
  assert.match(html, /<td>&lt;script&gt;<\/td>/, "a cell must be escaped, not executed");
  assert.match(html, /<pre><code>const a = 1 &lt; 2;<\/code><\/pre>/);
  assert.match(html, /<ul><li>one<\/li><li>two<\/li><\/ul>/);
});
