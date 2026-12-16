/**
 * The screen-only layer over a graph that shows what is selected and what the pointer is
 * over: a soft halo on the drawn part itself, a plain outline, a name tag on hover that says
 * what dragging and double-clicking do,
 * and for one point a small card with its value and a way to its cell in the data table.
 * Nothing here is part of the svg, so exports never include it.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { partCaps, selName, selSelector, type GraphSel } from "../graph/selection";
import { msg, t, useT } from "../i18n";
import { pointCell, seriesStyle } from "../menu/graphMenus";
import { uiScale } from "../ui/zoom";
import { richKey } from "./RichField";
import { HANDLES, resizeBy, resizePlotBy, widthLabel, type Handle, type ResizeResult } from "../graph/resize";
import { letter } from "../model/factory";
import type { DataTable, Graph } from "../model/types";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SelLayer {
  style: ReactNode;
  sel: Box | null;
  hover: Box | null;
}

/** Union of the elements' boxes, relative to the container, in its own (unscaled) pixels. */
function measure(root: HTMLElement, selector: string): Box | null {
  const svg = root.querySelector("svg");
  if (!svg) return null;
  const els = selector === ":root" ? [svg] : [...svg.querySelectorAll(selector)];
  if (!els.length) return null;
  const z = root.getBoundingClientRect();
  const s = uiScale();
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const el of els) {
    const q = el.getBoundingClientRect();
    if (!q.width && !q.height) continue;
    l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
  }
  if (!Number.isFinite(l)) return null;
  return { x: (l - z.left) / s, y: (t - z.top) / s, w: (r - l) / s, h: (b - t) / s };
}

/**
 * Measures the selection and hover boxes after every render that could move them, and on
 * resize. `deps` are the things that redraw the graph (its options, data and zoom).
 */
export function useSelectionLayer(rootRef: RefObject<HTMLElement | null>, sel: GraphSel | null, hover: GraphSel | null, deps: unknown[]): SelLayer {
  const [boxes, setBoxes] = useState<{ sel: Box | null; hover: Box | null }>({ sel: null, hover: null });
  const [tick, setTick] = useState(0);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const ro = new ResizeObserver(() => setTick((n) => n + 1));
    ro.observe(root);
    return () => ro.disconnect();
  }, [rootRef]);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const next = {
      sel: sel ? measure(root, selSelector(sel)) : null,
      hover: hover ? measure(root, selSelector(hover)) : null,
    };
    setBoxes((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, hover, tick, ...deps]);

  // The halo is drawn on the part itself through a stylesheet, so the drawing is untouched.
  const rules: string[] = [];
  if (hover && hover.el !== "graph" && !(sel && selSelector(sel) === selSelector(hover)))
    rules.push(`.graph-zoom svg :is(${selSelector(hover)}) { filter: drop-shadow(0 0 0.8px var(--sel-halo-soft)); }`);
  if (sel && sel.el !== "graph") rules.push(`.graph-zoom svg :is(${selSelector(sel)}) { filter: drop-shadow(0 0 0.9px var(--sel-halo)); }`);
  return { style: rules.length ? <style>{rules.join("\n")}</style> : null, sel: boxes.sel, hover: boxes.hover };
}

const PAD = 4;

/**
 * An outline around a part. Only the graph and its plot area get handles (see ResizeFrame),
 * because nothing else resizes: a part that can be dragged gets the move cursor instead, and
 * a part that can only be chosen gets the outline alone.
 */
function Frame({ box, kind, move, children }: { box: Box; kind: "sel" | "hover"; move?: boolean; children?: ReactNode }) {
  return (
    <div
      className={`sel-frame ${kind}${move ? " move" : ""}`}
      style={{ left: box.x - PAD, top: box.y - PAD, width: box.w + PAD * 2, height: box.h + PAD * 2 }}
      aria-hidden={kind === "hover" ? true : undefined}
    >
      {children}
    </div>
  );
}

/** What the pointer can do to a part, said on its hover tag. */
export function partHint(s: GraphSel): string {
  const c = partCaps(s);
  if (c.move && c.edit) return t("Drag to move, double-click to edit");
  if (c.move) return t("Drag to move");
  if (c.edit) return t("Double-click to edit");
  if (c.resize) return t("Click, then drag a handle to resize");
  return "";
}

