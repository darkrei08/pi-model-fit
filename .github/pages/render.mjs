// Rendering primitives for the static Pages site: layout, styles and a small Markdown reader.
// No dependencies, no external URLs: the artifact must render offline from a fresh clone.
//
// Design read: an evidence dashboard for one technical operator choosing which route to trust.
// Technical-editorial language, mono for data only, one accent, provenance carried by colour.
// Dials: variance 4, motion 3, density 6 - an Operate/Read surface, not a landing page.

export const escapeHtml = (value) => String(value)
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#39;");

const CSS = `
:root {
  color-scheme: light dark;
  --paper: #f6f5f1; --surface: #fffefb; --ink: #17181b; --ink-soft: #4a4d55; --ink-faint: #767a83;
  --rule: #e3e0d8; --rule-strong: #cfcbc0;
  --accent: #2a4fd0; --accent-soft: #eaeefc;
  --measured: #1c6b46; --catalog: #3a4a6b; --community: #8a5300; --unknown: #6b6f78;
  --ok: #1c6b46; --bad: #a3231b;
  --sans: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace;
  --step-0: 0.95rem; --step-1: 1.06rem; --step-2: 1.35rem; --step-3: 1.85rem;
  --gutter: 1.5rem; --measure: 68ch; --radius: 14px;
  --shadow: 0 1px 2px rgba(23,24,27,.06), 0 8px 24px -12px rgba(23,24,27,.18);
}
@media (prefers-color-scheme: dark) {
  :root {
    --paper: #0d0f12; --surface: #14171c; --ink: #ecedf0; --ink-soft: #b3b8c2; --ink-faint: #8b919c;
    --rule: #242830; --rule-strong: #333945;
    --accent: #8fa8ff; --accent-soft: #1a2033;
    --measured: #64d39b; --catalog: #9db2d8; --community: #e5ab4e; --unknown: #98a0ad;
    --ok: #64d39b; --bad: #ff9a90;
    --shadow: 0 1px 2px rgba(0,0,0,.4), 0 10px 28px -14px rgba(0,0,0,.7);
  }
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0; background: var(--paper); color: var(--ink);
  font: var(--step-0)/1.62 var(--sans);
  font-feature-settings: "kern" 1, "liga" 1;
  -webkit-font-smoothing: antialiased;
}
::selection { background: color-mix(in srgb, var(--accent) 24%, transparent); color: var(--ink); }
:where(a, button, input, select, summary):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 4px; }
a { color: var(--accent); text-decoration-thickness: 1px; text-underline-offset: 0.18em; }
input, select, button { caret-color: var(--accent); }

/* Chrome: the parts nobody draws still belong to the page. */
header.site { position: sticky; top: 0; z-index: 20; background: color-mix(in srgb, var(--paper) 88%, transparent); backdrop-filter: saturate(140%) blur(8px); border-bottom: 1px solid var(--rule); }
header.site .inner { max-width: 1240px; margin: 0 auto; padding: .85rem var(--gutter); display: flex; flex-wrap: wrap; align-items: baseline; gap: .4rem 1.75rem; }
.brand { font-weight: 620; letter-spacing: -.015em; font-size: 1rem; }
.brand span { color: var(--ink-faint); font-weight: 400; }
nav.site { display: flex; flex-wrap: wrap; gap: 1.35rem; }
nav.site a { color: var(--ink-soft); text-decoration: none; font-size: .9rem; padding-block: .2rem; border-bottom: 1px solid transparent; }
nav.site a:hover { color: var(--ink); border-bottom-color: var(--rule-strong); }
nav.site a[aria-current="page"] { color: var(--ink); border-bottom-color: var(--accent); }

main { max-width: 1240px; margin: 0 auto; padding: 2.6rem var(--gutter) 5rem; }
.prose { max-width: var(--measure); }
h1 { font-size: var(--step-3); line-height: 1.16; letter-spacing: -.028em; margin: 0 0 .7rem; text-wrap: balance; font-weight: 640; }
h2 { font-size: var(--step-1); letter-spacing: -.014em; margin: 2.6rem 0 .55rem; font-weight: 620; text-wrap: balance; }
h3 { font-size: var(--step-0); letter-spacing: -.005em; margin: 1.8rem 0 .35rem; font-weight: 640; }
p { margin: 0 0 .9rem; }
.lede { color: var(--ink-soft); max-width: var(--measure); font-size: 1.02rem; }
.section-note { color: var(--ink-soft); max-width: var(--measure); }

/* A ledger line, not four hero cards: the numbers support the sentence above them. */
.ledger { display: flex; flex-wrap: wrap; gap: 0 2.4rem; margin: 1.8rem 0 0; padding: 0; list-style: none; border-top: 1px solid var(--rule-strong); }
.ledger li { padding: .85rem 0 .9rem; }
.ledger .value { font-family: var(--mono); font-size: 1.32rem; font-variant-numeric: tabular-nums; letter-spacing: -.02em; display: block; line-height: 1.2; }
.ledger .label { color: var(--ink-faint); font-size: .76rem; letter-spacing: .04em; text-transform: uppercase; }

.note { margin: 1rem 0 0; padding: .75rem .9rem; background: color-mix(in srgb, var(--ink) 3.5%, var(--surface)); border-radius: 10px; color: var(--ink-soft); font-size: .88rem; max-width: 78ch; }
.note b { color: var(--ink); font-weight: 620; letter-spacing: .04em; text-transform: uppercase; font-size: .74rem; margin-right: .5rem; }

/* Provenance: a dot and a word. The colour is the only difference between sources. */
.badge { display: inline-flex; align-items: center; gap: .38rem; font-size: .78rem; font-weight: 500; color: var(--ink-soft); white-space: nowrap; }
.badge::before { content: ""; width: .5rem; height: .5rem; border-radius: 50%; background: currentColor; box-shadow: 0 0 0 3px color-mix(in srgb, currentColor 16%, transparent); }
.badge.measured { color: var(--measured); }
.badge.catalog, .badge.official { color: var(--catalog); }
.badge.community { color: var(--community); }
.badge.unknown { color: var(--unknown); }

.controls { display: flex; flex-wrap: wrap; gap: .7rem; align-items: end; margin: 1.5rem 0 .9rem; }
.controls label { display: flex; flex-direction: column; gap: .3rem; font-size: .74rem; letter-spacing: .04em; text-transform: uppercase; color: var(--ink-faint); }
.controls input[type="search"], .controls select {
  font: inherit; font-size: .92rem; padding: .48rem .6rem; color: var(--ink); background: var(--surface);
  border: 1px solid var(--rule-strong); border-radius: 9px; min-width: 12rem;
  transition: border-color .15s ease-out, box-shadow .15s ease-out;
}
.controls input[type="search"]:hover, .controls select:hover { border-color: var(--ink-faint); }
.controls input[type="search"]:focus, .controls select:focus { border-color: var(--accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 18%, transparent); outline: none; }
.controls .toggle { flex-direction: row; align-items: center; gap: .45rem; text-transform: none; letter-spacing: 0; font-size: .9rem; color: var(--ink-soft); padding-bottom: .5rem; cursor: pointer; }
.controls .toggle input { accent-color: var(--accent); width: 1rem; height: 1rem; }
.controls button { font: inherit; font-size: .9rem; padding: .5rem .9rem; color: var(--ink-soft); background: var(--surface); border: 1px solid var(--rule-strong); border-radius: 9px; cursor: pointer; }
.controls button:hover { color: var(--ink); border-color: var(--ink-faint); }
.count { color: var(--ink-faint); font-size: .84rem; font-variant-numeric: tabular-nums; margin-left: auto; padding-bottom: .55rem; }

/* Data: full width, first column pinned so a scrolled table keeps its identity. */
.table-wrap { overflow: auto; background: var(--surface); border: 1px solid var(--rule); border-radius: var(--radius); box-shadow: var(--shadow); max-height: 78vh; }
table { border-collapse: separate; border-spacing: 0; width: 100%; font-size: .875rem; }
th, td { padding: .52rem .7rem; text-align: left; border-bottom: 1px solid var(--rule); white-space: nowrap; vertical-align: baseline; }
thead th { position: sticky; top: 0; z-index: 2; background: var(--surface); font-size: .72rem; font-weight: 600; letter-spacing: .05em; text-transform: uppercase; color: var(--ink-faint); border-bottom: 1px solid var(--rule-strong); }
thead th button { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: .3rem; font: inherit; color: inherit; }
thead th button:hover { color: var(--ink); }
thead th[aria-sort] button { color: var(--ink); }
thead th .caret { font-size: .62rem; opacity: 0; transition: opacity .12s ease-out; }
thead th:hover .caret, thead th[aria-sort="ascending"] .caret, thead th[aria-sort="descending"] .caret { opacity: 1; }
thead th[aria-sort="ascending"] .caret::after { content: "▲"; }
thead th[aria-sort="descending"] .caret::after { content: "▼"; }
thead th[aria-sort="ascending"] .caret, thead th[aria-sort="descending"] .caret { font-size: .6rem; }
th:first-child, td:first-child { position: sticky; left: 0; z-index: 1; background: var(--surface); }
thead th:first-child { z-index: 3; }
tbody tr:hover td { background: color-mix(in srgb, var(--accent) 6%, var(--surface)); }
tbody tr:last-child td { border-bottom: 0; }
td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; font-feature-settings: "tnum" 1; }
td.mono, .mono { font-family: var(--mono); font-size: .84em; letter-spacing: -.01em; }
.pass { color: var(--ok); font-weight: 550; }
.fail { color: var(--bad); font-weight: 550; }
.skip { color: var(--ink-faint); }
.empty { padding: 1.4rem; color: var(--ink-soft); }

/* Charts are generated SVG, not decoration: strokes inherit the palette, text stays in rem. */
.chart { margin: 1.6rem 0 0; padding: 1rem 1rem .75rem; background: var(--surface); border: 1px solid var(--rule); border-radius: var(--radius); box-shadow: var(--shadow); }
.chart svg { display: block; width: 100%; height: auto; overflow: visible; }
.chart .grid { stroke: var(--rule); stroke-width: 1; }
.chart .tick { fill: var(--ink-faint); font: .72rem var(--mono); }
.chart .axis-label { fill: var(--ink-soft); font: .74rem var(--sans); letter-spacing: .03em; text-transform: uppercase; }
.chart .dot { stroke: var(--surface); stroke-width: 1.5; transition: r .12s ease-out; }
.chart .dot:hover { r: 7; }
.chart .dot.gw { fill: var(--catalog); }
.chart .dot.go { fill: var(--accent); }
.chart .seg.measured { fill: var(--measured); }
.chart .seg.priced { fill: var(--catalog); }
.chart .seg.listed { fill: var(--rule-strong); }
.chart figcaption { margin-top: .8rem; color: var(--ink-soft); font-size: .84rem; display: flex; flex-wrap: wrap; align-items: center; gap: .5rem .9rem; }
.chart.coverage svg { height: 34px; border-radius: 8px; overflow: hidden; }
.legend, .legend-list { display: inline-flex; flex-wrap: wrap; align-items: center; gap: .5rem 1rem; margin: 0; padding: 0; list-style: none; font-size: .84rem; color: var(--ink-soft); }
.swatch { width: .65rem; height: .65rem; border-radius: 3px; display: inline-block; margin-right: .35rem; background: var(--rule-strong); }
.swatch.gw, .swatch.priced { background: var(--catalog); }
.swatch.go { background: var(--accent); }
.swatch.measured { background: var(--measured); }
.swatch.listed { background: var(--rule-strong); }
.legend-list b { font-variant-numeric: tabular-nums; color: var(--ink); font-weight: 600; }

/* The flash card: three routes, one line each, no hero numbers. */
.flash { display: grid; gap: 0; margin: 1.4rem 0 0; padding: 0; list-style: none; border: 1px solid var(--rule-strong); border-radius: var(--radius); background: var(--surface); box-shadow: var(--shadow); }
.flash li { display: grid; grid-template-columns: 2.2rem minmax(0, 1fr) auto; align-items: baseline; gap: .2rem .9rem; padding: .85rem 1rem; border-bottom: 1px solid var(--rule); }
.flash li:last-child { border-bottom: 0; }
.flash .rank { font: 600 .78rem var(--mono); color: var(--ink-faint); letter-spacing: .06em; }
.flash .route { font-family: var(--mono); font-size: .92rem; overflow-wrap: anywhere; }
.flash .why { grid-column: 2 / -1; color: var(--ink-soft); font-size: .84rem; }
.flash .badge { justify-self: end; }

/* The picker: a checkbox per route, collapsed until used, scrollable so 100 rows stay usable. */
.picker { margin: 0 0 1rem; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--surface); box-shadow: var(--shadow); }
.picker > summary { cursor: pointer; padding: .6rem .9rem; font-size: .84rem; color: var(--ink-soft); list-style-position: inside; }
.picker > summary:hover { color: var(--ink); }
.picker[open] > summary { border-bottom: 1px solid var(--rule); color: var(--ink); }
.pick-actions { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; padding: .6rem .9rem; border-bottom: 1px solid var(--rule); }
.pick-actions button { font: inherit; font-size: .8rem; padding: .3rem .65rem; color: var(--ink-soft); background: var(--surface); border: 1px solid var(--rule-strong); border-radius: 8px; cursor: pointer; }
.pick-actions button:hover { color: var(--ink); border-color: var(--ink-faint); }
.pick-actions .count { margin-left: auto; padding: 0; }
.pick-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: .05rem .9rem; padding: .7rem .9rem .9rem; max-height: 15rem; overflow: auto; }
.pick { display: flex; align-items: center; gap: .45rem; font-size: .8rem; color: var(--ink-soft); cursor: pointer; padding: .12rem .2rem; border-radius: 6px; }
.pick:hover { background: color-mix(in srgb, var(--accent) 6%, transparent); color: var(--ink); }
.pick input { accent-color: var(--accent); width: .9rem; height: .9rem; flex: none; }
.pick .mono { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

footer.site { border-top: 1px solid var(--rule); background: var(--surface); }
footer.site .inner { max-width: 1240px; margin: 0 auto; padding: 1.6rem var(--gutter) 2.4rem; color: var(--ink-faint); font-size: .84rem; display: flex; flex-wrap: wrap; gap: .4rem 1.6rem; align-items: baseline; }
footer.site a { color: var(--ink-soft); }

/* Reports keep the reading measure; tables inside them still get the surface treatment. */
.report { max-width: 78ch; }
.report table { display: block; overflow-x: auto; border: 1px solid var(--rule); border-radius: 10px; }
.report thead th { position: static; }
.report pre { background: color-mix(in srgb, var(--ink) 5%, var(--surface)); border: 1px solid var(--rule); padding: .85rem 1rem; border-radius: 10px; overflow-x: auto; font-size: .84rem; }
.report code { font-family: var(--mono); font-size: .86em; background: color-mix(in srgb, var(--ink) 5%, transparent); padding: .08em .3em; border-radius: 4px; }
.report pre code { background: none; padding: 0; }
.report blockquote { margin: 1rem 0; padding: .1rem 0 .1rem 1rem; border-left: 2px solid var(--rule-strong); color: var(--ink-soft); }
.report h2 { font-size: 1.2rem; }
.report h3 { font-size: 1.02rem; }

@media (prefers-reduced-motion: no-preference) {
  main { animation: settle .34s cubic-bezier(.16,1,.3,1) both; }
  @keyframes settle { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
}
@media (max-width: 720px) {
  :root { --step-3: 1.55rem; --gutter: 1rem; }
  main { padding-top: 1.8rem; }
  th, td { white-space: normal; }
  .table-wrap { max-height: none; }
  .controls input[type="search"] { min-width: 0; width: 100%; }
  .controls label { width: 100%; }
  .ledger { gap: 0 1.6rem; }
}
`;

