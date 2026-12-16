import { useMemo, useState } from "react";
import { Modal } from "./Modal";
import { useStore } from "../model/store";
import { useUI } from "../model/ui";
import { KINDS } from "../model/kinds";
import { KIND_ORDER, conversion, convertTable, defaultOptions, rowCount, rowLabel, type ConvertOptions } from "../model/convert";
import { changeTableKind, linkedChanges } from "../model/changeKind";
import type { DataTable, TableKind } from "../model/types";
import { t } from "../i18n";

const PREVIEW_ROWS = 5;
const PREVIEW_COLS = 8;

/** The first rows of a table, as the grid shows them: a label column, then each data set's subcolumns. */
function Preview({ table, caption }: { table: DataTable; caption: string }) {
  const rows = rowCount(table);
  const info = KINDS[table.kind];
  const cols = table.datasets.flatMap((d, i) =>
    Array.from({ length: table.replicates }, (_, k) => ({ i, k, title: k === 0 ? d.title : "" })),
  );
  const shown = cols.slice(0, PREVIEW_COLS);
  const label = info.hasX ? table.xTitle || "X" : info.hasRowTitles ? table.xTitle || t("Row") : "";
  const fmt = (v: number | null | undefined) => (v === null || v === undefined ? "" : Number.isInteger(v) ? String(v) : String(+v.toPrecision(4)));
  return (
    <div className="ct-preview">
      <h4>{caption}</h4>
      <div className="ct-scroll">
        <table>
          <thead>
            <tr>
              {(info.hasX || info.hasRowTitles) && <th className="lab">{label}</th>}
              {shown.map((c) => (
                <th key={`${c.i}-${c.k}`}>{c.title}</th>
              ))}
              {cols.length > shown.length && <th>…</th>}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: Math.min(rows, PREVIEW_ROWS) }, (_, r) => (
              <tr key={r}>
                {(info.hasX || info.hasRowTitles) && <td className="lab">{rowLabel(table, r)}</td>}
                {shown.map((c) => (
                  <td key={`${c.i}-${c.k}`}>{fmt(table.datasets[c.i].values[r]?.[c.k])}</td>
                ))}
                {cols.length > shown.length && <td />}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="ct-size">
        {t("{rows} rows, {sets} data sets", { rows: rows, sets: table.datasets.length })}
        {rows > PREVIEW_ROWS && ` · ${t("first {n} shown", { n: PREVIEW_ROWS })}`}
      </p>
    </div>
  );
}

/**
 * Change table type: pick the new type, answer any question, see the new table and what
 * happens to the table's graphs and analyses, then change it as one undo step.
 */