function fmt(v: number) {
  return Math.abs(v) >= 1e5 || (v !== 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : v.toLocaleString(undefined, { maximumSignificantDigits: 6 });
}

/** Where a selected point came from in the table, and what to say about it. */
function pointInfo(t: DataTable, s: GraphSel): { cell: { ds: number; row: number; rep: number } | null; mean: boolean } {
  if (s.i === undefined || s.v === undefined) return { cell: null, mean: false };
  const c = pointCell(t, s.i, s.v, s.x);
  if (c) return { cell: { ds: s.i, row: c[0], rep: c[1] }, mean: false };
  // An XY point that is the mean of replicates: go to its row.
  const r = s.x !== undefined ? t.x.indexOf(s.x) : -1;
  return { cell: r >= 0 ? { ds: s.i, row: r, rep: 0 } : null, mean: true };
}

export function SelectionFrames({
  layer,
  sel,
  hover,
  table,
  graph,
  onShowInTable,
  resize,
}: {
  layer: SelLayer;
  sel: GraphSel | null;
  hover: GraphSel | null;
  table: DataTable;
  graph: Graph;
  onShowInTable: (cell: { ds: number; row: number; rep: number }) => void;
  resize?: ResizeProps;
}) {
  useT();
  const showHover = layer.hover && hover && !(sel && selSelector(sel) === selSelector(hover));
  const point = sel?.el === "point" && layer.sel ? pointInfo(table, sel) : null;
  const setTitle = sel?.i !== undefined ? table.datasets[sel.i]?.title || t("Data set {letter}", { letter: letter(sel.i) }) : "";
  const color = sel?.i !== undefined ? seriesStyle(graph, table, sel.i).color : undefined;
  return (
    <div className="sel-layer">
      {showHover && (
        <Frame box={layer.hover!} kind="hover">
          <span className="sel-tag">
            {selName(hover!, table)}
            {partHint(hover!) && <small>{partHint(hover!)}</small>}
          </span>
        </Frame>
      )}
      {sel && layer.sel && sel.el !== "graph" && !(sel.el === "plot" && resize?.plot) && <Frame box={layer.sel} kind="sel" move={partCaps(sel).move} />}
      {sel?.el === "graph" && layer.sel && resize && <ResizeFrame box={layer.sel} graph={graph} {...resize} plot={undefined} />}
      {sel?.el === "plot" && layer.sel && resize?.plot && <ResizeFrame key="plot" box={layer.sel} graph={graph} {...resize} plot={resize.plot} />}
      {point && sel && layer.sel && (
        <div className="sel-card" role="status" style={{ left: layer.sel.x + layer.sel.w / 2, top: layer.sel.y + layer.sel.h + PAD + 6 }}>
          <b>
            <i style={{ background: color }} aria-hidden />
            <span className="n">
              {setTitle}
              {sel.x !== undefined && <span>{`, X = ${fmt(sel.x)}`}</span>}
            </span>
          </b>
          <span className="v">{point.mean ? t("Mean {value}", { value: fmt(sel.v!) }) : fmt(sel.v!)}</span>
          {point.cell && (
            <small>
              {table.replicates > 1 && !point.mean ? t("Row {row}, replicate {rep}", { row: point.cell.row + 1, rep: point.cell.rep + 1 }) : t("Row {row}", { row: point.cell.row + 1 })}
              {"  "}
              <button type="button" onClick={() => onShowInTable(point.cell!)}>
                {t("Show in table")}
              </button>
            </small>
          )}
        </div>
      )}
    </div>
  );
}

export interface ResizeProps {
  /** Corner drags keep the shape; Shift flips this for one drag. */
  lock: boolean;
  /** Called once, on release, with the new size. */
  onCommit: (r: ResizeResult) => void;
  /** Called while dragging with the size so far, or null when the drag ends. */
  onLive?: (r: ResizeResult | null) => void;
  /** The plot area's size in mm, when it is the plot area that is chosen. */
  plot?: { w: number; h: number } | null;
}

/**
 * The whole graph selected: eight handles around it. Dragging one shows a dashed outline
 * of the new size anchored at the opposite side, with a live millimetre readout; the size
 * is applied on release, as one undo step.
 */
function ResizeFrame({ box, graph, lock, onCommit, onLive, plot }: { box: Box; graph: Graph } & Omit<ResizeProps, "plot"> & { plot?: { w: number; h: number } }) {
  // `shown` is the size of what the handles sit on: the graph, or only its plot area.
  const [drag, setDrag] = useState<{ h: Handle; r: ResizeResult; shown: { w: number; h: number } } | null>(null);
  const o = graph.options;
  const cur = plot ?? { w: o.widthMm, h: o.heightMm };
  const ppm = box.w / cur.w; // container pixels per millimetre
  const sizeBy = (h: Handle, dx: number, dy: number, lockNow: boolean, snap: boolean): { r: ResizeResult; shown: { w: number; h: number } } => {
    if (!plot) {
      const r = resizeBy(o.widthMm, o.heightMm, h, dx, dy, lockNow, snap);
      return { r, shown: { w: r.w, h: r.h } };
    }
    const r = resizePlotBy({ w: o.widthMm, h: o.heightMm }, plot, h, dx, dy, lockNow);
    return { r, shown: { w: r.plotW, h: r.plotH } };
  };
  const start = (h: Handle) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX;
    const y0 = e.clientY;
    const s = uiScale();
    let last: ResizeResult = { w: o.widthMm, h: o.heightMm };
    const move = (ev: PointerEvent) => {
      const next = sizeBy(h, (ev.clientX - x0) / s / ppm, (ev.clientY - y0) / s / ppm, ev.shiftKey ? !lock : lock, !ev.altKey);
      last = next.r;
      setDrag({ h, ...next });
      onLive?.(last);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      setDrag(null);
      onLive?.(null);
      if (last.w !== o.widthMm || last.h !== o.heightMm) onCommit(last);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const nudge = (h: Handle) => (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1;
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const v = d[e.key];
    if (!v) return;
    e.preventDefault();
    e.stopPropagation();
    const { r } = sizeBy(h, v[0], v[1], lock, false);
    if (r.w !== o.widthMm || r.h !== o.heightMm) onCommit(r);
  };
  const g = drag
    ? (() => {
        const w = drag.shown.w * ppm;
        const hh = drag.shown.h * ppm;
        const left = drag.h.includes("w") ? box.x + box.w - w : drag.h.includes("e") ? box.x : box.x + (box.w - w) / 2;
        const top = drag.h.includes("n") ? box.y + box.h - hh : drag.h.includes("s") ? box.y : box.y + (box.h - hh) / 2;
        return { left, top, w, hh };
      })()
    : null;
  const label = drag && !plot && (drag.r.snap ?? widthLabel(drag.r.w));
  const names: Record<Handle, string> = { n: msg("top"), s: msg("bottom"), e: msg("right"), w: msg("left"), ne: msg("top right"), nw: msg("top left"), se: msg("bottom right"), sw: msg("bottom left") };
  return (
    <>
      <div className="sel-frame sel resize" style={{ left: box.x, top: box.y, width: box.w, height: box.h }}>
        {HANDLES.map((h) => (
          <span
            key={h}
            className={`rz ${h}`}
            role="slider"
            tabIndex={0}
            aria-label={plot ? t("Resize the plot area from the {side}. Arrow keys change the size by 1 mm, Shift by 10 mm.", { side: t(names[h]) }) : t("Resize from the {side}. Arrow keys change the size by 1 mm, Shift by 10 mm.", { side: t(names[h]) })}
            aria-valuetext={t("{w} by {h} mm", { w: cur.w, h: cur.h })}
            onPointerDown={start(h)}
            onKeyDown={nudge(h)}
          />
        ))}
      </div>
      {g && (
        <>
          <div className="rz-ghost" style={{ left: g.left, top: g.top, width: g.w, height: g.hh }} />
          <div className="rz-readout" style={{ left: g.left + g.w, top: g.top + g.hh + 10 }}>
            {plot ? t("Plot {pw} × {ph} mm, graph {gw} × {gh}", { pw: drag!.shown.w, ph: drag!.shown.h, gw: drag!.r.w, gh: drag!.r.h }) : `${drag!.r.w} × ${drag!.r.h} mm${label ? ` · ${label}` : ""}`}
            {drag!.h.length === 2 && !lock && <span className="rz-tip"> · {t("Shift keeps the shape")}</span>}
          </div>
        </>
      )}
    </>
  );
}

/**
 * Typing in place: a text box laid over the title, an axis title, a legend entry or a text
 * label, in the same weight and about the same size. Enter keeps the text, Esc puts it back,
 * clicking elsewhere keeps it.
 */
export function InlineText({
  box,
  value,
  bold,
  vertical,
  onChange,
  onDone,
}: {
  box: Box;
  value: string;
  bold: boolean;
  vertical?: boolean;
  onChange: (v: string) => void;
  onDone: (keep: boolean) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const size = Math.max(11, Math.min(28, (vertical ? box.w : box.h) * 0.82));
  const w = Math.max(140, (vertical ? box.h : box.w) + 48);
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const finish = (keep: boolean) => {
    if (done.current) return;
    done.current = true;
    onDone(keep);
  };
  return (
    <input
      ref={ref}
      className="inline-text"
      aria-label={t("Edit text")}
      value={value}
      style={{ left: cx - w / 2, top: cy - size * 0.8, width: w, fontSize: size, fontWeight: bold ? 700 : 400 }}
      onChange={(e) => onChange(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (richKey(e, onChange)) return;
        if (e.key === "Enter") finish(true);
        if (e.key === "Escape") finish(false);
      }}
      onBlur={() => finish(true)}
    />
  );
}
