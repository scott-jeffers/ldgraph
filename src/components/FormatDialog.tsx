import { useCallback, useRef, useState } from "react";
import type { DataTable, Graph, GraphOptions, LineDash, SeriesStyle } from "../model/types";
import { Modal } from "./Modal";
import { GraphSVG } from "../graph/GraphSVG";
import { useStore } from "../model/store";
import { schedulePersist } from "../io/library";
import { colorFor, SHAPES } from "../graph/palette";
import { CAP_WIDTHS, hasErrorBars, hasLines, LINE_DASHES, LINE_WIDTHS, lineStyleOf, seriesStyle } from "../menu/graphMenus";
import { ColorSwatches, ShapeButtons } from "./SeriesPick";
import { FontFields } from "./FontFields";
import { PalettePicker } from "./PalettePicker";
import { msg, t } from "../i18n";
import { MAX_MM, MIN_MM } from "../graph/resize";

/** What the dialog formats: one data set, one axis, or the whole graph. */
export type FormatTarget = { kind: "series"; i: number } | { kind: "axis"; axis: "x" | "y" } | { kind: "graph" };

const num = (s: string): number | null => {
  const v = Number(s.replace(/[−–]/g, "-").replace(",", "."));
  return s.trim() === "" || !Number.isFinite(v) ? null : v;
};

/**
 * The full Format dialog that a double-click opens. Every change shows at once, on the graph
 * and in the preview here; Cancel puts the graph back as it was, with nothing left in Undo.
 */
export function FormatDialog({ graphId, table, target, onClose, onMoreAxis }: { graphId: string; table: DataTable; target: FormatTarget; onClose: () => void; onMoreAxis?: (axis: "x" | "y") => void }) {
  const graph = useStore((s) => s.project.graphs.find((g) => g.id === graphId));
  // The project and its history as they were, for Cancel.
  const [snap] = useState(() => {
    const s = useStore.getState();
    return { project: s.project, past: s.past, future: s.future };
  });
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // Stable, so the dialog doesn't move focus back to its first field on every change.
  const cancel = useCallback(() => {
    useStore.setState(snap);
    schedulePersist();
    closeRef.current();
  }, [snap]);
  if (!graph) return null;
  const o = graph.options;
  const key = `format-dialog-${graphId}`;
  const set = (patch: Partial<GraphOptions>) => useStore.getState().updateGraph(graphId, patch, key);
  const setSeries = (i: number, patch: Partial<SeriesStyle>) => {
    const id = table.datasets[i]?.id;
    if (!id) return;
    const series = { ...(o.series ?? {}) };
    const next: SeriesStyle = { ...(series[id] ?? {}), ...patch };
    for (const k of Object.keys(next) as (keyof SeriesStyle)[]) if (next[k] === undefined || next[k] === false) delete next[k];
    if (Object.keys(next).length) series[id] = next;
    else delete series[id];
    set({ series });
  };

  const ds = target.kind === "series" ? table.datasets[target.i] : undefined;
  const title =
    target.kind === "series"
      ? t("Format {name}", { name: ds?.title || t("Data set {n}", { n: target.i + 1 }) })
      : target.kind === "axis"
        ? target.axis === "y"
          ? t("Format Y axis")
          : t("Format X axis")
        : t("Format graph");

  return (
    <Modal
      title={title}
      onClose={cancel}
      wide
      footer={
        <>
          <span className="hint fmt-dlg-note">{t("Changes show on the graph as you make them.")}</span>
          <button className="btn ghost" onClick={cancel}>
            {t("Cancel")}
          </button>
          <button className="btn primary" data-autofocus="" onClick={onClose}>
            {t("Done")}
          </button>
        </>
      }
    >
      <div className="fmt-dlg">
        <div className="fmt-dlg-preview" aria-hidden>
          <GraphSVG table={table} graph={graph} />
        </div>
        <div className="fmt-dlg-fields">
          {target.kind === "series" && ds && <SeriesFields graph={graph} table={table} i={target.i} setSeries={setSeries} />}
          {target.kind === "axis" && <AxisFields o={o} table={table} axis={target.axis} set={set} onMore={onMoreAxis && (() => onMoreAxis(target.axis))} />}
          {target.kind === "graph" && <GraphFields graph={graph} table={table} set={set} />}
        </div>
      </div>
    </Modal>
  );
}

