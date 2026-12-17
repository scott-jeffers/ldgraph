import { formatDate, parseDate } from "../model/dates";
import { useCanvasZoom } from "../ui/CanvasZoom";
import { useCallback, useMemo, forwardRef, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { isSummary, Y_FORMATS } from "../model/summary";
import { useStore } from "../model/store";
import { flushSync } from "react-dom";
import type {
  DataTable,
  ErrorBarKind,
  Graph,
  YFormat,
} from "../model/types";
import { GraphSVG, PX_PER_MM, graphBox } from "../graph/GraphSVG";
import { useAnalysisOutput } from "../analysis/useOutput";
import { resultsTable } from "../analysis/resultsGraph";
import { draws } from "../analysis/registry";
import { PalettePicker } from "./PalettePicker";
import { quickTest, runQuickTest } from "../graph/quickFit";
import { menuHandler } from "../menu/menu";
import { SEP, type MenuSource } from "../menu/model";
import { app, pictureItems, sheetMenu } from "../menu/sheets";
import { CAP_WIDTHS, graphQuickBar, colorsMenu, fitCurveMenu, fitItems, graphElementMenu, graphTarget, graphTypeMenu, hasErrorBars as hasErrorBarsDrawn, hasLines, legendPatch, LINE_DASHES, LINE_WIDTHS, seriesStyle, sizeMenu, textMenus } from "../menu/graphMenus";
import { TEXT_SIZES } from "../graph/fonts";
import { SHAPES, colorFor } from "../graph/palette";
import { ColorSwatches, ShapeButtons } from "./SeriesPick";
import { AxisDialog } from "./AxisDialog";
import { TemplateDialog } from "./TemplateDialog";
import { FormatDialog, type FormatTarget } from "./FormatDialog";
import { FontFields } from "./FontFields";
import type { AxisLook, GraphNote, GraphOptions, LineDash, MultiPick, SeriesStyle } from "../model/types";
import { categoryVars, numberVars, pickedVars } from "../graph/multiGraphs";
import { bubbleTime } from "../graph/moreGraphs";
import { BubblePlayer } from "./BubblePlayer";
import { uid } from "../model/ids";
import { lookFrom } from "../graph/template";
import { GraphTypePicker } from "./GraphTypePicker";
import { stepNote } from "../graph/graphTypes";
import { viewTable } from "../model/convert";
import { drill, formatSpot, hitNear, hitTarget, parentSel, plotAt, partsInOrder, sameSel, selGroup, selName, tickTarget, type GraphSel } from "../graph/selection";
import { InlineText, SelectionFrames, useSelectionLayer } from "./GraphSelection";
import { RichField } from "./RichField";
import { entryKey, movablePart, snapMove } from "../graph/moved";
import type { MovablePart } from "../model/types";
import { pairKey } from "../graph/GraphSVG";
import { MAX_MM, MIN_MM, scaledFont, widthLabel, WIDTH_SNAPS, type ResizeResult } from "../graph/resize";
import { usePref } from "../ui/usePref";
import { useUI } from "../model/ui";
import { useFormFactor } from "../ui/formFactor";
import { msg, t, tn, useT } from "../i18n";

function Seg<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { v: T; label: string; pict?: ReactNode }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className={options.length > 4 ? "seg grid" : "seg"} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.v}
          role="radio"
          aria-checked={value === o.v}
          className={value === o.v ? "on" : ""}
          onClick={() => onChange(o.v)}
        >
          {o.pict}
          <span>{t(o.label)}</span>
        </button>
      ))}
    </div>
  );
}


/**
 * A first guess at a Y axis break: the widest empty stretch between the table's values,
 * so a few tall values don't squash the rest.
 */
function suggestBreak(t: DataTable): { from: number; to: number; lowerShare: number } {
  const v = t.datasets
    .flatMap((d) => d.values.flat())
    .filter((x): x is number => typeof x === "number" && Number.isFinite(x))
    .sort((a, b) => a - b);
  let best = { from: 0, to: 0 };
  for (let i = 1; i < v.length; i++) if (v[i] - v[i - 1] > best.to - best.from) best = { from: v[i - 1], to: v[i] };
  if (!(best.to > best.from)) return { from: 0, to: 1, lowerShare: 0.66 };
  const pad = (best.to - best.from) * 0.1;
  const r = (x: number) => Number(x.toPrecision(2));
  return { from: r(best.from + pad), to: r(best.to - pad), lowerShare: 0.66 };
}

/** The graph whose look "Copy format" took, for "Paste format" on another graph. */
let copiedLook: { graph: Graph; table: DataTable } | null = null;

/** Styles that have no error bars. */
const NO_ERROR_BARS = new Set<string>(["box", "histogram", "violin", "before-after", "stacked", "heatmap", "bubble", "volcano", "splom", "parallel", "cellplot", "ternary", "scatter3d", "contour", "map"]);
/** Styles drawn from each value or cell rather than means with points on top. */
const NO_POINTS = new Set<string>(["histogram", "before-after", "stacked", "heatmap", "bubble", "volcano", "splom", "parallel", "cellplot", "ternary", "scatter3d", "contour", "map"]);

type FormatTab = "data" | "graph" | "analysis";
const FORMAT_TABS: { id: FormatTab; label: string }[] = [
  { id: "data", label: "Data" },
  { id: "graph", label: "Graph" },
  { id: "analysis", label: "Analysis" },
];

export const GraphView = forwardRef<
  SVGSVGElement,
  { graph: Graph; table: DataTable; onChangeTable?: () => void }
