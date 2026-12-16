import { openHelp } from "../help/state";
import { TOPICS } from "../help/topics";
/**
 * Go to (Ctrl+K): type a few letters of any sheet or command and press Enter. Empty, it lists
 * the sheets you looked at last and the most used commands.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { familyTableId, useStore } from "../model/store";
import type { Project, SheetRef } from "../model/types";
import { useSheetHistory } from "../model/sheetHistory";
import { useUI } from "../model/ui";
import { rank } from "../ui/fuzzy";
import { keyCaps } from "../menu/shortcuts";
import { app, sameSheet } from "../menu/sheets";
import { PICTURE_FORMATS } from "../graph/exportGraph";
import { importWithPicker, openWithPicker, saveProject, saveProjectAs } from "../io/projectFile";
import { IconAnalyze, IconGraph, IconInfo, IconLayout, IconResults, IconTable } from "./icons";

interface Item {
  key: string;
  label: string;
  /** Second line, quieter: where a sheet lives or what a command does. */
  detail?: string;
  keywords?: string;
  shortcut?: string;
  icon: ReactNode;
  run: () => void;
  group: "Recent" | "Sheets" | "Commands";
}

export interface QuickSwitchActions {
  newTable: () => void;
  newGraph: () => void;
  examples: () => void;
  shortcuts: () => void;
  whatsNew: () => void;
}

const CMD = (
  <svg viewBox="0 0 16 16" aria-hidden>
    <path d="M4 5.5 6.5 8 4 10.5M8.5 11h3.5" />
  </svg>
);

function sheetItems(p: Project, select: (r: SheetRef) => void): Item[] {
  const tableName = (id: string) => p.tables.find((t) => t.id === id)?.name ?? "deleted table";
  const out: Item[] = [];
  for (const t of p.tables)
    out.push({ key: `table:${t.id}`, label: t.name, detail: "Data table", icon: <IconTable />, run: () => select({ kind: "table", id: t.id }), group: "Sheets" });
  for (const a of p.analyses)
    out.push({ key: `analysis:${a.id}`, label: a.name, detail: `Results of ${tableName(a.tableId)}`, keywords: "results analysis", icon: <IconResults />, run: () => select({ kind: "analysis", id: a.id }), group: "Sheets" });
  for (const g of p.graphs)
    out.push({ key: `graph:${g.id}`, label: g.name, detail: `Graph of ${tableName(g.tableId)}`, keywords: "graph chart plot", icon: <IconGraph />, run: () => select({ kind: "graph", id: g.id }), group: "Sheets" });
  for (const l of p.layouts ?? [])
    out.push({ key: `layout:${l.id}`, label: l.name, detail: "Figure layout", keywords: "layout figure", icon: <IconLayout />, run: () => select({ kind: "layout", id: l.id }), group: "Sheets" });
  out.push({ key: "info", label: "Project info", detail: "Title, experimenter and notes", icon: <IconInfo />, run: () => select({ kind: "info" }), group: "Sheets" });
  return out;
}

