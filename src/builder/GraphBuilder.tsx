import { useMemo, useState } from "react";
import { Modal } from "../components/Modal";
import { useStore } from "../model/store";
import { useUI } from "../model/ui";
import { PALETTES } from "../graph/palette";
import type { PaletteName } from "../model/types";
import { BuilderPlot } from "./BuilderPlot";
import { DEFAULT_SPEC, MARKS, ZONES, ZONE_LABEL, buildView, fieldsOf, type Field, type Spec, type Zone } from "./model";
import { makeGraphs } from "./make";
import { useBuilder } from "./state";
import { t, useT } from "../i18n";
import "./GraphBuilder.css";

const DRAG = "application/x-ldgraph-field";

/**
 * The graph builder: the table's columns on the left, drop zones and a live preview in the
 * middle, formatting on the right (colors are part of exploring). "Make this a graph" turns
 * the view into ordinary tables, graphs and, for panels, a layout.
 */
export function GraphBuilder() {
  useT();
  const tableId = useBuilder((s) => s.tableId);
  const table = useStore((s) => s.project.tables.find((x) => x.id === tableId));
  const close = () => useBuilder.getState().close();
  const fields = useMemo(() => (table ? fieldsOf(table) : []), [table]);
  const [spec, setSpec] = useState<Spec>(DEFAULT_SPEC);
  const [over, setOver] = useState<Zone | null>(null);
  const view = useMemo(() => buildView(fields, spec), [fields, spec]);
  if (!table) return null;

  const set = (patch: Partial<Spec>) => setSpec((s) => ({ ...s, ...patch }));
  const put = (zone: Zone, key: string | undefined) =>
    setSpec((s) => {
      const next = { ...s };
      // A column sits in one zone at a time.
      for (const z of ZONES) if (next[z] === key) delete next[z];
      if (key) next[zone] = key;
      else delete next[zone];
      return next;
    });
  const used = new Set(ZONES.map((z) => spec[z]).filter(Boolean));
  const fieldName = (k?: string) => fields.find((f) => f.key === k)?.name;

  /** Click a column: it goes into the first empty zone that suits it. */
  const quickPut = (f: Field) => {
    const order: Zone[] = f.kind === "number" ? ["y", "x", "size"] : ["x", "color", "panels"];
    const z = order.find((zz) => !spec[zz]);
    if (z) put(z, f.key);
  };

  function make() {
    const st = useStore.getState();
    const made = makeGraphs(st.project, table!, fields, spec, view);
    st.update(() => made.project);
    if (made.layoutId) st.select({ kind: "layout", id: made.layoutId });
    else if (made.graphIds[0]) st.select({ kind: "graph", id: made.graphIds[0] });
    const n = made.graphIds.length;
    useUI.getState().toast([n === 1 ? t("Made 1 graph from the builder.") : t("Made {n} graphs from the builder, with a layout of them.", { n }), ...made.notes.map((x) => t(x))].join(" "));
    close();
  }

  return (
    <Modal
      title={t("Graph builder: {name}", { name: table.name })}
      wide
      onClose={close}
      footer={
        <>
          <span className="gb-foot-note">{t("Exploring changes nothing in the table.")}</span>
          <button className="btn ghost" onClick={close}>
            {t("Cancel")}
          </button>
          <button className="btn primary" data-learn="make-graph" disabled={view.kind === "empty"} onClick={make}>
            {t("Make this a graph")}
          </button>
        </>
      }
    >
      <div className="gb">
        <section className="gb-fields" aria-label={t("Columns")}>
          <h3>{t("Columns")}</h3>
          <p className="gb-hint">{t("Drag a column to a zone, or click it to place it.")}</p>
          <ul>
            {fields.map((f) => (
              <li key={f.key}>
                <button
                  className={`gb-field${used.has(f.key) ? " used" : ""}`}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(DRAG, f.key);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onClick={() => quickPut(f)}
                  title={f.kind === "number" ? t("Numbers") : t("Text categories")}
                >
                  <span className={`gb-kind ${f.kind}`} aria-hidden>
                    {f.kind === "number" ? "N" : "C"}
                  </span>
                  {f.name}
                </button>
              </li>
            ))}
          </ul>
          <p className="gb-hint">{t("{n} rows", { n: fields[0]?.values.length ?? 0 })}</p>
        </section>

        <section className="gb-main">
          <div className="gb-zones">
            {ZONES.map((z) => (
              <div
                key={z}
                className={`gb-zone${over === z ? " over" : ""}${spec[z] ? " full" : ""}`}
                data-zone={z}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes(DRAG)) {
                    e.preventDefault();
                    setOver(z);
                  }
                }}
                onDragLeave={() => setOver(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setOver(null);
                  put(z, e.dataTransfer.getData(DRAG));
                }}
              >
                <label>
                  <span className="gb-zone-name">{t(ZONE_LABEL[z])}</span>
                  <select value={spec[z] ?? ""} onChange={(e) => put(z, e.target.value || undefined)} aria-label={t("Column for {zone}", { zone: t(ZONE_LABEL[z]) })}>
                    <option value="">{t("Drop a column")}</option>
                    {fields.map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </label>
                {spec[z] && (
                  <button className="gb-clear" aria-label={t("Take {name} out of {zone}", { name: fieldName(spec[z]) ?? "", zone: t(ZONE_LABEL[z]) })} onClick={() => put(z, undefined)}>
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="gb-marks" role="radiogroup" aria-label={t("Draw as")}>
            {MARKS.map((m) => (
              <button key={m.id} role="radio" aria-checked={spec.mark === m.id} className={spec.mark === m.id ? "on" : undefined} onClick={() => set({ mark: m.id })}>
                {t(m.label)}
              </button>
            ))}
          </div>
          <div className="gb-preview">{view.kind === "empty" ? <p className="gb-prompt">{t(view.prompt ?? "")}</p> : <BuilderPlot view={view} spec={spec} />}</div>
        </section>

        <section className="gb-format" aria-label={t("Look")}>
          <h3>{t("Look")}</h3>
          <label className="field">
            <span>{t("Colors")}</span>
            <select value={spec.palette} onChange={(e) => set({ palette: e.target.value as PaletteName })}>
              {(Object.keys(PALETTES) as PaletteName[]).map((k) => (
                <option key={k} value={k}>
                  {t(PALETTES[k].label)}
                </option>
              ))}
            </select>
          </label>
          {view.colorLevels.length > 0 && (
            <ul className="gb-levels" aria-label={t("Color for each {name}", { name: fieldName(spec.color) ?? "" })}>
              {view.colorLevels.slice(0, 12).map((lv, i) => (
                <li key={lv}>
                  <span className="gb-swatch" style={{ background: PALETTES[spec.palette].colors[i % 6] }} />
                  {lv}
                </li>
              ))}
              {view.colorLevels.length > 12 && <li className="gb-hint">{t("and {n} more", { n: view.colorLevels.length - 12 })}</li>}
            </ul>
          )}
          <label className="field">
            <span>{t("Point size")}</span>
            <input type="range" min={1.5} max={7} step={0.5} value={spec.pointSize} onChange={(e) => set({ pointSize: Number(e.target.value) })} />
          </label>
          <h3>{t("Panels")}</h3>
          <label className="check">
            <input type="checkbox" checked={spec.shared} onChange={(e) => set({ shared: e.target.checked })} />
            {t("Same axes in every panel")}
          </label>
          <h3>{t("Trend")}</h3>
          <div className="gb-seg" role="radiogroup" aria-label={t("Trend")}>
            {(["none", "linear"] as const).map((s) => (
              <button key={s} role="radio" aria-checked={spec.smoother === s} className={spec.smoother === s ? "on" : undefined} onClick={() => set({ smoother: s })} disabled={view.kind !== "scatter" && s !== "none"}>
                {s === "none" ? t("None") : t("Straight line")}
              </button>
            ))}
          </div>
          {spec.smoother === "linear" && view.kind === "scatter" && <p className="gb-hint">{t("The made graph gets a linear regression for each color, with its results.")}</p>}
        </section>
      </div>
    </Modal>
  );
}