const NAV = [
  { href: "index.html", label: "Overview" },
  { href: "models.html", label: "Models" },
  { href: "benchmarks.html", label: "Benchmarks" },
  { href: "sources.html", label: "Sources & method" },
  { href: "reports.html", label: "Reports" },
];

export function page({ title, active, body, script = "", builtAt = null }) {
  const nav = NAV.map(({ href, label }) => {
    const current = href === active ? ' aria-current="page"' : "";
    return `<a href="${href}"${current}>${escapeHtml(label)}</a>`;
  }).join("");
  const stamp = builtAt ? `<span>Built ${escapeHtml(builtAt)} from this repository's committed evidence</span>` : "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(title)} - pi-model-fit</title>
<style>${CSS}</style></head>
<body>
<header class="site"><div class="inner"><span class="brand">pi-model-fit <span>/ evidence</span></span><nav class="site">${nav}</nav></div></header>
<main>
${body}
</main>
<footer class="site"><div class="inner"><span>Catalog, local measurement and independent benchmark are kept separate on purpose.</span>${stamp}<a href="reports.html">Dated reports</a></div></footer>
${script}
</body></html>
`;
}

export function badge(kind, label) {
  return `<span class="badge ${kind}">${escapeHtml(label)}</span>`;
}

const inline = (text) => escapeHtml(text)
  .replace(/`([^`]+)`/g, "<code>$1</code>")
  .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
  .replace(/(^|[\s(])\[([^\]]+)\]\(([^)\s]+)\)/g, (_, lead, label, href) => {
    const safe = /^(https?:|\.\/|[\w.-]+\.html|#)/.test(href) ? href : "#";
    return `${lead}<a href="${safe}">${label}</a>`;
  });

function cells(line) {
  return line.replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
}

// Deliberately small: headings, tables, fenced code, lists, quotes and paragraphs are all
// the reports use. Anything else degrades to a paragraph rather than disappearing.
export function markdownToHtml(markdown) {
  const lines = markdown.split("\n");
  const out = [];
  let paragraph = [];
  const flush = () => {
    if (paragraph.length === 0) return;
    out.push(`<p>${inline(paragraph.join(" "))}</p>`);
    paragraph = [];
  };
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.startsWith("```")) {
      flush();
      const code = [];
      for (i += 1; i < lines.length && !lines[i].startsWith("```"); i += 1) code.push(lines[i]);
      out.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flush();
      const level = Math.min(heading[1].length + 1, 6);
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      continue;
    }
    if (/^\s*\|/.test(line) && /^\s*\|?[\s:-]+\|/.test(lines[i + 1] ?? "")) {
      flush();
      const head = cells(line);
      const rows = [];
      for (i += 2; i < lines.length && /^\s*\|/.test(lines[i]); i += 1) rows.push(cells(lines[i]));
      const th = head.map((cell) => `<th>${inline(cell)}</th>`).join("");
      const tb = rows.map((row) => `<tr>${row.map((cell) => `<td>${inline(cell)}</td>`).join("")}</tr>`).join("");
      out.push(`<table><thead><tr>${th}</tr></thead><tbody>${tb}</tbody></table>`);
      i -= 1;
      continue;
    }
    const item = line.match(/^\s*([-*]|\d+\.)\s+(.*)$/);
    if (item) {
      flush();
      const ordered = /\d/.test(item[1]);
      const items = [];
      for (; i < lines.length; i += 1) {
        const next = lines[i].match(/^\s*([-*]|\d+\.)\s+(.*)$/);
        if (!next) break;
        items.push(`<li>${inline(next[2])}</li>`);
      }
      i -= 1;
      out.push(`<${ordered ? "ol" : "ul"}>${items.join("")}</${ordered ? "ol" : "ul"}>`);
      continue;
    }
    if (line.startsWith(">")) {
      flush();
      const quote = [];
      for (; i < lines.length && lines[i].startsWith(">"); i += 1) quote.push(lines[i].replace(/^>\s?/, ""));
      i -= 1;
      out.push(`<blockquote>${inline(quote.join(" "))}</blockquote>`);
      continue;
    }
    if (line.trim() === "") {
      flush();
      continue;
    }
    paragraph.push(line.trim());
  }
  flush();
  return out.join("\n");
}
