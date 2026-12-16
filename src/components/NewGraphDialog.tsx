import { useMemo, useState } from "react";
import { Modal } from "./Modal";
import { useStore } from "../model/store";
import { defaultGraphOptions } from "../model/factory";
import { KINDS as KIND_INFO } from "../model/kinds";
import { isSummary } from "../model/summary";
import { GraphSVG } from "../graph/GraphSVG";
import type { DataTable, Graph, GraphOptions } from "../model/types";

/** A graph type offered for a table: a style plus the options that make it distinct. */
interface Choice {
  id: string;
  name: string;
  note: string;
  patch: Partial<GraphOptions>;
}

/** The graph types that fit each kind of table. Each is drawn from the table's own data. */
function choicesFor(t: DataTable): Choice[] {
  const k = t.kind;
  const summary = isSummary(t);
  if (k === "column" || k === "multi" || k === "nested") {
    const out: Choice[] = [];
    if (!summary)
      out.push({
        id: "dots",
        name: "Every value",
        note: "Each value as a point, with the mean and error bar.",
        patch: { style: "scatter", showPoints: true },
      });
    out.push({
      id: "bars",
      name: "Bars",
      note: "Mean as a bar, with an error bar.",
      patch: { style: "bar", showPoints: false },
    });
    out.push({
      id: "forest",
      name: "Forest plot",
      note: "Each column's mean and 95% CI on one line, against a line of no effect.",
      patch: { style: "forest", showPoints: false, errorBar: "ci95" },
    });
    if (!summary)
      out.push(
        {
          id: "bars-points",
          name: "Bars and points",
          note: "Mean as a bar, with every value on top.",
          patch: { style: "bar", showPoints: true },
        },
        {
          id: "box",
          name: "Box and whiskers",
          note: "Median, quartiles and range.",
          patch: { style: "box", showPoints: false },
        },
        {
          id: "violin",
          name: "Violin",
          note: "The shape of each column's distribution, with median and quartiles.",
          patch: { style: "violin", showPoints: false },
        },
        {
          id: "before-after",
          name: "Before-after",
          note: "Each row's values joined by a line, for paired data.",
          patch: { style: "before-after", showPoints: false },
        },
        {
          id: "histogram",
          name: "Histogram",
          note: "How many values fall in each bin.",
          patch: { style: "histogram", showPoints: false, yFromZero: true },
        },
      );
    return out;
  }
  if (k === "grouped") {
    const out: Choice[] = [
      {
        id: "bars",
        name: "Clustered bars",
        note: "One cluster per row, one bar per column.",
        patch: { style: "bar", showPoints: false },
      },
    ];
    if (!summary)
      out.push({
        id: "bars-points",
        name: "Clustered bars and points",
        note: "Bars with every value on top.",
        patch: { style: "bar", showPoints: true },
      });
    out.push({
      id: "stacked",
      name: "Stacked bars",
      note: "One bar per row, with each column's mean stacked on the last.",
      patch: { style: "stacked", showPoints: false },
    });
    out.push({
      id: "dots",
      name: "Clustered dot plot",
      note: "Means and error bars, without bars.",
      patch: { style: "scatter", showPoints: !summary },
    });
    return out;
  }
  if (k === "contingency")
    return [
      {
        id: "bars",
        name: "Clustered bars",
        note: "The count in each cell.",
        patch: { style: "bar" },
      },
    ];
  if (k === "parts")
    return [
      {
        id: "donut",
        name: "Donut",
        note: "Each part as a slice of a ring.",
        patch: { style: "donut" },
      },
      {
        id: "pie",
        name: "Pie",
        note: "Each part as a slice.",
        patch: { style: "pie" },
      },
    ];
  if (k === "survival")
    return [
      {
        id: "km",
        name: "Survival curve",
        note: "Kaplan-Meier staircase, censored subjects as ticks.",
        patch: {},
      },
      {
        id: "km-risk",
        name: "Survival curve and number at risk",
        note: "The same curve, with how many subjects remain at each time below it.",
        patch: { atRisk: true },
      },
    ];
  return [
    {
      id: "connected",
      name: "Points and connecting line",
      note: "Mean of each X, joined in order.",
      patch: { style: "points-line" },
    },
    {
      id: "points",
      name: "Points only",
      note: "Mean of each X, for a curve fit or a scatter.",
      patch: { style: "points" },
    },
  ];
}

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
    initialTableId && tables.some((t) => t.id === initialTableId)
      ? initialTableId
      : (tables[0]?.id ?? ""),
  );
  const table = tables.find((t) => t.id === tableId);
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
      title="New graph"
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary"
            onClick={create}
            disabled={!table || !choice}
          >
            Create graph
          </button>
        </>
      }
    >
      <div className="an ng">
        <div className="an-list">
          <div className="an-group">
            <h4>Graph the data in</h4>
            {tables.map((t) => (
              <button
                key={t.id}
                className={`an-item${t.id === tableId ? " on" : ""}`}
                onClick={() => {
                  setTableId(t.id);
                  setPicked("");
                }}
                title={t.name}
              >
                <span className="ng-table">
                  {t.name}
                  <small>{KIND_INFO[t.kind].name} table</small>
                </span>
              </button>
            ))}
            {!tables.length && (
              <p className="hint">Create a data table first.</p>
            )}
          </div>
        </div>
        <div className="an-detail">
          {table && (
            <>
              <h3>Choose a graph</h3>
              <p className="muted">
                Drawn from {table.name}. You can switch the style, error bars
                and everything else later in Format graph.
              </p>
              <div
                className="ng-grid"
                role="radiogroup"
                aria-label="Graph type"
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
                    <span className="ng-name">{c.name}</span>
                    <small>{c.note}</small>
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
