/**
 * Results export: CSV, Excel workbook (.xlsx) and a print view (the browser's own Save as
 * PDF). Everything is built in the browser; nothing is uploaded.
 *
 * The .xlsx writer follows ECMA-376 (Office Open XML SpreadsheetML), the minimal parts a
 * workbook needs: content types, relationships, workbook, styles and one worksheet per tab.
 */
import { strToU8, zipSync } from "fflate";
import type { AnalysisOutput, ResultTab } from "../analysis/output";
import { download, safeName } from "../graph/exportGraph";
import { APP_NAME } from "../brand";
import type { DataTable } from "../model/types";
import { tableRows } from "./tableCSV";
const VERSION = __APP_VERSION__;

/** A results tab as rows of cells, with the heading row first when the tab has column headings. */
export interface Grid {
  name: string;
  rows: { cells: string[]; heading?: boolean }[];
}

export function tabGrid(tab: ResultTab, corner = ""): Grid {
  const rows: Grid["rows"] = [];
  if (tab.columns?.some((c) => c))
    rows.push({ cells: [corner, ...tab.columns], heading: true });
  for (const r of tab.rows) {
    if (r.values)
      rows.push({ cells: [r.label, ...r.values], heading: r.section });
    else if (r.section) rows.push({ cells: [r.label], heading: true });
    else rows.push({ cells: [r.label, r.value ?? ""] });
  }
  // Drop trailing empty cells so the file has no ragged blank columns.
  for (const row of rows)
    while (row.cells.length > 1 && !row.cells[row.cells.length - 1])
      row.cells.pop();
  return { name: tab.name, rows };
}

// ------------------------------------------------------------------ CSV (RFC 4180)

const csvCell = (v: string) =>
  /[",\r\n]/.test(v) || /^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;

/** All tabs, one after another, each headed by its name. CRLF line ends, as RFC 4180 asks. */
export function resultsToCSV(
  out: AnalysisOutput,
  title: string,
  corner = "",
): string {
  const lines: string[] = [csvCell(title)];
  if (out.summary) lines.push(csvCell(out.summary));
  for (const tab of out.tabs) {
    lines.push("", csvCell(tab.name));
    for (const r of tabGrid(tab, corner).rows)
      lines.push(r.cells.map(csvCell).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

// ------------------------------------------------------------------ XLSX

export const xml = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // Characters XML 1.0 forbids.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

function colName(i: number): string {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26))
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** Plain decimal numbers become number cells; P value text such as "<0.0001" stays text. */
function asNumber(v: string): number | null {
  const t = v.trim().replace(/^−/, "-");
  if (!/^-?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** A worksheet. Without a title the grid starts in A1 and every column may hold numbers (data tables). */
function sheetXml(g: Grid, title: string | null, summary?: string): string {
  const all: { cells: string[]; style: number }[] = [];
  if (title !== null) {
    all.push({ cells: [title], style: 2 });
    if (summary) all.push({ cells: [summary], style: 0 });
    all.push({ cells: [], style: 0 });
  }
  for (const r of g.rows)
    all.push({ cells: r.cells, style: r.heading ? 1 : 0 });
  const widths = new Array(Math.max(...all.map((r) => r.cells.length), 1)).fill(
    10,
  );
  all
    .slice(title === null ? 0 : summary ? 3 : 2)
    .forEach((r) =>
      r.cells.forEach(
        (c, i) => (widths[i] = Math.min(60, Math.max(widths[i], c.length + 2))),
      ),
    );
  const rows = all
    .map((r, ri) => {
      const cells = r.cells
        .map((v, ci) => {
          if (v === "") return "";
          const ref = `${colName(ci)}${ri + 1}`;
          const s = r.style ? ` s="${r.style}"` : "";
          const n = r.style === 0 && (ci > 0 || title === null) ? asNumber(v) : null;
          return n !== null
            ? `<c r="${ref}"${s}><v>${n}</v></c>`
            : `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
        })
        .join("");
      return `<row r="${ri + 1}">${cells}</row>`;
    })
    .join("");
  const cols = widths
    .map(
      (w, i) =>
        `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`,
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${cols}</cols><sheetData>${rows}</sheetData></worksheet>`;
}

/** Excel sheet names: at most 31 characters, none of : \ / ? * [ ], and unique in the workbook. */
export function sheetNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((n) => {
    const base = (n.replace(/[:\\/?*[\]]/g, " ").trim() || "Sheet").slice(
      0,
      31,
    );
    let name = base;
    for (let k = 2; used.has(name.toLowerCase()); k++)
      name = `${base.slice(0, 31 - String(k).length - 1)} ${k}`;
    used.add(name.toLowerCase());
    return name;
  });
}

/** A workbook from one or more analyses; each results tab becomes a sheet. */
export function resultsToXlsx(
  items: {
    title: string;
    out: AnalysisOutput;
    corner?: string;
    prefix?: string;
  }[],
): Uint8Array {
  const sheets: { name: string; body: string }[] = [];
  for (const it of items) {
    if (it.out.error) {
      sheets.push({
        name: it.prefix ?? it.title,
        body: sheetXml(
          { name: "", rows: [{ cells: ["Could not run", it.out.error] }] },
          it.title,
        ),
      });
      continue;
    }
    for (const tab of it.out.tabs) {
      sheets.push({
        name: it.prefix ? `${it.prefix} ${tab.name}` : tab.name,
        body: sheetXml(tabGrid(tab, it.corner), it.title, it.out.summary),
      });
    }
  }
  return workbookXlsx(sheets);
}

/** An .xlsx file from finished worksheets. */
function workbookXlsx(sheets: { name: string; body: string }[]): Uint8Array {
  const names = sheetNames(sheets.map((s) => s.name));
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
        )
        .join("")}</Types>`,
    ),
    "_rels/.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names
        .map(
          (n, i) =>
            `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
        )
        .join("")}</sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
        )
        .join(
          "",
        )}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ),
    // Style 0: normal. 1: bold (headings). 2: bold, larger (title).
    "xl/styles.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="13"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    ),
  };
  sheets.forEach(
    (s, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(s.body)),
  );
  return zipSync(files, { level: 6 });
}

