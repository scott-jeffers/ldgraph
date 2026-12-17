import { useEffect, useMemo, useRef, useState } from "react";
import { Modal } from "../components/Modal";
import { useStore } from "../model/store";
import { useUI } from "../model/ui";
import { PALETTES, colorFor } from "../graph/palette";
import type { PaletteName } from "../model/types";
import { BuilderPlot } from "./BuilderPlot";
import { DEFAULT_SPEC, MARKS, ZONE_LABEL, buildView, fieldsOf, grouping, guessZone, levelsOf, place, recordLabel, zoneOf, type Field, type Spec, type Zone } from "./model";
import { makeGraphs } from "./make";
import { useBuilder } from "./state";
import { IconSparkle, IconUndo } from "../components/icons";
import { t, useT } from "../i18n";
import "./GraphBuilder.css";

const DRAG = "application/x-ldgraph-field";

/** Every validated palette color once, for picking a group's color. */
const SWATCHES = [...new Set(Object.values(PALETTES).flatMap((p) => p.colors))];

/** A starting point offered on an empty builder, made from the table's own columns. */
interface Starter {
  label: string;
  spec: Spec;
}

function startersFor(fields: Field[], palette: PaletteName): Starter[] {
  const groups = fields.filter((f) => (f.kind === "category" || levelsOf(f).length <= 12) && levelsOf(f).length >= 2 && levelsOf(f).length <= 12);
  const nums = fields.filter((f) => f.kind === "number" && !groups.includes(f));
  const out: Starter[] = [];
  const base = { ...DEFAULT_SPEC, palette };
  const [a, b] = nums;
  const [g, h] = groups;
  if (a && b)
    out.push({
      label: t("{y} against {x}{by}, with a smooth curve", { y: b.name, x: a.name, by: g ? t(", colored by {c}", { c: g.name }) : "" }),
      spec: { ...base, x: a.key, y: [b.key], color: g?.key, trend: "smooth" },
    });
  if (a && g) out.push({ label: t("{y} by {x} as box plots with every value", { y: a.name, x: g.name }), spec: { ...base, x: g.key, y: [a.key], mark: "box", points: true } });
  if (a && b && g && h)
    out.push({
      label: t("A grid of {y} against {x}, split by {a} and {d}", { y: b.name, x: a.name, a: h.name, d: g.name }),
      spec: { ...base, x: a.key, y: [b.key], across: h.key, down: g.key, trend: "linear" },
    });
  else if (a && b && h) out.push({ label: t("{y} against {x}, one panel for each {p}", { y: b.name, x: a.name, p: h.name }), spec: { ...base, x: a.key, y: [b.key], across: h.key, trend: "linear" } });
  if (a) out.push({ label: t("How {y} is spread: a histogram{by}", { y: a.name, by: g ? t(", colored by {c}", { c: g.name }) : "" }), spec: { ...base, y: [a.key], color: g?.key, mark: "hist" } });
  return out.slice(0, 4);
}

/**
 * The graph builder: the table's columns on the left, the preview in the middle with drop
 * zones on its edges (Y left, X below, splits above and to the right), and formatting on the
 * right (colors are part of exploring). The preview follows a dragged column before it is
 * dropped. "Make this a graph" turns the view into ordinary tables, graphs and a layout.
 */
