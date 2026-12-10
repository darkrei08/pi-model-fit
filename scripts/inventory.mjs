#!/usr/bin/env node
// Report what is installed, logged in and usable, and what each workflow alias and role resolves to.
// Output is JSON; it never contains tokens.
import { fitTable, terminalWidth } from "./lib/table.mjs";
import { isEntrypoint } from "./lib/entrypoint.mjs";
import { getInventorySnapshot } from "./lib/inventory-snapshot.mjs";

// `--table` prints the deterministic role view that `/model-fit-roles` shows verbatim.
const cell = (v) => String(v ?? "—").replace(/\|/g, "/");
const roleColumns = [
  { header: "Role", max: 20 },
  { header: "Route", max: 26 },
  { header: "Effort", max: 6, priority: 2 },
  { header: "Context", max: 9, priority: 1 },
  { header: "Max out", max: 8, priority: 3 },
  { header: "Listed", max: 6, priority: 4 },
];
function renderRoleTable(data, width = terminalWidth()) {
  return fitTable(
    roleColumns,
    data.roles.map((r) => [cell(r.role), cell(r.model), cell(r.effort), cell(r.context), cell(r.maxOut), r.available ? "yes" : "NO"]),
    width,
  ).join("\n");
}

if (isEntrypoint(import.meta.url)) {
  const { inventory } = await getInventorySnapshot();
  console.log(process.argv.includes("--table") ? renderRoleTable(inventory, terminalWidth(process.argv.slice(2))) : JSON.stringify(inventory, null, 1));
}
