import { execFile } from "node:child_process";
import { realpathSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";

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

const PAGE = 18;

export function clip(text: string, width: number): string {
  return text.length <= width ? text : `${text.slice(0, Math.max(width - 1, 0))}…`;
}

// Table rows are clipped, never wrapped: a wrapped row is what makes a pane look corrupted.
// Prose wraps on word boundaries.
export function layout(text: string, width: number): string[] {
  return text.split("\n").flatMap((line) => {
    if (line.startsWith("|") || line.length <= width) return [clip(line, width)];
    const out: string[] = [];
    let current = "";
    for (const word of line.split(/\s+/).filter(Boolean)) {
      // A word wider than the pane is cut; never let it overflow the row.
      const pieces = word.length > width ? word.match(new RegExp(`.{1,${width}}`, "g")) ?? [word] : [word];
      for (const piece of pieces) {
        if (!current) current = piece;
        else if (current.length + 1 + piece.length <= width) current += ` ${piece}`;
        else {
          out.push(current);
          current = piece;
        }
      }
    }
    if (current) out.push(current);
    return out;
  });
}

async function runScript(script: string, args: string[] = []): Promise<string> {
  const { stdout } = await exec("node", [`scripts/${script}.mjs`, ...args], {
    cwd: root,
    encoding: "utf8",
    timeout: 30_000,
    maxBuffer: 2 * 1024 * 1024,
  });
  return stdout.trimEnd();
}

function effortSummary(markdown: string): string {
  const section = markdown.match(/^## 3\. Effort policy per domain\s*\n([\s\S]*?)(?=^## |\s*$)/m)?.[1] ?? "";
  const rows = section.split("\n").filter((line) => line.startsWith("| ") && !line.startsWith("|---"));
  const policies = rows.slice(1).map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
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

async function latestReport(): Promise<{ path: string; excerpt: string } | undefined> {
  const reports = await readdir(join(root, "reports"));
  const latest = reports.filter((name) => /^\d{4}-\d{2}-\d{2}.*\.md$/.test(name)).sort().at(-1);
  if (!latest) return undefined;
  const path = join("reports", latest);
  const content = await readFile(join(root, path), "utf8");
  return { path, excerpt: content.split(/\r?\n/).slice(0, 15).join("\n") };
}

export default function (pi: ExtensionAPI): void {
  pi.registerCommand("model-fit", {
    description: "Open model-fit tools",
    handler: async (_args, ctx) => {
      if (ctx.mode !== "tui") {
        ctx.ui.notify("/model-fit requires interactive mode", "error");
        return;
      }

      const showText = async (title: string, text: string): Promise<void> => {
        await ctx.ui.custom<void>((tui, theme, keybindings, done) => {
          let offset = 0;
          return {
            render(width) {
              const lines = layout(text, width);
              const pages = Math.max(1, Math.ceil(lines.length / PAGE));
              offset = Math.min(offset, (pages - 1) * PAGE);
              const footer = `page ${Math.floor(offset / PAGE) + 1}/${pages} · up/down or j/k · space/b page · Enter back`;
              return [theme.fg("accent", clip(title, width)), ...lines.slice(offset, offset + PAGE), theme.fg("dim", clip(footer, width))];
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
        const choice = await ctx.ui.select("Model fit", menu);
        if (!choice || choice === back) return;

        try {
          if (choice === menu[0]) {
            await showText(choice, await runScript("doctor"));
          } else if (choice === menu[1]) {
            await showText(choice, await runScript("matrix", ["--table"]));
          } else if (choice === menu[2]) {
            const [quota, policy] = await Promise.all([
              runScript("quota", ["--table"]),
              readFile(join(root, "references", "plan-quota-matrix.md"), "utf8").then(effortSummary),
            ]);
            await showText(choice, `Quota table\n${quota}\n\nEffort policy\n${policy}`);
          } else if (choice === menu[3]) {
            await showText(choice, await runScript("usage", ["--table"]));
          } else if (choice === menu[4]) {
            await showText(choice, await runScript("prices"));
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
            await showText(report.path, report.excerpt);
          }
        } catch (error) {
          const message = error instanceof Error ? error.message.split("\n", 1)[0] : String(error);
          ctx.ui.notify(`${choice} failed: ${message}`, "error");
        }
      }
    },
  });
}
