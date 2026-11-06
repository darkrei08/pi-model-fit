import assert from "node:assert/strict";
import test from "node:test";
import { columnGeometry, fitTable, terminalWidth, truncate, wrapBlock, wrapWords } from "./lib/table.mjs";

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
      assert.ok(line.length <= width, `${width}: ${line.length} > ${width}: ${line}`);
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

test("table wraps an over-long word by cutting it, never by overflowing the line", () => {
  assert.deepEqual(wrapWords("supercalifragilistic", 10), ["supercalif", "ragilistic"]);
  for (const line of wrapWords("a supercalifragilisticexpialidocious b", 12)) assert.ok(line.length <= 12, line);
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
  for (const line of lines) assert.ok(line.length <= 20, line);
  assert.ok(lines.length >= 5, lines.join("/"));
});