/** Data tables as a workbook, one sheet per table, laid out as in CSV export. */
export function tablesToXlsx(tables: DataTable[]): Uint8Array {
  return workbookXlsx(
    tables.map((t) => ({
      name: t.name,
      body: sheetXml({ name: t.name, rows: tableRows(t).map((cells, i) => ({ cells, heading: i === 0 })) }, null),
    })),
  );
}

// ------------------------------------------------------------------ Downloads

export function downloadCSV(out: AnalysisOutput, title: string, corner = "") {
  // A byte-order mark so spreadsheet programs read the file as UTF-8 (Šídák, ±, −).
  download(
    `${safeName(title)}.csv`,
    new Blob(["﻿", resultsToCSV(out, title, corner)], {
      type: "text/csv;charset=utf-8",
    }),
  );
}

export function downloadXlsx(
  items: {
    title: string;
    out: AnalysisOutput;
    corner?: string;
    prefix?: string;
  }[],
  fileTitle: string,
) {
  const bytes = resultsToXlsx(items);
  download(
    `${safeName(fileTitle)}.xlsx`,
    new Blob([bytes as BlobPart], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
}

// ------------------------------------------------------------------ Print (and Save as PDF)

export function tabHtml(tab: ResultTab, corner: string): string {
  const g = tabGrid(tab, corner);
  const width = Math.max(...g.rows.map((r) => r.cells.length), 2);
  const rows = g.rows
    .map((r) => {
      const cells = r.cells.map((c, i) =>
        i === 0 || r.heading ? `<th>${xml(c)}</th>` : `<td>${xml(c)}</td>`,
      );
      if (r.cells.length === 2 && !r.heading && width > 2)
        cells[1] = `<td colspan="${width - 1}">${xml(r.cells[1])}</td>`;
      if (r.cells.length === 1)
        cells[0] = `<th colspan="${width}">${xml(r.cells[0])}</th>`;
      if (r.cells.length > 2)
        while (cells.length < width) cells.push("<td></td>");
      return `<tr class="${r.heading ? "h" : ""}">${cells.join("")}</tr>`;
    })
    .join("");
  return `<h2>${xml(tab.name)}</h2><table>${rows}</table>`;
}

/** Shared print styles for results and project reports. */
export const PRINT_CSS = `@page { margin: 16mm 14mm; }
body { font: 10pt/1.4 'Instrument Sans', system-ui, sans-serif; color: #1b1a2e; margin: 0; }
section + section { break-before: page; }
h1 { font-size: 14pt; margin: 0 0 2pt; }
h2 { font-size: 11pt; margin: 14pt 0 4pt; break-after: avoid; }
.sub { color: #5e5b7a; margin: 0 0 6pt; }
.sum { border-left: 2pt solid #3b4ba8; padding: 2pt 8pt; margin: 8pt 0; }
.err { color: #b42d60; }
table { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; }
th, td { text-align: left; padding: 2.5pt 6pt; border-bottom: 0.5pt solid #dddbe8; vertical-align: top; }
th { font-weight: 500; }
tr.h th { font-weight: 600; color: #3b4ba8; border-bottom-color: #c3c1d6; padding-top: 7pt; }
tr { break-inside: avoid; }
footer { margin-top: 16pt; color: #5e5b7a; font-size: 8pt; }
`;

/** A self-contained HTML document of one or more analyses, for printing or saving as PDF. */
export function resultsHtml(
  items: {
    title: string;
    subtitle?: string;
    out: AnalysisOutput;
    corner?: string;
  }[],
  docTitle: string,
): string {
  const when = new Date().toLocaleString();
  const body = items
    .map(
      (it) =>
        `<section><h1>${xml(it.title)}</h1>${it.subtitle ? `<p class="sub">${xml(it.subtitle)}</p>` : ""}${
          it.out.error
            ? `<p class="err">${xml(it.out.error)}</p>`
            : `${it.out.summary ? `<p class="sum">${xml(it.out.summary)}</p>` : ""}${it.out.tabs.map((t) => tabHtml(t, it.corner ?? "")).join("")}`
        }</section>`,
    )
    .join("");
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${xml(docTitle)}</title><style>
${PRINT_CSS}</style></head><body>${body}<footer>${xml(APP_NAME)} ${xml(VERSION)}. Printed ${xml(when)}. All P values are two-tailed.</footer></body></html>`;
}

/** Opens the browser's print dialog on a clean results page; choose Save as PDF there for a PDF. */
export function printResults(
  items: {
    title: string;
    subtitle?: string;
    out: AnalysisOutput;
    corner?: string;
  }[],
  docTitle: string,
) {
  printHtml(resultsHtml(items, docTitle));
}

/** Opens the print dialog on a self-contained HTML document. */
export function printHtml(html: string) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText =
    "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(html);
  doc.close();
  const go = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 60_000);
  };
  // Give fonts and layout a moment; print() blocks until the dialog closes in most browsers.
  if (doc.readyState === "complete") setTimeout(go, 50);
  else frame.onload = () => setTimeout(go, 50);
}
