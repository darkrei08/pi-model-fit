import { execFile } from "node:child_process";
import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { readdir, readFile } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import type { ExtensionAPI, ExtensionCommandContext, ExtensionContext } from "@earendil-works/pi-coding-agent";

const exec = promisify(execFile);
const root = resolve(dirname(realpathSync(fileURLToPath(import.meta.url))), "..");
const back = "Back";
const menu = [
  "Toolchain check (crawl, CDP, browser)",
  "Role matrix: plan, quota, cost, speed",
  "Subscriptions and quotas",
  "Observed usage vs plan windows",
  "Cost sync: models.dev, LiteLLM, pi.dev",
  "Research for a date",
  "Latest report",
  back,
];

const PAGE = 12;

// Scale-free rendering lives here on purpose: Pi loads this file through the symlink in
// ~/.pi/agent/extensions/, so a relative import of scripts/lib would resolve against that
// directory and the whole extension would fail to load. scripts/lib/table.mjs holds the same
// two functions for the scripts; scripts/extension.test.mjs proves the copies stay identical.
const widthOf = (text: string): number => Array.from(String(text)).length;

function clip(text: string, width: number): string {
  const chars = Array.from(String(text ?? ""));
  if (chars.length <= width) return chars.join("");
  if (width <= 1) return chars.slice(0, Math.max(width, 0)).join("");
  return `${chars.slice(0, width - 1).join("")}…`;
}

