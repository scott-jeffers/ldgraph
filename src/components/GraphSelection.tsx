/**
 * The screen-only layer over a graph that shows what is selected and what the pointer is
 * over: a soft halo on the drawn part itself, a frame with corner marks, a name tag on hover,
 * and for one point a small card with its value and a way to its cell in the data table.
 * Nothing here is part of the svg, so exports never include it.
 */
import { useLayoutEffect, useState, type ReactNode, type RefObject } from "react";
import { selName, selSelector, type GraphSel } from "../graph/selection";
import { pointCell, seriesStyle } from "../menu/graphMenus";
import { uiScale } from "../ui/zoom";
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
  const els = [...svg.querySelectorAll(selector)];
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
  if (hover && !(sel && selSelector(sel) === selSelector(hover)))
    rules.push(`.graph-zoom svg :is(${selSelector(hover)}) { filter: drop-shadow(0 0 0.8px var(--sel-halo-soft)); }`);
  if (sel) rules.push(`.graph-zoom svg :is(${selSelector(sel)}) { filter: drop-shadow(0 0 0.9px var(--sel-halo)); }`);
  return { style: rules.length ? <style>{rules.join("\n")}</style> : null, sel: boxes.sel, hover: boxes.hover };
}

const PAD = 4;

function Frame({ box, kind, children }: { box: Box; kind: "sel" | "hover"; children?: ReactNode }) {
  return (
    <div
      className={`sel-frame ${kind}`}
      style={{ left: box.x - PAD, top: box.y - PAD, width: box.w + PAD * 2, height: box.h + PAD * 2 }}
      aria-hidden={kind === "hover" ? true : undefined}
    >
      {kind === "sel" && (
        <>
          <i className="nw" />
          <i className="ne" />
          <i className="sw" />
          <i className="se" />
        </>
      )}
      {children}
    </div>
  );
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
}: {
  layer: SelLayer;
  sel: GraphSel | null;
  hover: GraphSel | null;
  table: DataTable;
  graph: Graph;
  onShowInTable: (cell: { ds: number; row: number; rep: number }) => void;
}) {
  const showHover = layer.hover && hover && !(sel && selSelector(sel) === selSelector(hover));
  const point = sel?.el === "point" && layer.sel ? pointInfo(table, sel) : null;
  const setTitle = sel?.i !== undefined ? table.datasets[sel.i]?.title || `Data set ${letter(sel.i)}` : "";
  const color = sel?.i !== undefined ? seriesStyle(graph, table, sel.i).color : undefined;
  return (
    <div className="sel-layer">
      {showHover && (
        <Frame box={layer.hover!} kind="hover">
          <span className="sel-tag">{selName(hover!, table)}</span>
        </Frame>
      )}
      {sel && layer.sel && <Frame box={layer.sel} kind="sel" />}
      {point && sel && layer.sel && (
        <div className="sel-card" role="status" style={{ left: layer.sel.x + layer.sel.w / 2, top: layer.sel.y + layer.sel.h + PAD + 6 }}>
          <b>
            <i style={{ background: color }} aria-hidden />
            <span className="n">
              {setTitle}
              {sel.x !== undefined && <span>{`, X = ${fmt(sel.x)}`}</span>}
            </span>
          </b>
          <span className="v">{point.mean ? `Mean ${fmt(sel.v!)}` : fmt(sel.v!)}</span>
          {point.cell && (
            <small>
              Row {point.cell.row + 1}
              {table.replicates > 1 && !point.mean ? `, replicate ${point.cell.rep + 1}` : ""}
              {"  "}
              <button type="button" onClick={() => onShowInTable(point.cell!)}>
                Show in table
              </button>
            </small>
          )}
        </div>
      )}
    </div>
  );
}