>(function GraphView({ graph, table: given, onChangeTable }, ref) {
  useT();
  const { project, updateGraph } = useStore();
  const o = graph.options;
  // A graph of results draws one row of an analysis's results, read afresh as they change.
  const pick = o.fromResults;
  const pickAnalysis = pick ? project.analyses.find((a) => a.id === pick.analysisId) : undefined;
  const pickOut = useAnalysisOutput(pickAnalysis, pickAnalysis && project.tables.find((x) => x.id === pickAnalysis.tableId)).out;
  const source = useMemo(() => (pick ? resultsTable(pickOut, pick, `${graph.id}~results`) : given), [pick, pickOut, graph.id, given]);
  const fromResults = !!pick;
  // A graph with a step reads its table as another table type; everything below draws and
  // formats that view. Edits that write back to cells are turned off, since the view's
  // cells are not the table's.
  const viewed = !!o.view && o.view.kind !== source.kind;
  const table = useMemo(() => viewTable(source, o.view), [source, o.view]);
  const caption = useMemo(() => stepNote(source, o), [source, o]);
  // Bubble plots over time: the frame on show while playing (not saved until it stops).
  const [playAt, setPlayAt] = useState<number | null>(null);
  const bubbleWhen = o.style === "bubble" && source.kind === "multi" ? bubbleTime(source, o.bubble) : null;
  const shownGraph = playAt !== null && o.bubble ? { ...graph, options: { ...o, bubble: { ...o.bubble, at: playAt } } } : graph;
  const saveBubbleAt = useCallback(
    (at: number) => {
      const b = useStore.getState().project.graphs.find((g) => g.id === graph.id)?.options.bubble;
      if (b && b.at !== at) useStore.getState().updateGraph(graph.id, { bubble: { ...b, at } }, `bubble-at-${graph.id}`);
    },
    [graph.id],
  );
  const set = (patch: Partial<Graph["options"]>, key?: string) =>
    updateGraph(graph.id, patch, key);

  const related = viewed ? [] : project.analyses.filter((a) => a.tableId === table.id);
  const quick = viewed || fromResults ? null : quickTest(source);
  const cmpAnalysis = related.find((a) => a.id === o.comparisonsFrom);
  const fitAnalysis = related.find((a) => a.id === o.fitFrom);
  const cmpOut = useAnalysisOutput(cmpAnalysis, table).out;
  const fitOut = useAnalysisOutput(fitAnalysis, table).out;

  const k = table.kind;
  const isColumn = k === "column" || k === "multi" || k === "nested";
  const isGrouped = k === "grouped" || k === "contingency";
  const isXY = k === "xy";
  const hasErrorBars = isColumn || isXY || k === "grouped";


  const formatPanel = useRef<HTMLElement>(null);
  // The Format panel's three tabs: what is plotted, how it looks, and what analyses add.
  const [fmtTab, setFmtTab] = useState<FormatTab>("graph");
  // On a phone the Format panel is a sheet over the canvas: a handle, a peek with the
  // selected part's controls, or the whole panel.
  const phone = useFormFactor() === "phone";
  const [sheet, setSheet] = useState<"min" | "peek" | "full">("min");
  const zoomRef = useRef<HTMLDivElement>(null);
  const canvas = useCanvasZoom(`graph:${graph.id}`);
  /** Bring a Format panel section into view and focus one of its fields. */
  const flashSection = (sec: HTMLElement | null | undefined) => {
    sec?.classList.remove("flash");
    void sec?.offsetWidth;
    sec?.classList.add("flash");
  };
  /** Bring a Format panel section into view and, unless `focus` is false, focus one of its fields. */
  const openFormat = (section?: string, field?: string, focus = true) => {
    const panel = formatPanel.current;
    if (!panel) return;
    if (phone) setSheet((v) => (focus ? "full" : v === "min" ? "peek" : v));
    const sec = section ? panel.querySelector<HTMLElement>(`[data-section="${section}"]`) : panel;
    // The section may sit on another tab of the panel: show that tab first.
    const fieldEl = field ? panel.querySelector<HTMLElement>(`[data-field="${field}"]`) : null;
    const onTab = (fieldEl ?? sec)?.closest<HTMLElement>("[data-tab]")?.dataset.tab as FormatTab | undefined;
    if (onTab && onTab !== fmtTab) flushSync(() => setFmtTab(onTab));
    const target =
      (field && panel.querySelector<HTMLElement>(`[data-field="${field}"]`)) ||
      sec?.querySelector<HTMLElement>("input, select, button");
    (sec ?? panel).scrollIntoView({ block: focus ? "nearest" : "start", behavior: "smooth" });
    if (!focus) return void flashSection(sec);
    target?.focus({ preventScroll: true });
    if (target instanceof HTMLInputElement) target.select();
    flashSection(sec);
  };

  const dialogFor = (s: GraphSel): FormatTarget | null => {
    if (s.i !== undefined && ["series", "point", "curve", "excluded", "legend-item"].includes(s.el) && table.datasets[s.i] && !fromResults) return { kind: "series", i: s.i };
    if (s.el === "axis-y") return { kind: "axis", axis: "y" };
    if (s.el === "axis-x") return { kind: "axis", axis: "x" };
    if (s.el === "graph" || s.el === "plot") return { kind: "graph" };
    return null;
  };

  const setSeries = (i: number, patch: Partial<SeriesStyle>) => {
    const id = table.datasets[i]?.id;
    if (!id) return;
    const series = { ...(o.series ?? {}) };
    const next: SeriesStyle = { ...(series[id] ?? {}), ...patch };
    for (const key of Object.keys(next) as (keyof SeriesStyle)[])
      if (next[key] === undefined || next[key] === false) delete next[key];
    if (Object.keys(next).length) series[id] = next;
    else delete series[id];
    set({ series });
  };

  const notes = o.notes ?? [];
  const setNote = (id: string, patch: Partial<GraphNote> | null, key?: string) =>
    set(
      {
        notes: patch === null ? notes.filter((n) => n.id !== id) : notes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
      },
      key,
    );
  /** A point on the page, as fractions of the graph's width and height. */
  const toGraph = (clientX: number, clientY: number) => {
    const svg = zoomRef.current?.querySelector("svg");
    const m = svg?.getScreenCTM();
    if (!svg || !m) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    const vb = svg.viewBox.baseVal;
    return { x: Math.min(1, Math.max(0, p.x / vb.width)), y: Math.min(1, Math.max(0, p.y / vb.height)) };
  };
  const addNote = (at?: { x: number; y: number }) => {
    const n: GraphNote = { id: uid("note"), text: "Text", x: at?.x ?? 0.5, y: at?.y ?? 0.12 };
    set({ notes: [...notes, n] });
    requestAnimationFrame(() => openFormat("notes", `note-${n.id}`));
  };
  // ---------- Selection: click a part to select it, the Format panel follows ----------
  const [sel, setSel] = useState<GraphSel | null>(null);
  // Picking a part on a phone raises the Format sheet enough to show its controls.
  useEffect(() => {
    if (phone && sel) setSheet((v) => (v === "min" ? "peek" : v));
  }, [phone, sel]);
  const [hover, setHover] = useState<GraphSel | null>(null);
  const [editing, setEditing] = useState<{ sel: GraphSel; value: string } | null>(null);
  const [axisDlg, setAxisDlg] = useState<"x" | "y" | null>(null);
  const [tplDlg, setTplDlg] = useState(false);
  const [fmtDlg, setFmtDlg] = useState<FormatTarget | null>(null);
  useEffect(() => {
    setSel(null);
    setHover(null);
    setEditing(null);
  }, [graph.id]);
  /** Select a part (or nothing) and bring its Format panel section into view without taking focus. */
  const choose = (next: GraphSel | null) => {
    if (sameSel(next, sel)) return;
    setSel(next);
    if (next) {
      const spot = formatSpot(next, table);
      if (spot.section) openFormat(spot.section, spot.field, false);
    }
  };
  /** Delete on a selection hides it on this graph; data is never removed. */
  const hideSelected = (s: GraphSel): boolean => {
    if ((s.el === "series" || s.el === "legend-item") && s.i !== undefined) {
      const visible = table.datasets.filter((_, i) => !seriesStyle(graph, table, i).hidden).length;
      if (visible <= 1) return false;
      setSeries(s.i, { hidden: true });
      return true;
    }
    if (s.el === "legend") return set({ legend: false }), true;
    if (s.el === "title") return set({ title: "" }), true;
    if (s.el === "note" && s.id) return setNote(s.id, null), true;
    if (s.el === "bracket" && s.a !== undefined && s.b !== undefined)
      return set({ hiddenPairs: [...(o.hiddenPairs ?? []), pairKey(s.a, s.b)] }), true;
    if (s.el === "curve") return set({ fitFrom: null }), true;
    if (s.el === "equation") return set({ fitEquation: false }), true;
    if (s.el === "at-risk") return set({ atRisk: false }), true;
    if (s.el === "values") return set({ forestValues: false }), true;
    if (s.el === "y2-title") return set({ y2Title: "" }), true;
    return false;
  };
  const stepPart = (dir: 1 | -1): boolean => {
    const svg = zoomRef.current?.querySelector("svg");
    if (!svg) return false;
    const parts = partsInOrder(svg);
    const base = sel && (parentSel(sel) ?? sel);
    const at = parts.findIndex((p) => sameSel(p, base));
    const next = at < 0 ? (dir > 0 ? 0 : parts.length - 1) : at + dir;
    if (next < 0 || next >= parts.length) return false;
    choose(parts[next]);
    return true;
  };
  const onCanvasKey = (e: React.KeyboardEvent) => {
    if ((e.target as Element).closest("input, textarea, select, .sel-card")) return;
    if (e.key === "Escape" && sel) {
      e.preventDefault();
      e.stopPropagation();
      return choose(parentSel(sel));
    }
    if (sel && e.key.startsWith("Arrow") && !e.altKey && !e.ctrlKey && !e.metaKey && nudgeSelected(sel, e.key, e.shiftKey)) {
      e.preventDefault();
      return;
    }
    if (e.key === "F2" && sel) {
      const t = editableText(sel);
      if (t) {
        e.preventDefault();
        return setEditing({ sel, value: t.value });
      }
    }
    if ((e.key === "Delete" || e.key === "Backspace") && sel) {
      e.preventDefault();
      if (hideSelected(sel)) choose(null);
      return;
    }
    if (e.key === "Tab" && sel && !e.altKey && !e.ctrlKey && !e.metaKey) {
      if (stepPart(e.shiftKey ? -1 : 1)) e.preventDefault();
      else choose(null);
      return;
    }
    if (e.key === "Enter" && sel) {
      e.preventDefault();
      const spot = formatSpot(sel, table);
      openFormat(spot.section, spot.field);
    }
  };
  // Corners move freely and Shift keeps the shape, as in drawing and slide programs. (A new key,
  // so everyone gets the new default; the old one held the shape lock on.)
  const [lockAspect, setLockAspect] = usePref("ldgraph.resize.cornerLock", false);
  const [scaleText, setScaleText] = usePref("ldgraph.resize.scaleText", false);
  const [liveSize, setLiveSize] = useState<ResizeResult | null>(null);
  const resizeTo = (w: number, h: number) =>
    set({
      widthMm: w,
      heightMm: h,
      ...(scaleText && w !== o.widthMm ? { fontPt: scaledFont(o.fontPt ?? 8, o.widthMm, w) } : {}),
    });
  // The plot area's size in mm, read back from the drawing (margins depend on labels and ticks).
  const [plotMm, setPlotMm] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const r = zoomRef.current?.querySelector<SVGRectElement>('svg [data-el="plot"]');
    // A graph too small for its text is drawn larger and scaled down (graphBox).
    const k = PX_PER_MM * graphBox(o).scale;
    const next = r ? { w: Math.round((+r.getAttribute("width")! / k) * 10) / 10, h: Math.round((+r.getAttribute("height")! / k) * 10) / 10 } : null;
    setPlotMm((prev) => (prev?.w === next?.w && prev?.h === next?.h ? prev : next));
  });
  const resizePlotTo = (w: number, h: number) => {
    if (!plotMm) return;
    const r1 = (v: number) => Math.max(MIN_MM, Math.min(MAX_MM, Math.round(v * 10) / 10));
    resizeTo(r1(o.widthMm + w - plotMm.w), r1(o.heightMm + h - plotMm.h));
  };
  // Square the plot area, keeping its width: what correlation and agreement plots want.
  const makeSquare = () => (plotMm ? resizePlotTo(plotMm.w, plotMm.w) : resizeTo(o.widthMm, o.widthMm));
  const selLayer = useSelectionLayer(zoomRef, editing?.sel ?? sel, hover, [graph, table, canvas.zoom, cmpOut, fitOut]);
  const layerRef = useRef(selLayer);
  layerRef.current = selLayer;

  // ---------- Moving labels and typing in place ----------
  /** Drag the title, legend, an axis title or the brackets; they snap back near their usual place. */
  const startMove = (e: React.PointerEvent, part: MovablePart) => {
    e.preventDefault();
    const p0 = toGraph(e.clientX, e.clientY);
    if (!p0) return;
    const x0 = e.clientX;
    const y0 = e.clientY;
    const from = o.moved?.[part] ?? [0, 0];
    const key = `move-${part}-${Date.now()}`;
    let dragging = false;
    const move = (ev: PointerEvent) => {
      if (!dragging && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 3) return;
      dragging = true;
      const p = toGraph(ev.clientX, ev.clientY);
      if (!p) return;
      const [dx, dy] = snapMove(part, from[0] + p.x - p0.x, from[1] + p.y - p0.y, !ev.altKey);
      const next = { ...(o.moved ?? {}) };
      if (dx || dy) next[part] = [dx, dy];
      else delete next[part];
      set({ moved: next }, key);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  /** Drag one legend entry; it snaps back to its row near its usual place. */
  const startEntryMove = (e: React.PointerEvent, key: string) => {
    e.preventDefault();
    const p0 = toGraph(e.clientX, e.clientY);
    if (!p0) return;
    const x0 = e.clientX;
    const y0 = e.clientY;
    const from = o.legendMoved?.[key] ?? [0, 0];
    const undoKey = `move-entry-${key}-${Date.now()}`;
    let dragging = false;
    const move = (ev: PointerEvent) => {
      if (!dragging && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 3) return;
      dragging = true;
      const p = toGraph(ev.clientX, ev.clientY);
      if (!p) return;
      const [dx, dy] = snapMove("legend", from[0] + p.x - p0.x, from[1] + p.y - p0.y, !ev.altKey);
      const next = { ...(o.legendMoved ?? {}) };
      if (dx || dy) next[key] = [dx, dy];
      else delete next[key];
      set({ legendMoved: Object.keys(next).length ? next : undefined }, undoKey);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  /** Arrow keys move a movable selection: 0.5% of the graph, or 2.5% with Shift. */
  const nudgeSelected = (s: GraphSel, key: string, big: boolean): boolean => {
    const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[key];
    if (!d) return false;
    const step = big ? 0.025 : 0.005;
    if (s.el === "note" && s.id) {
      const n = notes.find((x) => x.id === s.id);
      if (!n) return false;
      setNote(n.id, { x: Math.min(1, Math.max(0, n.x + d[0] * step)), y: Math.min(1, Math.max(0, n.y + d[1] * step)) }, `nudge-${n.id}`);
      return true;
    }
    const entry = s.el === "legend-item" ? entryKey(s) : null;
    if (entry) {
      const from = o.legendMoved?.[entry] ?? [0, 0];
      const nx = +(from[0] + d[0] * step).toFixed(4);
      const ny = +(from[1] + d[1] * step).toFixed(4);
      const next = { ...(o.legendMoved ?? {}) };
      if (nx || ny) next[entry] = [nx, ny];
      else delete next[entry];
      set({ legendMoved: Object.keys(next).length ? next : undefined }, `nudge-${entry}`);
      return true;
    }
    const part = movablePart(s.el, s.label);
    if (!part) return false;
    const from = o.moved?.[part] ?? [0, 0];
    const [dx, dy] = snapMove(part, from[0] + d[0] * step, from[1] + d[1] * step, false);
    const next = { ...(o.moved ?? {}) };
    if (dx || dy) next[part] = [dx, dy];
    else delete next[part];
    set({ moved: next }, `nudge-${part}`);
    return true;
  };
  /** Text that can be typed in place: its current value and how to save it. */
  const editableText = (s: GraphSel): { value: string; save: (v: string) => void; bold: boolean } | null => {
    // A category label under the X axis renames its data set, or its row in a grouped table.
    if ((viewed || fromResults) && (s.tick === "ds" || s.tick === "row" || s.el === "legend-item")) return null;
    if (s.tick === "ds" && s.i !== undefined) {
      const i = s.i;
      const cur = table.datasets[i]?.title ?? "";
      return { value: cur, save: (v) => useStore.getState().renameDataSet(table.id, i, v.trim() === "" ? cur : v), bold: false };
    }
    if ((s.tick === "row" || (s.el === "legend-item" && s.i === undefined)) && s.row !== undefined) {
      const row = s.row;
      return { value: table.rowTitles?.[row] ?? "", save: (v) => useStore.getState().setRowTitles(table.id, [{ row, title: v }]), bold: false };
    }
    if (s.el === "title") return { value: o.title, save: (v) => set({ title: v }), bold: true };
    if (s.el === "axis-x" && s.label) return { value: o.xTitle, save: (v) => set({ xTitle: v }), bold: true };
    if (s.el === "y-title") return { value: o.yTitle, save: (v) => set({ yTitle: v }), bold: true };
    if (s.el === "y2-title") return { value: o.y2Title ?? "", save: (v) => set({ y2Title: v }), bold: true };
    if (s.el === "legend-item" && s.i !== undefined) {
      const i = s.i;
      return { value: table.datasets[i]?.title ?? "", save: (v) => useStore.getState().renameDataSet(table.id, i, v), bold: false };
    }
    if (s.el === "note" && s.id) {
      const n = notes.find((x) => x.id === s.id);
      return n ? { value: n.text.replace(/\s*\n\s*/g, " "), save: (v) => setNote(n.id, { text: v || "Text" }), bold: !!n.bold } : null;
    }
    return null;
  };
  const finishEdit = (keep: boolean) => {
    if (!editing) return;
    const t = editableText(editing.sel);
    if (keep && t && editing.value !== t.value) t.save(editing.value.trim() === "" && editing.sel.el === "legend-item" ? t.value : editing.value);
    setEditing(null);
    requestAnimationFrame(() => zoomRef.current?.focus({ preventScroll: true }));
  };

  /** Drag a note, or the tip of its arrow, to move it. */
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as Element).closest('[data-pan]')?.getAttribute("data-pan")) return;
    if ((e.target as Element).closest(".sel-card")) return;
    if (editing) return;
    const hit = hitTarget(e.target) ?? (e.pointerType === "mouse" ? null : hitNear(e.clientX, e.clientY, 14, e.currentTarget));
    // Empty space on the graph selects the graph itself, with handles to resize it.
    const next = hit ? drill(sel, hit) : plotAt(e.clientX, e.clientY, e.currentTarget) ? { el: "plot" } : { el: "graph" };
    choose(next);
    // A legend entry inside the chosen legend is picked on click, but a drag still moves the legend.
    // A legend entry that was already picked moves on its own inside the legend.
    const entry = next.el === "legend-item" && sel?.el === "legend-item" && sameSel(sel, next) ? entryKey(next) : null;
    if (entry) return startEntryMove(e, entry);
    const part = movablePart(next.el, next.label) ?? (next.el === "legend-item" ? "legend" : null);
    if (part) return startMove(e, part);
    const el = (e.target as Element).closest<SVGElement>('[data-el="note"], [data-el="note-arrow"]');
    const id = el?.dataset.id;
    const note = notes.find((n) => n.id === id);
    if (!el || !note) return;
    e.preventDefault();
    const tip = el.dataset.el === "note-arrow";
    const start = toGraph(e.clientX, e.clientY);
    if (!start) return;
    const from = tip ? note.arrow! : { x: note.x, y: note.y };
    const x0 = e.clientX;
    const y0 = e.clientY;
    let dragging = false;
    const move = (ev: PointerEvent) => {
      // A click (or the first half of a double-click) must not nudge the text.
      if (!dragging && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 3) return;
      dragging = true;
      const p = toGraph(ev.clientX, ev.clientY);
      if (!p) return;
      const at = { x: from.x + p.x - start.x, y: from.y + p.y - start.y };
      setNote(note.id, tip ? { arrow: at } : at, `note-drag-${note.id}`);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const onMenu = menuHandler(graph.name, (e): MenuSource => {
    const ref = { kind: "graph" as const, id: graph.id };
    const noteEl = (e.target as Element).closest?.<SVGElement>('[data-el="note"], [data-el="note-arrow"]');
    const note = notes.find((n) => n.id === noteEl?.dataset.id);
    if (note)
      return [
        { label: msg("Edit text…"), primary: true, run: () => openFormat("notes", `note-${note.id}`) },
        { label: msg("Bold"), role: "checkbox", checked: !!note.bold, run: () => setNote(note.id, { bold: !note.bold }) },
        note.arrow
          ? { label: msg("Remove the arrow"), run: () => setNote(note.id, { arrow: undefined }) }
          : { label: msg("Add an arrow"), run: () => setNote(note.id, { arrow: { x: Math.min(0.95, note.x + 0.1), y: Math.min(0.95, note.y + 0.15) } }) },
        SEP,
        { label: msg("Delete text"), run: () => setNote(note.id, null) },
      ];
    const clickAt = "clientX" in e ? toGraph(e.clientX, e.clientY) : null;
    const tgt = graphTarget(e.target);
    const fitMore = () => app.analyze(source.id, "nonlin");
    const canFit = isXY && !viewed && !fromResults;
    if (tgt) {
      const items = graphElementMenu(
        { graph, table, set: (p) => set(p), openFormat, viewed: viewed || fromResults, openAxis: setAxisDlg },
        tgt,
        zoomRef.current?.querySelector("svg") ?? null,
      );
      if (items) {
        const ds = tgt.i !== undefined ? source.datasets[tgt.i] : undefined;
        if (canFit && tgt.el === "curve") return [...items, SEP, fitCurveMenu(graph, source, fitMore)];
        if (canFit && ds && (tgt.el === "series" || tgt.el === "point" || tgt.el === "legend-item") && source.datasets.length > 1)
          return [...items, SEP, fitCurveMenu(graph, source, fitMore, [ds.id])];
        return items;
      }
    }
    const hasBrackets = related.some((a) => draws(a.type) === "comparisons");
    return [
      { label: msg("Format graph…"), primary: true, run: () => openFormat() },
      { label: msg("Add text here"), run: () => addNote(clickAt ?? undefined) },
      { label: msg("Use a template…"), run: () => setTplDlg(true) },
      SEP,
      canFit && fitCurveMenu(graph, source, fitMore),
      isColumn && quick && !hasBrackets && {
        label: t("Add comparison brackets ({test})", { test: t(quick.name) }),
        run: () => runQuickTest(graph, source),
      },
      ...fitItems(o, (p) => set(p), canvas.fit),
      !NO_ERROR_BARS.has(o.style) &&
        hasErrorBars && {
          kind: "sub",
          label: msg("Error bars"),
          items: (
            [
              ["sd", msg("SD")],
              ["sem", msg("SEM")],
              ["ci95", "95% CI"],
              ["none", msg("None")],
            ] as const
          ).map(([v, label]) => ({
            label,
            role: "radio" as const,
            checked: o.errorBar === v,
            run: () => set({ errorBar: v }),
          })),
        },
      SEP,
      graphTypeMenu(graph, source, (p) => set(p)),
      colorsMenu(graph, (p) => set(p), () => openFormat("colors", "palette")),
      ...textMenus(o, (p) => set(p), () => openFormat("axes", "text-size")),
      sizeMenu(graph, source, resizeTo, makeSquare),
      (isColumn || isXY || isGrouped) && {
        label: msg("Start the Y axis at zero"),
        role: "checkbox",
        checked: o.yFromZero,
        run: () => set({ yFromZero: !o.yFromZero }),
      },
      isXY && !table.xDate && {
        label: msg("Logarithmic X axis"),
        role: "checkbox",
        checked: !!o.xLog,
        run: () => set({ xLog: !o.xLog }),
      },
      (isXY || isGrouped || k === "survival") &&
        table.datasets.length > 1 && {
          label: msg("Show the legend"),
          role: "checkbox",
          checked: o.legend !== false,
          run: () => set({ legend: o.legend === false }),
        },
      SEP,
      { label: msg("Copy format"), run: () => (copiedLook = { graph, table }) },
      {
        label: msg("Paste format"),
        disabled: !copiedLook && msg("Copy the format of a graph first"),
        run: () => copiedLook && set(lookFrom(copiedLook.graph, copiedLook.table, table)),
      },
      ...pictureItems(ref),
      SEP,
      { label: msg("Add to a new layout"), run: () => useStore.getState().addLayout([graph.id]) },
      SEP,
      ...sheetMenu(ref, { open: false, pictures: false }),
    ];
  }, (e) => {
    if ((e.target as Element).closest?.('[data-el="note"], [data-el="note-arrow"]')) return null;
    const tgt = graphTarget(e.target);
    const id = graph.id;
    // The bar stays open while the graph changes, so it reads the graph afresh each time.
    return graphQuickBar(() => {
      const g = useStore.getState().project.graphs.find((x) => x.id === id);
      return g ? { graph: g, table, set: (p) => set(p), openFormat, viewed: viewed || fromResults } : null;
    }, tgt);
  });

  return (
    <div className="graph-view">
      {fmtDlg && (
        <FormatDialog
          graphId={graph.id}
          table={table}
          target={fmtDlg}
          onClose={() => setFmtDlg(null)}
          onMoreAxis={(a) => {
            setFmtDlg(null);
            setAxisDlg(a);
          }}
        />
      )}
      {tplDlg && <TemplateDialog graph={graph} table={table} onClose={() => setTplDlg(false)} />}
      {axisDlg && <AxisDialog axis={axisDlg} graph={graph} table={table} set={set} onClose={() => setAxisDlg(null)} />}
      <div className="canvas-wrap">
      {bubbleWhen && (
        <BubblePlayer
          times={bubbleWhen.times}
          at={bubbleWhen.at}
          onShow={setPlayAt}
          onSave={saveBubbleAt}
        />
      )}
      {(() => {
        const hidden = graph.options.hiddenPoints?.length ?? 0;
        if (!hidden) return null;
        return (
          <div className="graph-hidden-chip" role="status">
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8Z" fill="none" stroke="currentColor" strokeWidth="1.3" />
              <circle cx="8" cy="8" r="2" fill="currentColor" />
              <path d="M2.5 13.5 13.5 2.5" stroke="currentColor" strokeWidth="1.4" />
            </svg>
            <span>{tn(hidden, "{n} point hidden on this graph", "{n} points hidden on this graph")}</span>
            <button className="btn ghost small" onClick={() => set({ hiddenPoints: undefined })}>
              {t("Show all")}
            </button>
          </div>
        );
      })()}
      <div
        className="desk"
        {...canvas.deskProps}
        onPointerDown={(e) => {
          canvas.deskProps.onPointerDown(e);
          if (e.button === 0 && !(e.target as Element).closest(".graph-zoom")) choose(null);
        }}
        onContextMenu={onMenu}
      >
        <div className="paper">
          <div
            className="graph-zoom"
            data-canvas-content=""
            ref={zoomRef}
            onPointerDown={onPointerDown}
            onPointerMove={(e) => {
              if (e.buttons) return;
              const hit = hitTarget(e.target);
              const next = tickTarget(e.target) ?? (hit ? drill(sel, hit) : plotAt(e.clientX, e.clientY, e.currentTarget) && sel?.el !== "plot" ? { el: "plot" } : null);
              if (!sameSel(next, hover)) setHover(next);
            }}
            onPointerLeave={() => setHover(null)}
            onDoubleClick={(e) => {
              if (editing) return;
              // A category name under the X axis is typed over in place.
              const tick = tickTarget(e.target);
              const tickText = tick && editableText(tick);
              if (tick && tickText) {
                choose(tick);
                return setEditing({ sel: tick, value: tickText.value });
              }
              const hit = hitTarget(e.target);
              if (!hit) return setFmtDlg({ kind: "graph" });
              const target = drill(sel, hit);
              const t = editableText(hit.el === "legend-item" ? hit : target);
              if (t && layerRef.current.sel) return setEditing({ sel: hit.el === "legend-item" ? hit : target, value: t.value });
              // A data set, an axis or the graph itself gets the full Format dialog.
              const dlg = dialogFor(target);
              if (dlg) return setFmtDlg(dlg);
              const spot = formatSpot(target, table);
              openFormat(spot.section, spot.field);
            }}
            onFocus={(e) => {
              // Arrow keys move focus between parts; the focused part is the selection.
              if (e.target === e.currentTarget || !(e.target as Element).matches(":focus-visible")) return;
              const hit = hitTarget(e.target);
              if (hit) choose(hit);
            }}
            tabIndex={0}
            aria-label={t("Graph. Use the arrow keys to move between its parts and Shift+F10 for a part's menu.")}
            onKeyDown={(e) => {
              onCanvasKey(e);
              if (e.defaultPrevented) return;
              // Arrow keys step through the graph's parts (title, axes, data sets, legend, brackets).
              if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
              const parts = [...(zoomRef.current?.querySelectorAll<SVGElement>("svg [data-el][tabindex]") ?? [])];
              if (!parts.length) return;
              e.preventDefault();
              const at = parts.indexOf(document.activeElement as SVGElement);
              const next =
                e.key === "Home" ? 0 : e.key === "End" ? parts.length - 1
                : e.key === "ArrowDown" || e.key === "ArrowRight" ? (at + 1) % parts.length
                : (at - 1 + parts.length) % parts.length;
              parts[next].focus();
            }}
          >
            <GraphSVG
              ref={ref}
              table={source}
              graph={shownGraph}
              comparisons={cmpOut}
              fit={fitOut}
            />
            {selLayer.style}
            {editing && selLayer.sel && (
              <InlineText
                box={selLayer.sel}
                value={editing.value}
                bold={editableText(editing.sel)?.bold ?? false}
                vertical={editing.sel.el === "y-title" || editing.sel.el === "y2-title"}
                onChange={(value) => setEditing({ ...editing, value })}
                onDone={finishEdit}
              />
            )}
            <SelectionFrames
              layer={selLayer}
              sel={sel}
              hover={hover}
              table={table}
              graph={graph}
              resize={{ lock: lockAspect, onCommit: (r) => resizeTo(r.w, r.h), onLive: setLiveSize, plot: plotMm }}
              onShowInTable={(cell) => {
                if (!viewed) useUI.getState().setGotoCell({ tableId: table.id, ...cell });
                useStore.getState().select({ kind: "table", id: table.id });
              }}
            />
          </div>
          {caption && (
            <p className="step-caption">
              <b>{t("Step:")}</b> {t(caption)} {t("The table is not changed.")}
            </p>
          )}
          <div className="paper-size">
            {(liveSize ?? { w: o.widthMm }).w} × {(liveSize ?? { h: o.heightMm }).h} mm
            {widthLabel((liveSize ?? { w: o.widthMm }).w) && <span>, {widthLabel((liveSize ?? { w: o.widthMm }).w)}</span>}
          </div>
        </div>
      </div>
      {canvas.control}
      </div>

      <aside className="format" aria-label={t("Format graph")} ref={formatPanel} data-sheet={phone ? sheet : undefined} data-tab={fmtTab}>
        {phone && (
          <button
            type="button"
            className="fmt-grab"
            aria-expanded={sheet !== "min"}
            aria-label={sheet === "full" ? "Hide the Format panel" : "Show the Format panel"}
            onClick={() => setSheet(sheet === "min" ? "peek" : sheet === "peek" ? "full" : "min")}
          />
        )}
        <h3>{t("Format graph")}</h3>
        <nav className="sel-crumb" aria-label={t("Selection")} aria-live="polite">
          <button type="button" className={sel ? "" : "on"} onClick={() => choose(null)}>
            {t("Whole graph")}
          </button>
          {sel && selGroup(sel) && (
            <>
              <span aria-hidden>›</span>
              <span className="grp">{selGroup(sel)}</span>
            </>
          )}
          {sel && (
            <>
              <span aria-hidden>›</span>
              <b title={selName(sel, table)}>{selName(sel, table)}</b>
            </>
          )}
        </nav>
        <div className="fmt-tabs" role="tablist" aria-label={t("Format graph")}>
          {FORMAT_TABS.map((x) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              id={`fmt-tab-${x.id}`}
              aria-selected={fmtTab === x.id}
              className={fmtTab === x.id ? "on" : ""}
              onClick={() => setFmtTab(x.id)}
              onKeyDown={(e) => {
                const i = FORMAT_TABS.findIndex((y) => y.id === fmtTab);
                const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                if (!d) return;
                e.preventDefault();
                const next = FORMAT_TABS[(i + d + FORMAT_TABS.length) % FORMAT_TABS.length].id;
                setFmtTab(next);
                (e.currentTarget.parentElement?.querySelector(`#fmt-tab-${next}`) as HTMLElement | null)?.focus();
              }}
            >
              {t(x.label)}
            </button>
          ))}
        </div>
        <p className="hint fmt-tab-empty" data-tab-empty="">{fmtTab === "analysis" ? t("Nothing from an analysis is drawn on this kind of graph.") : t("Nothing to set here for this kind of graph.")}</p>

        <div data-tab="graph" className="look-row">
          <button type="button" className="btn ghost small tpl-open" onClick={() => setTplDlg(true)}>
            {t("Use a template…")}
          </button>
          {project.graphs.length > 1 && (
            <label className="field match-look">
              <span>{t("Match the look of")}</span>
              <select
                value=""
                onChange={(e) => {
                  const src = project.graphs.find((g) => g.id === e.target.value);
                  if (src) set(lookFrom(src, project.tables.find((t) => t.id === src.tableId), table));
                }}
              >
                <option value="">{t("Choose a graph…")}</option>
                {project.graphs
                  .filter((g) => g.id !== graph.id)
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
        </div>


        <fieldset data-tab="graph" data-section="type">
          <legend>{t("Graph type")}</legend>
          <GraphTypePicker table={source} options={o} set={(p) => set(p)} onChangeTable={onChangeTable} />
          {k === "survival" && <p className="hint">{t("Kaplan-Meier staircase. Censored subjects show as tick marks.")}</p>}
        </fieldset>

        {o.style === "forest" && (
          <fieldset data-tab="graph">
            <legend>{t("Reference line")}</legend>
            <label className="field inline">
              <span>{t("No effect at")}</span>
              <input
                type="number"
                step="any"
                value={o.refLine ?? 0}
                onChange={(e) => set({ refLine: e.target.value === "" ? null : +e.target.value }, `ref-${graph.id}`)}
              />
            </label>
            {k === "contingency" && (
              <label className="field inline">
                <span>{t("Ratio")}</span>
                <select value={o.ratio ?? "or"} onChange={(e) => set({ ratio: e.target.value as "or" | "rr" })}>
                  <option value="or">{t("Odds ratio")}</option>
                  <option value="rr">{t("Relative risk")}</option>
                </select>
              </label>
            )}
            <p className="hint">
              {k === "contingency" || k === "survival"
                ? t("Each row against the last, with its 95% CI on a log axis: the same ratios as the analysis results.")
                : t("Use 0 for differences and 1 for ratios. Each row shows its mean and error bar; choose 95% CI below.")}
            </p>
            <label className="check">
              <input type="checkbox" data-field="forest-values" checked={o.forestValues !== false} onChange={(e) => set({ forestValues: e.target.checked })} />
              {t("Write each row's values at the right")}
            </label>
          </fieldset>
        )}
        {o.style === "histogram" && (
          <fieldset data-tab="data">
            <legend>{t("Bins")}</legend>
            <label className="field inline">
              <span>{t("Bin width")}</span>
              <input
                type="number"
                min="0"
                step="any"
                placeholder={t("Auto")}
                value={o.binWidth ?? ""}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  set({ binWidth: e.target.value.trim() && v > 0 ? v : undefined });
                }}
              />
            </label>
            <p className="hint">{t("Leave empty for an automatic width (Freedman-Diaconis).")}</p>
          </fieldset>
        )}

        {o.style === "heatmap" && (
          <fieldset data-tab="graph">
            <legend>{t("Cells")}</legend>
            <label className="check">
              <input type="checkbox" checked={o.cellValues !== false} onChange={(e) => set({ cellValues: e.target.checked })} />
              {t("Write each cell's value inside it")}
            </label>
            <p className="hint">{t("Each cell is shaded by its mean, light for low and dark for high. The Y range sets the ends of the scale.")}</p>
          </fieldset>
        )}
        {o.style === "bubble" && k === "multi" && (
          <fieldset data-tab="data">
            <legend>{t("Variables")}</legend>
            {(["x", "y", "size"] as const).map((axis) => {
              const cur = o.bubble ?? { x: 0, y: 1, size: 2 };
              return (
                <label key={axis} className="field inline">
                  <span>{axis === "x" ? "X" : axis === "y" ? "Y" : "Bubble size"}</span>
                  <select value={cur[axis]} onChange={(e) => set({ bubble: { ...cur, [axis]: +e.target.value } })}>
                    {table.datasets.map((d, i) => (
                      <option key={d.id} value={i}>
                        {d.title || t("Variable {n}", { n: i + 1 })}
                      </option>
                    ))}
                  </select>
                </label>
              );
            })}
            {(["time", "color"] as const).map((key) => {
              const cur = o.bubble ?? { x: 0, y: 1, size: 2 };
              return (
                <label key={key} className="field inline">
                  <span>{key === "time" ? t("Play through") : t("Color by")}</span>
                  <select
                    value={cur[key] ?? ""}
                    onChange={(e) => set({ bubble: { ...cur, [key]: e.target.value === "" ? null : +e.target.value, ...(key === "time" ? { at: null } : {}) } })}
                  >
                    <option value="">{t("Nothing")}</option>
                    {table.datasets.map((d, i) => (
                      <option key={d.id} value={i}>
                        {d.title || t("Variable {n}", { n: i + 1 })}
                      </option>
                    ))}
                  </select>
                </label>
              );
            })}
            <p className="hint">{t("A bubble's area, not its width, stands for its size, so sizes must be zero or more.")}</p>
            {o.bubble?.time != null && <p className="hint">{t("The graph shows one time at a time; play through them with the bar under the graph. Pictures and links keep the time where you stop.")}</p>}
          </fieldset>
        )}
        {k === "multi" && ["splom", "parallel", "cellplot", "ternary", "scatter3d", "contour", "map"].includes(o.style) && (
          <fieldset data-tab="data" data-learn="multi-vars">
            <legend>{t("Variables")}</legend>
            {(() => {
              const m = o.multi ?? {};
              const setM = (patch: Partial<MultiPick>) => set({ multi: { ...m, ...patch } });
              const nums = numberVars(table);
              const cats = categoryVars(table);
              const nameOf = (c: number) => table.datasets[c]?.title || t("Variable {n}", { n: c + 1 });
              const pick = (label: string, key: "x" | "y" | "z" | "region" | "value", from: number[], fallback: number | undefined) => (
                <label key={key} className="field inline">
                  <span>{label}</span>
                  <select value={m[key] ?? fallback ?? ""} onChange={(e) => setM({ [key]: +e.target.value })}>
                    {from.map((c) => (
                      <option key={c} value={c}>
                        {nameOf(c)}
                      </option>
                    ))}
                  </select>
                </label>
              );
              const group = (
                <label className="field inline">
                  <span>{t("Color by")}</span>
                  <select value={m.group ?? ""} onChange={(e) => setM({ group: e.target.value === "" ? null : +e.target.value })}>
                    <option value="">{t("Nothing")}</option>
                    {table.datasets.map((d, c) => (
                      <option key={d.id} value={c}>
                        {nameOf(c)}
                      </option>
                    ))}
                  </select>
                </label>
              );
              if (["splom", "parallel", "cellplot"].includes(o.style)) {
                const shown = pickedVars(table, m, o.style === "cellplot" ? 30 : 8);
                return (
                  <>
                    <div className="multi-vars">
                      {nums.map((c) => (
                        <label key={c} className="check">
                          <input
                            type="checkbox"
                            checked={shown.includes(c)}
                            onChange={(e) => setM({ vars: e.target.checked ? [...shown, c].sort((a, b) => a - b) : shown.filter((x) => x !== c) })}
                          />
                          {nameOf(c)}
                        </label>
                      ))}
                    </div>
                    {group}
                    {o.style === "cellplot" && (
                      <label className="check" data-learn="cluster-rows">
                        <input type="checkbox" checked={!!m.cluster} onChange={(e) => setM({ cluster: e.target.checked || undefined })} />
                        {t("Cluster rows and columns (clustered heatmap)")}
                      </label>
                    )}
                    <p className="hint">
                      {o.style === "cellplot"
                        ? m.cluster
                          ? t("Rows and columns are reordered so similar ones sit together, joined by the trees at the side and top (Ward's method on standardized values).")
                          : t("Each column is shaded on its own scale, light for its lowest value and dark for its highest.")
                        : t("Up to eight variables. Tick the ones to show.")}
                    </p>
                  </>
                );
              }
              if (o.style === "ternary")
                return (
                  <>
                    {pick(t("Top corner"), "x", nums, nums[0])}
                    {pick(t("Bottom left corner"), "y", nums, nums[1])}
                    {pick(t("Bottom right corner"), "z", nums, nums[2])}
                    {group}
                    <p className="hint">{t("Each row's three values are scaled to add to 100%, so they should be parts of one whole.")}</p>
                  </>
                );
              if (o.style === "scatter3d")
                return (
                  <>
                    {pick("X", "x", nums, nums[0])}
                    {pick("Y", "y", nums, nums[1])}
                    {pick("Z", "z", nums, nums[2])}
                    {group}
                    <label className="field inline">
                      <span>{t("Turn")}</span>
                      <input type="range" min={-180} max={180} step={5} value={m.yaw ?? 35} onChange={(e) => setM({ yaw: +e.target.value })} aria-label={t("Turn")} />
                    </label>
                    <label className="field inline">
                      <span>{t("Tilt")}</span>
                      <input type="range" min={0} max={90} step={5} value={m.pitch ?? 20} onChange={(e) => setM({ pitch: +e.target.value })} aria-label={t("Tilt")} />
                    </label>
                    <p className="hint">{t("Turn and tilt to see the cloud of points from another side.")}</p>
                  </>
                );
              if (o.style === "contour")
                return (
                  <>
                    {pick("X", "x", nums, nums[0])}
                    {pick("Y", "y", nums, nums[1])}
                    {pick(t("Shaded value"), "z", nums, nums[2])}
                    <label className="field inline">
                      <span>{t("Bands")}</span>
                      <input type="number" min={3} max={14} value={m.bands ?? 8} onChange={(e) => setM({ bands: Math.max(3, Math.min(14, +e.target.value || 8)) })} />
                    </label>
                    <p className="hint">{t("Scattered points are spread onto a grid by inverse distance weighting; a full grid of X and Y is used as it is.")}</p>
                  </>
                );
              return (
                <>
                  {cats.length ? pick(t("Places"), "region", cats, cats[0]) : <p className="hint">{t("Add a text column of state or country names.")}</p>}
                  {pick(t("Shade by"), "value", nums, nums[0])}
                  <label className="field inline">
                    <span>{t("Map")}</span>
                    <select value={m.map ?? ""} onChange={(e) => setM({ map: e.target.value === "" ? undefined : (e.target.value as "us" | "world") })}>
                      <option value="">{t("Automatic")}</option>
                      <option value="us">{t("US states")}</option>
                      <option value="world">{t("World countries")}</option>
                    </select>
                  </label>
                  <p className="hint">{t("Names or two-letter codes for states; names for countries. Places listed more than once are shaded by their mean.")}</p>
                </>
              );
            })()}
          </fieldset>
        )}
        {o.style === "volcano" && k === "multi" && (
          <fieldset data-tab="data">
            <legend>{t("Volcano")}</legend>
            {(() => {
              const cur = { fc: 0, p: 1, fcCut: 1, pCut: 0.05, ...o.volcano };
              const pick = (key: "fc" | "p", label: string) => (
                <label className="field inline">
                  <span>{label}</span>
                  <select value={cur[key]} onChange={(e) => set({ volcano: { ...cur, [key]: +e.target.value } })}>
                    {table.datasets.map((d, i) => (
                      <option key={d.id} value={i}>
                        {d.title || t("Variable {n}", { n: i + 1 })}
                      </option>
                    ))}
                  </select>
                </label>
              );
              return (
                <>
                  {pick("fc", t("Change"))}
                  {pick("p", t("P value"))}
                  <label className="field inline">
                    <span>{t("Notable change of at least")}</span>
                    <input type="number" min="0" step="any" value={cur.fcCut} onChange={(e) => e.target.value !== "" && +e.target.value >= 0 && set({ volcano: { ...cur, fcCut: +e.target.value } }, `vfc-${graph.id}`)} />
                  </label>
                  <label className="field inline">
                    <span>{t("with P below")}</span>
                    <input type="number" min="0" max="1" step="any" value={cur.pCut} onChange={(e) => e.target.value !== "" && +e.target.value > 0 && +e.target.value <= 1 && set({ volcano: { ...cur, pCut: +e.target.value } }, `vp-${graph.id}`)} />
                  </label>
                  <p className="hint">{t("Enter the change as log2 fold change (1 means doubled). Rows above both cut-offs are marked up or down; the dashed lines show the cut-offs.")}</p>
                </>
              );
            })()}
          </fieldset>
        )}
        {!NO_ERROR_BARS.has(o.style) && hasErrorBars && (
          <fieldset data-tab="data">
            <legend>{t("Error bars")}</legend>
            <Seg<ErrorBarKind>
              label={t("Error bars")}
              value={o.errorBar}
              onChange={(v) => set({ errorBar: v })}
              options={[
                { v: "sd", label: msg("SD") },
                { v: "sem", label: msg("SEM") },
                { v: "ci95", label: msg("95% CI") },
                { v: "none", label: msg("None") },
              ]}
            />
            {isXY && o.errorBar === "none" && !isSummary(table) && (
              <p className="hint">
                {t("With no error bars, every replicate is plotted.")}
              </p>
            )}
            {isSummary(table) &&
              !Y_FORMATS[table.yFormat as Exclude<YFormat, "replicates">]
                .hasN &&
              o.errorBar !== "none" && (
                <p className="hint">
                  {t("This table has no n, so error bars show the error values as entered.")}
                </p>
              )}
          </fieldset>
        )}

        {(hasLines(graph, table) || hasErrorBarsDrawn(graph, table)) && (
          <fieldset data-tab="graph" data-section="lines">
            <legend>{t("Lines and error bars")}</legend>
            {hasLines(graph, table) && (
              <>
                <label className="field">
                  <span>{t("Line thickness")}</span>
                  <select value={o.lineWidth ?? 1.1} onChange={(e) => set({ lineWidth: +e.target.value === 1.1 ? undefined : +e.target.value })}>
                    {!LINE_WIDTHS.includes(o.lineWidth ?? 1.1) && <option value={o.lineWidth ?? 1.1}>{o.lineWidth ?? 1.1} pt</option>}
                    {[...new Set([...LINE_WIDTHS, 1.1])].sort((a, b) => a - b).map((w) => (
                      <option key={w} value={w}>{w} pt</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>{t("Line pattern")}</span>
                  <select value={o.lineDash ?? "solid"} onChange={(e) => set({ lineDash: e.target.value === "solid" ? undefined : (e.target.value as LineDash) })}>
                    {LINE_DASHES.map((d) => (
                      <option key={d.id} value={d.id}>{t(d.label)}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {hasErrorBarsDrawn(graph, table) && (
              <>
                <label className="field">
                  <span>{t("Error bar thickness")}</span>
                  <select value={o.errorWidth ?? 0.8} onChange={(e) => set({ errorWidth: +e.target.value === 0.8 ? undefined : +e.target.value })}>
                    {[...new Set([...LINE_WIDTHS, 0.8])].sort((a, b) => a - b).map((w) => (
                      <option key={w} value={w}>{w} pt</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>{t("Error bar caps")}</span>
                  <select value={o.capWidth ?? ""} onChange={(e) => set({ capWidth: e.target.value === "" ? undefined : +e.target.value })}>
                    <option value="">{t("Automatic")}</option>
                    {CAP_WIDTHS.map((w) => (
                      <option key={w} value={w}>{w === 0 ? t("None") : `${w} pt`}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <p className="hint">{t("These apply to every data set. Right-click a data set to set its own.")}</p>
          </fieldset>
        )}
        {(isXY || isColumn) && !isSummary(table) && table.datasets.some((d) => d.excluded?.some((r) => r?.some(Boolean))) && (
          <label data-tab="data" className="check">
            <input type="checkbox" checked={o.showExcluded !== false} onChange={(e) => set({ showExcluded: e.target.checked ? undefined : false })} />
            {t("Show excluded values, faded")}
          </label>
        )}
        {(isColumn || isXY || k === "grouped") && !isSummary(table) && !NO_POINTS.has(o.style) && (
          <label data-tab="data" className="check">
            <input
              type="checkbox"
              checked={o.showPoints}
              onChange={(e) => set({ showPoints: e.target.checked })}
            />
            {isXY
              ? t("Show replicates when error bars are off")
              : t("Show every value")}
          </label>
        )}
        {(isColumn || isXY || isGrouped) && !["heatmap", "bubble", "volcano", "splom", "parallel", "cellplot", "ternary", "scatter3d", "contour", "map"].includes(o.style) && (
          <label data-tab="graph" className="check">
            <input
              type="checkbox"
              checked={o.yFromZero}
              onChange={(e) => set({ yFromZero: e.target.checked })}
            />
            {t("Start the Y axis at zero")}
          </label>
        )}
        {isXY && !table.xDate && (
          <label data-tab="graph" className="check">
            <input
              type="checkbox"
              checked={!!o.xLog}
              onChange={(e) => set({ xLog: e.target.checked })}
            />
            {t("Logarithmic X axis")}
          </label>
        )}
        {isXY && table.xErr && (
          <label data-tab="data" className="check">
            <input type="checkbox" checked={o.xErrorBars !== false} onChange={(e) => set({ xErrorBars: e.target.checked })} />
            {t("Show X error bars")}
          </label>
        )}

        <fieldset data-tab="graph" data-section="titles">
          <legend>{t("Titles")}</legend>
          <label className="field">
            <span>{t("Graph")}</span>
            <RichField data-field="graph-title" value={o.title} onValue={(v) => set({ title: v }, `t-${graph.id}`)} />
          </label>
          <label className="field">
            <span>{t("Y axis")}</span>
            <RichField data-field="y-title" value={o.yTitle} placeholder={t("e.g. Dry weight (g)")} onValue={(v) => set({ yTitle: v }, `y-${graph.id}`)} />
          </label>
          {isXY && table.datasets.some((d) => o.series?.[d.id]?.rightAxis) && (
            <label className="field">
              <span>{t("Right Y axis")}</span>
              <RichField data-field="y2-title" value={o.y2Title ?? ""} onValue={(v) => set({ y2Title: v }, `y2-${graph.id}`)} />
            </label>
          )}
          <label className="field">
            <span>{t("X axis")}</span>
            <RichField data-field="x-title" value={o.xTitle} onValue={(v) => set({ xTitle: v }, `x-${graph.id}`)} />
          </label>
          {((o.moved && Object.keys(o.moved).length > 0) || o.legendMoved) && (
            <button type="button" className="btn ghost small" onClick={() => set({ moved: undefined, legendMoved: undefined })}>
              {t("Put moved labels back in place")}
            </button>
          )}
          <p className="hint">{t("Drag the title, legend, axis titles, brackets and other labels on the graph to move them. Double-click a title or a legend entry to type in place. Select part of a title and use the B, I, x² and x₂ buttons (or Ctrl+B, Ctrl+I, Ctrl+. and Ctrl+,) for bold, italic, superscript and subscript.")}</p>
        </fieldset>

        <fieldset data-tab="graph" data-section="axes">
          <legend>{t("Axes and text")}</legend>
          {k !== "parts" && k !== "survival" && (
            <div className="size-row">
              <label className="field">
                <span>{t("Y minimum")}</span>
                <input
                  data-field="y-min"
                  type="number"
                  placeholder={t("Auto")}
                  value={o.yMin ?? ""}
                  onChange={(e) =>
                    set(
                      { yMin: e.target.value === "" ? null : +e.target.value },
                      `ymin-${graph.id}`,
                    )
                  }
                />
              </label>
              <label className="field">
                <span>{t("Y maximum")}</span>
                <input
                  type="number"
                  placeholder={t("Auto")}
                  value={o.yMax ?? ""}
                  onChange={(e) =>
                    set(
                      { yMax: e.target.value === "" ? null : +e.target.value },
                      `ymax-${graph.id}`,
                    )
                  }
                />
              </label>
            </div>
          )}
          {k !== "parts" && k !== "survival" && (
            <div className="size-row">
              <label className="field">
                <span>{t("Y tick every")}</span>
                <input
                  type="number"
                  min={0}
                  placeholder={t("Auto")}
                  disabled={!!o.yLog}
                  value={o.yStep ?? ""}
                  onChange={(e) =>
                    set(
                      { yStep: e.target.value === "" || +e.target.value <= 0 ? null : +e.target.value },
                      `ystep-${graph.id}`,
                    )
                  }
                />
              </label>
              <label className="check field-check">
                <input
                  type="checkbox"
                  checked={!!o.yLog}
                  onChange={(e) => set({ yLog: e.target.checked })}
                />
                {t("Log Y")}
              </label>
            </div>
          )}
          {isXY && table.xDate && (
            <div className="size-row">
              {(["xMin", "xMax"] as const).map((key) => (
                <label className="field" key={key}>
                  <span>{key === "xMin" ? "First date" : "Last date"}</span>
                  <input
                    type="date"
                    value={o[key] == null ? "" : formatDate(o[key]!, "date")}
                    onChange={(e) => set({ [key]: e.target.value ? parseDate(e.target.value)?.days ?? null : null }, `${key}-${graph.id}`)}
                  />
                </label>
              ))}
            </div>
          )}
          {isXY && !table.xDate && (
            <div className="size-row three">
              <label className="field">
                <span>{t("X minimum")}</span>
                <input
                  data-field="x-min"
                  type="number"
                  placeholder={t("Auto")}
                  disabled={!!o.xLog}
                  value={o.xMin ?? ""}
                  onChange={(e) => set({ xMin: e.target.value === "" ? null : +e.target.value }, `xmin-${graph.id}`)}
                />
              </label>
              <label className="field">
                <span>{t("X maximum")}</span>
                <input
                  type="number"
                  placeholder={t("Auto")}
                  disabled={!!o.xLog}
                  value={o.xMax ?? ""}
                  onChange={(e) => set({ xMax: e.target.value === "" ? null : +e.target.value }, `xmax-${graph.id}`)}
                />
              </label>
              <label className="field">
                <span>{t("X tick every")}</span>
                <input
                  type="number"
                  min={0}
                  placeholder={t("Auto")}
                  disabled={!!o.xLog}
                  value={o.xStep ?? ""}
                  onChange={(e) => set({ xStep: e.target.value === "" || +e.target.value <= 0 ? null : +e.target.value }, `xstep-${graph.id}`)}
                />
              </label>
            </div>
          )}
          {o.yLog && (
            <p className="hint">{t("A log axis needs every value above zero; otherwise the axis stays linear.")}</p>
          )}
          {(isColumn || isGrouped || isXY) && !["histogram", "forest", "hbar", "heatmap", "bubble", "volcano", "splom", "parallel", "cellplot", "ternary", "scatter3d", "contour", "map"].includes(o.style) && (
            <div data-section="y-break">
              <label className="check">
                <input
                  type="checkbox"
                  checked={!!o.yBreak}
                  disabled={!!o.yLog}
                  onChange={(e) => set({ yBreak: e.target.checked ? suggestBreak(table) : null })}
                />
                {t("Break the Y axis")}
              </label>
              {o.yBreak && (
                <div className="size-row three">
                  <label className="field">
                    <span>{t("Leave out from")}</span>
                    <input
                      type="number"
                      data-field="break-from"
                      value={o.yBreak.from}
                      onChange={(e) => e.target.value !== "" && set({ yBreak: { ...o.yBreak!, from: +e.target.value } }, `brk-${graph.id}`)}
                    />
                  </label>
                  <label className="field">
                    <span>{t("to")}</span>
                    <input
                      type="number"
                      value={o.yBreak.to}
                      onChange={(e) => e.target.value !== "" && set({ yBreak: { ...o.yBreak!, to: +e.target.value } }, `brk-${graph.id}`)}
                    />
                  </label>
                  <label className="field">
                    <span>{t("Lower part")}</span>
                    <select
                      value={o.yBreak.lowerShare ?? 0.66}
                      onChange={(e) => set({ yBreak: { ...o.yBreak!, lowerShare: +e.target.value } })}
                    >
                      <option value={0.33}>{t("One third")}</option>
                      <option value={0.5}>{t("Half")}</option>
                      <option value={0.66}>{t("Two thirds")}</option>
                      <option value={0.8}>{t("Most")}</option>
                    </select>
                  </label>
                </div>
              )}
            </div>
          )}
          {k !== "parts" && k !== "survival" && (
            <div className="axis-custom">
              <button type="button" className="btn ghost small" onClick={() => setAxisDlg("y")}>
                {t("Custom Y axis…")}
              </button>
              {(isXY ? !table.xDate : isColumn && !["histogram", "forest", "hbar", "heatmap", "bubble", "volcano", "splom", "parallel", "cellplot", "ternary", "scatter3d", "contour", "map"].includes(o.style)) && (
                <button type="button" className="btn ghost small" onClick={() => setAxisDlg("x")}>
                  {isXY ? t("Custom X axis…") : t("X axis labels…")}
                </button>
              )}
              {(o.yTicks?.length || o.xTicks?.length || o.xLabels) && <span className="hint">{t("Custom ticks or labels are on.")}</span>}
            </div>
          )}
          <FontFields o={o} set={set} graphId={graph.id} />
          {k !== "parts" && (
            <label className="field">
              <span>{t("Axis numbers")}</span>
              <select
                data-field="num-format"
                value={o.numFormat ?? "auto"}
                onChange={(e) => set({ numFormat: e.target.value as "auto" | "thousands" | "sci" })}
              >
                <option value="auto">{t("Plain (12500)")}</option>
                <option value="thousands">{t("Thousands separators (12,500)")}</option>
                <option value="sci">{t("Scientific (1.25×10⁴)")}</option>
              </select>
            </label>
          )}
          {k !== "parts" && !["map", "ternary", "scatter3d", "heatmap", "cellplot", "splom", "parallel"].includes(o.style) && (
            <AxisLookFields o={o} set={set} xy={isXY} />
          )}
          {k !== "parts" && k !== "contingency" && (
            <div className="field">
              <span>{t("Marker size")}</span>
              <Seg<string>
                label={t("Marker size")}
                value={String(o.markerScale ?? 1)}
                onChange={(v) => set({ markerScale: +v })}
                options={[
                  { v: "0.7", label: msg("Small") },
                  { v: "1", label: msg("Medium") },
                  { v: "1.5", label: msg("Large") },
                ]}
              />
            </div>
          )}
          {(isXY || isGrouped || k === "survival") &&
            table.datasets.length > 1 && (
              <div data-section="legend">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={o.legend !== false}
                    onChange={(e) => set({ legend: e.target.checked })}
                  />
                  {t("Show the legend")}
                </label>
                {o.legend !== false && (
                  <Seg<string>
                    label={t("Legend position")}
                    value={o.legendPos ?? "right"}
                    onChange={(v) => set({ legendPos: v as "right" | "top" })}
                    options={[
                      { v: "right", label: msg("Right") },
                      { v: "top", label: msg("Above") },
                    ]}
                  />
                )}
                {o.legend !== false && (
                  <div className="axis-look-row legend-look">
                    <label className="check">
                      <input type="checkbox" checked={!!o.legendLook?.frame} onChange={(e) => set({ legendLook: legendPatch(o, { frame: e.target.checked }) })} />
                      {t("Box round the legend")}
                    </label>
                    {o.legendPos !== "top" && (
                      <label className="field">
                        <span>{t("Legend columns")}</span>
                        <select data-field="legend-columns" value={String(o.legendLook?.columns ?? 1)} onChange={(e) => set({ legendLook: legendPatch(o, { columns: +e.target.value === 1 ? undefined : +e.target.value }) })}>
                          {[1, 2, 3, 4].map((n) => (
                            <option key={n} value={n}>{n}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    <label className="field">
                      <span>{t("Legend text size")}</span>
                      <select data-field="legend-pt" value={String(o.legendLook?.pt ?? "")} onChange={(e) => set({ legendLook: legendPatch(o, { pt: e.target.value ? +e.target.value : undefined }) })}>
                        <option value="">{t("Same as the graph")}</option>
                        {TEXT_SIZES.map((pt) => (
                          <option key={pt} value={pt}>{`${pt} pt`}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
              </div>
            )}
        </fieldset>

        {k !== "parts" && (
          <fieldset data-tab="data" data-section="datasets">
            <legend>{t("Data sets")}</legend>
            {table.datasets.map((ds, i) => {
              const st = seriesStyle(graph, table, i);
              const usedShapes = table.datasets.map((_, j) => (j !== i && !seriesStyle(graph, table, j).hidden ? seriesStyle(graph, table, j).shape : null));
              const markers = k === "xy" || (o.showPoints && o.style !== "box" && k !== "survival" && k !== "contingency");
              return (
                <div className="ds-row" key={ds.id}>
                  <span className="ds-swatch" style={{ background: st.color }} aria-hidden />
                  <span className="ds-name" title={ds.title}>{ds.title || t("Data set {n}", { n: i + 1 })}</span>
                  <ColorSwatches
                    field={`ds-${i}`}
                    label={t("Color of {name}", { name: ds.title })}
                    current={st.color}
                    own={!!o.series?.[ds.id]?.color}
                    palette={colorFor(o.palette, i)}
                    onPick={(c) => setSeries(i, { color: c })}
                  />
                  {markers && (
                    <ShapeButtons
                      label={t("Marker shape of {name}", { name: ds.title })}
                      current={st.shape}
                      color={st.color}
                      open={st.open}
                      used={usedShapes}
                      onPick={(sh) => setSeries(i, { shape: sh === SHAPES[i % SHAPES.length] ? undefined : sh })}
                    />
                  )}
                  {markers && (
                    <label className="check mini" title={t("Open (outlined) markers")}>
                      <input type="checkbox" checked={st.open} onChange={(e) => setSeries(i, { open: e.target.checked })} />
                      {t("Open")}
                    </label>
                  )}
                  {(o.style === "bar" || o.style === "stacked") && (
                    <select
                      aria-label={t("Fill of {name}", { name: ds.title })}
                      value={o.series?.[ds.id]?.pattern ?? ""}
                      onChange={(e) => setSeries(i, { pattern: (e.target.value || undefined) as SeriesStyle["pattern"] })}
                    >
                      <option value="">{t("Solid fill")}</option>
                      <option value="hatch">{t("Hatched")}</option>
                      <option value="crosshatch">{t("Cross-hatched")}</option>
                      <option value="dots">{t("Dotted")}</option>
                    </select>
                  )}
                  {isXY && table.datasets.length > 1 && (
                    <label className="check mini" title={t("Draw this data set against a second Y axis on the right")}>
                      <input type="checkbox" checked={!!o.series?.[ds.id]?.rightAxis} onChange={(e) => setSeries(i, { rightAxis: e.target.checked })} />
                      {t("Right axis")}
                    </label>
                  )}
                  <label className="check mini" title={t("Leave this data set off the graph")}>
                    <input
                      type="checkbox"
                      checked={!st.hidden}
                      disabled={!st.hidden && table.datasets.filter((_, j) => !seriesStyle(graph, table, j).hidden).length <= 1}
                      onChange={(e) => setSeries(i, { hidden: !e.target.checked })}
                    />
                    {t("Show")}
                  </label>
                </div>
              );
            })}
            <p className="hint">{t("Every data set keeps its own marker shape, so the sets stay apart in grey print too. Pick colors under Colors.")}</p>
          </fieldset>
        )}

        <fieldset data-tab="graph" data-section="colors">
          <legend>{t("Colors")}</legend>
          <PalettePicker graph={graph} table={table} set={(p) => set(p)} />
        </fieldset>

        {isColumn ? (
          <fieldset data-tab="analysis" data-section="significance">
            <legend>{t("Comparison brackets (significance)")}</legend>
            <p className="hint lead">{t("Lines over pairs of groups that a test found different. Stars show how sure: * P < 0.05, ** P < 0.01, *** P < 0.001.")}</p>
            {related.some((a) => draws(a.type) === "comparisons") ? (
              <label className="field">
                <span>{t("Brackets from")}</span>
                <select
                  value={o.comparisonsFrom ?? ""}
                  onChange={(e) =>
                    set({ comparisonsFrom: e.target.value || null })
                  }
                >
                  <option value="">{t("No brackets")}</option>
                  {related
                    .filter((a) => draws(a.type) === "comparisons")
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </select>
              </label>
            ) : quick ? (
              <div className="field">
                <button type="button" className="btn primary small" onClick={() => runQuickTest(graph, source)}>
                  {t("Run {test} and add brackets", { test: t(quick.name) })}
                </button>
                <span className="hint">{t(quick.why)}</span>
              </div>
            ) : (
              <p className="hint">{t("Brackets need at least two data sets.")}</p>
            )}
            <label className="check">
              <input
                type="checkbox"
                checked={o.showNs}
                onChange={(e) => set({ showNs: e.target.checked })}
              />
              {t("Also mark non-significant pairs (ns)")}
            </label>
            {o.comparisonsFrom && (
              <div className="field">
                <span>{t("Label brackets with")}</span>
                <Seg<string>
                  label={t("Bracket labels")}
                  value={o.pLabel ?? "stars"}
                  onChange={(v) => set({ pLabel: v as "stars" | "p" })}
                  options={[
                    { v: "stars", label: msg("Stars") },
                    { v: "p", label: msg("P values") },
                  ]}
                />
              </div>
            )}
            {(o.hiddenPairs?.length ?? 0) > 0 && (
              <button className="btn ghost small" onClick={() => set({ hiddenPairs: [] })}>
                {o.hiddenPairs!.length > 1 ? t("Show {n} hidden comparisons", { n: o.hiddenPairs!.length }) : t("Show 1 hidden comparison")}
              </button>
            )}
            {o.comparisonsFrom && <p className="hint">{t("Right-click a bracket to hide it.")}</p>}
          </fieldset>
        ) : isXY ? (
          <fieldset data-tab="analysis">
            <legend>{t("Fitted curve")}</legend>
            <label className="field">
              <span>{t("Draw the curve from")}</span>
              <select
                value={o.fitFrom ?? ""}
                onChange={(e) => set({ fitFrom: e.target.value || null })}
              >
                <option value="">{t("None")}</option>
                {related
                  .filter((a) => draws(a.type) === "curve")
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </label>
            {o.fitFrom && (
              <>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={!!o.fitEquation}
                    onChange={(e) => set({ fitEquation: e.target.checked })}
                  />
                  {t("Show the equation and R²")}
                </label>
                <label className="check">
                  <input type="checkbox" checked={!!o.lineWithFit} onChange={(e) => set({ lineWithFit: e.target.checked, ...(e.target.checked && o.style === "points" ? { style: "points-line" as const } : {}) })} />
                  {t("Also connect the data points")}
                </label>
                {fitOut?.curves?.some((c) => c.band) && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!!o.fitBand}
                      onChange={(e) => set({ fitBand: e.target.checked })}
                    />
                    {t("Shade the 95% confidence band")}
                  </label>
                )}
              </>
            )}
          </fieldset>
        ) : null}

        <fieldset data-tab="graph" data-section="notes">
          <legend>{t("Text and arrows")}</legend>
          {notes.map((n) => (
            <div className="note-row" key={n.id}>
              <RichField data-field={`note-${n.id}`} aria-label={t("Text")} value={n.text} onValue={(v) => setNote(n.id, { text: v }, `note-${n.id}`)} />
              <label className="check mini">
                <input type="checkbox" checked={!!n.bold} onChange={(e) => setNote(n.id, { bold: e.target.checked })} />
                {t("Bold")}
              </label>
              <label className="check mini">
                <input
                  type="checkbox"
                  checked={!!n.arrow}
                  onChange={(e) =>
                    setNote(n.id, { arrow: e.target.checked ? { x: Math.min(0.95, n.x + 0.1), y: Math.min(0.95, n.y + 0.15) } : undefined })
                  }
                />
                {t("Arrow")}
              </label>
              <button className="mini-btn" aria-label={t("Delete “{name}”", { name: n.text })} onClick={() => setNote(n.id, null)}>
                {t("Delete")}
              </button>
            </div>
          ))}
          <button className="btn small" onClick={() => addNote()}>
            {t("Add text")}
          </button>
          <p className="hint">{t("Drag text, or an arrow's tip, on the graph to move it. Right-click the graph to add text where you click.")}</p>
        </fieldset>

        <fieldset data-tab="graph" data-section="size">
          <legend>{t("Size (mm)")}</legend>
          <div className="size-row">
            <label className="field">
              <span>{t("Width")}</span>
              <input
                type="number"
                min={30}
                max={250}
                value={o.widthMm}
                onChange={(e) =>
                  set(
                    {
                      widthMm: Math.max(
                        30,
                        Math.min(250, +e.target.value || 30),
                      ),
                    },
                    `w-${graph.id}`,
                  )
                }
              />
            </label>
            <label className="field">
              <span>{t("Height")}</span>
              <input
                type="number"
                min={30}
                max={250}
                value={o.heightMm}
                onChange={(e) =>
                  set(
                    {
                      heightMm: Math.max(
                        30,
                        Math.min(250, +e.target.value || 30),
                      ),
                    },
                    `h-${graph.id}`,
                  )
                }
              />
            </label>
          </div>
          {plotMm && (
            <div className="size-row">
              <label className="field">
                <span>{t("Plot area width")}</span>
                <input type="number" min={10} step={1} value={plotMm.w} onChange={(e) => +e.target.value >= 10 && resizePlotTo(+e.target.value, plotMm.h)} />
              </label>
              <label className="field">
                <span>{t("Plot area height")}</span>
                <input type="number" min={10} step={1} value={plotMm.h} onChange={(e) => +e.target.value >= 10 && resizePlotTo(plotMm.w, +e.target.value)} />
              </label>
            </div>
          )}
          <div className="size-presets" role="group" aria-label={t("Journal widths")}>
            {WIDTH_SNAPS.map((p) => (
              <button
                key={p.mm}
                type="button"
                className={o.widthMm === p.mm ? "on" : ""}
                aria-pressed={o.widthMm === p.mm}
                onClick={() => {
                  const h = lockAspect ? Math.max(30, Math.min(250, Math.round((o.heightMm * p.mm) / o.widthMm))) : o.heightMm;
                  resizeTo(p.mm, h);
                }}
              >
                <b>{p.mm} mm</b>
                <span>{t(p.label)}</span>
              </button>
            ))}
          </div>
          <div className="size-opts">
            <span>{t("Corners")}</span>
            <Seg<"lock" | "free">
              label={t("Dragging a corner")}
              value={lockAspect ? "lock" : "free"}
              onChange={(v) => setLockAspect(v === "lock")}
              options={[
                { v: "free", label: msg("Move freely") },
                { v: "lock", label: msg("Keep shape") },
              ]}
            />
            <span>{t("Text")}</span>
            <Seg<"keep" | "scale">
              label={t("Text when resizing")}
              value={scaleText ? "scale" : "keep"}
              onChange={(v) => setScaleText(v === "scale")}
              options={[
                { v: "keep", label: t("Stays {n} pt", { n: o.fontPt ?? 8 }) },
                { v: "scale", label: msg("Scales") },
              ]}
            />
          </div>
          <p className="hint">
            {t("Click an empty part of the graph to show its handles, then drag a corner or side. Hold Shift to switch between moving freely and keeping the shape for one drag, and Alt to turn off snapping to journal widths. Right-click › Size › Make square squares the plot area. Click empty space inside the axes to resize only the plot area; the labels keep their size and the graph grows around it.")}
          </p>
        </fieldset>
      </aside>
    </div>
  );
});

/** Axis line thickness and color, tick direction, gridlines, a frame round the plot and its background. */
function AxisLookFields({ o, set, xy }: { o: GraphOptions; set: (patch: Partial<GraphOptions>, key?: string) => void; xy: boolean }) {
  const t = useT();
  const a = o.axisLook ?? {};
  const patch = (p: Partial<AxisLook>) => {
    const next: AxisLook = { ...a, ...p };
    for (const key of Object.keys(next) as (keyof AxisLook)[]) if (next[key] === undefined || next[key] === false) delete next[key];
    set({ axisLook: Object.keys(next).length ? next : undefined }, "axisLook");
  };
  return (
    <div className="axis-look" data-section="axis-look" data-learn="axis-look">
      <div className="axis-look-row">
        <label className="field">
          <span>{t("Axis thickness")}</span>
          <select data-field="axis-width" value={String(a.width ?? 0.8)} onChange={(e) => patch({ width: +e.target.value === 0.8 ? undefined : +e.target.value })}>
            {[0.5, 0.8, 1, 1.5, 2, 3].map((w) => (
              <option key={w} value={String(w)}>{`${w} pt`}</option>
            ))}
          </select>
        </label>
        <label className="field axis-color">
          <span>{t("Axis color")}</span>
          <input type="color" aria-label={t("Axis color")} value={a.color ?? "#000000"} onChange={(e) => patch({ color: e.target.value.toLowerCase() === "#000000" ? undefined : e.target.value })} />
        </label>
      </div>
      <div className="field">
        <span>{t("Tick marks")}</span>
        <Seg<string>
          label={t("Tick marks")}
          value={a.ticks ?? "out"}
          onChange={(v) => patch({ ticks: v === "out" ? undefined : (v as AxisLook["ticks"]) })}
          options={[
            { v: "out", label: msg("Out") },
            { v: "in", label: msg("In") },
            { v: "cross", label: msg("Across") },
            { v: "none", label: msg("None") },
          ]}
        />
      </div>
      <label className="check">
        <input type="checkbox" checked={!!a.grid} onChange={(e) => patch({ grid: e.target.checked })} />
        {t("Gridlines across the plot")}
      </label>
      {xy && (
        <label className="check">
          <input type="checkbox" checked={!!a.xGrid} onChange={(e) => patch({ xGrid: e.target.checked })} />
          {t("Gridlines up the plot")}
        </label>
      )}
      <label className="check">
        <input type="checkbox" checked={!!a.frame} onChange={(e) => patch({ frame: e.target.checked })} />
        {t("Frame round the plot")}
      </label>
      <div className="axis-look-row">
        <label className="field axis-color">
          <span>{t("Plot background")}</span>
          <input type="color" aria-label={t("Plot background")} value={a.background ?? "#ffffff"} onChange={(e) => patch({ background: e.target.value.toLowerCase() === "#ffffff" ? undefined : e.target.value })} />
        </label>
        {a.background && (
          <button type="button" className="btn ghost small" onClick={() => patch({ background: undefined })}>
            {t("No background")}
          </button>
        )}
      </div>
    </div>
  );
}
