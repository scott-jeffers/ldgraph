/**
 * The right-click menu for several picked sheets (Ctrl/Shift+click in the navigator or
 * the sheet tabs). Lists only what makes sense for what is picked; every change is one
 * undo step.
 */
import { zipSync } from 'fflate';
import { useStore } from '../model/store';
import { useUI } from '../model/ui';
import type { Project, SheetRef } from '../model/types';
import { duplicateSheet } from '../model/sheetOps';
import { lookFrom } from '../graph/template';
import { PICTURE_FORMATS, download, safeName } from '../graph/exportGraph';
import { tableCSV } from '../io/tableCSV';
import { SEP, type MenuSource } from './model';
import { sheetName } from './sheets';
import { msg, t as tr } from '../i18n';

const ids = (refs: SheetRef[], kind: SheetRef['kind']) =>
  refs.filter((r) => r.kind === kind && 'id' in r).map((r) => (r as { id: string }).id);

/** "2 tables, 1 graph" for the menu heading. */
export function pickSummary(refs: SheetRef[]): string {
  const n = (k: SheetRef['kind']) => refs.filter((r) => r.kind === k).length;
  const parts: string[] = [];
  const t = n('table'), a = n('analysis'), g = n('graph'), l = n('layout');
  if (t) parts.push(t === 1 ? tr('1 table') : tr('{n} tables', { n: t }));
  if (a) parts.push(a === 1 ? tr('1 result') : tr('{n} results', { n: a }));
  if (g) parts.push(g === 1 ? tr('1 graph') : tr('{n} graphs', { n: g }));
  if (l) parts.push(l === 1 ? tr('1 layout') : tr('{n} layouts', { n: l }));
  return parts.join(', ');
}

/** Copies of every picked sheet, each placed after its original, as one project. */
export function duplicateAll(p: Project, refs: SheetRef[]): { project: Project; copies: SheetRef[] } {
  const copies: SheetRef[] = [];
  for (const r of refs) {
    const c = duplicateSheet(p, r);
    if (!c) continue;
    p = c.project;
    copies.push(c.copy);
  }
  return { project: p, copies };
}

/** Ask once, then delete every picked sheet in one undo step. */
export function deleteAll(refs: SheetRef[]) {
  if (!refs.length) return;
  const s = useStore.getState();
  const tables = refs.filter((r) => r.kind === 'table');
  const q =
    refs.length === 1
      ? tr('Delete “{name}”? You can undo this with Ctrl+Z.', { name: sheetName(s.project, refs[0]) })
      : tables.length
        ? tr('Delete {n} sheets ({what})? Results and graphs of the deleted tables go with them. You can undo this with Ctrl+Z.', { n: refs.length, what: pickSummary(refs) })
        : tr('Delete {n} sheets ({what})? You can undo this with Ctrl+Z.', { n: refs.length, what: pickSummary(refs) });
  if (confirm(q)) s.removeSheets(refs);
}

export function bulkMenu(refs: SheetRef[], opts: { clicked?: SheetRef; newFolder?: (tableIds: string[]) => void; done?: () => void } = {}): MenuSource {
  const s = useStore.getState();
  const p = s.project;
  const toast = useUI.getState().toast;
  const done = opts.done ?? (() => {});
  const graphIds = ids(refs, 'graph').filter((id) => p.graphs.some((g) => g.id === id));
  const tableIds = ids(refs, 'table').filter((id) => p.tables.some((t) => t.id === id));
  const srcId = opts.clicked?.kind === 'graph' ? opts.clicked.id : graphIds[0];
  const src = p.graphs.find((g) => g.id === srcId);

  return [
    { kind: 'heading', label: tr('{n} selected: {what}', { n: refs.length, what: pickSummary(refs) }) },
    graphIds.length > 0 && {
      label: graphIds.length === 1 ? msg('Open in a new layout') : tr('Put the {n} graphs in a new layout', { n: graphIds.length }),
      primary: true,
      run: () => {
        const id = s.addLayout(graphIds);
        s.select({ kind: 'layout', id });
        done();
      },
    },
    graphIds.length > 0 && {
      kind: 'sub',
      label: graphIds.length === 1 ? msg('Export 1 graph') : tr('Export {n} graphs', { n: graphIds.length }),
      items: PICTURE_FORMATS.map((f) => ({
        label: f.label,
        run: () => {
          toast(tr('Exporting {n} graphs…', { n: graphIds.length }));
          void import('../io/batchExport')
            .then((m) => m.exportAllGraphs(useStore.getState().project, f.v, undefined, graphIds))
            .then((n) => toast(tr('Downloaded {n} graphs in one zip file.', { n })))
            .catch((err) => toast(err instanceof Error ? err.message : String(err)));
        },
      })),
    },
    graphIds.length > 1 && !!src && {
      label: tr('Give the others the look of “{name}”', { name: src.name }),
      run: () => {
        const srcTable = p.tables.find((t) => t.id === src.tableId);
        s.update((q) => ({
          ...q,
          graphs: q.graphs.map((g) => {
            if (g.id === src.id || !graphIds.includes(g.id)) return g;
            const t = q.tables.find((x) => x.id === g.tableId);
            return t ? { ...g, options: { ...g.options, ...lookFrom(src, srcTable, t) } } : g;
          }),
        }));
        toast(tr('{n} graphs now look like “{name}”.', { n: graphIds.length - 1, name: src.name }));
      },
    },
    tableIds.length > 0 && !!opts.newFolder && {
      label: tableIds.length === 1 ? msg('Put the table in a new folder') : tr('Put the {n} tables in a new folder', { n: tableIds.length }),
      run: () => {
        opts.newFolder!(tableIds);
        done();
      },
    },
    tableIds.length > 0 && {
      label: tableIds.length === 1 ? msg('Export the table as CSV') : tr('Export {n} tables as CSV', { n: tableIds.length }),
      run: () => exportTablesCSV(tableIds),
    },
    (graphIds.length > 0 || tableIds.length > 0) && SEP,
    {
      label: tr('Duplicate {n}', { n: refs.length }),
      run: () => {
        const r = duplicateAll(useStore.getState().project, refs);
        s.update(() => r.project);
        done();
      },
    },
    {
      label: tr('Delete {n}…', { n: refs.length }),
      shortcut: 'Del',
      run: () => {
        deleteAll(refs);
        done();
      },
    },
  ];
}

/** One CSV per table; several come in one zip so the browser asks only once. */
export function exportTablesCSV(tableIds: string[]) {
  const p = useStore.getState().project;
  const tables = tableIds.map((id) => p.tables.find((t) => t.id === id)).filter((t) => !!t);
  if (tables.length === 1) {
    download(`${safeName(tables[0].name)}.csv`, new Blob([tableCSV(tables[0])], { type: 'text/csv' }));
    return;
  }
  const files: Record<string, Uint8Array> = {};
  const enc = new TextEncoder();
  for (const t of tables) {
    let name = safeName(t.name);
    for (let n = 2; files[`${name}.csv`]; n++) name = `${safeName(t.name)}-${n}`;
    files[`${name}.csv`] = enc.encode(tableCSV(t));
  }
  download(`${safeName(p.info.title)}-tables-csv.zip`, new Blob([zipSync(files) as BlobPart], { type: 'application/zip' }));
}
