#!/usr/bin/env node
// Canonical model-fit executable (MF-04, #127): one registry over the
// existing validated scripts. Registry-level flags are parsed here with
// node:util parseArgs; everything after the command passes through to the
// delegate untouched (except --apply, gated below). See
// scripts/lib/command-registry.mjs for the delegation map.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { isEntrypoint } from "./lib/entrypoint.mjs";
import { commandHelp, formatHelp, groupHint, resolveCommand, runCommand } from "./lib/command-registry.mjs";

const ROOT = join(import.meta.dirname, "..");

function version() {
  try {
    return JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version ?? "unknown";
  } catch {
    return "unknown";
  }
}

function usageError(message) {
  if (message) process.stderr.write(`${message}\n`);
  process.stderr.write(formatHelp());
  return 2;
}

export async function main(argv = process.argv.slice(2)) {
  if (argv.length === 0) {
    process.stdout.write(formatHelp());
    return 0;
  }
  const first = argv[0];
  if (first === "--version" || first === "-V" || first === "version") {
    process.stdout.write(`model-fit ${version()}\n`);
    return 0;
  }
  if (first === "--help" || first === "-h" || first === "help") {
    const resolved = argv[1] ? resolveCommand(argv.slice(1)) : null;
    const advanced = argv.slice(1).includes("advanced");
    process.stdout.write(resolved ? commandHelp(resolved.command) : formatHelp({ advanced }));
    return 0;
  }

  const resolved = resolveCommand(argv);
  if (!resolved) return usageError(groupHint(argv));
  const { command, consumed } = resolved;
  const tail = argv.slice(consumed);

  let parsed;
  try {
    parsed = parseArgs({
      args: tail,
      options: {
        help: { type: "boolean", short: "h" },
        version: { type: "boolean", short: "V" },
        json: { type: "boolean" },
        apply: { type: "boolean" },
      },
      strict: false,
      allowPositionals: true,
    });
  } catch (error) {
    return usageError(`model-fit ${command.name}: ${error.message.split("\n", 1)[0]}`);
  }
  if (parsed.values.version) {
    process.stdout.write(`model-fit ${version()}\n`);
    return 0;
  }
  if (parsed.values.help) {
    process.stdout.write(commandHelp(command));
    return 0;
  }
  if (parsed.values.apply && !command.applyCapable) {
    return usageError(`model-fit ${command.name}: --apply is only valid on apply commands (routes apply, context apply)`);
  }
  return runCommand({ command, args: tail, apply: Boolean(parsed.values.apply), json: Boolean(parsed.values.json) });
}

if (isEntrypoint(import.meta.url)) {
  main().then(
    (code) => { process.exitCode = code; },
    (error) => {
      process.stderr.write(`model-fit: ${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    },
  );
}
