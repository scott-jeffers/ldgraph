import { useMemo, useState } from "react";
import type { DataTable, Graph, GraphOptions } from "../model/types";
import { Modal } from "./Modal";
import { GraphSVG } from "../graph/GraphSVG";
import { deleteTemplate, saveTemplate, savedTemplates, TEMPLATE_GROUPS, templatePatch, type SavedTemplate, type TemplateGroup } from "../graph/template";
import { useStore } from "../model/store";
import { useUI } from "../model/ui";
import { t, tn } from "../i18n";

type Source = { kind: "graph"; id: string } | { kind: "saved"; id: string };

/**
 * Copy another graph's look, or a template saved in this browser, choosing which parts come
 * along. The two small graphs show this graph now and with the template applied.
 */
export function TemplateDialog({ graph, table, onClose }: { graph: Graph; table: DataTable; onClose: () => void }) {
  const project = useStore((s) => s.project);
  const others = project.graphs.filter((g) => g.id !== graph.id);
  const [saved, setSaved] = useState<SavedTemplate[]>(() => savedTemplates());
  const [src, setSrc] = useState<Source | null>(() => (others[0] ? { kind: "graph", id: others[0].id } : saved[0] ? { kind: "saved", id: saved[0].id } : null));
  const [groups, setGroups] = useState<Set<TemplateGroup>>(() => new Set(TEMPLATE_GROUPS.filter((g) => g.on).map((g) => g.id)));
  const [alsoOthers, setAlsoOthers] = useState(false);
  const [saveName, setSaveName] = useState<string | null>(null);

  const patchFor = (dst: DataTable): Partial<GraphOptions> | null => {
    if (!src) return null;
    if (src.kind === "graph") {
      const g = project.graphs.find((x) => x.id === src.id);
      if (!g) return null;
      return templatePatch(g.options, project.tables.find((x) => x.id === g.tableId), dst, groups);
    }
    const tpl = saved.find((x) => x.id === src.id);
    return tpl ? templatePatch(tpl.options, undefined, dst, groups, tpl.kind) : null;
  };
  const patch = useMemo(() => patchFor(table), [src, groups, project, saved, table]); // eslint-disable-line react-hooks/exhaustive-deps
  const after: Graph | null = patch ? { ...graph, options: { ...graph.options, ...patch } } : null;
  const sameKind = others.filter((g) => project.tables.find((x) => x.id === g.tableId)?.kind === table.kind && (src?.kind !== "graph" || g.id !== src.id));

  const apply = () => {
    if (!patch) return;
    const ids = new Set([graph.id, ...(alsoOthers ? sameKind.map((g) => g.id) : [])]);
    useStore.getState().update((q) => ({
      ...q,
      graphs: q.graphs.map((g) => {
        if (!ids.has(g.id)) return g;
        const tb = q.tables.find((x) => x.id === g.tableId);
        const p = g.id === graph.id ? patch : tb ? patchFor(tb) : null;
        return p ? { ...g, options: { ...g.options, ...p } } : g;
      }),
    }));
    useUI.getState().toast(ids.size > 1 ? t("Applied the look to {n} graphs.", { n: ids.size }) : t("Applied the look to this graph."));
    onClose();
  };

  const toggle = (id: TemplateGroup) =>
    setGroups((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <Modal
      title={t("Use a template")}
      onClose={onClose}
      wide
      footer={
        <>
          {saveName === null ? (
            <button className="btn ghost tpl-save" onClick={() => setSaveName(graph.name)}>
              {t("Save this graph’s look as a template…")}
            </button>
          ) : (
            <form
              className="tpl-save"
              onSubmit={(e) => {
                e.preventDefault();
                const tpl = saveTemplate(saveName, graph, table);
                setSaved(savedTemplates());
                setSrc({ kind: "saved", id: tpl.id });
                setSaveName(null);
                useUI.getState().toast(t("Saved “{name}” in this browser. It’s offered for graphs in every project.", { name: tpl.name }));
              }}
            >
              <input aria-label={t("Template name")} value={saveName} onChange={(e) => setSaveName(e.target.value)} data-autofocus="" />
              <button className="btn" type="submit">
                {t("Save")}
              </button>
            </form>
          )}
          <button className="btn ghost" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button className="btn primary" disabled={!patch || !groups.size} onClick={apply}>
            {alsoOthers && sameKind.length ? tn(sameKind.length + 1, "Apply to {n} graph", "Apply to {n} graphs") : t("Apply to this graph")}
          </button>
        </>
      }
    >
      <div className="tpl">
        <div className="tpl-sources" role="radiogroup" aria-label={t("Copy the look from")}>
          <h4>{t("Graphs in this project")}</h4>
          {others.length === 0 && <p className="hint">{t("This is the only graph so far.")}</p>}
          {others.map((g) => (
            <label key={g.id} className={src?.kind === "graph" && src.id === g.id ? "tpl-src on" : "tpl-src"}>
              <input type="radio" name="tpl-src" checked={src?.kind === "graph" && src.id === g.id} onChange={() => setSrc({ kind: "graph", id: g.id })} />
              <span>{g.name}</span>
            </label>
          ))}
          <h4>{t("Your templates")}</h4>
          {saved.length === 0 && <p className="hint">{t("Templates you save are kept in this browser and offered in every project.")}</p>}
          {saved.map((x) => (
            <label key={x.id} className={src?.kind === "saved" && src.id === x.id ? "tpl-src on" : "tpl-src"}>
              <input type="radio" name="tpl-src" checked={src?.kind === "saved" && src.id === x.id} onChange={() => setSrc({ kind: "saved", id: x.id })} />
              <span>{x.name}</span>
              <button
                type="button"
                className="icon-btn tpl-del"
                aria-label={t("Delete the template “{name}”", { name: x.name })}
                title={t("Delete")}
                onClick={(e) => {
                  e.preventDefault();
                  deleteTemplate(x.id);
                  const next = savedTemplates();
                  setSaved(next);
                  if (src?.kind === "saved" && src.id === x.id) setSrc(null);
                }}
              >
                ×
              </button>
            </label>
          ))}
        </div>
        <fieldset className="tpl-groups">
          <legend>{t("Copy these parts")}</legend>
          {TEMPLATE_GROUPS.map((g) => (
            <label key={g.id} className="check">
              <input type="checkbox" checked={groups.has(g.id)} onChange={() => toggle(g.id)} />
              {t(g.label)}
            </label>
          ))}
          {sameKind.length > 0 && (
            <label className="check tpl-also">
              <input type="checkbox" checked={alsoOthers} onChange={(e) => setAlsoOthers(e.target.checked)} />
              {tn(sameKind.length, "Also the other graph of this table type", "Also the other {n} graphs of this table type")}
            </label>
          )}
        </fieldset>
        <div className="tpl-previews">
          <figure>
            <div className="tpl-paper">
              <GraphSVG table={table} graph={graph} />
            </div>
            <figcaption>{t("Now")}</figcaption>
          </figure>
          <figure>
            <div className="tpl-paper">{after ? <GraphSVG table={table} graph={after} /> : <p className="hint">{t("Pick a graph or template to copy.")}</p>}</div>
            <figcaption>{t("With the template")}</figcaption>
          </figure>
        </div>
      </div>
    </Modal>
  );
}
