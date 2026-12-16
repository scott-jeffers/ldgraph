import { useEffect, useId, useRef, useState } from "react";
import type { DataTable, Graph, GraphOptions, PaletteName, SeriesStyle } from "../model/types";
import { closePairs, colorFor, ORDERED_PALETTES, PALETTES } from "../graph/palette";
import { seriesStyle } from "../menu/graphMenus";
import { t } from "../i18n";

const NAMES = Object.keys(PALETTES) as PaletteName[];

function Dots({ colors }: { colors: string[] }) {
  return (
    <span className="swatches" aria-hidden>
      {colors.slice(0, 5).map((c, i) => (
        <i key={i} style={{ background: c }} />
      ))}
    </span>
  );
}

/**
 * The graph's colors: one dropdown of palettes, each shown by its swatches, then one swatch per
 * data set that opens the system color picker for a color of your own. Two custom colors that
 * are hard to tell apart get a warning, never a block, since the marker shapes still differ.
 */
export function PalettePicker({ graph, table, set }: { graph: Graph; table: DataTable; set: (patch: Partial<GraphOptions>) => void }) {
  const o = graph.options;
  const [open, setOpen] = useState(false);
  const [hot, setHot] = useState(() => Math.max(0, NAMES.indexOf(o.palette)));
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    list.current?.focus();
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", away);
    return () => window.removeEventListener("pointerdown", away);
  }, [open]);

  const pick = (k: PaletteName) => {
    set({ palette: k });
    setOpen(false);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setHot((h) => (h + (e.key === "ArrowDown" ? 1 : NAMES.length - 1)) % NAMES.length);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(NAMES[hot]);
    } else if (e.key === "Escape" || e.key === "Tab") {
      setOpen(false);
    }
  };

  const shown = table.datasets.map((_, i) => i).filter((i) => !seriesStyle(graph, table, i).hidden);
  const colors = table.datasets.map((_, i) => (shown.includes(i) ? seriesStyle(graph, table, i).color : null));
  const own = (i: number) => !!o.series?.[table.datasets[i]?.id]?.color;
  const close = closePairs(colors).filter(([a, b]) => own(a) || own(b));
  const anyOwn = table.datasets.some((_, i) => own(i));
  const name = (i: number) => table.datasets[i]?.title || t("Data set {n}", { n: i + 1 });
  const setColor = (i: number, color: string | undefined) => {
    const dsId = table.datasets[i]?.id;
    if (!dsId) return;
    const series = { ...(o.series ?? {}) };
    const next: SeriesStyle = { ...(series[dsId] ?? {}), color };
    if (!color || color.toUpperCase() === colorFor(o.palette, i).toUpperCase()) delete next.color;
    if (Object.keys(next).length) series[dsId] = next;
    else delete series[dsId];
    set({ series });
  };
  const clearOwn = () => {
    const series: Record<string, SeriesStyle> = {};
    for (const [k, v] of Object.entries(o.series ?? {})) {
      const rest = { ...v };
      delete rest.color;
      if (Object.keys(rest).length) series[k] = rest;
    }
    set({ series });
  };

  return (
    <div className="palette-picker" ref={box}>
      <button
        type="button"
        className="palette-button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        data-field="palette"
        onClick={() => {
          setHot(Math.max(0, NAMES.indexOf(o.palette)));
          setOpen(!open);
        }}
      >
        <Dots colors={PALETTES[o.palette]?.colors ?? PALETTES.stain.colors} />
        <span>{t(PALETTES[o.palette]?.label ?? PALETTES.stain.label)}</span>
      </button>
      {open && (
        <ul className="palette-list" role="listbox" id={id} tabIndex={-1} ref={list} aria-label={t("Palettes")} aria-activedescendant={`${id}-${hot}`} onKeyDown={onKey}>
          {NAMES.map((k, i) => (
            <li
              key={k}
              id={`${id}-${i}`}
              role="option"
              aria-selected={o.palette === k}
              className={`${i === hot ? "hot" : ""}${o.palette === k ? " on" : ""}${k === ORDERED_PALETTES[0] || k === "mono" ? " gap" : ""}`}
              onPointerEnter={() => setHot(i)}
              onClick={() => pick(k)}
            >
              <Dots colors={PALETTES[k].colors} />
              <span>{t(PALETTES[k].label)}</span>
              <small>{t(PALETTES[k].hint)}</small>
            </li>
          ))}
        </ul>
      )}
      {table.datasets.length > 0 && (
        <div className="own-colors">
          <span className="own-head">{t("Your own colors")}</span>
          <div className="own-chips">
            {shown.map((i) => (
              <label key={table.datasets[i].id} className={`own-chip${own(i) ? " set" : ""}`} title={t("Pick a color for {name}", { name: name(i) })}>
                <input type="color" value={colors[i] ?? "#000000"} onChange={(e) => setColor(i, e.target.value.toUpperCase())} aria-label={t("Color of {name}", { name: name(i) })} />
                <i style={{ background: colors[i] ?? undefined }} aria-hidden />
                <span>{name(i)}</span>
              </label>
            ))}
          </div>
          {close.length > 0 && (
            <p className="hint warn" role="status">
              {t("{a} and {b} are hard to tell apart. Their marker shapes still differ.", { a: name(close[0][0]), b: name(close[0][1]) })}
            </p>
          )}
          {anyOwn && (
            <button type="button" className="btn ghost small" onClick={clearOwn}>
              {t("Back to {name} colors", { name: t(PALETTES[o.palette]?.label ?? PALETTES.stain.label) })}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
