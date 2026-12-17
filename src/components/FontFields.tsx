import { useEffect, useId, useState } from "react";
import type { GraphOptions, TextLook, TextPart } from "../model/types";
import { clampPt, DEFAULT_FONT, fontInfo, FONTS, MAX_PT, MIN_PT, TEXT_SIZES } from "../graph/fonts";
import { t } from "../i18n";

/** A size in points that can be typed or stepped; commits whole and half points within range. */
export function PtInput({ value, onChange, label, field, placeholder }: { value: number | undefined; onChange: (pt: number | undefined) => void; label: string; field?: string; placeholder?: string }) {
  const [text, setText] = useState(value === undefined ? "" : String(value));
  useEffect(() => setText(value === undefined ? "" : String(value)), [value]);
  const listId = `pt-sizes-${useId().replace(/:/g, "")}`;
  return (
    <span className="pt-input">
      <input
        type="number"
        min={MIN_PT}
        max={MAX_PT}
        step={0.5}
        list={listId}
        aria-label={label}
        data-field={field}
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (e.target.value === "") return onChange(undefined);
          const v = +e.target.value;
          if (Number.isFinite(v) && v >= MIN_PT && v <= MAX_PT) onChange(clampPt(v));
        }}
        onBlur={() => setText(value === undefined ? "" : String(value))}
      />
      <span aria-hidden>pt</span>
      <datalist id={listId}>
        {TEXT_SIZES.map((pt) => (
          <option key={pt} value={pt} />
        ))}
      </datalist>
    </span>
  );
}

/** The graph's typeface, each name shown in its own face, and the label and title sizes. */
export function FontFields({ o, set, graphId }: { o: GraphOptions; set: (patch: Partial<GraphOptions>, key?: string) => void; graphId: string }) {
  const cur = fontInfo(o.fontFamily);
  return (
    <div className="font-fields">
      <label className="field">
        <span>{t("Font")}</span>
        <select data-field="font" value={cur.id} style={{ fontFamily: cur.css }} onChange={(e) => set({ fontFamily: e.target.value === DEFAULT_FONT ? undefined : (e.target.value as GraphOptions["fontFamily"]) })}>
          {FONTS.map((f) => (
            <option key={f.id} value={f.id} style={{ fontFamily: f.css }}>
              {f.name} · {t(f.kind)}
            </option>
          ))}
        </select>
      </label>
      <div className="size-row">
        <label className="field">
          <span>{t("Text size")}</span>
          <PtInput field="text-size" label={t("Text size")} value={o.fontPt ?? 8} onChange={(pt) => set({ fontPt: pt ?? 8 }, `font-${graphId}`)} />
        </label>
        <label className="field">
          <span>{t("Title size")}</span>
          <PtInput field="title-size" label={t("Title size")} placeholder={t("Auto")} value={o.titlePt} onChange={(pt) => set({ titlePt: pt }, `title-pt-${graphId}`)} />
        </label>
      </div>
      <label className="field">
        <span>{t("Axis title size")}</span>
        <PtInput field="label-size" label={t("Axis title size")} placeholder={t("Auto")} value={o.labelPt} onChange={(pt) => set({ labelPt: pt }, `label-pt-${graphId}`)} />
      </label>
      <p className="hint">{t("Labels and ticks use the text size; axis titles are a point larger unless you set their size. 6 to 8 pt suits journals, 12 pt or more suits slides.")}</p>
      <TextLooks o={o} set={set} />
    </div>
  );
}

const PARTS: { part: TextPart; label: string; bold: boolean }[] = [
  { part: "title", label: "Title", bold: true },
  { part: "xTitle", label: "X axis title", bold: true },
  { part: "yTitle", label: "Y axis title", bold: true },
  { part: "ticks", label: "Tick labels", bold: false },
  { part: "legend", label: "Legend", bold: false },
];

/** Bold, italic and color for each kind of text on the graph. */
function TextLooks({ o, set }: { o: GraphOptions; set: (patch: Partial<GraphOptions>, key?: string) => void }) {
  const patch = (part: TextPart, p: Partial<TextLook>) => {
    const next: TextLook = { ...o.textLook?.[part], ...p };
    for (const k of Object.keys(next) as (keyof TextLook)[]) if (next[k] === undefined) delete next[k];
    const all = { ...o.textLook, [part]: next };
    if (!Object.keys(next).length) delete all[part];
    set({ textLook: Object.keys(all).length ? all : undefined });
  };
  return (
    <div className="text-looks" role="group" aria-label={t("Look of each kind of text")}>
      {PARTS.map(({ part, label, bold }) => {
        const lk = o.textLook?.[part] ?? {};
        const isBold = lk.bold ?? bold;
        return (
          <div key={part} className="text-look" data-part={part}>
            <span>{t(label)}</span>
            <button type="button" className={`tl-btn${isBold ? " on" : ""}`} aria-pressed={isBold} aria-label={t("Bold {what}", { what: t(label) })} title={t("Bold")} onClick={() => patch(part, { bold: !isBold === bold ? undefined : !isBold })}>
              <b>B</b>
            </button>
            <button type="button" className={`tl-btn${lk.italic ? " on" : ""}`} aria-pressed={!!lk.italic} aria-label={t("Italic {what}", { what: t(label) })} title={t("Italic")} onClick={() => patch(part, { italic: lk.italic ? undefined : true })}>
              <i>I</i>
            </button>
            <input type="color" aria-label={t("Color of {what}", { what: t(label) })} value={lk.color ?? "#000000"} onChange={(e) => patch(part, { color: e.target.value.toLowerCase() === "#000000" ? undefined : e.target.value })} />
          </div>
        );
      })}
    </div>
  );
}
