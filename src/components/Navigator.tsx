import { openHelp } from "../help/state";
import { uiScale } from "../ui/zoom";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import type React from "react";
import { familyTableId, useStore } from "../model/store";
import type { DataTable, Folder, SheetRef } from "../model/types";
import { formatShortcut, tidy, type MenuEntry } from "../menu/model";
import { VERSION } from "../pwa";
import { SOURCE_URL } from "../brand";
import { THEMES, applyTheme, initialTheme, type ThemeKey } from "../theme";
import { menuHandler, useMenu } from "../menu/menu";
import { msg, t as tr, useT } from "../i18n";
import { LanguagePicker } from "./LanguagePicker";
import { ProjectTiles } from "./ProjectTiles";
import { app, deleteSheet, sectionMenu, sheetMenu } from "../menu/sheets";
import { bulkMenu, deleteAll } from "../menu/bulk";
import { keyRef, nextPick, pickable, screenOrder, sheetKey, useMultiSel } from "../model/multiSel";
import {
  IconChevron,
  IconFolder,
  IconFolderPlus,
  IconGraph,
  IconInfo,
  IconLayout,
  IconList,
  IconPlus,
  IconResults,
  IconTable,
  IconTree,
} from "./icons";

interface Props {
  onNewTable: () => void;
  onAnalyze: () => void;
  onNewGraph: () => void;
  onWhatsNew: () => void;
}

function same(a: SheetRef, b: SheetRef) {
  return (
    a.kind === b.kind && ("id" in a ? a.id : "") === ("id" in b ? b.id : "")
  );
}

interface ItemProps {
  sheet: SheetRef;
  name: string;
  tableId: string | null;
  icon: ReactNode;
  current: SheetRef;
  family: string | null;
  editing: string | null;
  setEditing: (k: string | null) => void;
  select: (r: SheetRef) => void;
  renameSheet: (r: SheetRef, name: string) => void;
  /** Entries added after the sheet's own menu. */
  extraMenu?: MenuEntry[];
  /** A count shown at the right, e.g. the children of a collapsed table. */
  badge?: string;
  /** Render without its own list item (when a row wraps it). */
  bare?: boolean;
  /** Sheets picked with Ctrl or Shift+click (two or more), by sheetKey. */
  picked: Set<string>;
  /** Handles Ctrl and Shift+click; returns false for a plain click. */
  pick: (e: React.MouseEvent, sheet: SheetRef) => boolean;
  /** The menu for the picked sheets, when this one is among them. */
  bulk: (sheet: SheetRef) => MenuEntry[] | null;
}

