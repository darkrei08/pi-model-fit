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
  "Cost sync: models.dev, LiteLLM, pi.dev",
  "Research for a date",
  "Latest report",
  back,
];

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
          const wrap = (width: number): string[] => text.split("\n").flatMap((line) => {
            const chunks = line.match(new RegExp(`.{1,${Math.max(width, 1)}}`, "g"));
            return chunks?.length ? chunks : [""];
          });
          return {
            render(width) {
              const lines = wrap(width);
              offset = Math.min(offset, Math.max(0, lines.length - 1));
              return [theme.fg("accent", title), ...lines.slice(offset, offset + 20), theme.fg("dim", "up/down scroll, Enter/Escape/Ctrl-C: Back")];
            },
            handleInput(data) {
              if (keybindings.matches(data, "tui.select.cancel") || keybindings.matches(data, "tui.select.confirm")) {
                done();
                return;
              }
              if (keybindings.matches(data, "tui.select.up")) offset = Math.max(0, offset - 1);
              else if (keybindings.matches(data, "tui.select.down")) offset += 1;
              else return;
              tui.requestRender();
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
            await showText(choice, await runScript("prices"));
          } else if (choice === menu[4]) {
            const date = await requestReportDate(ctx);
            if (!date) continue;
            const prompt = (await readFile(join(root, "prompts", "model-fit-refresh.md"), "utf8"))
              .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "")
              .replace("${1:-all}", "all")
              .trim();
            pi.sendUserMessage(`Report date: ${date}. If reports/${date}.md already exists, treat it as the baseline and record what changed since.\n\n${prompt}`);
            return;
          } else if (choice === menu[5]) {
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
