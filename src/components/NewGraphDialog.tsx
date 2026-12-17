import { Fragment, useMemo, useState } from "react";
import { builderTakes } from "../builder/model";
import { IconSparkle } from "./icons";
import { useBuilder } from "../builder/state";
import { typeIcon } from "../graph/typeIcons";
import { Modal } from "./Modal";
import { useStore } from "../model/store";
import { defaultGraphOptions } from "../model/factory";
import { KINDS as KIND_INFO } from "../model/kinds";
import { GraphSVG } from "../graph/GraphSVG";
import type { Graph } from "../model/types";
import { typeStates } from "../graph/graphTypes";
import { t } from "../i18n";

export function NewGraphDialog({
  initialTableId,
  onClose,
}: {
  initialTableId: string | null;
  onClose: () => void;
}) {
  const { project, addGraph } = useStore();
  const tables = project.tables;
  const [tableId, setTableId] = useState(
    initialTableId && tables.some((tb) => tb.id === initialTableId)
      ? initialTableId
      : (tables[0]?.id ?? ""),
  );
  const table = tables.find((tb) => tb.id === tableId);
  const states = useMemo(() => (table ? typeStates(table) : []), [table]);
  const choices = useMemo(() => states.filter((s) => s.state !== "no"), [states]);
  const nofit = useMemo(() => states.filter((s) => s.state === "no"), [states]);
  const [picked, setPicked] = useState<string>("");
  const choice = choices.find((c) => c.id === picked) ?? choices[0];

  // Previews use a tidy small size and no title so the shapes, not the text, carry the choice.
  const previews = useMemo(() => {
    if (!table) return [];
    const base = defaultGraphOptions(table);
    return choices.map((c) => {
      const g: Graph = {
        id: `preview-${c.id}`,
        name: "",
        tableId: table.id,
        options: {
          ...base,
          ...c.patch,
          comparisonsFrom: null,
          fitFrom: null,
          title: "",
          xTitle: "",
          yTitle: "",
          widthMm: Math.max(60, base.widthMm),
          heightMm: 50,
        },
      };
      return g;
    });
  }, [table, choices]);

  function create() {
    if (!table || !choice) return;
    addGraph(table.id, choice.patch);
    onClose();
  }
  const firstStep = choices.findIndex((c) => c.state === "step");

  return (
    <Modal
      title={t("New graph")}
      wide
      onClose={onClose}
      footer={
        <>
          {table && builderTakes(table) && (
            <button
              className="btn ghost gb-open"
              onClick={() => {
                onClose();
                useBuilder.getState().open(table.id);
              }}
            >
              <IconSparkle className="gb-sparkle" />
              {t("Explore in the graph builder…")}
            </button>
          )}
          <button className="btn ghost" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button
            className="btn primary"
            data-learn="create-graph"
            onClick={create}
            disabled={!table || !choice}
          >
            {t("Create graph")}
          </button>
        </>
      }
    >
      <div className="an ng">
        <div className="an-list">
          <div className="an-group">
            <h4>{t("Graph the data in")}</h4>
            {tables.map((tb) => (
              <button
                key={tb.id}
                className={`an-item${tb.id === tableId ? " on" : ""}`}
                onClick={() => {
                  setTableId(tb.id);
                  setPicked("");
                }}
                title={tb.name}
              >
                <span className="ng-table">
                  {tb.name}
                  <small>{t("{kind} table", { kind: t(KIND_INFO[tb.kind].name) })}</small>
                </span>
              </button>
            ))}
            {!tables.length && (
              <p className="hint">{t("Create a data table first.")}</p>
            )}
          </div>
        </div>
        <div className="an-detail">
          {table && (
            <>
              <h3>{t("Choose a graph")}</h3>
              <p className="muted">
                {t("Drawn from {name}. You can switch the style, error bars and everything else later in Format graph.", { name: table.name })}
              </p>
              <div
                className="ng-grid"
                role="radiogroup"
                aria-label={t("Graph type")}
              >
                {choices.map((c, i) => (
                  <Fragment key={c.id}>
                  {i === firstStep && (
                    <p className="ng-group step-head">
                      {t("Also possible: LDGraph regroups the data for you")}
                      <small>{t("Your table isn’t changed. This graph reads it in a different shape.")}</small>
                    </p>
                  )}
                  <button
                    role="radio"
                    aria-checked={choice?.id === c.id}
                    className={`ng-card${choice?.id === c.id ? " on" : ""}${c.state === "step" ? " step" : ""}`}
                    onClick={() => setPicked(c.id)}
                    onDoubleClick={() => {
                      addGraph(table.id, c.patch);
                      onClose();
                    }}
                  >
                    <span className="ng-thumb" aria-hidden>
                      <GraphSVG
                        table={table}
                        graph={previews[i]}
                        comparisons={null}
                        fit={null}
                      />
                    </span>
                    <span className="ng-name">{t(c.name)}</span>
                    {c.how && <em className="type-how">{t(c.how)}</em>}
                    <small>{t(c.note)}</small>
                  </button>
                  </Fragment>
                ))}
              </div>
              {nofit.length > 0 && (
                <details className="type-nofit ng-nofit">
                  <summary>{t("Doesn’t fit this table ({n})", { n: String(nofit.length) })}</summary>
                  <ul>
                    {nofit.map((s) => (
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
          )}
        </div>
      </div>
    </Modal>
  );
}