function Item({
  sheet,
  name,
  tableId,
  icon,
  current,
  family,
  editing,
  setEditing,
  select,
  renameSheet,
  extraMenu,
  badge,
  bare,
  picked,
  pick,
  bulk,
}: ItemProps) {
  const key = `${sheet.kind}:${"id" in sheet ? sheet.id : ""}`;
  const isPicked = picked.has(key);
  const active = same(sheet, current);
  const kin = !active && tableId !== null && tableId === family;
  const renamable = sheet.kind !== "info" && sheet.kind !== "layouts";
  const Wrap = bare ? Fragment : "li";
  return (
    <Wrap>
      {editing === key ? (
        <input
          className="nav-rename"
          autoFocus
          defaultValue={name}
          onBlur={(e) => {
            if (e.target.value.trim())
              renameSheet(sheet, e.target.value.trim());
            setEditing(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") setEditing(null);
          }}
        />
      ) : (
        <button
          className={`nav-item${active ? " active" : ""}${kin ? " kin" : ""}${isPicked ? " picked" : ""}`}
          data-kind={sheet.kind}
          data-sheet={pickable(sheet) ? key : undefined}
          aria-selected={pickable(sheet) && picked.size ? isPicked : undefined}
          onMouseDown={(e) => {
            // Shift+click would otherwise select the text between the two rows.
            if (e.shiftKey) e.preventDefault();
          }}
          onClick={(e) => {
            if (!pick(e, sheet)) select(sheet);
          }}
          onDoubleClick={() => renamable && setEditing(key)}
          onKeyDown={(e) => {
            if (e.key === "F2" && renamable) {
              e.preventDefault();
              setEditing(key);
            } else if (
              (e.key === "Delete" || e.key === "Backspace") &&
              !e.ctrlKey &&
              !e.metaKey
            ) {
              e.preventDefault();
              if (isPicked) deleteAll([...picked].map(keyRef));
              else deleteSheet(sheet);
            }
          }}
          onContextMenu={menuHandler(name, () =>
            bulk(sheet) ??
            sheetMenu(sheet, {
              rename: renamable ? () => setEditing(key) : undefined,
              extra: extraMenu,
            }),
          )}
          aria-current={active ? "page" : undefined}
          title={kin ? `${name} (linked to the selected table)` : name}
        >
          {icon}
          <span>{name}</span>
          {badge && <span className="nav-count">{badge}</span>}
        </button>
      )}
    </Wrap>
  );
}

const NAV_KEY = "ldgraph.nav";
interface NavPrefs {
  view: "tree" | "flat";
  /** Tables and folders the person collapsed. */
  collapsed: string[];
  width: number;
}
function loadPrefs(): NavPrefs {
  try {
    const p = JSON.parse(localStorage.getItem(NAV_KEY) || "{}");
    return {
      view: p.view === "flat" ? "flat" : "tree",
      collapsed: Array.isArray(p.collapsed) ? p.collapsed : [],
      width: Number(p.width) || 232,
    };
  } catch {
    return { view: "tree", collapsed: [], width: 232 };
  }
}
const MIN_W = 200;
const MAX_W = 480;
const clampW = (w: number) => Math.round(Math.max(MIN_W, Math.min(MAX_W, w)));

export function Navigator({
  onNewTable,
  onAnalyze,
  onWhatsNew,
  onNewGraph,
}: Props) {
  useT();
  const {
    project,
    current,
    select,
    renameSheet,
    addLayout,
    addFolder,
    renameFolder,
    removeFolder,
    moveTable,
  } = useStore();
  const family = familyTableId(project, current);
  const [editing, setEditing] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<NavPrefs>(loadPrefs);
  const [dropOn, setDropOn] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const ms = useMultiSel();
  const picked = new Set(ms.scope === "nav" && ms.keys.length > 1 ? ms.keys : []);
  const currentKey = sheetKey(current);
  // Opening a sheet some other way (Go to, a tab, a link) ends the pick unless it is part of it.
  useEffect(() => {
    const st = useMultiSel.getState();
    if (st.scope === "nav" && st.keys.length && !st.keys.includes(currentKey)) st.clear();
  }, [currentKey]);
  const pick = (e: React.MouseEvent, sheet: SheetRef) => {
    if (!pickable(sheet)) return false;
    const ctrl = e.ctrlKey || e.metaKey;
    const key = sheetKey(sheet);
    const st = useMultiSel.getState();
    const prev = st.scope === "nav" ? st : { keys: [], anchor: null };
    const next = nextPick(prev, screenOrder(navRef.current), key, currentKey, { ctrl, shift: e.shiftKey });
    if (!next) {
      st.set("nav", [], key);
      return false;
    }
    e.preventDefault();
    st.set("nav", next.keys, next.anchor);
    return true;
  };
  const bulk = (sheet: SheetRef): MenuEntry[] | null => {
    if (!picked.has(sheetKey(sheet))) return null;
    return bulkMenu([...picked].map(keyRef), {
      clicked: sheet,
      newFolder: (ids) => setEditing(`folder:${addFolder(undefined, ids)}`),
      done: () => useMultiSel.getState().clear(),
    }) as MenuEntry[];
  };
  const common = { current, family, editing, setEditing, select, renameSheet, picked, pick, bulk };
  const tree = prefs.view === "tree";

  const savePrefs = (patch: Partial<NavPrefs>) =>
    setPrefs((p) => {
      const n = { ...p, ...patch };
      try {
        localStorage.setItem(NAV_KEY, JSON.stringify(n));
      } catch {
        /* private mode: the choice lasts for this visit */
      }
      return n;
    });
  useEffect(() => {
    document.documentElement.style.setProperty("--nav-w", `${prefs.width}px`);
  }, [prefs.width]);

  const isOpen = (key: string) => !prefs.collapsed.includes(key);
  /** A section heading that folds its list away; the choice is remembered. */
  const secHead = (name: string, count: number) => {
    const open = isOpen(`sec:${name}`);
    return (
      <button
        className="nav-sec"
        aria-expanded={open}
        onClick={() => toggle(`sec:${name}`)}
        title={open ? tr("Collapse {name}", { name: tr(name) }) : tr("Expand {name}", { name: tr(name) })}
      >
        <span className={`nav-twist${open ? " open" : ""}`} aria-hidden>
          <IconChevron />
        </span>
        {tr(name)}
        {!open && count > 0 && <span className="nav-count">{count}</span>}
      </button>
    );
  };
  const toggle = (key: string) =>
    savePrefs({
      collapsed: isOpen(key)
        ? [...prefs.collapsed, key]
        : prefs.collapsed.filter((k) => k !== key),
    });

  const tableOf = (id: string) => project.tables.find((t) => t.id === id);
  const folders = project.folders ?? [];
  const inFolder = new Set(folders.flatMap((f) => f.tableIds));
  const loose = project.tables.filter((t) => !inFolder.has(t.id));

  // ----- Drag a table onto a folder, onto another table (to sit before it), or onto the heading (no folder).
  const DRAG = "application/x-ldgraph-table";
  const dropProps = (key: string, onDrop: (tableId: string) => void) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (dropOn !== key) setDropOn(key);
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node))
        setDropOn((k) => (k === key ? null : k));
    },
    onDrop: (e: React.DragEvent) => {
      const id = e.dataTransfer.getData(DRAG);
      setDropOn(null);
      if (!id) return;
      e.preventDefault();
      e.stopPropagation();
      onDrop(id);
    },
  });

  const moveMenu = (tableId: string): MenuEntry => ({
    kind: "sub",
    label: tr("Move to folder"),
    items: [
      ...folders.map((f) => ({
        label: f.name,
        role: "radio" as const,
        checked: f.tableIds.includes(tableId),
        run: () => moveTable(tableId, f.id),
      })),
      ...(folders.length
        ? [
            {
              label: tr("No folder"),
              role: "radio" as const,
              checked: !inFolder.has(tableId),
              run: () => moveTable(tableId, null),
            },
            { kind: "sep" as const },
          ]
        : []),
      {
        label: tr("New folder"),
        run: () => setEditing(`folder:${addFolder(undefined, [tableId])}`),
      },
    ],
  });

  const tableNode = (t: DataTable, folderId: string | null) => {
    const analyses = project.analyses.filter((a) => a.tableId === t.id);
    const graphs = project.graphs.filter((g) => g.tableId === t.id);
    const kids = tree ? analyses.length + graphs.length : 0;
    const open = isOpen(t.id);
    const key = `t:${t.id}`;
    return (
      <li
        key={t.id}
        className={`nav-node${dropOn === key ? " drop-before" : ""}`}
        {...dropProps(key, (id) => moveTable(id, folderId, t.id))}
      >
        <div
          className="nav-row"
          draggable={editing !== `table:${t.id}`}
          onDragStart={(e) => {
            e.dataTransfer.setData(DRAG, t.id);
            e.dataTransfer.effectAllowed = "move";
          }}
        >
          {tree && (
            <button
              className={`nav-twist${open ? " open" : ""}`}
              onClick={() => toggle(t.id)}
              aria-label={
                open
                  ? tr("Hide results and graphs of {name}", { name: t.name })
                  : tr("Show results and graphs of {name}", { name: t.name })
              }
              aria-expanded={open}
              disabled={!kids}
              tabIndex={kids ? 0 : -1}
            >
              {kids ? <IconChevron /> : null}
            </button>
          )}
          <Item
            {...common}
            sheet={{ kind: "table", id: t.id }}
            name={t.name}
            tableId={t.id}
            icon={<IconTable />}
            extraMenu={[{ kind: "sep" }, moveMenu(t.id)]}
            badge={tree && kids && !open ? String(kids) : undefined}
            bare
          />
        </div>
        {tree && kids > 0 && open && (
          <ul className="nav-kids">
            {analyses.map((a) => (
              <Item
                {...common}
                key={a.id}
                sheet={{ kind: "analysis", id: a.id }}
                name={a.name}
                tableId={a.tableId}
                icon={<IconResults />}
              />
            ))}
            {graphs.map((g) => (
              <Item
                {...common}
                key={g.id}
                sheet={{ kind: "graph", id: g.id }}
                name={g.name || t.name || "Graph"}
                tableId={g.tableId}
                icon={<IconGraph />}
              />
            ))}
          </ul>
        )}
      </li>
    );
  };

  const folderNode = (f: Folder) => {
    const open = isOpen(f.id);
    const key = `f:${f.id}`;
    const tables = f.tableIds.map(tableOf).filter((t): t is DataTable => !!t);
    const editKey = `folder:${f.id}`;
    return (
      <li key={f.id} className="nav-node">
        <div
          className={`nav-row nav-folder${dropOn === key ? " drop-in" : ""}`}
          {...dropProps(key, (id) => moveTable(id, f.id))}
        >
          <button
            className={`nav-twist${open ? " open" : ""}`}
            onClick={() => toggle(f.id)}
            aria-expanded={open}
            aria-label={
              open ? `Close folder ${f.name}` : `Open folder ${f.name}`
            }
          >
            <IconChevron />
          </button>
          {editing === editKey ? (
            <input
              className="nav-rename"
              autoFocus
              defaultValue={f.name}
              onFocus={(e) => e.target.select()}
              onBlur={(e) => {
                if (e.target.value.trim())
                  renameFolder(f.id, e.target.value.trim());
                setEditing(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                if (e.key === "Escape") setEditing(null);
              }}
            />
          ) : (
            <button
              className="nav-item"
              onClick={() => toggle(f.id)}
              onDoubleClick={() => setEditing(editKey)}
              onKeyDown={(e) => {
                if (e.key === "F2") {
                  e.preventDefault();
                  setEditing(editKey);
                } else if (
                  (e.key === "Delete" || e.key === "Backspace") &&
                  !e.ctrlKey &&
                  !e.metaKey
                ) {
                  e.preventDefault();
                  removeFolder(f.id);
                }
              }}
              onContextMenu={menuHandler(f.name, () => [
                {
                  label: open ? tr("Close folder") : tr("Open folder"),
                  primary: true,
                  run: () => toggle(f.id),
                },
                {
                  label: tr("Rename"),
                  shortcut: "F2",
                  run: () => setEditing(editKey),
                },
                { kind: "sep" },
                {
                  label: tr("Remove folder (keeps its tables)"),
                  shortcut: "Del",
                  run: () => removeFolder(f.id),
                },
              ])}
              title={`${f.name}: ${tables.length} ${tables.length === 1 ? "table" : "tables"}`}
            >
              <IconFolder />
              <span>{f.name}</span>
              {!open && <span className="nav-count">{tables.length}</span>}
            </button>
          )}
        </div>
        {open && (
          <ul className="nav-kids nav-folder-kids">
            {tables.map((t) => tableNode(t, f.id))}
            {!tables.length && <li className="nav-empty">{tr("Drag tables here")}</li>}
          </ul>
        )}
      </li>
    );
  };

  return (
    <nav
      className="navigator"
      aria-label={tr("Project")}
      ref={navRef}
      onKeyDown={(e) => {
        const onItem = (e.target as HTMLElement).classList?.contains("nav-item");
        if (e.key === "Escape" && picked.size) {
          e.preventDefault();
          ms.clear();
        } else if (onItem && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
          // Ctrl+A picks every sheet listed, as in a file list.
          e.preventDefault();
          const all = screenOrder(navRef.current);
          if (all.length > 1) ms.set("nav", all, all[0]);
        }
      }}
    >
      <div className="nav-project">
        <span title={project.info.title}>{project.info.title}</span>
        <button className="nav-goto" onClick={() => app.goTo()} title={`${tr("Go to a sheet or command")} (${formatShortcut("Mod+K")})`} aria-label={tr("Go to a sheet or command")}>
          <svg viewBox="0 0 16 16" aria-hidden>
            <circle cx="7" cy="7" r="4.5" />
            <path d="m10.5 10.5 3 3" />
          </svg>
        </button>
        <button className="nav-goto" onClick={() => openHelp()} title={`${tr("Help")} (F1)`} aria-label={tr("Help")}>
          <svg viewBox="0 0 16 16" aria-hidden>
            <circle cx="8" cy="8" r="6" />
            <path d="M6.3 6.3a1.8 1.8 0 1 1 2.4 1.7c-.5.2-.7.6-.7 1.1v.3M8 11.3v.1" />
          </svg>
        </button>
        <span className="nav-view" role="group" aria-label={tr("Navigator view")}>
          <button
            className={tree ? "on" : ""}
            aria-pressed={tree}
            onClick={() => savePrefs({ view: "tree" })}
            title={tr("Show results and graphs under their data table")}
          >
            <IconTree />
          </button>
          <button
            className={!tree ? "on" : ""}
            aria-pressed={!tree}
            onClick={() => savePrefs({ view: "flat" })}
            title={tr("List data tables, results and graphs separately")}
          >
            <IconList />
          </button>
        </span>
      </div>

      <ProjectTiles />

      <section
        onContextMenu={menuHandler(tr("Data Tables"), () => [
          ...sectionMenu("tables"),
          {
            label: tr("New folder"),
            run: () => setEditing(`folder:${addFolder()}`),
          },
        ])}
      >
        <h2
          className={dropOn === "root" ? "drop-in" : ""}
          {...dropProps("root", (id) => moveTable(id, null))}
        >
          {secHead(msg("Data Tables"), project.tables.length)}
          <span className="nav-adds">
            <button
              className="nav-add"
              onClick={() => setEditing(`folder:${addFolder()}`)}
              title={tr("New folder for tables")}
              aria-label={tr("New folder")}
              disabled={!project.tables.length}
            >
              <IconFolderPlus />
            </button>
            <button
              className="nav-add"
              onClick={onNewTable}
              title={tr("New data table")}
              aria-label={tr("New data table")}
            >
              <IconPlus />
            </button>
          </span>
        </h2>
        {isOpen("sec:Data Tables") && (
          <ul>
            {folders.map(folderNode)}
            {loose.map((t) => tableNode(t, null))}
            {!project.tables.length && (
              <li className="nav-empty">{tr("No tables yet")}</li>
            )}
          </ul>
        )}
      </section>

      <section>
        <h2>{secHead(msg("Info"), 0)}</h2>
        {isOpen("sec:Info") && (
          <ul>
            <Item
              {...common}
              sheet={{ kind: "info" }}
              name={tr("Project info")}
              tableId={null}
              icon={<IconInfo />}
            />
          </ul>
        )}
      </section>

      {!tree && (
        <section
          onContextMenu={menuHandler(tr("Results"), () => sectionMenu("results"))}
        >
          <h2>
            {secHead(msg("Results"), project.analyses.length)}
            <button
              className="nav-add"
              onClick={onAnalyze}
              title={tr("Analyze")}
              aria-label={tr("New analysis")}
              disabled={!family}
            >
              <IconPlus />
            </button>
          </h2>
          {isOpen("sec:Results") && (
            <ul>
              {project.analyses.map((a) => (
                <Item
                  {...common}
                  key={a.id}
                  sheet={{ kind: "analysis", id: a.id }}
                  name={a.name}
                  tableId={a.tableId}
                  icon={<IconResults />}
                />
              ))}
              {!project.analyses.length && (
                <li className="nav-empty">{tr("Click Analyze on a table")}</li>
              )}
            </ul>
          )}
        </section>
      )}

      {!tree && (
        <section
          onContextMenu={menuHandler(tr("Graphs"), () => sectionMenu("graphs"))}
        >
          <h2>
            {secHead(msg("Graphs"), project.graphs.length)}
            <button
              className="nav-add"
              onClick={onNewGraph}
              title={tr("New graph")}
              aria-label={tr("New graph")}
              disabled={!project.tables.length}
            >
              <IconPlus />
            </button>
          </h2>
          {isOpen("sec:Graphs") && (
            <ul>
              {project.graphs.map((g) => (
                <Item
                  {...common}
                  key={g.id}
                  sheet={{ kind: "graph", id: g.id }}
                  name={g.name || tableOf(g.tableId)?.name || "Graph"}
                  tableId={g.tableId}
                  icon={<IconGraph />}
                />
              ))}
            </ul>
          )}
        </section>
      )}

      {tree && (
        <div className="nav-tree-adds">
          <button onClick={onAnalyze} disabled={!family}>
            <IconResults /> {tr("Analyze")}
          </button>
          <button onClick={onNewGraph} disabled={!project.tables.length}>
            <IconGraph /> {tr("New graph")}
          </button>
        </div>
      )}

      <section
        onContextMenu={menuHandler(tr("Layouts"), () => sectionMenu("layouts"))}
      >
        <h2>
          {secHead(msg("Layouts"), project.layouts?.length ?? 0)}
          <button
            className="nav-add"
            data-learn="new-layout"
            onClick={() => addLayout()}
            title={tr("New layout")}
            aria-label={tr("New layout")}
            disabled={!project.graphs.length}
          >
            <IconPlus />
          </button>
        </h2>
        {isOpen("sec:Layouts") && (
          <ul>
            {(project.layouts ?? []).map((l) => (
              <Item
                {...common}
                key={l.id}
                sheet={{ kind: "layout", id: l.id }}
                name={l.name}
                tableId={null}
                icon={<IconLayout />}
              />
            ))}
            {!project.layouts?.length && (
              <Item
                {...common}
                sheet={{ kind: "layouts" }}
                name={tr("New figure layout")}
                tableId={null}
                icon={<IconLayout />}
              />
            )}
          </ul>
        )}
      </section>

      <section
        onContextMenu={menuHandler(tr("Reports"), () => sectionMenu("reports"))}
      >
        <h2>
          {secHead(msg("Reports"), project.reports?.length ?? 0)}
          <button
            className="nav-add"
            aria-haspopup="menu"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              useMenu.getState().show(r.left, r.bottom + 4, tidy(sectionMenu("reports")), tr("New report"), e.currentTarget);
            }}
            title={tr("New report")}
            aria-label={tr("New report")}
          >
            <IconPlus />
          </button>
        </h2>
        {isOpen("sec:Reports") && !!project.reports?.length && (
          <ul>
            {project.reports.map((r) => (
              <Item
                {...common}
                key={r.id}
                sheet={{ kind: "report", id: r.id }}
                name={r.name}
                tableId={null}
                icon={<IconResults />}
              />
            ))}
          </ul>
        )}
      </section>

      {picked.size > 1 && (
        <div className="nav-pickbar" role="status">
          <span>{tr("{n} selected", { n: picked.size })}</span>
          <button onClick={() => ms.clear()} title={tr("Clear the selection (Esc)")}>
            {tr("Clear")}
          </button>
        </div>
      )}

      <div
        className="nav-resize"
        role="separator"
        aria-orientation="vertical"
        aria-label={tr("Resize the navigator")}
        aria-valuemin={MIN_W}
        aria-valuemax={MAX_W}
        aria-valuenow={prefs.width}
        tabIndex={0}
        onPointerDown={(e) => {
          const startX = e.clientX;
          const startW = prefs.width;
          const el = e.currentTarget;
          el.setPointerCapture(e.pointerId);
          const move = (ev: PointerEvent) =>
            document.documentElement.style.setProperty(
              "--nav-w",
              `${clampW(startW + (ev.clientX - startX) / uiScale())}px`,
            );
          const up = (ev: PointerEvent) => {
            el.removeEventListener("pointermove", move);
            el.removeEventListener("pointerup", up);
            savePrefs({
              width: clampW(startW + (ev.clientX - startX) / uiScale()),
            });
          };
          el.addEventListener("pointermove", move);
          el.addEventListener("pointerup", up);
        }}
        onDoubleClick={() => savePrefs({ width: 232 })}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            savePrefs({
              width: clampW(prefs.width + (e.key === "ArrowRight" ? 16 : -16)),
            });
          }
        }}
      />

      <div className="nav-foot">
        <label className="nav-theme">
          <span>{tr("Look")}</span>
          <select
            defaultValue={initialTheme()}
            onChange={(e) => applyTheme(e.target.value as ThemeKey)}
          >
            {THEMES.map((t) => (
              <option key={t.key} value={t.key}>
                {tr(t.name)}
              </option>
            ))}
          </select>
        </label>
        <LanguagePicker />
        <p>{tr("Saved in this browser. Your data never leaves this computer.")}</p>
        <button className="nav-version" onClick={onWhatsNew}>
          {tr("Version {v}: about and what's new", { v: VERSION })}
        </button>
        <p>
          {tr("Free software under the AGPL.")}{" "}
          <a
            className="nav-link"
            href={SOURCE_URL}
            target="_blank"
            rel="noreferrer"
          >
            {tr("Source code")}
          </a>
        </p>
      </div>
    </nav>
  );
}