function SeriesFields({ graph, table, i, setSeries }: { graph: Graph; table: DataTable; i: number; setSeries: (i: number, p: Partial<SeriesStyle>) => void }) {
  const o = graph.options;
  const ds = table.datasets[i];
  const st = seriesStyle(graph, table, i);
  const line = lineStyleOf(graph, table, i);
  const used = table.datasets.map((_, j) => (j !== i && !seriesStyle(graph, table, j).hidden ? seriesStyle(graph, table, j).shape : null));
  const markers = table.kind === "xy" || (o.showPoints && o.style !== "box" && table.kind !== "survival" && table.kind !== "contingency");
  const visible = table.datasets.filter((_, k) => !seriesStyle(graph, table, k).hidden).length;
  return (
    <>
      <fieldset>
        <legend>{t("Color")}</legend>
        <ColorSwatches label={t("Color of {name}", { name: ds.title })} current={st.color} own={!!o.series?.[ds.id]?.color} palette={colorFor(o.palette, i)} onPick={(c) => setSeries(i, { color: c })} />
      </fieldset>
      {markers && (
        <fieldset>
          <legend>{t("Marker")}</legend>
          <ShapeButtons label={t("Marker shape of {name}", { name: ds.title })} current={st.shape} color={st.color} open={st.open} used={used} onPick={(sh) => setSeries(i, { shape: sh === SHAPES[i % SHAPES.length] ? undefined : sh })} />
          <label className="check">
            <input type="checkbox" checked={st.open} onChange={(e) => setSeries(i, { open: e.target.checked })} />
            {t("Open (outlined) markers")}
          </label>
          <div className="fmt-dlg-pair">
            <label className="field">
              <span>{t("Marker size")}</span>
              <select value={String(o.series?.[ds.id]?.markerScale ?? 1)} onChange={(e) => setSeries(i, { markerScale: +e.target.value === 1 ? undefined : +e.target.value })}>
                {[0.6, 0.8, 1, 1.3, 1.6, 2].map((k) => (
                  <option key={k} value={k}>{`${Math.round(k * 100)}%`}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t("Fill")}</span>
              <select value={o.series?.[ds.id]?.fillOpacity == null ? "" : String(o.series?.[ds.id].fillOpacity)} onChange={(e) => setSeries(i, { fillOpacity: e.target.value === "" ? undefined : +e.target.value })}>
                <option value="">{t("Automatic")}</option>
                {[1, 0.75, 0.5, 0.25, 0].map((f) => (
                  <option key={f} value={f}>{f === 0 ? t("Clear") : `${Math.round(f * 100)}%`}</option>
                ))}
              </select>
            </label>
          </div>
        </fieldset>
      )}
      {table.kind === "xy" && !!o.fitFrom && (
        <fieldset>
          <legend>{t("Fitted curve")}</legend>
          <div className="fmt-dlg-pair">
            <label className="field">
              <span>{t("Curve thickness")}</span>
              <select value={String(o.series?.[ds.id]?.fitWidth ?? line.width)} onChange={(e) => setSeries(i, { fitWidth: +e.target.value })}>
                {[...new Set([...LINE_WIDTHS, o.series?.[ds.id]?.fitWidth ?? line.width])].sort((a, b) => a - b).map((w) => (
                  <option key={w} value={w}>{`${w} pt`}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t("Curve pattern")}</span>
              <select value={o.series?.[ds.id]?.fitDash ?? line.dash} onChange={(e) => setSeries(i, { fitDash: e.target.value as LineDash })}>
                {LINE_DASHES.map((d) => (
                  <option key={d.id} value={d.id}>
                    {t(d.label)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </fieldset>
      )}
      {(hasLines(graph, table) || hasErrorBars(graph, table)) && (
        <fieldset>
          <legend>{t("Lines and error bars")}</legend>
          {hasLines(graph, table) && (
            <div className="fmt-dlg-pair">
              <label className="field">
                <span>{t("Line thickness")}</span>
                <select value={String(line.width)} onChange={(e) => setSeries(i, { lineWidth: +e.target.value })}>
                  {[...new Set([...LINE_WIDTHS, line.width])].sort((a, b) => a - b).map((w) => (
                    <option key={w} value={w}>{`${w} pt`}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>{t("Line pattern")}</span>
                <select value={line.dash} onChange={(e) => setSeries(i, { dash: e.target.value as LineDash })}>
                  {LINE_DASHES.map((d) => (
                    <option key={d.id} value={d.id}>
                      {t(d.label)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {hasErrorBars(graph, table) && (
            <div className="fmt-dlg-pair">
              <label className="field">
                <span>{t("Error bar thickness")}</span>
                <select value={String(line.errorWidth)} onChange={(e) => setSeries(i, { errorWidth: +e.target.value })}>
                  {[...new Set([...LINE_WIDTHS, line.errorWidth])].sort((a, b) => a - b).map((w) => (
                    <option key={w} value={w}>{`${w} pt`}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>{t("Error bar caps")}</span>
                <select value={line.capWidth === undefined ? "" : String(line.capWidth)} onChange={(e) => setSeries(i, { capWidth: e.target.value === "" ? undefined : +e.target.value })}>
                  <option value="">{t("Automatic")}</option>
                  {CAP_WIDTHS.map((w) => (
                    <option key={w} value={w}>
                      {w === 0 ? t("None") : `${w} pt`}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </fieldset>
      )}
      <label className="check">
        <input type="checkbox" checked={st.hidden} disabled={!st.hidden && visible <= 1} onChange={(e) => setSeries(i, { hidden: e.target.checked })} />
        {t("Hide data set on this graph")}
      </label>
    </>
  );
}

function AxisFields({ o, table, axis, set, onMore }: { o: GraphOptions; table: DataTable; axis: "x" | "y"; set: (p: Partial<GraphOptions>) => void; onMore?: () => void }) {
  const numeric = axis === "y" || table.kind === "xy";
  const min = axis === "y" ? o.yMin : o.xMin;
  const max = axis === "y" ? o.yMax : o.xMax;
  const step = axis === "y" ? o.yStep : o.xStep;
  const log = axis === "y" ? !!o.yLog : !!o.xLog;
  const k = (s: string) => `${axis}${s}` as keyof GraphOptions;
  return (
    <>
      <label className="field">
        <span>{t("Title")}</span>
        <input value={(axis === "y" ? o.yTitle : o.xTitle) ?? ""} onChange={(e) => set(axis === "y" ? { yTitle: e.target.value } : { xTitle: e.target.value })} />
      </label>
      {numeric && (
        <fieldset>
          <legend>{t("Range")}</legend>
          <div className="fmt-dlg-trio">
            {(
              [
                ["Min", min, msg("Minimum")],
                ["Max", max, msg("Maximum")],
                ["Step", step, msg("Tick every")],
              ] as const
            ).map(([name, v, label]) => (
              <label key={name} className="field">
                <span>{t(label)}</span>
                <input inputMode="decimal" placeholder={t("Auto")} defaultValue={v ?? ""} onChange={(e) => set({ [k(name)]: num(e.target.value) } as Partial<GraphOptions>)} />
              </label>
            ))}
          </div>
          <label className="check">
            <input type="checkbox" checked={log} onChange={(e) => set(axis === "y" ? { yLog: e.target.checked } : { xLog: e.target.checked })} />
            {t("Logarithmic scale")}
          </label>
          {axis === "y" && (
            <label className="check">
              <input type="checkbox" checked={o.yFromZero} onChange={(e) => set({ yFromZero: e.target.checked })} />
              {t("Start the Y axis at zero")}
            </label>
          )}
          <label className="field">
            <span>{t("Axis numbers")}</span>
            <select value={o.numFormat ?? "auto"} onChange={(e) => set({ numFormat: e.target.value as GraphOptions["numFormat"] })}>
              <option value="auto">{t("Automatic")}</option>
              <option value="thousands">{t("Thousands separators")}</option>
              <option value="sci">{t("Scientific notation")}</option>
            </select>
          </label>
        </fieldset>
      )}
      {onMore && (
        <button type="button" className="btn ghost small" onClick={onMore}>
          {numeric ? t("Custom range and ticks…") : t("Custom labels…")}
        </button>
      )}
    </>
  );
}

function GraphFields({ graph, table, set }: { graph: Graph; table: DataTable; set: (p: Partial<GraphOptions>) => void }) {
  const o = graph.options;
  return (
    <>
      <label className="field">
        <span>{t("Graph title")}</span>
        <input value={o.title ?? ""} onChange={(e) => set({ title: e.target.value })} />
      </label>
      <fieldset>
        <legend>{t("Size (mm)")}</legend>
        <div className="fmt-dlg-pair">
          <label className="field">
            <span>{t("Width")}</span>
            <input type="number" min={MIN_MM} max={MAX_MM} defaultValue={o.widthMm} onChange={(e) => +e.target.value >= MIN_MM && +e.target.value <= MAX_MM && set({ widthMm: +e.target.value })} />
          </label>
          <label className="field">
            <span>{t("Height")}</span>
            <input type="number" min={MIN_MM} max={MAX_MM} defaultValue={o.heightMm} onChange={(e) => +e.target.value >= MIN_MM && +e.target.value <= MAX_MM && set({ heightMm: +e.target.value })} />
          </label>
        </div>
      </fieldset>
      <fieldset>
        <legend>{t("Text")}</legend>
        <FontFields o={o} set={(p) => set(p)} graphId={graph.id} />
      </fieldset>
      <fieldset>
        <legend>{t("Colors")}</legend>
        <PalettePicker graph={graph} table={table} set={set} />
      </fieldset>
    </>
  );
}
