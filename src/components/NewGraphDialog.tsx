import { useMemo, useState } from "react";
import { Modal } from "./Modal";
import { useStore } from "../model/store";
import { defaultGraphOptions } from "../model/factory";
import { KINDS as KIND_INFO } from "../model/kinds";
import { GraphSVG } from "../graph/GraphSVG";
import type { Graph } from "../model/types";
import { choicesFor } from "../graph/graphTypes";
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
  const choices = useMemo(() => (table ? choicesFor(table) : []), [table]);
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

  return (
    <Modal
      title={t("New graph")}
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button
            className="btn primary"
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
                  <button
                    key={c.id}
                    role="radio"
                    aria-checked={choice?.id === c.id}
                    className={`ng-card${choice?.id === c.id ? " on" : ""}`}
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
                    <small>{t(c.note)}</small>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
