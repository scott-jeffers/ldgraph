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
import type { SeriesStyle } from "../model/types";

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

/** Styles that draw no individual values, and styles that have no error bars. */
const NO_POINTS = new Set<string>(["box", "histogram", "before-after", "stacked"]);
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

  const onMenu = menuHandler(graph.name, (e): MenuSource => {
    const ref = { kind: "graph" as const, id: graph.id };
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
      isXY && {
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
        {isXY && (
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
          {isXY && (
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
