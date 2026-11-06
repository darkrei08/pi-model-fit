import assert from "node:assert/strict";
import test from "node:test";
import { columnGeometry, fitTable, frame, layoutText, terminalWidth, truncate, wrapBlock, wrapWords } from "./lib/table.mjs";

const w = (line) => Array.from(String(line)).length;

const columns = [
  { header: "Role", max: 10 },
  { header: "Route", max: 12 },
  { header: "Notes", max: 20, priority: 2 },
  { header: "Speed", max: 8, priority: 1 },
];
const rows = [
  ["developer", "cliproxyapi/gpt-6-luna", "a very long note that must not wrap", "182.1"],
  ["reviewer", "cliproxyapi/gpt-6-sol", "no note", "99"],
];

test("every rendered line fits the requested width", () => {
  for (const width of [120, 80, 60, 45, 30]) {
    for (const line of fitTable(columns, rows, width)) {
      assert.ok(w(line) <= width, `${width}: ${w(line)} > ${width}: ${line}`);
    }
  }
});

test("a table that does not fit drops the highest priority column first", () => {
  const wide = fitTable(columns, rows, 120)[0];
  assert.match(wide, /Notes/);
  assert.match(wide, /Speed/);
  const narrow = fitTable(columns, rows, 40)[0];
  assert.doesNotMatch(narrow, /Notes/);
  assert.match(narrow, /Role/);
  assert.match(narrow, /Route/);
});

test("a cell longer than its column is truncated with an ellipsis, never wrapped", () => {
  const lines = fitTable(columns, rows, 120);
  const row = lines.find((line) => line.includes("developer"));
  assert.ok(row.includes("…"), row);
  assert.equal(row.split("\n").length, 1);
});

test("a dropped column never influences the width of the columns that stay", () => {
  const columns = [
    { header: "Note", priority: 1 },
    { header: "Role" },
    { header: "Flag" },
  ];
  const rows = [["a very long note that must not size the other columns", "developer", "ok"]];
  const { headers, widths } = columnGeometry(columns, rows, 40);
  assert.deepEqual(headers, ["Role", "Flag"]);
  // Role is exactly its own cell, Flag is the minimum column: neither is measured from the
  // dropped Note cell, which is what a positional measure after a drop would do.
  assert.deepEqual(widths, [9, 6]);
});

test("frame keeps every line exactly the requested width and closes the box", () => {
  for (const width of [80, 60, 40, 24, 20, 16]) {
    const body = layoutText("| a | b |\na cell of prose that is much longer than the panel interior", Math.max(width - 4, 16));
    const lines = frame("Role matrix: plan, quota, cost, speed", body, "page 1/1 · Enter back", width);
    assert.ok(lines.every((line) => w(line) <= width), lines.join("\n"));
    assert.ok(lines[0].startsWith("╭") && lines[0].endsWith("╮"));
    assert.ok(lines.at(-1).startsWith("╰") && lines.at(-1).endsWith("╯"));
    assert.ok(lines.some((line) => line.includes("page 1/1")));
  }
});

test("a pane too narrow for a border still never exceeds its width", () => {
  const lines = frame("title", ["body"], "footer", 12);
  assert.ok(lines.every((line) => w(line) <= 12), lines.join("\n"));
  assert.ok(!lines[0].startsWith("╭"));
});

test("three undroppable columns still fit the requested width", () => {
  const columns = [{ header: "Alpha" }, { header: "Beta" }, { header: "Gamma" }];
  const rows = [["a very long value here", "another long value", "third long value"]];
  for (const width of [40, 30, 20]) {
    for (const line of fitTable(columns, rows, width)) assert.ok(w(line) <= width, line);
  }
});

test("layoutText clips table rows and wraps prose to the panel interior", () => {
  const lines = layoutText("| developer | cliproxyapi/gpt-6-luna | high |\nprose that must wrap across lines", 30);
  assert.equal(lines[0], "| developer | cliproxyapi/gpt…");
  assert.ok(lines.slice(1).every((line) => w(line) <= 30));
  assert.ok(lines.length > 2);
});

test("a surrogate pair is never split, and an emoji counts as one column", () => {
  assert.equal(truncate("ab😀cd", 3), "ab…");
  assert.equal(Array.from(truncate("ab😀cd", 3)).length, 3);
  assert.deepEqual(wrapWords("😀😀😀😀😀 abc", 4), ["😀😀😀😀", "😀", "abc"]);
  const lines = frame("titolo 😀", ["body 😀😀"], "footer", 30);
  assert.equal(new Set(lines.map((line) => Array.from(line).length)).size, 1, lines.join("\n"));
});

test("table wraps an over-long word by cutting it, never by overflowing the line", () => {
  assert.deepEqual(wrapWords("supercalifragilistic", 10), ["supercalif", "ragilistic"]);
  for (const line of wrapWords("a supercalifragilisticexpialidocious b", 12)) assert.ok(w(line) <= 12, line);
});

test("truncate and wrapWords keep their contract", () => {
  assert.equal(truncate("abcdef", 4), "abc…");
  assert.equal(truncate("abc", 4), "abc");
  assert.deepEqual(wrapWords("one two three", 7), ["one two", "three"]);
});

test("terminalWidth prefers an explicit flag, honours the 20-column floor, and falls back safely", () => {
  assert.equal(terminalWidth(["--width", "72"]), 72);
  assert.equal(terminalWidth(["--width", "30"], 100), 30);
  assert.equal(terminalWidth(["--width", "10"], 100), 100);
  assert.equal(terminalWidth([], 100) >= 20, true);
});

test("wrapBlock leaves table rows intact and wraps every other line", () => {
  const lines = wrapBlock("| a | b |\n# a heading with many words in it\nprose that also has to wrap", 20).split("\n");
  assert.equal(lines[0], "| a | b |");
  for (const line of lines) assert.ok(w(line) <= 20, line);
  assert.ok(lines.length >= 5, lines.join("/"));
});
