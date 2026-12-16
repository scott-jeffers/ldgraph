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
    <div className="seg" role="radiogroup" aria-label={label}>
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
              { v: "scatter", label: "Dot plot" },
            ]
          : isColumn
            ? [
                { v: "scatter", label: "Dot plot" },
                { v: "bar", label: "Bars" },
                { v: "box", label: "Box and whiskers" },
              ]
            : [
                { v: "points", label: "Points" },
                { v: "points-line", label: "Connected points" },
              ];

  const formatPanel = useRef<HTMLElement>(null);
  const openFormat = () => {
    const el = formatPanel.current;
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    el?.querySelector<HTMLElement>("button, input, select")?.focus({ preventScroll: true });
  };

  const onMenu = menuHandler(graph.name, (): MenuSource => {
    const ref = { kind: "graph" as const, id: graph.id };
    return [
      { label: "Format graph…", primary: true, run: openFormat },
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
              ...(c.v === "box" ? { showPoints: false } : {}),
            }),
        })),
      },
      o.style !== "box" &&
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
      <div className="desk" onContextMenu={onMenu}>
        <div className="paper">
          <div className="graph-zoom">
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
            <p className="hint">
              Kaplan-Meier staircase. Censored subjects show as tick marks.
            </p>
          ) : isGrouped ? (
            <Seg<ColumnGraphStyle>
              label="Graph style"
              value={o.style as ColumnGraphStyle}
              onChange={(v) => set({ style: v })}
              options={[
                { v: "bar", label: "Bars", pict: pict.bar },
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
                  showPoints: v === "box" ? false : o.showPoints,
                })
              }
              options={[
                { v: "scatter", label: "Dot plot", pict: pict.scatter },
                { v: "bar", label: "Bars", pict: pict.bar },
                { v: "box", label: "Box", pict: pict.box },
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

        {o.style !== "box" && hasErrorBars && (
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

        {(isColumn || isXY || k === "grouped") && !isSummary(table) && (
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

        <fieldset>
          <legend>Titles</legend>
          <label className="field">
            <span>Graph</span>
            <input
              value={o.title}
              onChange={(e) => set({ title: e.target.value }, `t-${graph.id}`)}
            />
          </label>
          <label className="field">
            <span>Y axis</span>
            <input
              value={o.yTitle}
              placeholder="e.g. Dry weight (g)"
              onChange={(e) => set({ yTitle: e.target.value }, `y-${graph.id}`)}
            />
          </label>
          <label className="field">
            <span>X axis</span>
            <input
              value={o.xTitle}
              onChange={(e) => set({ xTitle: e.target.value }, `x-${graph.id}`)}
            />
          </label>
        </fieldset>

        <fieldset>
          <legend>Axes and text</legend>
          {k !== "parts" && k !== "survival" && (
            <div className="size-row">
              <label className="field">
                <span>Y minimum</span>
                <input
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
              <label className="check">
                <input
                  type="checkbox"
                  checked={o.legend !== false}
                  onChange={(e) => set({ legend: e.target.checked })}
                />
                Show the legend
              </label>
            )}
        </fieldset>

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
          <fieldset>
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
