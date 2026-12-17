import { createElement, useDeferredValue, useEffect, useMemo, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Project, Report, ReportBlock } from "../model/types";
import { useStore } from "../model/store";
import { useUI } from "../model/ui";
import { useMenu, menuHandler } from "../menu/menu";
import { SEP, tidy, type MenuSource } from "../menu/model";
import { sheetMenu } from "../menu/sheets";
import { uid } from "../model/ids";
import { preloadMaps } from "../graph/mapDraw";
import { blockName, downloadReportHtml, downloadReportWord, printReport, reportHtml, type LayoutDrawer } from "../io/report";
import { LayoutSVG } from "./LayoutView";
import { msg, t, useT } from "../i18n";

const drawLayout: LayoutDrawer = (p: Project, id: string) => {
  const l = (p.layouts ?? []).find((x) => x.id === id);
  return l ? renderToStaticMarkup(createElement(LayoutSVG, { layout: l, project: p })) : "";
};

const KIND_LABEL: Record<ReportBlock["kind"], string> = {
  heading: msg("Heading"),
  text: msg("Text"),
  info: msg("Project info"),
  table: msg("Data table"),
  results: msg("Results"),
  graph: msg("Graph"),
  layout: msg("Layout"),
  pagebreak: msg("Page break"),
};

/** An SVG drawn to a PNG data URL at print resolution, for Word. */
async function svgToPng(svg: string): Promise<string> {
  const w = parseFloat(/width="([\d.]+)/.exec(svg)?.[1] ?? "600");
  const h = parseFloat(/height="([\d.]+)/.exec(svg)?.[1] ?? "400");
  const scale = 300 / 96;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d")!;
  const img = new Image();
  const src = svg.includes("xmlns=") ? svg : svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  const url = URL.createObjectURL(new Blob([src], { type: "image/svg+xml" }));
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error("draw"));
    img.src = url;
  });
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(url);
  return canvas.toDataURL("image/png");
}

/**
 * A report: the parts in order on the left, the document as it prints on the right. Every
 * part is drawn from the project as it is now, so the report follows edits to the data.
 */