export function GraphBuilder() {
  useT();
  const tableId = useBuilder((s) => s.tableId);
  const table = useStore((s) => s.project.tables.find((x) => x.id === tableId));
  const close = () => useBuilder.getState().close();
  const fields = useMemo(() => (table ? fieldsOf(table) : []), [table]);
  const [spec, setSpecRaw] = useState<Spec>(DEFAULT_SPEC);
  const [history, setHistory] = useState<Spec[]>([]);
  /** The column being dragged, and the zone it hovers: the preview shows that result. */
  const [drag, setDrag] = useState<{ key: string; from: Zone | null } | null>(null);
  const [over, setOver] = useState<{ zone: Zone | "guess"; add?: boolean } | null>(null);
  const [ticked, setTicked] = useState<string[]>([]);
  const dropped = useRef(false);
  /** The column whose drag is still going on, so a late preview update can't outlive it. */
  const live = useRef<{ key: string; from: Zone | null } | null>(null);

  const setSpec = (next: Spec | ((s: Spec) => Spec)) =>
    setSpecRaw((s) => {
      const n = typeof next === "function" ? next(s) : next;
      if (n !== s) setHistory((h) => [...h.slice(-49), s]);
      return n;
    });
  const undo = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    setSpecRaw(prev);
  };
  const set = (patch: Partial<Spec>) => setSpec((s) => ({ ...s, ...patch }));

  const field = (k?: string) => fields.find((f) => f.key === k);
  const target = (o: NonNullable<typeof over>, key: string): Zone => (o.zone === "guess" ? guessZone(field(key)!, spec) : o.zone);
  const shown = drag && over ? place(spec, target(over, drag.key), drag.key, over.add) : spec;
  const view = useMemo(() => buildView(fields, shown), [fields, shown]);
  const starters = useMemo(() => startersFor(fields, spec.palette), [fields, spec.palette]);

  // Ctrl+Z inside the builder steps back through its own changes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) {
        e.preventDefault();
        e.stopPropagation();
        undo();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  if (!table) return null;

  const isEmpty = !spec.x && !spec.y.length && !spec.color && !spec.across && !spec.down && !spec.size;
  const used = new Set([spec.x, spec.color, spec.size, spec.across, spec.down, ...spec.y].filter(Boolean));

  /** Click a column: it goes where it most likely belongs. */
  const quickPut = (f: Field) => setSpec((s) => place(s, guessZone(f, s), f.key));

  const startDrag = (e: React.DragEvent, key: string, from: Zone | null) => {
    e.dataTransfer.setData(DRAG, key);
    e.dataTransfer.effectAllowed = "move";
    dropped.current = false;
    const d = { key, from };
    live.current = d;
    // Let the browser take its drag picture before the preview changes.
    requestAnimationFrame(() => {
      if (live.current === d) setDrag(d);
    });
  };
  const endDrag = () => {
    const d = live.current;
    live.current = null;
    // A column dragged out of a zone and let go anywhere else leaves the graph.
    if (d?.from && !dropped.current) setSpec((s) => removeKey(s, d.key));
    setDrag(null);
    setOver(null);
  };
  const removeKey = (s: Spec, key: string): Spec => {
    const z = zoneOf(s, key);
    if (!z) return s;
    if (z === "y") return { ...s, y: s.y.filter((k) => k !== key) };
    const n = { ...s };
    delete n[z];
    return n;
  };
  const dropProps = (zone: Zone | "guess", add = false) => ({
    onDragEnter: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG)) return;
      e.preventDefault();
      setOver({ zone, add });
    },
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG)) return;
      e.preventDefault();
      e.stopPropagation();
      if (over?.zone !== zone || !!over?.add !== add) setOver({ zone, add });
    },
    onDragLeave: (e: React.DragEvent) => {
      if (e.currentTarget.contains(e.relatedTarget as Node)) return;
      setOver((o) => (o?.zone === zone && !!o.add === add ? null : o));
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dropped.current = true;
      const key = e.dataTransfer.getData(DRAG) || live.current?.key || drag?.key;
      live.current = null;
      if (key) setSpec((s) => place(s, zone === "guess" ? guessZone(field(key)!, s) : zone, key, add));
      setOver(null);
      setDrag(null);
    },
  });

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

  /** One drop zone: its name, the columns in it (draggable chips) and a menu for keyboards. */
  const zone = (z: Zone, cls: string) => {
    const keys = z === "y" ? spec.y : spec[z] ? [spec[z] as string] : [];
    const hot = over && over.zone === z;
    return (
      <div className={`gb-zone ${cls}${hot && !over.add ? " over" : ""}${keys.length ? " full" : ""}${drag ? " armed" : ""}`} data-zone={z} {...dropProps(z)}>
        <span className="gb-zone-name">{t(ZONE_LABEL[z])}</span>
        <div className="gb-chips">
          {keys.map((k) => (
            <span key={k} className="gb-chip" draggable onDragStart={(e) => startDrag(e, k, z)} onDragEnd={endDrag} title={t("Drag to another zone, or off the graph to take it out")}>
              {field(k)?.name}
              <button className="gb-clear" aria-label={t("Take {name} out of {zone}", { name: field(k)?.name ?? "", zone: t(ZONE_LABEL[z]) })} onClick={() => setSpec((s) => removeKey(s, k))}>
                ×
              </button>
            </span>
          ))}
          {z === "y" && keys.length > 0 && (
            <span className={`gb-add${hot && over.add ? " over" : ""}`} {...dropProps("y", true)}>
              {t("+ add")}
            </span>
          )}
        </div>
        <select
          className="gb-pick"
          value={z === "y" ? (spec.y[0] ?? "") : ((spec[z] as string | undefined) ?? "")}
          onChange={(e) => setSpec((s) => (e.target.value ? place(s, z, e.target.value) : z === "y" ? { ...s, y: [] } : removeKey(s, s[z] as string)))}
          aria-label={t("Column for {zone}", { zone: t(ZONE_LABEL[z]) })}
        >
          <option value="">{keys.length ? t("Choose…") : t("Drop here or choose…")}</option>
          {fields.map((f) => (
            <option key={f.key} value={f.key}>
              {f.name}
            </option>
          ))}
        </select>
      </div>
    );
  };

  const groupable = fields.filter((f) => f.kind === "category" || levelsOf(f).length <= 12);
  const keepField = field(spec.keep?.key);
  const keepLevels = keepField ? grouping(keepField).levels : [];
  const colorOf = (lv: string, i: number) => spec.colors[lv] ?? colorFor(spec.palette, i);
  const cats = view.kind === "categories";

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
      <div className={`gb${drag ? " dragging" : ""}`}>
        <section className="gb-fields" aria-label={t("Columns")}>
          <h3>{t("Columns")}</h3>
          <p className="gb-hint">{t("Drag a column onto the graph, or click it to place it.")}</p>
          <ul>
            {fields.map((f) => (
              <li key={f.key}>
                <button
                  className={`gb-field${used.has(f.key) ? " used" : ""}`}
                  draggable
                  onDragStart={(e) => startDrag(e, f.key, null)}
                  onDragEnd={endDrag}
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
          <div className="gb-bar">
            <div className="gb-marks" role="radiogroup" aria-label={t("Draw as")}>
              {MARKS.map((m) => (
                <button key={m.id} role="radio" aria-checked={spec.mark === m.id} className={spec.mark === m.id ? "on" : undefined} onClick={() => set({ mark: m.id })}>
                  {t(m.label)}
                </button>
              ))}
            </div>
            <span className="gb-bar-gap" />
            <button className="btn ghost sm" onClick={undo} disabled={!history.length} title={t("Undo (Ctrl+Z)")}>
              <IconUndo /> {t("Undo")}
            </button>
            <button className="btn ghost sm" onClick={() => setSpec({ ...DEFAULT_SPEC, palette: spec.palette })} disabled={isEmpty}>
              {t("Start over")}
            </button>
          </div>
          <div className="gb-side-zones">
            {zone("color", "gb-z-color")}
            {zone("size", "gb-z-size")}
          </div>
          <div className="gb-stage">
            {zone("across", "gb-z-across")}
            {zone("y", "gb-z-y")}
            <div className={`gb-preview${over?.zone === "guess" ? " over" : ""}`} data-zone="guess" {...dropProps("guess")}>
              {view.kind !== "empty" ? (
                <BuilderPlot view={view} spec={shown} label={(rec) => recordLabel(fields, rec)} />
              ) : isEmpty && !drag ? (
                <div className="gb-start">
                  <p className="gb-start-lead">
                    <IconSparkle /> {t("Drag a column anywhere on the graph, or start from one of these:")}
                  </p>
                  <ul>
                    {starters.map((s) => (
                      <li key={s.label}>
                        <button className="gb-starter" onClick={() => setSpec(s.spec)}>
                          {s.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="gb-prompt">{t(view.prompt ?? "")}</p>
              )}
            </div>
            {zone("down", "gb-z-down")}
            {zone("x", "gb-z-x")}
          </div>
          {view.notes.length > 0 && <p className="gb-hint">{view.notes.map((x) => t(x)).join(" ")}</p>}
        </section>

        <section className="gb-format" aria-label={t("Look")}>
          <h3>{t("Look")}</h3>
          <label className="field">
            <span>{t("Colors")}</span>
            <select value={spec.palette} onChange={(e) => set({ palette: e.target.value as PaletteName, colors: {} })}>
              {(Object.keys(PALETTES) as PaletteName[]).map((k) => (
                <option key={k} value={k}>
                  {t(PALETTES[k].label)}
                </option>
              ))}
            </select>
          </label>
          {view.colorLevels.length > 0 && (
            <>
              <ul className="gb-levels" aria-label={t("Groups and their colors")}>
                {view.colorLevels.slice(0, 16).map((lv, i) => (
                  <li key={lv}>
                    <label>
                      <input type="checkbox" checked={ticked.includes(lv)} onChange={() => setTicked((tk) => (tk.includes(lv) ? tk.filter((x) => x !== lv) : [...tk, lv]))} />
                      <span className="gb-swatch" style={{ background: colorOf(lv, i) }} />
                      {lv}
                    </label>
                  </li>
                ))}
                {view.colorLevels.length > 16 && <li className="gb-hint">{t("and {n} more", { n: view.colorLevels.length - 16 })}</li>}
              </ul>
              <p className="gb-hint">{ticked.length ? t("Pick a color for the ticked groups:") : t("Tick groups to give them a color of your own, or one color together.")}</p>
              {ticked.length > 0 && (
                <div className="gb-swatches" role="group" aria-label={t("Color for the ticked groups")}>
                  {SWATCHES.map((c) => (
                    <button
                      key={c}
                      className="gb-swatch-btn"
                      style={{ background: c }}
                      aria-label={c}
                      onClick={() => set({ colors: { ...spec.colors, ...Object.fromEntries(ticked.map((lv) => [lv, c])) } })}
                    />
                  ))}
                </div>
              )}
              {Object.keys(spec.colors).length > 0 && (
                <button className="btn ghost sm" onClick={() => set({ colors: {} })}>
                  {t("Back to the palette's colors")}
                </button>
              )}
            </>
          )}
          <label className="field">
            <span>{t("Point size")}</span>
            <input type="range" min={1.5} max={7} step={0.5} value={spec.pointSize} onChange={(e) => set({ pointSize: Number(e.target.value) })} />
          </label>

          {view.kind === "scatter" && (
            <>
              <h3>{t("Trend")}</h3>
              <div className="gb-seg" role="radiogroup" aria-label={t("Trend")}>
                {(["none", "linear", "smooth"] as const).map((s) => (
                  <button key={s} role="radio" aria-checked={spec.trend === s} className={spec.trend === s ? "on" : undefined} onClick={() => set({ trend: s })}>
                    {s === "none" ? t("None") : s === "linear" ? t("Straight line") : t("Smooth curve")}
                  </button>
                ))}
              </div>
              {spec.trend === "linear" && <p className="gb-hint">{t("The made graph gets a linear regression for each color, with its results.")}</p>}
              {spec.trend === "smooth" && <p className="gb-hint">{t("A LOWESS curve (two-thirds of the data in each local fit) for each color.")}</p>}
            </>
          )}
          {cats && spec.mark !== "box" && (
            <label className="field">
              <span>{t("Error bars")}</span>
              <select value={spec.errors} onChange={(e) => set({ errors: e.target.value as Spec["errors"] })}>
                <option value="sd">{t("Mean and SD")}</option>
                <option value="sem">{t("Mean and SEM")}</option>
                <option value="ci95">{t("Mean with 95% CI")}</option>
                <option value="none">{t("Mean only")}</option>
              </select>
            </label>
          )}
          {cats && spec.mark !== "points" && (
            <label className="check">
              <input type="checkbox" checked={spec.points} onChange={(e) => set({ points: e.target.checked })} />
              {t("Show every value on top")}
            </label>
          )}
          {(spec.mark === "bars" || spec.mark === "hist") && view.colorLevels.length > 1 && (
            <label className="check">
              <input type="checkbox" checked={spec.stacked} onChange={(e) => set({ stacked: e.target.checked })} />
              {t("Stack the colors")}
            </label>
          )}
          {cats && view.xLevels.length > 1 && (
            <label className="field">
              <span>{t("Order of {name}", { name: view.xName })}</span>
              <select value={spec.order} onChange={(e) => set({ order: e.target.value as Spec["order"] })}>
                <option value="data">{t("As in the table")}</option>
                <option value="up">{t("By mean, low to high")}</option>
                <option value="down">{t("By mean, high to low")}</option>
              </select>
            </label>
          )}
          <label className="check">
            <input type="checkbox" checked={spec.caption} onChange={(e) => set({ caption: e.target.checked })} />
            {t("Write N, mean and median")}
          </label>
          {view.panels.length > 1 && (
            <label className="check">
              <input type="checkbox" checked={spec.shared} onChange={(e) => set({ shared: e.target.checked })} />
              {t("Same axes in every panel")}
            </label>
          )}

          <h3>{t("Show only")}</h3>
          <select
            aria-label={t("Show only some groups of")}
            value={spec.keep?.key ?? ""}
            onChange={(e) => {
              const f = field(e.target.value);
              set({ keep: f ? { key: f.key, levels: grouping(f).levels } : undefined });
            }}
          >
            <option value="">{t("Every row")}</option>
            {groupable.map((f) => (
              <option key={f.key} value={f.key}>
                {t("Some {name}", { name: f.name })}
              </option>
            ))}
          </select>
          {keepField && (
            <ul className="gb-levels gb-keep" aria-label={t("Groups to show")}>
              {keepLevels.map((lv) => (
                <li key={lv}>
                  <label>
                    <input
                      type="checkbox"
                      checked={spec.keep!.levels.includes(lv)}
                      onChange={() => set({ keep: { key: spec.keep!.key, levels: spec.keep!.levels.includes(lv) ? spec.keep!.levels.filter((x) => x !== lv) : [...spec.keep!.levels, lv] } })}
                    />
                    {lv}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  );
}
