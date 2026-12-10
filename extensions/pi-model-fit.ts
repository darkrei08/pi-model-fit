import { execFile } from "node:child_process";
import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { readdir, readFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import type { ExtensionAPI, ExtensionCommandContext, ExtensionContext } from "@earendil-works/pi-coding-agent";

const exec = promisify(execFile);
const root = resolve(dirname(realpathSync(fileURLToPath(import.meta.url))), "..");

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

// MF-09: read-only config preview. Both scripts run with --preview only, so
// opening the preview writes nothing (no settings/models write, no backup).
// A preview exits 1 when the checked state is invalid (context-policy --check
// semantics), so stdout is captured even on a non-zero exit.
export const CONFIG_PREVIEW_SCRIPTS = [
  { script: "context-policy", args: ["--preview"] },
  { script: "agent-routing", args: ["--preview"] },
] as const;
export const CONFIG_PREVIEW_NOTE = "/model-fit-apply persists ha.json at apply time; preview it via routes plan";

async function runPreviewScript(script: string, args: string[]): Promise<string> {
  try {
    const { stdout } = await exec("node", [`scripts/${script}.mjs`, ...args], {
      cwd: root,
      encoding: "utf8",
      timeout: 30_000,
      maxBuffer: 2 * 1024 * 1024,
    });
    return stdout.trimEnd();
  } catch (error: any) {
    if (error?.stdout) return String(error.stdout).trimEnd();
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Model Fit Console dashboard (MF-08, #131)
//
// A sectioned, keyboard-first, read-only dashboard inside the existing
// ctx.ui.custom component. Opening it performs zero probes and spawns no
// script: Home is a static section list, Overview/Models/Settings/Research/
// Reports are built from local cached files, and the script-backed sections
// (Routing/Quota/Usage/Context/Health) spawn their existing read-only script
// only when the user enters the section. The only dashboard action that
// probes is the explicit Refresh inventory item (preflight --refresh).
//
// Pure navigation logic (router stack, text filter, height-derived page size,
// generation guard, freshness classification) lives here as small exported
// functions so scripts/extension.test.mjs can drive it deterministically.
// Freshness mirrors scripts/lib/cache-policy.mjs for the live-availability
// class (TTL = scripts/preflight.mjs DEFAULT_TTL_MS, 15 min), inlined because
// the extension cannot import from scripts/ (see the note above).

const PAGE = 12; // fallback page size when the terminal height is unknown or tiny

// Strip ANSI escape sequences and C0/C1 control characters (except \n and \t)
// from upstream strings before rendering, so catalog/provider text cannot
// forge menu rows or issue terminal control sequences.
export function sanitizeText(text: string): string {
  return String(text ?? "")
    .replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, "") // CSI sequences first
    .replace(/\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g, "") // OSC ... BEL/ST
    .replace(/\u001b[@-Z\\-_]/g, "") // remaining single-char escapes
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, "");
}

export function pageSizeFromHeight(height: number | undefined | null): number {
  if (!Number.isFinite(height) || (height as number) <= 0) return PAGE;
  const rows = Math.floor(height as number);
  if (rows < 10) return PAGE; // tiny viewport: keep the historical fallback
  // frame() spends 4 lines (title, separator, footer, bottom border).
  return Math.min(Math.max(rows - 4, 4), 48);
}

export function filteredIndices(items: string[], query: string): number[] {
  const needle = String(query ?? "").trim().toLowerCase();
  if (!needle) return items.map((_, index) => index);
  return items.flatMap((item, index) => (String(item).toLowerCase().includes(needle) ? [index] : []));
}

export function filterItems(items: string[], query: string): string[] {
  return filteredIndices(items, query).map((index) => items[index]);
}

export function moveCursor(cursor: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  return Math.min(Math.max(cursor + delta, 0), length - 1);
}

// Router as data: a stack of screen ids. Forward pushes (duplicates ignored),
// Back pops; popping the root returns null, which the component reads as quit.
export function routerForward(stack: string[], screen: string): string[] {
  return stack.at(-1) === screen ? [...stack] : [...stack, screen];
}

export function routerBack(stack: string[]): string[] | null {
  return stack.length <= 1 ? null : stack.slice(0, -1);
}

export function createRouter(initial = "home"): {
  stack: string[];
  current: () => string;
  forward: (screen: string) => string;
  back: () => string | null;
  replace: (stack: string[]) => void;
} {
  let stack = [initial];
  return {
    get stack() { return stack; },
    current: () => stack.at(-1) ?? initial,
    forward: (screen: string) => { stack = routerForward(stack, screen); return stack.at(-1) ?? initial; },
    back: () => { const next = routerBack(stack); if (next) stack = next; return next ? (stack.at(-1) ?? null) : null; },
    replace: (next: string[]) => { stack = next.length ? [...next] : [initial]; },
  };
}

// Generation counter for async loads: begin() stamps a load, isCurrent() lets
// only the newest stamp apply. Navigation and refresh invalidate older loads.
export function createGenerationTracker(): {
  begin: () => number;
  current: () => number;
  isCurrent: (generation: number) => boolean;
  invalidate: () => number;
} {
  let value = 0;
  return {
    begin: () => ++value,
    current: () => value,
    isCurrent: (generation: number) => generation === value,
    invalidate: () => ++value,
  };
}

// Mirrors scripts/lib/cache-policy.mjs assessFreshness for class
// live-availability only (the preflight snapshot class). TTL is the preflight
// constant DEFAULT_TTL_MS (15 min, scripts/preflight.mjs).
const LIVE_TTL_MS = 15 * 60 * 1000;

export function assessFreshnessInline({
  generatedAt = null,
  expiresAt = null,
  missing = false,
  corrupt = false,
  now = Date.now(),
}: { generatedAt?: string | null; expiresAt?: string | null; missing?: boolean; corrupt?: boolean; now?: number } = {}): {
  state: string; ageMs: number | null; expiresAt: string | null; reusableForRouting: boolean; reason: string;
} {
  const base = { ageMs: null as number | null, expiresAt: null as string | null, reusableForRouting: false };
  if (missing) return { ...base, state: "missing", reason: "missing" };
  if (corrupt) return { ...base, state: "unknown", reason: "corrupt/unreadable" };
  const generatedMs = generatedAt ? Date.parse(String(generatedAt)) : NaN;
  const expiresMs = expiresAt ? Date.parse(String(expiresAt)) : (Number.isFinite(generatedMs) ? generatedMs + LIVE_TTL_MS : NaN);
  const expiresIso = Number.isFinite(expiresMs) ? new Date(expiresMs).toISOString() : null;
  if (!Number.isFinite(generatedMs)) return { ...base, expiresAt: expiresIso, state: "unknown", reason: "unknown-age" };
  const ageMs = now - generatedMs;
  if (ageMs < 0) return { ...base, ageMs, expiresAt: expiresIso, state: "unknown", reason: "generated-in-future" };
  if (Number.isFinite(expiresMs) && now >= expiresMs) return { ...base, ageMs, expiresAt: expiresIso, state: "stale", reason: "expired" };
  return { ...base, ageMs, expiresAt: expiresIso, state: "fresh", reusableForRouting: true, reason: "within-ttl" };
}

export function formatAge(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return "unknown";
  if (ms < 1000) return `${Math.max(ms, 0)}ms`;
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h${minutes % 60}m`;
}

export const SECTIONS = [
  { id: "overview", label: "Overview", hint: "cached inventory provenance and freshness" },
  { id: "models", label: "Models", hint: "cached inventory models (searchable)" },
  { id: "routing", label: "Routing", hint: "agent routing report" },
  { id: "quota", label: "Quota", hint: "subscriptions and quotas" },
  { id: "usage", label: "Usage", hint: "observed usage vs plan windows" },
  { id: "context", label: "Context", hint: "context policy check" },
  { id: "health", label: "Health", hint: "toolchain check (no network)" },
  { id: "research", label: "Research", hint: "dated research notes" },
  { id: "reports", label: "Reports", hint: "latest generated report" },
  { id: "settings", label: "Settings", hint: "managed surfaces and cache (read-only)" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];
const TEXT_SECTIONS: Record<string, { script: string; args: string[] }> = {
  routing: { script: "agent-routing", args: ["--table"] },
  quota: { script: "quota", args: ["--table"] },
  usage: { script: "usage", args: ["--table"] },
  context: { script: "context-policy", args: ["--check"] },
  health: { script: "doctor", args: ["--no-network"] },
};

function preflightCachePath(): string {
  return process.env.PI_MODEL_PREFLIGHT_CACHE
    ?? join(process.env.XDG_CACHE_HOME ?? join(homedir(), ".cache"), "pi-model-fit", "preflight.json");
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

type CacheRead = { path: string; snapshot: Record<string, any> | null; missing: boolean; corrupt: boolean };

async function readCacheSnapshot(): Promise<CacheRead> {
  const path = preflightCachePath();
  let raw: string;
  try {
    raw = await readFile(path, "utf8");
  } catch {
    return { path, snapshot: null, missing: true, corrupt: false };
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return { path, snapshot: null, missing: false, corrupt: true };
    return { path, snapshot: parsed as Record<string, any>, missing: false, corrupt: false };
  } catch {
    return { path, snapshot: null, missing: false, corrupt: true };
  }
}

const yesNo = (value: unknown): string => (value ? "yes" : "no");

export function buildOverviewLines(cache: CacheRead, now: number): string[] {
  const source = cache.snapshot?.source;
  const sourceLine = source?.command
    ? `source: ${source.command}${source.timeoutMs ? ` (timeout ${source.timeoutMs}ms)` : ""}`
    : "source: pi --list-models";
  if (cache.corrupt) {
    return [`cache: ${cache.path} (corrupt/unreadable)`, "freshness: unknown (corrupt/unreadable)"];
  }
  if (cache.missing || !cache.snapshot) {
    return [
      "no cached inventory — run Refresh",
      `cache: ${cache.path} (missing)`,
      "freshness: missing",
    ];
  }
  const freshness = assessFreshnessInline({
    generatedAt: cache.snapshot.generatedAt ?? null,
    expiresAt: cache.snapshot.expiresAt ?? null,
    now,
  });
  const probe = cache.snapshot.probe ?? {};
  return [
    `cache: ${cache.path}`,
    sourceLine,
    `acquiredAt: ${cache.snapshot.generatedAt ?? "unknown"}`,
    `age: ${formatAge(freshness.ageMs)}`,
    `freshness: ${freshness.state}${freshness.reusableForRouting ? " (reusable for routing)" : ""}`,
    expiresLine(freshness),
    `probe: ${probe.status ?? "unknown"} models=${probe.modelCount ?? "unknown"}`,
  ].filter(Boolean) as string[];
}

function expiresLine(freshness: { expiresAt: string | null }): string | null {
  return freshness.expiresAt ? `expiresAt: ${freshness.expiresAt}` : null;
}

export function buildModelsItems(cache: CacheRead): string[] {
  if (cache.corrupt) return ["cached inventory is corrupt/unreadable — run Refresh"];
  if (cache.missing || !cache.snapshot) return ["no cached inventory — run Refresh"];
  const rows = Array.isArray(cache.snapshot.models) ? cache.snapshot.models : [];
  if (!rows.length) return ["no models in cached inventory — run Refresh"];
  return rows.map((row: any) =>
    `${row.id ?? `${row.provider ?? "?"}/${row.model ?? "?"}`} provider=${row.provider ?? "?"} context=${row.context ?? "?"} maxOut=${row.maxOut ?? "?"} thinking=${yesNo(row.thinking)} images=${yesNo(row.images)}`);
}

export function buildSettingsLines(cachePath: string): string[] {
  return [
    `cache file: ${cachePath}`,
    `reports dir (user): ${userReportsDir()}`,
    `reports dir (legacy, read-only): ${join(root, "reports")}`,
    `package root: ${root}`,
    `research dir: ${join(root, "references", "research")}`,
    "mode: read-only in this dashboard; writes only via /model-fit-apply",
  ];
}

interface DashboardDeps {
  loadScriptText: (sectionId: string, width: number) => Promise<string>;
  loadConfigPreview: (width: number) => Promise<string>;
  readCache: () => Promise<CacheRead>;
  refreshInventory: () => Promise<void>;
  readResearchIndex: () => Promise<string[]>;
  readResearchDetail: (name: string) => Promise<string>;
  readLatestReport: () => Promise<{ path: string; excerpt: string } | undefined>;
  now: () => number;
}

// Default deps wire the dashboard to the real local files and scripts. Tests
// replace entries on this object (via __dashboardInternals) to count spawns.
const dashboardDeps: DashboardDeps = {
  loadScriptText: async (sectionId, width) => {
    const target = TEXT_SECTIONS[sectionId];
    if (!target) throw new Error(`no script mapped for section ${sectionId}`);
    return runScript(target.script, target.args, width);
  },
  loadConfigPreview: async () => {
    const parts: string[] = [];
    for (const item of CONFIG_PREVIEW_SCRIPTS) parts.push(await runPreviewScript(item.script, [...item.args]));
    return parts.join("\n\n");
  },
  readCache: () => readCacheSnapshot(),
  refreshInventory: async () => {
    // preflight.mjs rejects unknown arguments, so no --width is appended here.
    await exec("node", ["scripts/preflight.mjs", "--refresh"], {
      cwd: root,
      encoding: "utf8",
      timeout: 30_000,
      maxBuffer: 2 * 1024 * 1024,
    });
  },
  readResearchIndex: async () => {
    try {
      const names = await readdir(join(root, "references", "research"));
      return names.filter((name) => name.endsWith(".md")).sort().reverse();
    } catch {
      return [];
    }
  },
  readResearchDetail: async (name) => {
    const safe = basename(name);
    const content = await readFile(join(root, "references", "research", safe), "utf8");
    return content.slice(0, 12_000);
  },
  readLatestReport: () => latestReport(),
  now: () => Date.now(),
};

type Screen = {
  id: SectionId | "home" | "detail";
  title: string;
  kind: "list" | "text";
  items: string[];
  actions: (string | null)[];
  detailTexts: Record<string, string>;
  text: string;
  loadDetail?: () => Promise<string>;
  cursor: number;
  offset: number;
  query: string;
  searchMode: boolean;
  status: "idle" | "loading" | "ready" | "error";
  error: string;
};

const firstLine = (error: unknown): string => sanitizeText(error instanceof Error ? error.message.split("\n", 1)[0] : String(error)).trim();

export function createDashboardComponent(
  deps: DashboardDeps,
  tui: any,
  theme: any,
  keybindings: any,
  done: () => void,
): { render: (width: number) => string[]; handleInput: (data: string) => void; invalidate: () => void } {
  const tracker = createGenerationTracker();
  const home: Screen = {
    id: "home",
    title: "Model Fit Console",
    kind: "list",
    items: SECTIONS.map((section) => section.label),
    actions: SECTIONS.map((section) => `section:${section.id}`),
    detailTexts: {},
    text: "",
    cursor: 0,
    offset: 0,
    query: "",
    searchMode: false,
    status: "ready",
    error: "",
  };
  const stack: Screen[] = [home];
  const top = (): Screen => stack.at(-1) ?? home;
  let lastWidth = 80;

  const matches = (data: string, action: string): boolean => {
    try {
      return typeof keybindings?.matches === "function" ? keybindings.matches(data, action) : false;
    } catch {
      return false;
    }
  };

  async function loadScreen(screen: Screen, width: number): Promise<void> {
    const sectionId = screen.id as SectionId;
    if (screen.id === "detail") {
      screen.kind = "text";
      screen.text = sanitizeText(await screen.loadDetail?.());
      return;
    }
    if (TEXT_SECTIONS[sectionId]) {
      screen.kind = "text";
      screen.text = sanitizeText(await deps.loadScriptText(sectionId, width));
      return;
    }
    screen.kind = "list";
    if (sectionId === "overview") {
      const cache = await deps.readCache();
      const lines = buildOverviewLines(cache, deps.now()).map(sanitizeText);
      screen.items = ["Refresh inventory", ...lines];
      screen.actions = ["refresh", ...lines.map(() => null)];
    } else if (sectionId === "models") {
      const cache = await deps.readCache();
      screen.items = buildModelsItems(cache).map(sanitizeText);
      screen.actions = screen.items.map(() => null);
    } else if (sectionId === "settings") {
      const cache = await deps.readCache();
      const lines = buildSettingsLines(cache.path).map(sanitizeText);
      screen.items = ["Preview pending changes", "Refresh inventory", ...lines];
      screen.actions = ["preview", "refresh", ...lines.map(() => null)];
    } else if (sectionId === "research") {
      const names = (await deps.readResearchIndex()).map((name) => sanitizeText(name));
      screen.items = names.length ? names : ["no research notes found"];
      screen.actions = names.length ? names.map((name) => `detail:${name}`) : [null];
      for (const name of names) {
        screen.detailTexts[`detail:${name}`] = "";
      }
    } else if (sectionId === "reports") {
      const report = await deps.readLatestReport();
      if (!report) {
        screen.items = ["no dated report found"];
        screen.actions = [null];
      } else {
        screen.items = [sanitizeText(basename(report.path))];
        screen.actions = ["detail:report"];
        screen.detailTexts["detail:report"] = sanitizeText(report.excerpt);
        screen.detailTexts["detail:report:path"] = sanitizeText(report.path);
      }
    }
  }

  function ensureLoaded(screen: Screen, width: number): void {
    if (screen.status !== "idle") return;
    screen.status = "loading";
    const generation = tracker.begin();
    loadScreen(screen, width)
      .then(() => {
        if (!tracker.isCurrent(generation) || top() !== screen) return; // stale result: discard
        screen.status = "ready";
      })
      .catch((error: unknown) => {
        if (!tracker.isCurrent(generation) || top() !== screen) return;
        screen.status = "error";
        screen.error = firstLine(error);
      })
      .finally(() => { try { tui?.requestRender?.(); } catch { /* fake tui in tests */ } });
  }

  function refresh(screen: Screen): void {
    const generation = tracker.begin();
    screen.status = "loading";
    screen.error = "";
    deps.refreshInventory()
      .then(() => loadScreen(screen, 80))
      .then(() => {
        if (!tracker.isCurrent(generation) || top() !== screen) return;
        screen.status = "ready";
        screen.cursor = 0;
        screen.offset = 0;
      })
      .catch((error: unknown) => {
        if (!tracker.isCurrent(generation) || top() !== screen) return;
        screen.status = "error";
        screen.error = firstLine(error);
      })
      .finally(() => { try { tui?.requestRender?.(); } catch { /* fake tui in tests */ } });
  }

  function forward(screen: Screen): void {
    tracker.invalidate();
    stack.push(screen);
    // Start loading on navigation (at the last rendered width) so the spinner
    // shows immediately; render() also ensures the load for the first frame.
    ensureLoaded(screen, Math.max(lastWidth - 4, 20));
  }

  function backOrQuit(): void {
    tracker.invalidate();
    if (stack.length <= 1) {
      done();
      return;
    }
    stack.pop();
  }

  function openSection(sectionId: SectionId): void {
    const section = SECTIONS.find((candidate) => candidate.id === sectionId);
    if (!section) return;
    forward({
      id: sectionId,
      title: `Model Fit Console — ${section.label}`,
      kind: TEXT_SECTIONS[sectionId] ? "text" : "list",
      items: [],
      actions: [],
      detailTexts: {},
      text: "",
      cursor: 0,
      offset: 0,
      query: "",
      searchMode: false,
      status: "idle",
      error: "",
    });
  }

  function activate(screen: Screen): void {
    const visible = filteredIndices(screen.items, screen.query);
    const itemIndex = visible[screen.cursor];
    const action = itemIndex === undefined ? null : screen.actions[itemIndex];
    if (!action) return;
    if (action === "refresh") {
      refresh(screen);
      return;
    }
    if (action.startsWith("section:")) {
      openSection(action.slice("section:".length) as SectionId);
      return;
    }
    if (action === "preview") {
      const detail: Screen = {
        id: "detail",
        title: `Model Fit Console — ${screen.items[itemIndex] ?? "Preview pending changes"}`,
        kind: "text",
        items: [],
        actions: [],
        detailTexts: {},
        text: "",
        loadDetail: async () => `${CONFIG_PREVIEW_NOTE}\n\n${await deps.loadConfigPreview(lastWidth)}`,
        cursor: 0,
        offset: 0,
        query: "",
        searchMode: false,
        status: "idle",
        error: "",
      };
      forward(detail);
      return;
    }
    if (action.startsWith("detail:")) {
      const label = screen.items[itemIndex] ?? action.slice("detail:".length);
      const detail: Screen = {
        id: "detail",
        title: `Model Fit Console — ${label}`,
        kind: "text",
        items: [],
        actions: [],
        detailTexts: {},
        text: "",
        loadDetail: screen.detailTexts[action] !== undefined && screen.detailTexts[action] !== ""
          ? async () => screen.detailTexts[action]
          : screen.id === "research"
            ? () => deps.readResearchDetail(action.slice("detail:".length))
            : async () => screen.detailTexts[action] ?? "",
        cursor: 0,
        offset: 0,
        query: "",
        searchMode: false,
        status: "idle",
        error: "",
      };
      forward(detail);
    }
  }

  function move(screen: Screen, delta: number, page: number): void {
    if (screen.kind === "list") {
      const length = filteredIndices(screen.items, screen.query).length;
      screen.cursor = moveCursor(screen.cursor, delta, length);
    } else {
      screen.offset = Math.max(0, screen.offset + delta);
    }
    void page;
  }

  function pageMove(screen: Screen, deltaPages: number, page: number): void {
    if (screen.kind === "list") {
      const length = filteredIndices(screen.items, screen.query).length;
      screen.cursor = moveCursor(screen.cursor, deltaPages * page, length);
    } else {
      screen.offset = Math.max(0, screen.offset + deltaPages * page);
    }
  }

  function terminalHeight(): number | undefined {
    try {
      const rows = tui?.terminal?.rows ?? tui?.rows;
      return Number.isFinite(rows) ? rows : undefined;
    } catch {
      return undefined;
    }
  }

  function render(width: number): string[] {
    lastWidth = width;
    const screen = top();
    const page = pageSizeFromHeight(terminalHeight());
    if (screen.status === "idle") ensureLoaded(screen, Math.max(width - 4, 20));
    const inner = Math.max(width - 4, 1);
    let body: string[];
    let footer: string;
    let selectedBodyIndex = -1;

    if (screen.status === "loading") {
      body = ["loading…"];
      footer = "loading · esc back · q quit";
    } else if (screen.status === "error") {
      body = [`Failed to load: ${screen.error}`];
      footer = "esc back · q quit";
    } else if (screen.kind === "list") {
      const visible = filteredIndices(screen.items, screen.query);
      screen.cursor = moveCursor(screen.cursor, 0, visible.length);
      if (screen.cursor < screen.offset) screen.offset = screen.cursor;
      if (screen.cursor >= screen.offset + page) screen.offset = screen.cursor - page + 1;
      screen.offset = Math.max(0, Math.min(screen.offset, Math.max(visible.length - page, 0)));
      const windowItems = visible.slice(screen.offset, screen.offset + page);
      body = windowItems.map((itemIndex, position) => {
        const marker = position + screen.offset === screen.cursor ? "> " : "  ";
        return clip(`${marker}${screen.items[itemIndex]}`, inner);
      });
      if (!body.length) body = [`no matches for "${screen.query}"`];
      selectedBodyIndex = screen.cursor - screen.offset;
      footer = screen.searchMode
        ? `search: ${screen.query} · enter done · q quit`
        : "enter select · / search · q quit";
      if (visible.length > page) footer = `rows ${screen.offset + 1}-${Math.min(screen.offset + page, visible.length)} of ${visible.length} · ${footer}`;
    } else {
      let lines = layoutText(screen.text, inner);
      if (screen.query.trim()) {
        const needle = screen.query.trim().toLowerCase();
        lines = lines.filter((line) => line.toLowerCase().includes(needle));
      }
      const pages = Math.max(1, Math.ceil(lines.length / page));
      const maxOffset = Math.max(0, (pages - 1) * page);
      screen.offset = Math.min(screen.offset, maxOffset);
      body = lines.slice(screen.offset, screen.offset + page);
      if (!body.length) body = [screen.query.trim() ? `no matches for "${screen.query}"` : "(empty)"];
      footer = screen.searchMode
        ? `search: ${screen.query} · enter done · q quit`
        : `page ${Math.floor(screen.offset / page) + 1}/${pages} · esc back · q quit`;
    }

    const framed = width >= 16;
    const lines = frame(screen.title, body, footer, width);
    if (typeof theme?.fg !== "function") return lines;
    const footerIndex = framed ? lines.length - 2 : lines.length - 1;
    const selectedIndex = framed && selectedBodyIndex >= 0 ? selectedBodyIndex + 1 : -1;
    return lines.map((line, index) => {
      if (index === 0) return theme.fg("accent", line);
      if (index === footerIndex) return theme.fg("dim", line);
      if (index === selectedIndex) return theme.fg("accent", line);
      return line;
    });
  }

  function handleInput(data: string): void {
    const screen = top();
    const page = pageSizeFromHeight(terminalHeight());
    const isUp = matches(data, "tui.select.up") || data === "\u001b[A" || (!screen.searchMode && data === "k");
    const isDown = matches(data, "tui.select.down") || data === "\u001b[B" || (!screen.searchMode && data === "j");
    const isConfirm = matches(data, "tui.select.confirm") || data === "\r" || data === "\n";
    const isCancel = matches(data, "tui.select.cancel") || data === "\u001b";
    const isPageUp = matches(data, "tui.select.pageUp") || data === "\u001b[5~";
    const isPageDown = matches(data, "tui.select.pageDown") || data === "\u001b[6~";
    const isBackspace = data === "\u007f" || data === "\b";

    if (screen.searchMode) {
      if (isCancel) {
        screen.searchMode = false;
        screen.query = "";
        screen.cursor = 0;
        screen.offset = 0;
      } else if (isConfirm) {
        screen.searchMode = false;
      } else if (isBackspace) {
        screen.query = Array.from(screen.query).slice(0, -1).join("");
        screen.cursor = 0;
        screen.offset = 0;
      } else if (isUp) {
        move(screen, -1, page);
      } else if (isDown) {
        move(screen, 1, page);
      } else if (isPageUp) {
        pageMove(screen, -1, page);
      } else if (isPageDown) {
        pageMove(screen, 1, page);
      } else if (data.length === 1 && data >= " ") {
        screen.query += data;
        screen.cursor = 0;
        screen.offset = 0;
      } else {
        return;
      }
      try { tui?.requestRender?.(); } catch { /* fake tui in tests */ }
      return;
    }

    if (data === "q") {
      done();
      return;
    }
    if (isCancel || isBackspace) {
      backOrQuit();
      return;
    }
    if (data === "/") {
      screen.searchMode = true;
      try { tui?.requestRender?.(); } catch { /* fake tui in tests */ }
      return;
    }
    if (isUp) move(screen, -1, page);
    else if (isDown) move(screen, 1, page);
    else if (isPageUp) pageMove(screen, -1, page);
    else if (isPageDown) pageMove(screen, 1, page);
    else if (screen.kind === "text" && (data === " " || data === "n")) pageMove(screen, 1, page);
    else if (screen.kind === "text" && (data === "b" || data === "p")) pageMove(screen, -1, page);
    else if (screen.kind === "list" && (isConfirm || data === " ")) activate(screen);
    else return;
    try { tui?.requestRender?.(); } catch { /* fake tui in tests */ }
  }

  return {
    render,
    handleInput,
    invalidate: () => {},
  };
}

export const __dashboardInternals = {
  PAGE,
  SECTIONS,
  TEXT_SECTIONS,
  sanitizeText,
  pageSizeFromHeight,
  filteredIndices,
  filterItems,
  moveCursor,
  routerForward,
  routerBack,
  createRouter,
  createGenerationTracker,
  assessFreshnessInline,
  assessCacheFreshness: assessFreshnessInline,
  formatAge,
  buildOverviewLines,
  buildModelsItems,
  buildSettingsLines,
  preflightCachePath,
  createDashboardComponent,
  dashboardDeps,
  CONFIG_PREVIEW_SCRIPTS,
  CONFIG_PREVIEW_NOTE,
};

export default function (pi: ExtensionAPI): void {
  // MF-11 compat: custom() needs a TUI, and hasUI may be absent on legacy
  // fakes/contexts. Interactive means exactly mode "tui" without an explicit
  // hasUI=false; every other context (rpc/print/json/undefined) degrades.
  const isInteractive = (ctx: ExtensionCommandContext): boolean =>
    ctx?.mode === "tui" && ctx?.hasUI !== false;

  const openDashboard = async (_args: string, ctx: ExtensionCommandContext) => {
    if (!isInteractive(ctx)) {
      try {
        const cache = await dashboardDeps.readCache();
        const lines = buildOverviewLines(cache, dashboardDeps.now());
        ctx.ui.notify(["Model Fit Console (non-interactive summary)", ...lines].join("\n"), "info");
      } catch {
        try {
          ctx.ui.notify("/pi-model-fit failed: non-interactive summary unavailable", "error");
        } catch {
          return;
        }
      }
      return;
    }
    try {
      await ctx.ui.custom<void>((tui, theme, keybindings, done) =>
        createDashboardComponent(dashboardDeps, tui, theme, keybindings, () => done(undefined)));
    } catch (error) {
      const message = error instanceof Error ? error.message.split("\n", 1)[0] : String(error);
      // A reload replaces the command ctx: the dashboard must end instead of touching it.
      if (/stale after session replacement or reload/i.test(message)) return;
      try {
        ctx.ui.notify(`/pi-model-fit failed: ${message}`, "error");
      } catch {
        return;
      }
    }
  };

  pi.registerCommand("pi-model-fit", {
    description: "Open pi-model-fit tools",
    handler: openDashboard,
  });

  // MF-11: no prompt template or other registration is named "model-fit"
  // (prompts are model-fit-plan/-refresh/-roles), so the alias cannot shadow
  // or be shadowed. It dispatches to the same dashboard handler.
  pi.registerCommand("model-fit", {
    description: "Open pi-model-fit tools (alias of /pi-model-fit)",
    handler: openDashboard,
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
      // MF-11 compat guard: outside interactive TUI this command would probe,
      // mutate the session selection and ha.json with no user present to see
      // or confirm it. Refuse and point at the explicit CLI path instead.
      if (!isInteractive(ctx)) {
        ctx.ui.notify(
          "model-fit-apply: refused in non-interactive mode; no model selection or ha.json change was made. Run `model-fit routes apply --apply` from the CLI for an explicit apply.",
          "warning",
        );
        return;
      }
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
