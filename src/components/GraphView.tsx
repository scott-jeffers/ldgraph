import { formatDate, parseDate } from "../model/dates";
import { useCanvasZoom } from "../ui/CanvasZoom";
import { forwardRef, useMemo, useRef, type ReactNode } from "react";
import { isSummary, Y_FORMATS } from "../model/summary";
import { useStore } from "../model/store";
import type {
  ColumnGraphStyle,
  DataTable,
  ErrorBarKind,
  Graph,
  YFormat,
  PaletteName,
  PartsGraphStyle,
  XYGraphStyle,
} from "../model/types";
import { GraphSVG } from "../graph/GraphSVG";
import { runAnalysis } from "../analysis/run";
import { draws } from "../analysis/registry";
import { PALETTES } from "../graph/palette";
import { menuHandler } from "../menu/menu";
import { SEP, type MenuSource } from "../menu/model";
import { pictureItems, sheetMenu } from "../menu/sheets";
import { graphElementMenu, graphTarget, seriesStyle } from "../menu/graphMenus";
import { NAMED_COLORS, SHAPE_NAMES, SHAPES, colorFor } from "../graph/palette";
import type { GraphNote, SeriesStyle } from "../model/types";
import { uid } from "../model/ids";
import { lookFrom } from "../graph/template";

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
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

const pict = {
  scatter: (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <g fill="currentColor">
        <circle cx="8" cy="9" r="1.4" />
        <circle cx="6" cy="12" r="1.4" />
        <circle cx="10" cy="13" r="1.4" />
        <circle cx="20" cy="6" r="1.4" />
        <circle cx="18" cy="9" r="1.4" />
        <circle cx="22" cy="10" r="1.4" />
      </g>
      <path d="M4 11h8M16 8h8" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  ),
  bar: (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <path
        d="M4 19V10h7v9M16 19V6h7v13"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path d="M7.5 10V7M19.5 6V3" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  ),
  histogram: (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <path d="M3 19V13h5V7h5V3h5v8h5v8" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 19v-6M13 19V7M18 19v-8" stroke="currentColor" strokeWidth="1" />
    </svg>
  ),
  box: (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M7.5 3v4M7.5 13v5M19.5 2v3M19.5 11v5" />
        <rect x="4.5" y="7" width="6" height="6" />
        <rect x="16.5" y="5" width="6" height="6" />
      </g>
    </svg>
  ),
  points: (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <g fill="currentColor">
        <circle cx="5" cy="16" r="1.6" />
        <circle cx="11" cy="12" r="1.6" />
        <circle cx="17" cy="8" r="1.6" />
        <circle cx="23" cy="5" r="1.6" />
      </g>
    </svg>
  ),
  violin: (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="1.3">
        <path d="M8 2C9 6 11.5 8 11 11.5S8.5 17 8 18.5C7.5 17 5.5 15 5 11.5S7 6 8 2Z" />
        <path d="M20 3C21 5 23.5 9 23 12S20.5 16 20 18C19.5 16 17.5 15 17 12S19 5 20 3Z" />
        <path d="M5.6 11h4.8M17.4 11.5h5.2" />
      </g>
    </svg>
  ),
  "before-after": (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <path d="M7 14L21 7M7 10L21 9M7 16L21 12" stroke="currentColor" strokeWidth="1" opacity="0.7" />
      <g fill="currentColor">
        <circle cx="7" cy="14" r="1.6" />
        <circle cx="7" cy="10" r="1.6" />
        <circle cx="7" cy="16" r="1.6" />
        <circle cx="21" cy="7" r="1.6" />
        <circle cx="21" cy="9" r="1.6" />
        <circle cx="21" cy="12" r="1.6" />
      </g>
    </svg>
  ),
  forest: (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <path d="M12 1v18" stroke="currentColor" strokeWidth="1" strokeDasharray="2 1.5" />
      <path d="M5 5h12M9 10h14M3 15h11" stroke="currentColor" strokeWidth="1.3" />
      <g fill="currentColor">
        <rect x="9.5" y="3.5" width="3" height="3" />
        <rect x="14.5" y="8.5" width="3" height="3" />
        <rect x="7" y="13.5" width="3" height="3" />
      </g>
    </svg>
  ),
  stacked: (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <g stroke="currentColor" strokeWidth="1.3">
        <path d="M5 19V12h7v7M16 19V9h7v10" fill="none" />
        <path d="M5 12V6h7v6M16 9V3h7v6" fill="currentColor" fillOpacity="0.35" />
      </g>
    </svg>
  ),
  "points-line": (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <path
        d="M5 16L11 12 17 8 23 5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <g fill="currentColor">
        <circle cx="5" cy="16" r="1.6" />
        <circle cx="11" cy="12" r="1.6" />
        <circle cx="17" cy="8" r="1.6" />
        <circle cx="23" cy="5" r="1.6" />
      </g>
    </svg>
  ),
};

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

