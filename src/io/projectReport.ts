/**
 * Project report: every data table with its graphs and analysis results in one printable
 * document (print, or the browser's Save as PDF), or as a standalone HTML file. Also the
 * "all results" workbook, one sheet per results tab of every analysis.
 * Built entirely in the browser; nothing is uploaded.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { preloadMaps } from "../graph/mapDraw";
import type { Project } from "../model/types";
import { runCached as runAnalysis } from "../analysis/cache";
import { analysisDef } from "../analysis/registry";
import { GraphSVG } from "../graph/GraphSVG";
import { graphOutputs, graphSource } from "../graph/outputs";
import { KINDS } from "../model/kinds";
import { download, safeName } from "../graph/exportGraph";
import { APP_NAME } from "../brand";
import { tableCSV } from "./tableCSV";
import { parseCsv } from "./prismFile";
import { PRINT_CSS, downloadXlsx, printHtml, tabHtml, xml } from "./exportResults";

const VERSION = __APP_VERSION__;
/** Longer tables are cut in the report; the project file keeps every row. */
const MAX_ROWS = 60;

export function dataHtml(csv: string): string {
  const rows = parseCsv(csv).filter((r) => r.some((c) => c !== ""));
  if (!rows.length) return "";
  const [head, ...body] = rows;
  const shown = body.slice(0, MAX_ROWS);
  const more = body.length - shown.length;
  return `<table class="data"><tr class="h">${head.map((c) => `<th>${xml(c)}</th>`).join("")}</tr>${shown
    .map((r) => `<tr>${r.map((c, i) => (i === 0 ? `<th>${xml(c)}</th>` : `<td>${xml(c)}</td>`)).join("")}</tr>`)
    .join("")}</table>${more > 0 ? `<p class="note">${more} more rows are in the project file.</p>` : ""}`;
}

/** One graph as a figure with its name, for reports. */
export function graphSvgHtml(project: Project, graphId: string): string {
  return graphHtml(project, graphId);
}

function graphHtml(project: Project, graphId: string): string {
  const g = project.graphs.find((x) => x.id === graphId)!;
  const raw = project.tables.find((x) => x.id === g.tableId);
  if (!raw) return "";
  const t = graphSource(project, g, raw);
  try {
    const svg = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g, ...graphOutputs(project, g, t) }));
    return `<figure><h3>${xml(g.name)}</h3>${svg}</figure>`;
  } catch {
    return `<figure><h3>${xml(g.name)}</h3><p class="err">This graph could not be drawn.</p></figure>`;
  }
}

/** A self-contained HTML report of the whole project. */
export function projectReportHtml(project: Project): string {
  const title = project.info.title || "Untitled project";
  const when = new Date().toLocaleString();
  const sections = project.tables.map((t) => {
    const graphs = project.graphs.filter((g) => g.tableId === t.id);
    const analyses = project.analyses.filter((a) => a.tableId === t.id);
    const results = analyses
      .map((a) => {
        const out = runAnalysis(a, t);
        const corner = analysisDef(a.type, t.kind).name.replace(/ \(.*\)$/, "");
        return `<div class="analysis"><h2>${xml(a.name)}</h2>${
          out.error
            ? `<p class="err">${xml(out.error)}</p>`
            : `${out.summary ? `<p class="sum">${xml(out.summary)}</p>` : ""}${out.tabs.map((tab) => tabHtml(tab, corner).replace("<h2>", "<h3>").replace("</h2>", "</h3>")).join("")}`
        }</div>`;
      })
      .join("");
    return `<section><h1>${xml(t.name)}</h1><p class="sub">${xml(KINDS[t.kind].name)} table</p>${dataHtml(tableCSV(t))}${graphs
      .map((g) => graphHtml(project, g.id))
      .join("")}${results}</section>`;
  });
  const info = project.info;
  const cover = `<section class="cover"><h1 class="title">${xml(title)}</h1>${
    info.experimenter ? `<p class="sub">${xml(info.experimenter)}</p>` : ""
  }<p class="sub">${xml(when)}</p>${info.notes ? `<p class="notes">${xml(info.notes)}</p>` : ""}<h2>Contents</h2><ol>${project.tables
    .map((t) => {
      const na = project.analyses.filter((a) => a.tableId === t.id).length;
      const ng = project.graphs.filter((g) => g.tableId === t.id).length;
      const bits = [na && `${na} ${na === 1 ? "analysis" : "analyses"}`, ng && `${ng} ${ng === 1 ? "graph" : "graphs"}`].filter(Boolean);
      return `<li>${xml(t.name)}${bits.length ? ` <span class="sub">(${bits.join(", ")})</span>` : ""}</li>`;
    })
    .join("")}</ol></section>`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${xml(title)}</title><style>
${PRINT_CSS}
.title { font-size: 20pt; margin-top: 40mm; }
.notes { white-space: pre-wrap; margin: 10pt 0; }
ol { padding-left: 16pt; }
h3 { font-size: 10pt; margin: 10pt 0 3pt; break-after: avoid; }
.analysis { break-before: auto; margin-top: 16pt; }
.analysis > h2 { font-size: 12pt; border-top: 0.5pt solid #c3c1d6; padding-top: 8pt; }
table.data { width: auto; font-size: 8.5pt; }
table.data td { text-align: right; }
figure { margin: 12pt 0; break-inside: avoid; }
figure svg { max-width: 100%; height: auto; }
.note { color: #5e5b7a; font-size: 8pt; }
</style></head><body>${cover}${sections.join("")}<footer>${xml(APP_NAME)} ${xml(VERSION)}. Printed ${xml(when)}. All P values are two-tailed.</footer></body></html>`;
}

export async function printProjectReport(project: Project) {
  await preloadMaps(project);
  printHtml(projectReportHtml(project));
}

export async function downloadProjectReport(project: Project) {
  await preloadMaps(project);
  download(
    `${safeName(project.info.title || "report")}-report.html`,
    new Blob([projectReportHtml(project)], { type: "text/html;charset=utf-8" }),
  );
}

/** One workbook with every analysis; sheet names start with the analysis name. */
export function downloadAllResults(project: Project) {
  const items = project.analyses.flatMap((a) => {
    const t = project.tables.find((x) => x.id === a.tableId);
    if (!t) return [];
    return [
      {
        title: `${a.name} (${t.name})`,
        out: runAnalysis(a, t),
        corner: analysisDef(a.type, t.kind).name.replace(/ \(.*\)$/, ""),
        prefix: a.name,
      },
    ];
  });
  downloadXlsx(items, `${project.info.title || "results"}-all-results`);
}