function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let current = "";
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const chars = Array.from(word);
    const pieces = chars.length > width
      ? Array.from({ length: Math.ceil(chars.length / Math.max(width, 1)) }, (_, index) => chars.slice(index * width, (index + 1) * width).join(""))
      : [word];
    for (const piece of pieces) {
      if (!current) current = piece;
      else if (widthOf(current) + 1 + widthOf(piece) <= width) current += ` ${piece}`;
      else {
        lines.push(current);
        current = piece;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

// Table rows are clipped, never wrapped: a wrapped row is what makes a pane look corrupted.
export function layoutText(text: string, width: number): string[] {
  return String(text).split("\n").flatMap((line) => (line.startsWith("|") || widthOf(line) <= width ? [clip(line, width)] : wrap(line, width)));
}

export function frame(title: string, body: string[], footer: string, width: number): string[] {
  const total = Math.max(Math.floor(width ?? 0), 0);
  if (total < 16) return [clip(title, total), ...body.map((line) => clip(line, total)), clip(footer, total)];
  const inner = total - 4;
  const heading = ` ${clip(title, Math.max(inner - 4, 1))} `;
  const fill = (length: number) => "─".repeat(Math.max(length, 0));
  const row = (text: string) => `│ ${clip(text, inner)}${" ".repeat(Math.max(inner - widthOf(clip(text, inner)), 0))} │`;
  return [
    `╭─${heading}${fill(total - 3 - widthOf(heading))}╮`,
    ...body.map(row),
    `├${fill(total - 2)}┤`,
    row(footer),
    `╰${fill(total - 2)}╯`,
  ];
}


async function runScript(script: string, args: string[], width: number): Promise<string> {
  // The table is fitted to the panel it lands in, using the width the viewer actually renders.
  const { stdout } = await exec("node", [`scripts/${script}.mjs`, ...args, "--width", String(width)], {
    cwd: root,
    encoding: "utf8",
    timeout: 30_000,
    maxBuffer: 2 * 1024 * 1024,
  });
  return stdout.trimEnd();
}

function effortSummary(markdown: string): string {
  const heading = "## 3. Effort policy per domain";
  const start = markdown.indexOf(heading);
  const section = start < 0 ? "" : markdown.slice(start + heading.length).split("\n## ")[0];
  const rows = section.split("\n").filter((line) => line.startsWith("| ") && !line.startsWith("|---"));
  const policies = rows.slice(1).map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
  if (!policies.length) return "Effort policy: not readable from references/plan-quota-matrix.md";
  return [
    `Default: ${policies.map(([domain, value]) => `${domain}: ${value}`).join("; ")}`,
    `Raise to high: ${policies.map(([domain, , value]) => `${domain}: ${value}`).join("; ")}`,
    `Never: ${policies.map(([domain, , , value]) => `${domain}: ${value}`).join("; ")}`,
  ].join("\n");
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

async function requestReportDate(ctx: ExtensionCommandContext): Promise<string | undefined> {
  for (;;) {
    const date = (await ctx.ui.input("Report date (YYYY-MM-DD)", today()))?.trim();
    if (date === undefined) return undefined;
    const value = date || today();
    if (validDate(value)) return value;
    ctx.ui.notify("Enter a valid date in YYYY-MM-DD format", "warning");
  }
}

// MF-06: generated reports are user state, not package state. Mirror
// scripts/lib/state-paths.mjs here (the extension cannot import from scripts/,
// see the note above): PI_MODEL_FIT_REPORTS_DIR wins, else the reports dir
// under the preflight cache base ($XDG_CACHE_HOME/pi-model-fit, else
// ~/.cache/pi-model-fit). The legacy package reports/ stays as a read-only
// fallback; the extension never writes to either location.
function userReportsDir(): string {
  const override = process.env.PI_MODEL_FIT_REPORTS_DIR;
  if (override) return isAbsolute(override) ? override : resolve(override);
  return join(process.env.XDG_CACHE_HOME ?? join(homedir(), ".cache"), "pi-model-fit", "reports");
}

async function latestReport(): Promise<{ path: string; excerpt: string } | undefined> {
  for (const dir of [userReportsDir(), join(root, "reports")]) {
    let reports: string[];
    try {
      reports = await readdir(dir);
    } catch {
      continue;
    }
    // Prefer the dated update report; a suffixed comparison or snapshot is a fallback only.
    const dated = reports.filter((name) => /^\d{4}-\d{2}-\d{2}\.md$/.test(name)).sort();
    const any = reports.filter((name) => /^\d{4}-\d{2}-\d{2}.*\.md$/.test(name)).sort();
    const latest = dated.at(-1) ?? any.at(-1);
    if (!latest) continue;
    const path = join(dir, latest);
    const content = await readFile(path, "utf8");
    return { path, excerpt: content.trimEnd() };
  }
  return undefined;
}

export default function (pi: ExtensionAPI): void {
  pi.registerCommand("pi-model-fit", {
    description: "Open pi-model-fit tools",
    handler: async (_args, ctx) => {
      if (ctx.mode !== "tui") {
        ctx.ui.notify("/pi-model-fit requires interactive mode", "error");
        return;
      }

      // The panel width is known only when the viewer renders, so the content is loaded there:
      // a table pre-rendered at a guessed width would be clipped by the box it lands in.
      const showText = async (title: string, load: (width: number) => Promise<string>): Promise<void> => {
        await ctx.ui.custom<void>((tui, theme, keybindings, done) => {
          let offset = 0;
          let body: string[] | null = null;
          let requested = false;
          return {
            render(width) {
              if (!body && !requested) {
                requested = true;
                load(Math.max(width - 4, 20))
                  .then((text) => { body = layoutText(text, Math.max(width - 4, 16)); })
                  .catch((error: unknown) => { body = [`Failed to load: ${error instanceof Error ? error.message : String(error)}`]; })
                  .finally(() => tui.requestRender());
                return frame(title, ["loading…"], "", width);
              }
              const bodyLines = body ?? ["loading…"];
              const pages = Math.max(1, Math.ceil(bodyLines.length / PAGE));
              offset = Math.min(offset, (pages - 1) * PAGE);
              const footer = `page ${Math.floor(offset / PAGE) + 1}/${pages} · ↑↓ or j/k · space/b page · Enter back`;
              const lines = frame(title, bodyLines.slice(offset, offset + PAGE), footer, width);
              const footerIndex = lines.length - 2;
              return lines.map((line, index) => (index === 0 ? theme.fg("accent", line) : index === footerIndex ? theme.fg("dim", line) : line));
            },
            handleInput(data) {
              if (keybindings.matches(data, "tui.select.cancel") || keybindings.matches(data, "tui.select.confirm")) {
                done();
                return;
              }
              const before = offset;
              if (keybindings.matches(data, "tui.select.up") || data === "k" || data === "\u001b[A") offset = Math.max(0, offset - 1);
              else if (keybindings.matches(data, "tui.select.down") || data === "j" || data === "\u001b[B") offset += 1;
              else if (data === " " || data === "n" || data === "\u001b[6~") offset += PAGE;
              else if (data === "b" || data === "p") offset = Math.max(0, offset - PAGE);
              else return;
              if (offset !== before) tui.requestRender();
            },
          };
        });
      };

      for (;;) {
        const choice = await ctx.ui.select("Model fit", menu);        if (!choice || choice === back) return;

        try {
          if (choice === menu[0]) {
            await showText(choice, (width) => runScript("doctor", [], width));
          } else if (choice === menu[1]) {
            await showText(choice, (width) => runScript("matrix", ["--table"], width));
          } else if (choice === menu[2]) {
            await showText(choice, async (width) => {
              const [quota, policy] = await Promise.all([
                runScript("quota", ["--table"], width),
                readFile(join(root, "references", "plan-quota-matrix.md"), "utf8").then(effortSummary),
              ]);
              return `Quota table\n${quota}\n\nEffort policy\n${policy}`;
            });
          } else if (choice === menu[3]) {
            await showText(choice, (width) => runScript("usage", ["--table"], width));
          } else if (choice === menu[4]) {
            await showText(choice, (width) => runScript("prices", [], width));
          } else if (choice === menu[5]) {
            const date = await requestReportDate(ctx);
            if (!date) continue;
            const prompt = (await readFile(join(root, "prompts", "model-fit-refresh.md"), "utf8"))
              .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "")
              .replace("${1:-all}", "all")
              .trim();
            pi.sendUserMessage(`Report date: ${date}. If reports/${date}.md already exists, treat it as the baseline and record what changed since.\n\n${prompt}`);
            return;
          } else if (choice === menu[6]) {
            const report = await latestReport();
            if (!report) {
              ctx.ui.notify("No dated Markdown reports found", "warning");
              continue;
            }
            await showText(report.path, async () => report.excerpt);
          }
        } catch (error) {
          const message = error instanceof Error ? error.message.split("\n", 1)[0] : String(error);
          // A reload replaces the command ctx: the menu loop must end instead of touching it.
          if (/stale after session replacement or reload/i.test(message)) return;
          try {
            ctx.ui.notify(`${choice} failed: ${message}`, "error");
          } catch {
            return;
          }
        }
      }
    },
  });

  // Runtime model refresh (#13): the decision logic is shared with the CLI in
  // scripts/lib/runtime-refresh.mjs. Pi loads this file through a symlink, so the
  // module is resolved from the real repository root at call time.
  const shared = () => import(pathToFileURL(join(root, "scripts", "lib", "runtime-refresh.mjs")).href);
  const preflight = () => import(pathToFileURL(join(root, "scripts", "preflight.mjs")).href);
  let single: ((fn: () => Promise<unknown>) => Promise<unknown>) | undefined;
  const refresh = async (ctx: ExtensionContext, { cachedOnly = false } = {}): Promise<{ applied?: boolean; reason?: string } | undefined> => {
    const { createSingleFlight, refreshRuntime, withFileLock } = await shared();
    single ??= createSingleFlight();
    return single(async () => {
      const { runPreflight, haConfigPathFrom } = await preflight();
      const persist = (update: (current: Record<string, unknown>) => Record<string, unknown>) => withFileLock(haConfigPathFrom(), update);
      if (!cachedOnly) return refreshRuntime({ pi, context: ctx, loadArtifact: (options: { refresh: boolean }) => runPreflight(options), persist });
      // Startup reads the cache only: a stale snapshot is not evidence to act on,
      // and a probe here would delay the session. The explicit command refreshes.
      const cached = await runPreflight({ refresh: false, cacheOnly: true }).catch(() => undefined);
      if (!cached) return { applied: false, reason: "no fresh cached snapshot" };
      return refreshRuntime({ pi, context: ctx, loadArtifact: async () => cached, persist });
    });
  };

  // Distinct from the /model-fit-refresh prompt template, which researches and
  // reports; an extension command silently shadows a template of the same name.
  pi.registerCommand("model-fit-apply", {
    description: "Apply the cached model-fit artifact to the active session and persist the HA failover matrix.",
    handler: async (_message, ctx) => {
      const result = await refresh(ctx);
      if (!result?.applied) ctx.ui.notify(`model-fit-apply: ${result?.reason ?? "not applied"}`, "warning");
    },
  });

  pi.on("session_start", async (event, ctx) => {
    // Resume, fork and reload carry the user's existing selection: only a fresh session takes the default.
    if (event?.reason !== "startup" && event?.reason !== "new") return;
    // No probe runs here, so the hook cannot delay the session; a failure is swallowed.
    try {
      await refresh(ctx, { cachedOnly: true });
    } catch {
      // ignore
    }
  });
}
