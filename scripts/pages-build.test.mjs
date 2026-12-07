import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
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
const pages = { index: read("index.html"), models: read("models.html"), benchmarks: read("benchmarks.html"), reports: read("reports.html") };

test.after(() => rmSync(output, { recursive: true, force: true }));

test("the build writes the four entry pages and one page per report", () => {
  const written = new Set(result.written);
  for (const name of ["index.html", "models.html", "benchmarks.html", "reports.html", ".nojekyll"]) {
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

test("the reports index lists every report and each page renders its markdown", () => {
  for (const report of result.data.reports) {
    assert.ok(pages.reports.includes(`${report.slice(0, -3)}.html`), `reports.html does not link ${report}`);
  }
  const newest = result.data.reports[0];
  const rendered = read(`${newest.slice(0, -3)}.html`);
  assert.match(rendered, /<article class="report">/);
  assert.doesNotMatch(rendered, /<pre>[^<]*^#/m, "raw markdown leaked into a pre block");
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
