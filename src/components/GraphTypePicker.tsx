import { useMemo } from "react";
import type { DataTable, GraphOptions } from "../model/types";
import { currentType, typeStates, type TypeState } from "../graph/graphTypes";
import { conversion, type ConvertOptions } from "../model/convert";
import { typeIcon } from "../graph/typeIcons";
import { t } from "../i18n";

/**
 * The Format panel's graph type section: every graph type, in three groups. Types that fit
 * the table come first; types that fit after a step (the graph reads the table another way,
 * and the table is not changed) come next with a small corner mark; the rest are folded away
 * at the bottom, each with the reason it doesn't fit.
 */
export function GraphTypePicker({
  table,
  options: o,
  set,
  onChangeTable,
}: {
  table: DataTable;
  options: GraphOptions;
  set: (patch: Partial<GraphOptions>) => void;
  /** Open Change table type, when that is available. */
  onChangeTable?: () => void;
}) {
  const states = useMemo(() => typeStates(table), [table]);
  const cur = currentType(table, o);
  const fit = states.filter((s) => s.state === "fit");
  const step = states.filter((s) => s.state === "step");
  const no = states.filter((s) => s.state === "no");
  const curState = states.find((s) => s.id === cur && (s.state === "fit" || o.view));
  const viewed = !!o.view && o.view.kind !== table.kind;

  const tile = (s: TypeState) => {
    const on = cur === s.id && (s.state === "step") === viewed;
    return (
      <button
        key={s.id}
        type="button"
        role="radio"
        aria-checked={on}
        className={`${on ? "on" : ""}${s.state === "step" ? " step" : ""}`}
        title={t(s.note)}
        onClick={() => s.patch && set(s.patch)}
      >
        {typeIcon(s.icon)}
        <span>{t(s.name)}</span>
      </button>
    );
  };

  const questions = viewed ? conversion(table, o.view!.kind).questions : [];
  const opts: ConvertOptions = o.view?.opts ?? {};

  return (
    <>
      <div className="type-grid" role="radiogroup" aria-label={t("Graph type")}>
        {fit.map(tile)}
      </div>
      {step.length > 0 && (
        <>
          <p className="type-group">
            {t("After a step")} <small>{t("the table stays as it is")}</small>
          </p>
          <div className="type-grid" role="radiogroup" aria-label={t("Graph types after a step")}>
            {step.map(tile)}
          </div>
        </>
      )}
      {viewed && curState && (
        <div className="step-card" aria-live="polite">
          <b>{t(curState.name)}</b>
          <p>{t(curState.note)}</p>
          {questions.map((q) => (
            <label key={q.key} className="field">
              <span>{t(q.label)}</span>
              <select
                value={String(opts[q.key] ?? q.choices[0]?.value)}
                onChange={(e) => {
                  const c = q.choices.find((x) => String(x.value) === e.target.value);
                  if (c) set({ view: { kind: o.view!.kind, opts: { ...opts, [q.key]: c.value } } });
                }}
              >
                {q.choices.map((c) => (
                  <option key={String(c.value)} value={String(c.value)}>
                    {t(c.label, c.params)}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {onChangeTable && (
            <button type="button" className="linkish" onClick={onChangeTable}>
              {t("Change the table type instead")}
            </button>
          )}
        </div>
      )}
      {no.length > 0 && (
        <details className="type-nofit">
          <summary>{t("Doesn’t fit this table ({n})", { n: String(no.length) })}</summary>
          <ul>
            {no.map((s) => (
              <li key={s.id}>
                {typeIcon(s.icon)}
                <span>
                  <b>{t(s.name)}</b>
                  {t(s.note)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

/** The line under a graph that names its step, or null when the graph reads its table as it is. */
export function stepCaption(table: DataTable, o: GraphOptions): string | null {
  if (!o.view || o.view.kind === table.kind) return null;
  const s = typeStates(table).find((x) => x.id === currentType(table, o) && x.state === "step");
  return s ? t(s.note) : null;
}
