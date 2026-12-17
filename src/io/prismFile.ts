// Reads the data tables out of a .prism file: a zip archive of JSON descriptions plus
// one plain CSV file per data table. Learned from openly licensed examples only.
// LDGraph reads .prism files but never writes them.
import { unzipSync, strFromU8 } from 'fflate';
import type { Cell, DataTable, TableKind, YFormat } from '../model/types';
import { SUMMARY_KINDS, summaryWidth } from '../model/summary';
import { KINDS } from '../model/kinds';
import { newTable } from '../model/factory';
import type { PzfxImport } from './pzfx';

const FROM_FORMAT: Record<string, TableKind> = {
  xy: 'xy',
  column: 'column',
  grouped: 'grouped',
  contingency: 'contingency',
  survival: 'survival',
  parts_of_whole: 'parts',
  multivariable: 'multi',
  nested: 'nested',
};

/** Summary entry formats, by their name in the file. */
const SUMMARY: Record<string, Exclude<YFormat, 'replicates'>> = {
  y_sd: 'sd',
  y_se: 'sem',
  y_cv: 'cv',
  y_sd_n: 'sdn',
  y_se_n: 'semn',
  y_cv_n: 'cvn',
  y_high_low: 'pm',
  y_upper_lower: 'ul',
};

/** Split CSV text into rows of fields, honouring double-quoted fields. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else q = false;
      } else field += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const num = (s: string | undefined): Cell => {
  if (s === undefined) return null;
  const t = s.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

const textOf = (v: unknown): string => {
  if (typeof v === 'string') return v.trim();
  if (v && typeof v === 'object' && typeof (v as { string?: unknown }).string === 'string') return ((v as { string: string }).string).trim();
  return '';
};

interface SheetJson {
  title?: unknown;
  table?: {
    uid: string;
    format: string;
    dataFormat: string;
    replicatesCount?: number;
    dataSets?: string[];
    xDataSet?: string;
    xDataSetFormat?: string;
    rowTitlesDataSet?: string;
  };
}

/** Parse a .prism file's bytes. Throws when the bytes aren't a readable .prism file. */
export function importPrism(bytes: Uint8Array): PzfxImport {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, { filter: (f) => f.name === 'document.json' || f.name.startsWith('data/') || /^graphs\/[^/]+\/sheet\.json$/.test(f.name) });
  } catch {
    throw new Error('This file could not be opened. It may use an older format that LDGraph can’t read; try a .pzfx copy of it instead.');
  }
  const json = <T>(name: string): T | null => {
    const b = files[name];
    if (!b) return null;
    try {
      return JSON.parse(strFromU8(b)) as T;
    } catch {
      return null;
    }
  };
  const doc = json<{ sheets?: { data?: string[]; graphs?: string[] } }>('document.json');
  if (!doc) throw new Error('This file is not a project LDGraph can read.');
  const out: PzfxImport = { tables: [], skipped: [] };
  // Data set ids in the file, mapped to [table index, data set index] in what we read.
  const setAt = new Map<string, [number, number]>();
  for (const sid of doc.sheets?.data ?? []) {
    const sheet = json<SheetJson>(`data/sheets/${sid}/sheet.json`);
    const tj = sheet?.table;
    if (!tj) continue;
    const name = textOf(sheet.title) || `Table ${out.tables.length + 1}`;
    const kind = FROM_FORMAT[tj.format];
    if (!kind) {
      out.skipped.push(`${name} (${tj.format} table)`);
      continue;
    }
    const summary = SUMMARY[tj.dataFormat] && SUMMARY_KINDS.includes(kind) ? SUMMARY[tj.dataFormat] : undefined;
    const per = summary ? summaryWidth(summary) : tj.dataFormat === 'y_replicates' ? Math.max(1, tj.replicatesCount ?? 1) : tj.dataFormat === 'y_single' ? 1 : 0;
    if (!per) {
      out.skipped.push(`${name} (entered as ${tj.dataFormat.replace(/^y_/, '').replace(/_/g, ' ')})`);
      continue;
    }
    const info = KINDS[kind];
    const csvBytes = files[`data/tables/${tj.uid}/data.csv`];
    const grid = csvBytes ? parseCsv(strFromU8(csvBytes)) : [];
    // Column order in the CSV: row titles, X (0, 1 or 2 columns), then each data set's subcolumns.
    const rt = tj.rowTitlesDataSet ? 1 : 0;
    const xWidth = !tj.xDataSet ? 0 : tj.xDataSetFormat === 'series' ? 0 : tj.xDataSetFormat === 'y_single' || !tj.xDataSetFormat ? 1 : 2;
    const setIds = tj.dataSets ?? [];
    // The file can store replicates for kinds where LDGraph keeps one value per cell (e.g. Column);
    // those spread across rows instead, so no value is lost.
    const reps = info.allowReps || summary ? per : 1;
    const spread = info.allowReps || summary ? 1 : per;
    let rows = grid.length;
    while (rows > 0 && grid[rows - 1].every((f) => !f.trim())) rows--;
    const outRows = rows * spread;
    const t = newTable(kind, name, { datasets: Math.max(1, setIds.length), replicates: reps, rows: outRows, yFormat: summary });
    if (info.hasX && tj.xDataSet) {
      const xs = json<{ title?: unknown; replicates?: { startValue?: number; interval?: number }[] }>(`data/sets/${tj.xDataSet}.json`);
      t.xTitle = textOf(xs?.title) || t.xTitle;
      const series = xs?.replicates?.[0];
      t.x = Array.from({ length: outRows }, (_, r) => {
        if (tj.xDataSetFormat === 'series') return series?.startValue !== undefined ? series.startValue + (series.interval ?? 1) * r : r + 1;
        return xWidth ? num(grid[r]?.[rt]) : null;
      });
    }
    if (info.hasRowTitles) t.rowTitles = Array.from({ length: outRows }, (_, r) => (rt && r % spread === 0 ? (grid[Math.floor(r / spread)]?.[0] ?? '').trim() : ''));
    setIds.forEach((id, i) => {
      const ds = json<{ title?: unknown }>(`data/sets/${id}.json`);
      t.datasets[i].title = textOf(ds?.title) || t.datasets[i].title;
      const base = rt + xWidth + i * per;
      t.datasets[i].values = Array.from({ length: outRows }, (_, r) => {
        if (spread > 1) return [num(grid[Math.floor(r / spread)]?.[base + (r % spread)])];
        return Array.from({ length: reps }, (_, k) => num(grid[r]?.[base + k]));
      });
    });
    if (spread > 1) compactColumns(t);
    setIds.forEach((id, i) => setAt.set(id, [out.tables.length, i]));
    out.tables.push(t);
  }
  // Graph sheets keep their title and the data sets they draw in plain JSON; their look is
  // in a binary part LDGraph does not read.
  const graphs: NonNullable<PzfxImport['graphs']> = [];
  for (const gid of doc.sheets?.graphs ?? []) {
    const g = json<{ title?: unknown; inputDataSets?: string[] }>(`graphs/${gid}/sheet.json`);
    const at = (g?.inputDataSets ?? []).map((id) => setAt.get(id)).filter((x): x is [number, number] => !!x);
    if (!g || !at.length) continue;
    const table = at[0][0];
    graphs.push({ title: textOf(g.title) || out.tables[table].name, table, dataSets: at.filter((a) => a[0] === table).map((a) => a[1]) });
  }
  if (graphs.length) out.graphs = graphs;
  return out;
}

/** For one-value-per-cell kinds that received replicates, drop the blank gaps left in each column. */
function compactColumns(t: DataTable) {
  if (t.kind !== 'column') return;
  const cols = t.datasets.map((d) => d.values.map((v) => v[0]).filter((v): v is number => v !== null));
  const n = Math.max(0, ...cols.map((c) => c.length));
  t.datasets.forEach((d, i) => (d.values = Array.from({ length: n }, (_, r) => [cols[i][r] ?? null])));
  t.x = [];
}
