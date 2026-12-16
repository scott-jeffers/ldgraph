/**
 * Reads the cell values of an Excel workbook (.xlsx, Office Open XML), one grid of text per
 * sheet. Values only: formulas give their last calculated value, and formatting is ignored.
 * Dates stay as Excel's day numbers. Layout from ECMA-376 Part 1 (SpreadsheetML, §18).
 * Everything happens in the browser; the file is never uploaded.
 */
import { strFromU8, unzipSync } from 'fflate';
import { tableFromRows } from './delimited';
import type { DataTable } from '../model/types';

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function decode(s: string) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()],
  );
}

function attr(tag: string, name: string): string | undefined {
  const m = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag);
  return m ? decode(m[1]) : undefined;
}

/** All the text in <t> elements of a fragment (shared strings and inline strings may be split into runs). */
function texts(xml: string) {
  let out = '';
  for (const m of xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) out += decode(m[1]);
  return out;
}

/** "B12" → column 1 (zero-based). */
function colIndex(ref: string) {
  let n = 0;
  for (const c of ref) {
    const k = c.charCodeAt(0);
    if (k < 65 || k > 90) break;
    n = n * 26 + (k - 64);
  }
  return n - 1;
}

export interface Sheet {
  name: string;
  rows: string[][];
}

export function readXlsx(bytes: Uint8Array): Sheet[] {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, { filter: (f) => f.name.startsWith('xl/') && f.name.endsWith('.xml') || f.name.endsWith('.rels') });
  } catch {
    throw new Error("This isn't an Excel workbook (.xlsx). Older .xls files can be saved as .xlsx or CSV from Excel first.");
  }
  const text = (path: string) => (files[path] ? strFromU8(files[path]) : '');
  const workbook = text('xl/workbook.xml');
  if (!workbook) throw new Error("This isn't an Excel workbook (.xlsx).");
  const shared = [...text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));
  const rels = new Map<string, string>();
  for (const m of text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(m[0], 'Id');
    const target = attr(m[0], 'Target');
    if (id && target) rels.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`);
  }
  const sheets: Sheet[] = [];
  for (const m of workbook.matchAll(/<sheet\b[^>]*>/g)) {
    const name = attr(m[0], 'name') ?? `Sheet ${sheets.length + 1}`;
    const rid = attr(m[0], 'r:id');
    const path = rid ? rels.get(rid) : undefined;
    const xml = path ? text(path) : '';
    if (!xml) continue;
    const rows: string[][] = [];
    for (const rm of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
      const r = Number(attr(rm[1], 'r') ?? rows.length + 1) - 1;
      const row: string[] = [];
      let next = 0;
      for (const cm of rm[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = attr(cm[1], 'r');
        const c = ref ? colIndex(ref) : next;
        next = c + 1;
        const t = attr(cm[1], 't');
        const body = cm[2] ?? '';
        const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
        let val = '';
        if (t === 's') val = v !== undefined ? shared[Number(v)] ?? '' : '';
        else if (t === 'inlineStr') val = texts(body);
        else if (t === 'e') val = '';
        else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
        else val = v !== undefined ? decode(v) : '';
        while (row.length < c) row.push('');
        row[c] = val;
      }
      while (rows.length < r) rows.push([]);
      rows[r] = row;
    }
    sheets.push({ name, rows });
  }
  return sheets;
}

/** One data table per sheet that holds numbers, named after the sheet. Sheets of notes are left out. */
export function tablesFromXlsx(bytes: Uint8Array): { tables: DataTable[]; skipped: string[] } {
  const tables: DataTable[] = [];
  for (const s of readXlsx(bytes)) {
    const t = tableFromRows(s.rows, s.name);
    if (t?.datasets.some((d) => d.values.some((r) => r.some((v) => v !== null)))) tables.push(t);
  }
  return { tables, skipped: [] };
}