export function QuickSwitch({ onClose, actions }: { onClose: () => void; actions: QuickSwitchActions }) {
  const project = useStore((s) => s.project);
  const current = useStore((s) => s.current);
  const back = useSheetHistory((h) => h.back);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const items = useMemo(() => {
    const st = useStore.getState();
    const go = (r: SheetRef) => st.select(r);
    const sheets = sheetItems(project, go);
    const famId = familyTableId(project, current);
    const fam = project.tables.find((t) => t.id === famId);
    const onPicture = current.kind === "graph" || current.kind === "layout";
    const c = (key: string, label: string, run: () => void, more: Partial<Item> = {}): Item => ({ key: `cmd:${key}`, label, run, icon: CMD, group: "Commands", ...more });
    const commands: Item[] = [
      c("new-table", "New data table…", actions.newTable, { keywords: "create add sheet column xy grouped survival" }),
      fam && c("new-graph", `New graph of ${fam.name}…`, actions.newGraph, { keywords: "create chart plot", icon: <IconGraph /> }),
      fam && c("analyze", `Analyze ${fam.name}…`, () => app.analyze(fam.id), { keywords: "test statistics t anova regression fit", icon: <IconAnalyze /> }),
      c("new-layout", "New figure layout", () => st.addLayout(), { keywords: "create panel figure", icon: <IconLayout /> }),
      c("save", "Save", () => void saveProject(), { shortcut: "Mod+S" }),
      c("save-as", "Save as a new file…", () => void saveProjectAs(), { shortcut: "Mod+Shift+S", keywords: "copy download" }),
      c("open", "Open a project or data file…", () => void openWithPicker(() => document.querySelector<HTMLInputElement>(".toolbar input[type=file]")?.click()), { shortcut: "Mod+O", keywords: "csv excel xlsx file" }),
      c("import", "Import data into this project…", importWithPicker, { keywords: "csv excel xlsx add file" }),
      c("examples", "Examples…", actions.examples, { keywords: "sample demo data gallery" }),
      c("home", "Start screen", () => useUI.getState().setHome(true), { keywords: "home welcome recent projects new project" }),
      ...(onPicture
        ? [
            c("copy-picture", current.kind === "layout" ? "Copy the figure as a picture" : "Copy the graph as a picture", () => app.picture(current, "copy"), { shortcut: "Mod+Shift+C", keywords: "image clipboard" }),
            ...PICTURE_FORMATS.map((f) => c(`export-${f.v}`, `Export ${current.kind === "layout" ? "the figure" : "this graph"} as ${f.label}`, () => app.picture(current, f.v), { keywords: "picture image download save" })),
          ]
        : []),
      c("report", "Project report: print or save as PDF", () => void import("../io/projectReport").then((m) => m.printProjectReport(useStore.getState().project)), { keywords: "print pdf summary all results" }),
      c("undo", "Undo", () => useStore.getState().undo(), { shortcut: "Mod+Z" }),
      c("redo", "Redo", () => useStore.getState().redo(), { shortcut: "Mod+Shift+Z" }),
      c("shortcuts", "Keyboard shortcuts", actions.shortcuts, { shortcut: "Mod+/", keywords: "keys help" }),
      c("whats-new", "What's new in this version", actions.whatsNew, { keywords: "changelog about version release" }),
    ].filter((x): x is Item => !!x);

    const help: Item[] = [
      c("help", "Help", () => openHelp(), { shortcut: "F1", keywords: "guide manual docs how" }),
      ...TOPICS.map((t) => c(`help-${t.id}`, `Help: ${t.title}`, () => openHelp(t.id), { keywords: `${t.keywords ?? ""} help guide` })),
    ];
    if (q.trim()) return rank([...sheets, ...commands, ...help], q, (i) => `${i.label} ${i.detail ?? ""}`, (i) => i.keywords ?? "").slice(0, 40);

    // Nothing typed: the sheets looked at last (newest first), then the sheets, then commands.
    const seen: SheetRef[] = [];
    for (const r of [...back].reverse()) if (!sameSheet(r, current) && !seen.some((s) => sameSheet(s, r)) && seen.length < 5) seen.push(r);
    const keyOf = (r: SheetRef) => ("id" in r ? `${r.kind}:${r.id}` : r.kind);
    const recent = seen.map((r) => sheets.find((s) => s.key === keyOf(r))).filter((x): x is Item => !!x).map((x) => ({ ...x, group: "Recent" as const }));
    const rest = sheets.filter((s) => !recent.some((r) => r.key === s.key) && s.key !== keyOf(current));
    return [...recent, ...rest.slice(0, 12), ...commands.slice(0, 8)];
  }, [project, current, back, q, actions]);

  const idx = Math.min(active, Math.max(0, items.length - 1));
  useEffect(() => inputRef.current?.focus(), []);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-i="${idx}"]`)?.scrollIntoView({ block: "nearest" });
  }, [idx]);

  const choose = (it: Item | undefined) => {
    if (!it) return;
    onClose();
    // After the box closes, so a command that opens a dialog gets the focus.
    requestAnimationFrame(it.run);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || (e.key === "n" && e.ctrlKey)) {
      e.preventDefault();
      setActive((idx + 1) % Math.max(1, items.length));
    } else if (e.key === "ArrowUp" || (e.key === "p" && e.ctrlKey)) {
      e.preventDefault();
      setActive((idx - 1 + items.length) % Math.max(1, items.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(items[idx]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div className="scrim qs-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="qs" role="dialog" aria-modal="true" aria-label="Go to a sheet or command">
        <div className="qs-field">
          <svg viewBox="0 0 16 16" aria-hidden>
            <circle cx="7" cy="7" r="4.5" />
            <path d="m10.5 10.5 3 3" />
          </svg>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKey}
            placeholder="Go to a table, result or graph, or type a command"
            aria-label="Go to"
            role="combobox"
            aria-expanded="true"
            aria-controls="qs-list"
            aria-activedescendant={items[idx] ? `qs-${idx}` : undefined}
            spellCheck={false}
          />
          <kbd>Esc</kbd>
        </div>
        <ul className="qs-list" id="qs-list" role="listbox" ref={listRef} aria-label="Matches">
          {items.length === 0 && <li className="qs-empty">Nothing matches “{q}”. Try fewer letters, or the name of a table.</li>}
          {items.map((it, i) => {
            const head = !q.trim() && it.group !== items[i - 1]?.group ? it.group : null;
            return [
              head && (
                <li key={`h-${head}`} className="qs-head" role="presentation">
                  {head}
                </li>
              ),
              <li
                key={it.key}
                id={`qs-${i}`}
                data-i={i}
                role="option"
                aria-selected={i === idx}
                className={`qs-item${i === idx ? " on" : ""}`}
                onMouseMove={() => i !== idx && setActive(i)}
                onClick={() => choose(it)}
              >
                <span className="qs-icon">{it.icon}</span>
                <span className="qs-text">
                  <span className="qs-label">{it.label}</span>
                  {it.detail && <span className="qs-detail">{it.detail}</span>}
                </span>
                {it.shortcut && (
                  <span className="keys">
                    {keyCaps(it.shortcut).map((k, j) => (
                      <kbd key={j}>{k}</kbd>
                    ))}
                  </span>
                )}
              </li>,
            ];
          })}
        </ul>
        <footer className="qs-foot">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> to choose
          </span>
          <span>
            <kbd>Enter</kbd> to open
          </span>
          <span>Letters can be skipped: “ow an” finds One-way ANOVA.</span>
        </footer>
      </div>
    </div>
  );
}
