import { useStore } from '../model/store';
import { emptyProject } from '../model/factory';
import { newGraph } from '../model/factory';
import type { DataTable, Graph, Project } from '../model/types';
import { importPzfx, type PzfxImport } from './pzfx';
import { importPrism } from './prismFile';
import { tableFromDelimited } from './delimited';
import { tablesFromXlsx } from './xlsx';
import { newProject, openProjectFromFile, restoreBackup } from './library';
import { APP_NAME } from '../brand';

/** File types Open and Import accept. */
export const DATA_EXTENSIONS = ['.csv', '.tsv', '.txt', '.xlsx', '.pzfx', '.prism'];
export const OPEN_ACCEPT = ['.ldgraph', '.json', '.zip', ...DATA_EXTENSIONS].join(',');

const baseName = (n: string) => n.replace(/\.[^.]+$/, '');

/** Read the data tables in a data file. */
async function readTables(f: File): Promise<PzfxImport> {
  const lower = f.name.toLowerCase();
  if (lower.endsWith('.prism')) return importPrism(new Uint8Array(await f.arrayBuffer()));
  if (lower.endsWith('.pzfx')) return importPzfx(await f.text());
  if (lower.endsWith('.xlsx')) return tablesFromXlsx(new Uint8Array(await f.arrayBuffer()));
  const t = tableFromDelimited(await f.text(), baseName(f.name));
  return { tables: t ? [t] : [], skipped: [] };
}

/** A zip archive (a backup of projects), whatever the file is called. */
async function isZip(f: File): Promise<boolean> {
  const b = new Uint8Array(await f.slice(0, 4).arrayBuffer());
  return b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
}

function isProjectFile(f: File): boolean {
  const lower = f.name.toLowerCase();
  return !DATA_EXTENSIONS.some((x) => lower.endsWith(x));
}

function report(f: File, r: { tables: DataTable[]; skipped: string[] }, verb: string): string {
  return [
    r.tables.length
      ? `${verb} ${r.tables.length} data table${r.tables.length > 1 ? 's' : ''} from ${f.name}.`
      : `No data tables ${APP_NAME} can read were found in ${f.name}.`,
    r.skipped.length ? `Not imported yet: ${r.skipped.join(', ')}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * One graph per graph the file lists (named as in the file, showing the same data sets),
 * plus one for each table no listed graph draws.
 */
export function graphsFor(r: PzfxImport): Graph[] {
  const out: Graph[] = [];
  for (const spec of r.graphs ?? []) {
    const t = r.tables[spec.table];
    if (!t) continue;
    const g = newGraph(t);
    g.name = spec.title;
    g.options.title = spec.title;
    if (spec.dataSets.length && spec.dataSets.length < t.datasets.length) {
      g.options.series = Object.fromEntries(t.datasets.map((d, i) => [d.id, { hidden: !spec.dataSets.includes(i) }]));
    }
    out.push(g);
  }
  for (const t of r.tables) if (!out.some((g) => g.tableId === t.id)) out.push(newGraph(t));
  return out;
}

/**
 * Open a file. A project file opens as its own project in the library; a data file
 * (CSV, TSV) becomes a new project holding its tables. Nothing open is replaced.
 * With a file handle (Chromium), Save later writes back to the same project file.
 * Returns a message for the person.
 */
export async function openFile(f: File, handle?: FileSystemFileHandle): Promise<string | null> {
  if (f.name.toLowerCase().endsWith('.zip') || (isProjectFile(f) && (await isZip(f)))) {
    const r = await restoreBackup(new Uint8Array(await f.arrayBuffer()));
    if (!r.restored) return `No ${APP_NAME} projects were found in ${f.name}.`;
    return `Restored ${r.restored} project${r.restored === 1 ? '' : 's'} from ${f.name}. They are listed on the start screen.${r.skipped.length ? ` Skipped ${r.skipped.length} other file${r.skipped.length === 1 ? '' : 's'}.` : ''}`;
  }
  if (!isProjectFile(f)) {
    const r = await readTables(f);
    if (!r.tables.length) return report(f, r, 'Opened');
    const p: Project = { ...emptyProject(), info: { title: baseName(f.name), experimenter: '', notes: '' }, tables: r.tables, graphs: graphsFor(r) };
    await newProject(p);
    return report(f, r, 'Opened');
  }
  let p: Project;
  try {
    p = JSON.parse(await f.text()) as Project;
  } catch {
    throw new Error(`${f.name} isn't an ${APP_NAME} project.`);
  }
  if (p.format !== 'ldgraph-project') throw new Error(`${f.name} isn't an ${APP_NAME} project.`);
  await openProjectFromFile(p, { name: f.name, handle });
  return `Opened ${f.name}.`;
}

/** Import data: add the tables in a data file to the open project, as one undo step. */
export async function importDataFile(f: File): Promise<string> {
  if (isProjectFile(f)) throw new Error(`${f.name} is a project. Use Open to open it as its own project.`);
  const r = await readTables(f);
  useStore.getState().importTables(r.tables);
  return report(f, r, 'Added');
}