export function ReportView({ report }: { report: Report }) {
  useT();
  const project = useStore((s) => s.project);
  const update = useStore((s) => s.updateReport);
  const [picked, setPicked] = useState<string | null>(null);
  const deferred = useDeferredValue(project);
  // Map outlines load on demand; draw again once they are in.
  const [mapsIn, setMapsIn] = useState(0);
  useEffect(() => {
    void preloadMaps(project).then(() => setMapsIn(1));
  }, [project]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const html = useMemo(() => reportHtml(deferred, (deferred.reports ?? []).find((r) => r.id === report.id) ?? report, drawLayout), [deferred, report, mapsIn]);
  const blocks = report.blocks;
  const setBlocks = (next: ReportBlock[], key?: string) => update(report.id, { blocks: next }, key);
  const at = picked ? blocks.findIndex((b) => b.id === picked) : -1;

  const insert = (blk: Omit<ReportBlock, "id">) => {
    const b = { id: uid("rb"), ...blk } as ReportBlock;
    const next = [...blocks];
    next.splice(at >= 0 ? at + 1 : next.length, 0, b);
    setBlocks(next);
    setPicked(b.id);
  };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j], next[i]];
    setBlocks(next);
  };
  const remove = (i: number) => setBlocks(blocks.filter((_, k) => k !== i));
  const setText = (i: number, text: string) => setBlocks(blocks.map((b, k) => (k === i ? { ...b, text } : b)), `report-text-${blocks[i].id}`);

  const addItems = (): MenuSource => [
    { label: msg("Heading"), run: () => insert({ kind: "heading", text: t("Heading") }) },
    { label: msg("Text"), run: () => insert({ kind: "text", text: "" }) },
    { label: msg("Page break"), run: () => insert({ kind: "pagebreak" }) },
    { label: msg("Project info"), run: () => insert({ kind: "info" }) },
    SEP,
    project.tables.length > 0 && { kind: "sub", label: msg("Data table"), items: project.tables.map((x) => ({ label: x.name, run: () => insert({ kind: "table", ref: x.id }) })) },
    project.analyses.length > 0 && { kind: "sub", label: msg("Results"), items: project.analyses.map((x) => ({ label: x.name, run: () => insert({ kind: "results", ref: x.id }) })) },
    project.graphs.length > 0 && { kind: "sub", label: msg("Graph"), items: project.graphs.map((x) => ({ label: x.name, run: () => insert({ kind: "graph", ref: x.id }) })) },
    (project.layouts?.length ?? 0) > 0 && { kind: "sub", label: msg("Layout"), items: (project.layouts ?? []).map((x) => ({ label: x.name, run: () => insert({ kind: "layout", ref: x.id }) })) },
  ];

  const toast = useUI((u) => u.toast);
  const current = () => (useStore.getState().project.reports ?? []).find((r) => r.id === report.id) ?? report;

  return (
    <div className="report" onContextMenu={menuHandler(report.name, () => sheetMenu({ kind: "report", id: report.id }, { open: false }))}>
      <aside className="report-parts" aria-label={t("Parts of the report")}>
        <div className="report-bar">
          <button
            className="btn primary small"
            aria-haspopup="menu"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              useMenu.getState().show(r.left, r.bottom + 4, tidy(addItems()), t("Add"), e.currentTarget);
            }}
          >
            {t("Add")} <span aria-hidden>▾</span>
          </button>
          <span className="hint">{at >= 0 ? t("New parts go after the picked one.") : t("New parts go at the end.")}</span>
        </div>
        <ol className="report-list">
          {blocks.map((b, i) => (
            <li key={b.id} className={b.id === picked ? "on" : undefined} onClick={() => setPicked(b.id)}>
              <span className="rb-kind">{t(KIND_LABEL[b.kind])}</span>
              {b.kind === "heading" ? (
                <input aria-label={t("Heading text")} value={b.text ?? ""} onChange={(e) => setText(i, e.target.value)} onFocus={() => setPicked(b.id)} />
              ) : b.kind === "text" ? (
                <textarea aria-label={t("Text")} rows={3} placeholder={t("Write here. A blank line starts a new paragraph.")} value={b.text ?? ""} onChange={(e) => setText(i, e.target.value)} onFocus={() => setPicked(b.id)} />
              ) : (
                <span className="rb-name">{blockName(project, b)}</span>
              )}
              <span className="rb-tools">
                <button type="button" className="icon-btn" aria-label={t("Move up")} title={t("Move up")} disabled={i === 0} onClick={(e) => (e.stopPropagation(), move(i, -1))}>
                  ↑
                </button>
                <button type="button" className="icon-btn" aria-label={t("Move down")} title={t("Move down")} disabled={i === blocks.length - 1} onClick={(e) => (e.stopPropagation(), move(i, 1))}>
                  ↓
                </button>
                <button type="button" className="icon-btn" aria-label={t("Remove from the report")} title={t("Remove from the report")} onClick={(e) => (e.stopPropagation(), remove(i))}>
                  ×
                </button>
              </span>
            </li>
          ))}
          {!blocks.length && <li className="empty">{t("This report is empty. Use Add to put in headings, text, results and graphs.")}</li>}
        </ol>
        <div className="report-export">
          <button className="btn ghost small" onClick={() => printReport(useStore.getState().project, current(), drawLayout)}>
            {t("Print or save as PDF…")}
          </button>
          <button
            className="btn ghost small"
            onClick={() =>
              downloadReportWord(useStore.getState().project, current(), svgToPng, drawLayout)
                .then(() => toast(t("Saved the report as a Word document.")))
                .catch((e) => toast(e instanceof Error ? e.message : String(e)))
            }
          >
            {t("Word document")}
          </button>
          <button className="btn ghost small" onClick={() => downloadReportHtml(useStore.getState().project, current(), drawLayout)}>
            {t("Web page (HTML)")}
          </button>
        </div>
      </aside>
      <div className="report-page">
        <iframe title={t("Report preview")} srcDoc={html} sandbox="" />
      </div>
    </div>
  );
}