/** Styles that draw no individual values, and styles that have no error bars. */
const NO_POINTS = new Set<string>(["box", "histogram", "before-after", "stacked", "forest"]);
const NO_ERROR_BARS = new Set<string>(["box", "histogram", "violin", "before-after", "stacked"]);

export const GraphView = forwardRef<
  SVGSVGElement,
  { graph: Graph; table: DataTable }
>(function GraphView({ graph, table }, ref) {
  const { project, updateGraph } = useStore();
  const o = graph.options;
  const set = (patch: Partial<Graph["options"]>, key?: string) =>
    updateGraph(graph.id, patch, key);

  const related = project.analyses.filter((a) => a.tableId === table.id);
  const cmpAnalysis = related.find((a) => a.id === o.comparisonsFrom);
  const fitAnalysis = related.find((a) => a.id === o.fitFrom);
  const cmpOut = useMemo(
    () => (cmpAnalysis ? runAnalysis(cmpAnalysis, table) : null),
    [cmpAnalysis, table],
  );
  const fitOut = useMemo(
    () => (fitAnalysis ? runAnalysis(fitAnalysis, table) : null),
    [fitAnalysis, table],
  );

  const k = table.kind;
  const isColumn = k === "column" || k === "multi" || k === "nested";
  const isGrouped = k === "grouped" || k === "contingency";
  const isXY = k === "xy";
  const hasErrorBars = isColumn || isXY || k === "grouped";

  const styleChoices: { v: string; label: string }[] =
    k === "parts"
      ? [
          { v: "donut", label: "Donut" },
          { v: "pie", label: "Pie" },
        ]
      : k === "survival"
        ? []
        : isGrouped
          ? [
              { v: "bar", label: "Bars" },
              { v: "stacked", label: "Stacked bars" },
              { v: "scatter", label: "Dot plot" },
            ]
          : isColumn
            ? [
                { v: "scatter", label: "Dot plot" },
                { v: "bar", label: "Bars" },
                { v: "box", label: "Box and whiskers" },
                { v: "forest", label: "Forest plot" },
                ...(isSummary(table)
                  ? []
                  : [
                      { v: "violin", label: "Violin" },
                      { v: "before-after", label: "Before-after" },
                      { v: "histogram", label: "Histogram" },
                    ]),
              ]
            : [
                { v: "points", label: "Points" },
                { v: "points-line", label: "Connected points" },
              ];

  const formatPanel = useRef<HTMLElement>(null);
  const zoomRef = useRef<HTMLDivElement>(null);
  const canvas = useCanvasZoom(`graph:${graph.id}`);
  /** Bring a Format panel section into view and focus one of its fields. */
  const openFormat = (section?: string, field?: string) => {
    const panel = formatPanel.current;
    if (!panel) return;
    const sec = section ? panel.querySelector<HTMLElement>(`[data-section="${section}"]`) : panel;
    const target =
      (field && panel.querySelector<HTMLElement>(`[data-field="${field}"]`)) ||
      sec?.querySelector<HTMLElement>("input, select, button");
    (sec ?? panel).scrollIntoView({ block: "nearest", behavior: "smooth" });
    target?.focus({ preventScroll: true });
    if (target instanceof HTMLInputElement) target.select();
    sec?.classList.remove("flash");
    void sec?.offsetWidth;
    sec?.classList.add("flash");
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
  /** Drag a note, or the tip of its arrow, to move it. */
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const el = (e.target as Element).closest<SVGElement>('[data-el="note"], [data-el="note-arrow"]');
    const id = el?.dataset.id;
    const note = notes.find((n) => n.id === id);
    if (!el || !note) return;
    e.preventDefault();
    const tip = el.dataset.el === "note-arrow";
    const start = toGraph(e.clientX, e.clientY);
    if (!start) return;
    const from = tip ? note.arrow! : { x: note.x, y: note.y };
    const move = (ev: PointerEvent) => {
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
        { label: "Edit text…", primary: true, run: () => openFormat("notes", `note-${note.id}`) },
        { label: "Bold", role: "checkbox", checked: !!note.bold, run: () => setNote(note.id, { bold: !note.bold }) },
        note.arrow
          ? { label: "Remove the arrow", run: () => setNote(note.id, { arrow: undefined }) }
          : { label: "Add an arrow", run: () => setNote(note.id, { arrow: { x: Math.min(0.95, note.x + 0.1), y: Math.min(0.95, note.y + 0.15) } }) },
        SEP,
        { label: "Delete text", run: () => setNote(note.id, null) },
      ];
    const clickAt = "clientX" in e ? toGraph(e.clientX, e.clientY) : null;
    const tgt = graphTarget(e.target);
    if (tgt) {
      const items = graphElementMenu(
        { graph, table, set: (p) => set(p), openFormat },
        tgt,
        zoomRef.current?.querySelector("svg") ?? null,
      );
      if (items) return items;
    }
    return [
      { label: "Format graph…", primary: true, run: () => openFormat() },
      { label: "Add text here", run: () => addNote(clickAt ?? undefined) },
      { label: "Copy format", run: () => (copiedLook = { graph, table }) },
      {
        label: "Paste format",
        disabled: !copiedLook && "Copy the format of a graph first",
        run: () => copiedLook && set(lookFrom(copiedLook.graph, copiedLook.table, table)),
      },
      SEP,
      ...pictureItems(ref),
      SEP,
      styleChoices.length > 0 && {
        kind: "sub",
        label: "Graph type",
        items: styleChoices.map((c) => ({
          label: c.label,
          role: "radio" as const,
          checked: o.style === c.v,
          run: () =>
            set({
              style: c.v as Graph["options"]["style"],
              ...(NO_POINTS.has(c.v) ? { showPoints: false } : {}),
            }),
        })),
      },
      !NO_ERROR_BARS.has(o.style) &&
        hasErrorBars && {
          kind: "sub",
          label: "Error bars",
          items: (
            [
              ["sd", "SD"],
              ["sem", "SEM"],
              ["ci95", "95% CI"],
              ["none", "None"],
            ] as const
          ).map(([v, label]) => ({
            label,
            role: "radio" as const,
            checked: o.errorBar === v,
            run: () => set({ errorBar: v }),
          })),
        },
      (isColumn || isXY || isGrouped) && {
        label: "Start the Y axis at zero",
        role: "checkbox",
        checked: o.yFromZero,
        run: () => set({ yFromZero: !o.yFromZero }),
      },
      isXY && !table.xDate && {
        label: "Logarithmic X axis",
        role: "checkbox",
        checked: !!o.xLog,
        run: () => set({ xLog: !o.xLog }),
      },
      (isXY || isGrouped || k === "survival") &&
        table.datasets.length > 1 && {
          label: "Show the legend",
          role: "checkbox",
          checked: o.legend !== false,
          run: () => set({ legend: o.legend === false }),
        },
      SEP,
      ...sheetMenu(ref, { open: false, pictures: false }),
    ];
  });

  return (
    <div className="graph-view">
      <div className="canvas-wrap">
      <div className="desk" {...canvas.deskProps} onContextMenu={onMenu}>
        <div className="paper">
          <div
            className="graph-zoom"
            data-canvas-content=""
            ref={zoomRef}
            onPointerDown={onPointerDown}
            tabIndex={0}
            aria-label="Graph. Use the arrow keys to move between its parts and Shift+F10 for a part's menu."
            onKeyDown={(e) => {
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
              table={table}
              graph={graph}
              comparisons={cmpOut}
              fit={fitOut}
            />
          </div>
          <div className="paper-size">
            {o.widthMm} × {o.heightMm} mm
          </div>
        </div>
      </div>
      {canvas.control}
      </div>

      <aside className="format" aria-label="Format graph" ref={formatPanel}>
        <h3>Format graph</h3>
        {project.graphs.length > 1 && (
          <label className="field match-look">
            <span>Match the look of</span>
            <select
              value=""
              onChange={(e) => {
                const src = project.graphs.find((g) => g.id === e.target.value);
                if (src) set(lookFrom(src, project.tables.find((t) => t.id === src.tableId), table));
              }}
            >
              <option value="">Choose a graph…</option>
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

        <fieldset>
          <legend>Style</legend>
          {k === "parts" ? (
            <Seg<PartsGraphStyle>
              label="Graph style"
              value={o.style as PartsGraphStyle}
              onChange={(v) => set({ style: v })}
              options={[
                { v: "donut", label: "Donut" },
                { v: "pie", label: "Pie" },
              ]}
            />
          ) : k === "survival" ? (
            <>
              <p className="hint">
                Kaplan-Meier staircase. Censored subjects show as tick marks.
              </p>
              <label className="check">
                <input
                  type="checkbox"
                  checked={!!o.atRisk}
                  onChange={(e) => set({ atRisk: e.target.checked })}
                />
                Show the number at risk under the X axis
              </label>
            </>
          ) : isGrouped ? (
            <Seg<ColumnGraphStyle>
              label="Graph style"
              value={o.style as ColumnGraphStyle}
              onChange={(v) => set({ style: v })}
              options={[
                { v: "bar", label: "Bars", pict: pict.bar },
                { v: "stacked", label: "Stacked", pict: pict.stacked },
                { v: "scatter", label: "Dot plot", pict: pict.scatter },
              ]}
            />
          ) : isColumn ? (
            <Seg<ColumnGraphStyle>
              label="Graph style"
              value={o.style as ColumnGraphStyle}
              onChange={(v) =>
                set({
                  style: v,
                  showPoints: NO_POINTS.has(v) ? false : o.showPoints,
                })
              }
              options={[
                { v: "scatter", label: "Dot plot", pict: pict.scatter },
                { v: "bar", label: "Bars", pict: pict.bar },
                { v: "box", label: "Box", pict: pict.box },
                { v: "forest" as const, label: "Forest", pict: pict.forest },
                ...(isSummary(table)
                  ? []
                  : [
                      { v: "violin" as const, label: "Violin", pict: pict.violin },
                      { v: "before-after" as const, label: "Before-after", pict: pict["before-after"] },
                      { v: "histogram" as const, label: "Histogram", pict: pict.histogram },
                    ]),
              ]}
            />
          ) : (
            <Seg<XYGraphStyle>
              label="Graph style"
              value={o.style as XYGraphStyle}
              onChange={(v) => set({ style: v })}
              options={[
                { v: "points", label: "Points", pict: pict.points },
                {
                  v: "points-line",
                  label: "Connected",
                  pict: pict["points-line"],
                },
              ]}
            />
          )}
        </fieldset>

        {o.style === "forest" && (
          <fieldset>
            <legend>Reference line</legend>
            <label className="field inline">
              <span>No effect at</span>
              <input
                type="number"
                step="any"
                value={o.refLine ?? 0}
                onChange={(e) => set({ refLine: e.target.value === "" ? null : +e.target.value }, `ref-${graph.id}`)}
              />
            </label>
            <p className="hint">Use 0 for differences and 1 for ratios. Each row shows its mean and error bar; choose 95% CI below.</p>
          </fieldset>
        )}
        {o.style === "histogram" && (
          <fieldset>
            <legend>Bins</legend>
            <label className="field inline">
              <span>Bin width</span>
              <input
                type="number"
                min="0"
                step="any"
                placeholder="Auto"
                value={o.binWidth ?? ""}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  set({ binWidth: e.target.value.trim() && v > 0 ? v : undefined });
                }}
              />
            </label>
            <p className="hint">Leave empty for an automatic width (Freedman-Diaconis).</p>
          </fieldset>
        )}

        {!NO_ERROR_BARS.has(o.style) && hasErrorBars && (
          <fieldset>
            <legend>Error bars</legend>
            <Seg<ErrorBarKind>
              label="Error bars"
              value={o.errorBar}
              onChange={(v) => set({ errorBar: v })}
              options={[
                { v: "sd", label: "SD" },
                { v: "sem", label: "SEM" },
                { v: "ci95", label: "95% CI" },
                { v: "none", label: "None" },
              ]}
            />
            {isXY && o.errorBar === "none" && !isSummary(table) && (
              <p className="hint">
                With no error bars, every replicate is plotted.
              </p>
            )}
            {isSummary(table) &&
              !Y_FORMATS[table.yFormat as Exclude<YFormat, "replicates">]
                .hasN &&
              o.errorBar !== "none" && (
                <p className="hint">
                  This table has no n, so error bars show the error values as
                  entered.
                </p>
              )}
          </fieldset>
        )}

        {(isColumn || isXY || k === "grouped") && !isSummary(table) && o.style !== "histogram" && o.style !== "before-after" && o.style !== "stacked" && (
          <label className="check">
            <input
              type="checkbox"
              checked={o.showPoints}
              onChange={(e) => set({ showPoints: e.target.checked })}
            />
            {isXY
              ? "Show replicates when error bars are off"
              : "Show every value"}
          </label>
        )}
        {(isColumn || isXY || isGrouped) && (
          <label className="check">
            <input
              type="checkbox"
              checked={o.yFromZero}
              onChange={(e) => set({ yFromZero: e.target.checked })}
            />
            Start the Y axis at zero
          </label>
        )}
        {isXY && !table.xDate && (
          <label className="check">
            <input
              type="checkbox"
              checked={!!o.xLog}
              onChange={(e) => set({ xLog: e.target.checked })}
            />
            Logarithmic X axis
          </label>
        )}

        <fieldset data-section="titles">
          <legend>Titles</legend>
          <label className="field">
            <span>Graph</span>
            <input
              data-field="graph-title"
              value={o.title}
              onChange={(e) => set({ title: e.target.value }, `t-${graph.id}`)}
            />
          </label>
          <label className="field">
            <span>Y axis</span>
            <input
              data-field="y-title"
              value={o.yTitle}
              placeholder="e.g. Dry weight (g)"
              onChange={(e) => set({ yTitle: e.target.value }, `y-${graph.id}`)}
            />
          </label>
          {isXY && table.datasets.some((d) => o.series?.[d.id]?.rightAxis) && (
            <label className="field">
              <span>Right Y axis</span>
              <input
                data-field="y2-title"
                value={o.y2Title ?? ""}
                onChange={(e) => set({ y2Title: e.target.value }, `y2-${graph.id}`)}
              />
            </label>
          )}
          <label className="field">
            <span>X axis</span>
            <input
              data-field="x-title"
              value={o.xTitle}
              onChange={(e) => set({ xTitle: e.target.value }, `x-${graph.id}`)}
            />
          </label>
        </fieldset>

        <fieldset data-section="axes">
          <legend>Axes and text</legend>
          {k !== "parts" && k !== "survival" && (
            <div className="size-row">
              <label className="field">
                <span>Y minimum</span>
                <input
                  data-field="y-min"
                  type="number"
                  placeholder="Auto"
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
                <span>Y maximum</span>
                <input
                  type="number"
                  placeholder="Auto"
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
                <span>Y tick every</span>
                <input
                  type="number"
                  min={0}
                  placeholder="Auto"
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
                Log Y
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
                <span>X minimum</span>
                <input
                  data-field="x-min"
                  type="number"
                  placeholder="Auto"
                  disabled={!!o.xLog}
                  value={o.xMin ?? ""}
                  onChange={(e) => set({ xMin: e.target.value === "" ? null : +e.target.value }, `xmin-${graph.id}`)}
                />
              </label>
              <label className="field">
                <span>X maximum</span>
                <input
                  type="number"
                  placeholder="Auto"
                  disabled={!!o.xLog}
                  value={o.xMax ?? ""}
                  onChange={(e) => set({ xMax: e.target.value === "" ? null : +e.target.value }, `xmax-${graph.id}`)}
                />
              </label>
              <label className="field">
                <span>X tick every</span>
                <input
                  type="number"
                  min={0}
                  placeholder="Auto"
                  disabled={!!o.xLog}
                  value={o.xStep ?? ""}
                  onChange={(e) => set({ xStep: e.target.value === "" || +e.target.value <= 0 ? null : +e.target.value }, `xstep-${graph.id}`)}
                />
              </label>
            </div>
          )}
          {o.yLog && (
            <p className="hint">A log axis needs every value above zero; otherwise the axis stays linear.</p>
          )}
          {(isColumn || isGrouped || isXY) && o.style !== "histogram" && o.style !== "forest" && (
            <div data-section="y-break">
              <label className="check">
                <input
                  type="checkbox"
                  checked={!!o.yBreak}
                  disabled={!!o.yLog}
                  onChange={(e) => set({ yBreak: e.target.checked ? suggestBreak(table) : null })}
                />
                Break the Y axis
              </label>
              {o.yBreak && (
                <div className="size-row three">
                  <label className="field">
                    <span>Leave out from</span>
                    <input
                      type="number"
                      data-field="break-from"
                      value={o.yBreak.from}
                      onChange={(e) => e.target.value !== "" && set({ yBreak: { ...o.yBreak!, from: +e.target.value } }, `brk-${graph.id}`)}
                    />
                  </label>
                  <label className="field">
                    <span>to</span>
                    <input
                      type="number"
                      value={o.yBreak.to}
                      onChange={(e) => e.target.value !== "" && set({ yBreak: { ...o.yBreak!, to: +e.target.value } }, `brk-${graph.id}`)}
                    />
                  </label>
                  <label className="field">
                    <span>Lower part</span>
                    <select
                      value={o.yBreak.lowerShare ?? 0.66}
                      onChange={(e) => set({ yBreak: { ...o.yBreak!, lowerShare: +e.target.value } })}
                    >
                      <option value={0.33}>One third</option>
                      <option value={0.5}>Half</option>
                      <option value={0.66}>Two thirds</option>
                      <option value={0.8}>Most</option>
                    </select>
                  </label>
                </div>
              )}
            </div>
          )}
          <label className="field">
            <span>Text size</span>
            <select
              value={o.fontPt ?? 8}
              onChange={(e) => set({ fontPt: +e.target.value })}
            >
              <option value={6}>6 pt, for small panels</option>
              <option value={7}>7 pt</option>
              <option value={8}>8 pt (default)</option>
              <option value={10}>10 pt</option>
              <option value={12}>12 pt, for slides</option>
            </select>
          </label>
          {k !== "parts" && (
            <label className="field">
              <span>Axis numbers</span>
              <select
                data-field="num-format"
                value={o.numFormat ?? "auto"}
                onChange={(e) => set({ numFormat: e.target.value as "auto" | "thousands" | "sci" })}
              >
                <option value="auto">Plain (12500)</option>
                <option value="thousands">Thousands separators (12,500)</option>
                <option value="sci">Scientific (1.25×10⁴)</option>
              </select>
            </label>
          )}
          {k !== "parts" && k !== "contingency" && (
            <div className="field">
              <span>Marker size</span>
              <Seg<string>
                label="Marker size"
                value={String(o.markerScale ?? 1)}
                onChange={(v) => set({ markerScale: +v })}
                options={[
                  { v: "0.7", label: "Small" },
                  { v: "1", label: "Medium" },
                  { v: "1.5", label: "Large" },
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
                  Show the legend
                </label>
                {o.legend !== false && (
                  <Seg<string>
                    label="Legend position"
                    value={o.legendPos ?? "right"}
                    onChange={(v) => set({ legendPos: v as "right" | "top" })}
                    options={[
                      { v: "right", label: "Right" },
                      { v: "top", label: "Above" },
                    ]}
                  />
                )}
              </div>
            )}
        </fieldset>

        {k !== "parts" && (
          <fieldset data-section="datasets">
            <legend>Data sets</legend>
            {table.datasets.map((ds, i) => {
              const st = seriesStyle(graph, table, i);
              const usedShapes = table.datasets.map((_, j) => (j !== i && !seriesStyle(graph, table, j).hidden ? seriesStyle(graph, table, j).shape : null));
              const markers = k === "xy" || (o.showPoints && o.style !== "box" && k !== "survival" && k !== "contingency");
              return (
                <div className="ds-row" key={ds.id}>
                  <span className="ds-swatch" style={{ background: st.color }} aria-hidden />
                  <span className="ds-name" title={ds.title}>{ds.title || `Data set ${i + 1}`}</span>
                  <select
                    data-field={`ds-${i}`}
                    aria-label={`Color of ${ds.title}`}
                    value={NAMED_COLORS.some((c) => c.color.toUpperCase() === (o.series?.[ds.id]?.color ?? "").toUpperCase()) ? o.series![ds.id]!.color : ""}
                    onChange={(e) => setSeries(i, { color: e.target.value || undefined })}
                  >
                    <option value="">Palette ({NAMED_COLORS.find((c) => c.color.toUpperCase() === colorFor(o.palette, i).toUpperCase())?.name ?? "default"})</option>
                    {NAMED_COLORS.map((c) => (
                      <option key={c.color} value={c.color}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {markers && (
                    <select
                      aria-label={`Marker shape of ${ds.title}`}
                      value={st.shape}
                      onChange={(e) => setSeries(i, { shape: e.target.value === SHAPES[i % SHAPES.length] ? undefined : (e.target.value as SeriesStyle["shape"]) })}
                    >
                      {SHAPES.map((sh) => (
                        <option key={sh} value={sh} disabled={usedShapes.includes(sh) && st.shape !== sh}>
                          {SHAPE_NAMES[sh]}
                        </option>
                      ))}
                    </select>
                  )}
                  {markers && (
                    <label className="check mini" title="Open (outlined) markers">
                      <input type="checkbox" checked={st.open} onChange={(e) => setSeries(i, { open: e.target.checked })} />
                      Open
                    </label>
                  )}
                  {(o.style === "bar" || o.style === "stacked") && (
                    <select
                      aria-label={`Fill of ${ds.title}`}
                      value={o.series?.[ds.id]?.pattern ?? ""}
                      onChange={(e) => setSeries(i, { pattern: (e.target.value || undefined) as SeriesStyle["pattern"] })}
                    >
                      <option value="">Solid fill</option>
                      <option value="hatch">Hatched</option>
                      <option value="crosshatch">Cross-hatched</option>
                      <option value="dots">Dotted</option>
                    </select>
                  )}
                  {isXY && table.datasets.length > 1 && (
                    <label className="check mini" title="Draw this data set against a second Y axis on the right">
                      <input type="checkbox" checked={!!o.series?.[ds.id]?.rightAxis} onChange={(e) => setSeries(i, { rightAxis: e.target.checked })} />
                      Right axis
                    </label>
                  )}
                  <label className="check mini" title="Leave this data set off the graph">
                    <input
                      type="checkbox"
                      checked={!st.hidden}
                      disabled={!st.hidden && table.datasets.filter((_, j) => !seriesStyle(graph, table, j).hidden).length <= 1}
                      onChange={(e) => setSeries(i, { hidden: !e.target.checked })}
                    />
                    Show
                  </label>
                </div>
              );
            })}
            <p className="hint">Colors come from the colorblind-checked palettes, and every data set keeps its own marker shape.</p>
          </fieldset>
        )}

        <fieldset>
          <legend>Colors</legend>
          <div className="palettes">
            {(Object.keys(PALETTES) as PaletteName[]).map((k) => (
              <button
                key={k}
                className={o.palette === k ? "pal on" : "pal"}
                onClick={() => set({ palette: k })}
                aria-pressed={o.palette === k}
              >
                <span className="swatches">
                  {PALETTES[k].colors.slice(0, 4).map((c, i) => (
                    <i key={i} style={{ background: c }} />
                  ))}
                </span>
                {PALETTES[k].label}
              </button>
            ))}
          </div>
        </fieldset>

        {isColumn ? (
          <fieldset data-section="significance">
            <legend>Significance</legend>
            <label className="field">
              <span>Show comparisons from</span>
              <select
                value={o.comparisonsFrom ?? ""}
                onChange={(e) =>
                  set({ comparisonsFrom: e.target.value || null })
                }
              >
                <option value="">None</option>
                {related
                  .filter((a) => draws(a.type) === "comparisons")
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={o.showNs}
                onChange={(e) => set({ showNs: e.target.checked })}
              />
              Also mark non-significant pairs (ns)
            </label>
            {o.comparisonsFrom && (
              <div className="field">
                <span>Label brackets with</span>
                <Seg<string>
                  label="Bracket labels"
                  value={o.pLabel ?? "stars"}
                  onChange={(v) => set({ pLabel: v as "stars" | "p" })}
                  options={[
                    { v: "stars", label: "Stars" },
                    { v: "p", label: "P values" },
                  ]}
                />
              </div>
            )}
            {(o.hiddenPairs?.length ?? 0) > 0 && (
              <button className="btn ghost small" onClick={() => set({ hiddenPairs: [] })}>
                Show {o.hiddenPairs!.length} hidden comparison{o.hiddenPairs!.length > 1 ? "s" : ""}
              </button>
            )}
            <p className="hint">Right-click a bracket to hide it.</p>
            {!related.some((a) => draws(a.type) === "comparisons") && (
              <p className="hint">
                Run a t test or ANOVA on this table to add significance
                brackets.
              </p>
            )}
          </fieldset>
        ) : isXY ? (
          <fieldset>
            <legend>Fitted curve</legend>
            <label className="field">
              <span>Draw the curve from</span>
              <select
                value={o.fitFrom ?? ""}
                onChange={(e) => set({ fitFrom: e.target.value || null })}
              >
                <option value="">None</option>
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
                  Show the equation and R²
                </label>
                {fitOut?.curves?.some((c) => c.band) && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!!o.fitBand}
                      onChange={(e) => set({ fitBand: e.target.checked })}
                    />
                    Shade the 95% confidence band
                  </label>
                )}
              </>
            )}
          </fieldset>
        ) : null}

        <fieldset data-section="notes">
          <legend>Text and arrows</legend>
          {notes.map((n) => (
            <div className="note-row" key={n.id}>
              <input
                data-field={`note-${n.id}`}
                aria-label="Text"
                value={n.text}
                onChange={(e) => setNote(n.id, { text: e.target.value }, `note-${n.id}`)}
              />
              <label className="check mini">
                <input type="checkbox" checked={!!n.bold} onChange={(e) => setNote(n.id, { bold: e.target.checked })} />
                Bold
              </label>
              <label className="check mini">
                <input
                  type="checkbox"
                  checked={!!n.arrow}
                  onChange={(e) =>
                    setNote(n.id, { arrow: e.target.checked ? { x: Math.min(0.95, n.x + 0.1), y: Math.min(0.95, n.y + 0.15) } : undefined })
                  }
                />
                Arrow
              </label>
              <button className="mini-btn" aria-label={`Delete "${n.text}"`} onClick={() => setNote(n.id, null)}>
                Delete
              </button>
            </div>
          ))}
          <button className="btn small" onClick={() => addNote()}>
            Add text
          </button>
          <p className="hint">Drag text, or an arrow's tip, on the graph to move it. Right-click the graph to add text where you click.</p>
        </fieldset>

        <fieldset>
          <legend>Size (mm)</legend>
          <div className="size-row">
            <label className="field">
              <span>Width</span>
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
              <span>Height</span>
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
          <p className="hint">
            Single journal column is about 85 mm wide; a full page width is
            about 175 mm.
          </p>
        </fieldset>
      </aside>
    </div>
  );
});
