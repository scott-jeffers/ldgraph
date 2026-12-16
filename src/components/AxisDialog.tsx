import { useState } from "react";
import type { DataTable, Graph, GraphOptions } from "../model/types";
import { Modal } from "./Modal";
import { letter } from "../model/factory";
import { t } from "../i18n";

/** Numbers typed as a list: "0, 50, 100" or "0 50 100" (a typographic minus works too). Null when any entry isn't a number. */
export function parseTickList(s: string): number[] | null {
  const parts = s
    .replace(/[−–]/g, "-")
    .split(/[,;\s]+/)
    .filter((p) => p !== "");
  if (!parts.length) return [];
  const out = parts.map(Number);
  return out.every(Number.isFinite) ? out : null;
}

/**
 * Labels typed as a list. Commas separate them unless the text has semicolons or line breaks,
 * so a label can hold a comma ("1,000") when the labels are split by semicolons.
 */
export function parseLabelList(s: string): string[] {
  if (!s.trim()) return [];
  const sep = /[;\n]/.test(s) ? /\s*[;\n]\s*/ : /\s*,\s*/;
  return s.split(sep).map((x) => x.trim());
}

const fmtList = (v: (number | string)[] | null | undefined) => (v ?? []).map((x) => (typeof x === "number" ? String(x).replace("-", "−") : x)).join(", ");

type Mode = "auto" | "every" | "list";

/**
 * Range and ticks for one axis, typed freely: the ends, a tick spacing or an exact list of
 * ticks, any text as their labels, and minor ticks between them. The graph redraws as you type.
 * On a category axis (column graphs) it edits the label under each group instead.
 */