export function ChangeTableDialog({ tableId, initialTo, onClose }: { tableId: string; initialTo?: TableKind; onClose: () => void }) {
  const project = useStore((s) => s.project);
  const table = project.tables.find((x) => x.id === tableId);
  const convs = useMemo(() => (table ? Object.fromEntries(KIND_ORDER.map((k) => [k, conversion(table, k)])) : {}), [table]) as Record<TableKind, ReturnType<typeof conversion>>;
  const firstOk = KIND_ORDER.find((k) => k !== table?.kind && convs[k]?.state !== "no");
  const [to, setTo] = useState<TableKind | undefined>(initialTo && convs[initialTo]?.state !== "no" ? initialTo : firstOk);
  const [answers, setAnswers] = useState<Partial<Record<TableKind, ConvertOptions>>>({});
  const [keepCopy, setKeepCopy] = useState(true);

  const conv = to ? convs[to] : undefined;
  const opts = useMemo<ConvertOptions>(() => (to && conv ? { ...defaultOptions(conv), ...answers[to] } : {}), [to, conv, answers]);
  const result = useMemo(() => (table && to ? convertTable(table, to, opts) : null), [table, to, opts]);
  const linked = useMemo(() => (table && to ? linkedChanges(project, table.id, to, opts) : []), [project, table, to, opts]);

  if (!table) return null;
  const kindName = (k: TableKind) => t(KINDS[k].name);

  function apply() {
    if (!table || !to) return;
    useStore.getState().update((p) => changeTableKind(p, table.id, to, opts, keepCopy));
    useStore.getState().select({ kind: "table", id: table.id });
    useUI.getState().toast(t("{name} is now a {kind} table. Press Ctrl+Z to undo.", { name: table.name, kind: kindName(to) }));
    onClose();
  }

  return (
    <Modal
      title={t("Change table type: {name}", { name: table.name })}
      wide
      onClose={onClose}
      footer={
        <>
          <label className="ct-keep">
            <input type="checkbox" checked={keepCopy} onChange={(e) => setKeepCopy(e.target.checked)} />
            {t("Keep the original as a copy")}
          </label>
          <span style={{ flex: 1 }} />
          <button className="btn ghost" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button className="btn primary" onClick={apply} disabled={!to}>
            {to ? t("Change to {kind}", { kind: kindName(to) }) : t("Change")}
          </button>
        </>
      }
    >
      <div className="ct">
        <p className="muted">{t("This is a {kind} table now. Pick the type it should be:", { kind: kindName(table.kind) })}</p>
        <div className="ct-kinds" role="radiogroup" aria-label={t("New table type")}>
          {KIND_ORDER.map((k) => {
            const c = convs[k];
            const now = k === table.kind;
            const no = !now && c.state === "no";
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={k === to}
                className={`${k === to ? "on" : ""}${now ? " now" : ""}`}
                disabled={now || no}
                title={no && c.reason ? t(c.reason) : undefined}
                onClick={() => setTo(k)}
              >
                {kindName(k)}
                {now && <small>{t("now")}</small>}
              </button>
            );
          })}
        </div>
        <details className="ct-why">
          <summary>{t("Why some types are greyed out")}</summary>
          <ul>
            {KIND_ORDER.filter((k) => k !== table.kind && convs[k].state === "no").map((k) => (
              <li key={k}>
                <b>{kindName(k)}:</b> {t(convs[k].reason ?? "")}
              </li>
            ))}
          </ul>
        </details>

        {to && conv && result && (
          <>
            {conv.questions.length > 0 && (
              <div className="ct-questions">
                {conv.questions.map((q) => (
                  <label key={q.key} className="field">
                    <span>{t(q.label)}</span>
                    <select
                      value={String(opts[q.key])}
                      onChange={(e) => {
                        const c = q.choices.find((x) => String(x.value) === e.target.value);
                        if (c) setAnswers({ ...answers, [to]: { ...answers[to], [q.key]: c.value } });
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
              </div>
            )}
            <div className="ct-pair">
              <Preview table={table} caption={t("Now ({kind})", { kind: kindName(table.kind) })} />
              <Preview table={result.table} caption={t("After ({kind}), a preview", { kind: kindName(to) })} />
            </div>
            {result.notes.length > 0 ? (
              <ul className="ct-notes">
                {result.notes.map((n) => (
                  <li key={n}>{t(n)}</li>
                ))}
              </ul>
            ) : (
              <p className="ct-clean">{t("Every value is kept.")}</p>
            )}
            {linked.length > 0 && (
              <>
                <h4 className="ct-h">{t("Linked to this table")}</h4>
                <ul className="ct-linked">
                  {linked.map((l) => (
                    <li key={l.id}>
                      <span>
                        <b>{l.name}</b>
                        <small>
                          {l.kind === "analysis"
                            ? l.status === "paused"
                              ? t("A {kind} table can't run this analysis. It is kept but paused, and runs again if you change back.", { kind: kindName(to) })
                              : t("Runs again on the new table.")
                            : l.status === "redrawn"
                              ? t("Becomes {type}.", { type: t(l.to ?? "") })
                              : l.step
                                ? t("Keeps its graph type, now drawn through a step. The table is not changed by it.")
                                : t("Keeps its graph type.")}
                        </small>
                      </span>
                      <em className={l.status}>{l.status === "paused" ? t("Paused") : l.status === "redrawn" ? t("Redrawn") : t("Kept")}</em>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