export function AxisDialog({ axis, graph, table, set, onClose }: { axis: "x" | "y"; graph: Graph; table: DataTable; set: (patch: Partial<GraphOptions>, key?: string) => void; onClose: () => void }) {
  const o = graph.options;
  const category = axis === "x" && table.kind !== "xy";
  const k = (name: string) => `${axis}${name}`;
  const min = (axis === "y" ? o.yMin : o.xMin) ?? null;
  const max = (axis === "y" ? o.yMax : o.xMax) ?? null;
  const step = (axis === "y" ? o.yStep : o.xStep) ?? null;
  const ticks = (axis === "y" ? o.yTicks : o.xTicks) ?? null;
  const labels = (axis === "y" ? o.yTickLabels : o.xTickLabels) ?? null;
  const minor = (axis === "y" ? o.yMinor : o.xMinor) ?? 0;
  const [mode, setMode] = useState<Mode>(ticks?.length ? "list" : step ? "every" : "auto");
  const [tickText, setTickText] = useState(fmtList(ticks));
  const [labelText, setLabelText] = useState(labels ? (labels.some((l) => l.includes(",")) ? labels.join("; ") : labels.join(", ")) : "");
  const bad = mode === "list" && parseTickList(tickText) === null;
  const key = `axis-${axis}-${graph.id}`;
  const put = (patch: Record<string, unknown>) => set(patch as Partial<GraphOptions>, key);
  const log = axis === "y" ? !!o.yLog : !!o.xLog;
  const title = category ? t("X axis: labels") : axis === "y" ? t("Y axis: range and ticks") : t("X axis: range and ticks");

  const chooseMode = (m: Mode) => {
    setMode(m);
    if (m === "auto") put({ [k("Step")]: null, [k("Ticks")]: null, [k("TickLabels")]: null });
    if (m === "every") put({ [k("Ticks")]: null, [k("TickLabels")]: null });
    if (m === "list") {
      const list = parseTickList(tickText);
      put({ [k("Step")]: null, [k("Ticks")]: list?.length ? list : null });
    }
  };
  const reset = () => {
    setMode("auto");
    setTickText("");
    setLabelText("");
    if (category) put({ xLabels: undefined });
    else put({ [k("Min")]: null, [k("Max")]: null, [k("Step")]: null, [k("Ticks")]: null, [k("TickLabels")]: null, [k("Minor")]: undefined });
  };

  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={reset}>
            {t("Reset to automatic")}
          </button>
          <button className="btn primary" onClick={onClose} disabled={bad}>
            {t("Done")}
          </button>
        </>
      }
    >
      <div className="axis-dialog">
        <p className="hint lead">{t("The graph updates as you type. Leave a field empty for automatic.")}</p>
        {category ? (
          <>
            {table.datasets.map((d, i) => (
              <label className="field" key={d.id}>
                <span>{d.title || t("Data set {n}", { n: letter(i) })}</span>
                <input
                  type="text"
                  placeholder={d.title}
                  value={o.xLabels?.[d.id] ?? ""}
                  data-autofocus={i === 0 ? "" : undefined}
                  onChange={(e) => {
                    const next = { ...(o.xLabels ?? {}) };
                    if (e.target.value === "") delete next[d.id];
                    else next[d.id] = e.target.value;
                    put({ xLabels: Object.keys(next).length ? next : undefined });
                  }}
                />
              </label>
            ))}
            <p className="hint">{t("These labels change the graph only. The data table keeps its column titles.")}</p>
          </>
        ) : (
          <>
            <div className="axis-range">
              <span className="axis-lab">{t("Range")}</span>
              <input
                type="number"
                aria-label={t("Minimum")}
                placeholder={t("Auto")}
                data-autofocus=""
                value={min ?? ""}
                onChange={(e) => put({ [k("Min")]: e.target.value === "" ? null : +e.target.value })}
              />
              <span>{t("to")}</span>
              <input
                type="number"
                aria-label={t("Maximum")}
                placeholder={t("Auto")}
                value={max ?? ""}
                onChange={(e) => put({ [k("Max")]: e.target.value === "" ? null : +e.target.value })}
              />
            </div>
            <fieldset className="axis-ticks">
              <legend>{t("Ticks")}</legend>
              <label className="radio-row">
                <input type="radio" name={`ticks-${axis}`} checked={mode === "auto"} onChange={() => chooseMode("auto")} />
                {t("Automatic")}
              </label>
              <label className="radio-row">
                <input type="radio" name={`ticks-${axis}`} checked={mode === "every"} disabled={log} onChange={() => chooseMode("every")} />
                {t("Every")}
                <input
                  type="number"
                  min={0}
                  className="inline-num"
                  aria-label={t("Tick spacing")}
                  disabled={log}
                  value={step ?? ""}
                  onFocus={() => mode !== "every" && chooseMode("every")}
                  onChange={(e) => put({ [k("Step")]: e.target.value === "" || +e.target.value <= 0 ? null : +e.target.value, [k("Ticks")]: null })}
                />
              </label>
              <label className="radio-row top">
                <input type="radio" name={`ticks-${axis}`} checked={mode === "list"} onChange={() => chooseMode("list")} />
                <span className="grow">
                  {t("At these values")}
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0, 50, 100, 150"
                    aria-invalid={bad || undefined}
                    value={tickText}
                    onFocus={() => mode !== "list" && chooseMode("list")}
                    onChange={(e) => {
                      setTickText(e.target.value);
                      const list = parseTickList(e.target.value);
                      if (list) put({ [k("Ticks")]: list.length ? list : null, [k("Step")]: null });
                    }}
                  />
                  {bad && <span className="field-error">{t("Type numbers separated by commas or spaces.")}</span>}
                </span>
              </label>
            </fieldset>
            <label className="field">
              <span>{t("Tick labels")}</span>
              <input
                type="text"
                disabled={mode !== "list"}
                placeholder={mode === "list" ? t("Optional, one per tick") : t("Pick “At these values” to label ticks")}
                value={labelText}
                onChange={(e) => {
                  setLabelText(e.target.value);
                  const list = parseLabelList(e.target.value);
                  put({ [k("TickLabels")]: list.length ? list : null });
                }}
              />
            </label>
            <p className="hint">{t("Any text works, in tick order. Separate labels with commas, or with semicolons when a label holds a comma. A blank label keeps the number.")}</p>
            <label className="field">
              <span>{t("Minor ticks")}</span>
              <select value={minor} onChange={(e) => put({ [k("Minor")]: +e.target.value || undefined })}>
                <option value={0}>{log ? t("Automatic") : t("None")}</option>
                {[1, 2, 3, 4, 9].map((n) => (
                  <option key={n} value={n}>
                    {n === 1 ? t("1 between each tick") : t("{n} between each tick", { n })}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t("Axis numbers")}</span>
              <select value={o.numFormat ?? "auto"} onChange={(e) => set({ numFormat: e.target.value as "auto" | "thousands" | "sci" })}>
                <option value="auto">{t("Plain (12500)")}</option>
                <option value="thousands">{t("Thousands separators (12,500)")}</option>
                <option value="sci">{t("Scientific (1.25×10⁴)")}</option>
              </select>
            </label>
          </>
        )}
      </div>
    </Modal>
  );
}
