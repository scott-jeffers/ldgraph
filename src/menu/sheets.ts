import { makePresentationTable } from '../model/presentTable';
import { PICTURE_FORMATS, type PictureFormat } from '../graph/exportGraph';
/**
 * Actions and menus for whole sheets (tables, results, graphs, layouts). Shared by
 * the navigator, the sheet bodies and the toolbar, so each action has one meaning.
 */
import { familyTableId, useStore } from '../model/store';
import type { AnalysisType, Project, SheetRef, TableKind } from '../model/types';
import { SEP, type MenuAction, type MenuEntry, type MenuSource, type MenuSub } from './model';
import { graphTypeMenu } from './graphMenus';
import { draws } from '../analysis/registry';
import { duplicateFamily, duplicateSheet, moveSheet } from '../model/sheetOps';
import { runOnTables, similarTables } from '../model/reuse';
import { layoutGraphIds } from '../model/layoutItems';
import { useUI } from '../model/ui';
import { tableCSV } from '../io/tableCSV';
import { download, safeName } from '../graph/exportGraph';
import { msg, t as tr } from '../i18n';
import { REPORT_TEMPLATES, newReport } from '../io/report';
import { builderTakes } from '../builder/model';
import { useBuilder } from '../builder/state';

/** What App can do that the store can't: dialogs and the rendered graph. Set by App on mount. */
export interface AppActions {
  /** Open Analyze for a table, optionally with an analysis already picked. */
  analyze: (tableId: string, start?: AnalysisType) => void;
  changeParameters: (analysisId: string) => void;
  newTable: () => void;
  /** Open New graph for the current table. */
  newGraph: () => void;
  /** Export or copy a graph or layout; it is opened first if it isn't the current sheet. */
  picture: (ref: SheetRef, what: PictureFormat | 'copy' | 'copy-link') => void;
  /** Open the keyboard shortcuts sheet. */
  shortcuts: () => void;
  /** Open Go to (Ctrl+K). */
  goTo: () => void;
  /** Open Change table type for a table, optionally with a type already picked. */
  changeTableType: (tableId: string, to?: TableKind) => void;
}

export const app: AppActions = {
  analyze: () => {},
  changeParameters: () => {},
  newTable: () => {},
  newGraph: () => {},
  picture: () => {},
  shortcuts: () => {},
  goTo: () => {},
  changeTableType: () => {},
};

export function setAppActions(a: AppActions) {
  Object.assign(app, a);
}

export function sameSheet(a: SheetRef, b: SheetRef) {
  return a.kind === b.kind && ('id' in a ? a.id : '') === ('id' in b ? b.id : '');
}

export function sheetName(p: Project, ref: SheetRef): string {
  if (ref.kind === 'table') return p.tables.find((t) => t.id === ref.id)?.name ?? tr('table');
  if (ref.kind === 'analysis') return p.analyses.find((a) => a.id === ref.id)?.name ?? tr('results');
  if (ref.kind === 'graph') return p.graphs.find((g) => g.id === ref.id)?.name ?? tr('graph');
  if (ref.kind === 'layout') return (p.layouts ?? []).find((l) => l.id === ref.id)?.name ?? tr('layout');
  if (ref.kind === 'report') return (p.reports ?? []).find((r) => r.id === ref.id)?.name ?? tr('report');
  return ref.kind === 'info' ? tr('Project info') : tr('Layouts');
}

export function canDeleteSheet(ref: SheetRef) {
  return ref.kind === 'table' || ref.kind === 'analysis' || ref.kind === 'graph' || ref.kind === 'layout' || ref.kind === 'report';
}

/** Delete after asking. Undo brings it back. */
export function deleteSheet(ref: SheetRef) {
  if (!canDeleteSheet(ref)) return;
  const s = useStore.getState();
  const name = sheetName(s.project, ref);
  const msg =
    ref.kind === 'table'
      ? tr('Delete the data table “{name}” with its results and graphs?', { name })
      : tr('Delete “{name}”? You can undo this with Ctrl+Z.', { name });
  if (confirm(msg)) s.removeSheet(ref);
}

/** Sheets linked to this one: its table, the table's results and graphs. */
export function linkedSheets(p: Project, ref: SheetRef): { ref: SheetRef; label: string }[] {
  const tableId = familyTableId(p, ref);
  if (!tableId) {
    if (ref.kind === 'layout') {
      const l = (p.layouts ?? []).find((x) => x.id === ref.id);
      return (l ? layoutGraphIds(l) : [])
        .map((id) => ({ ref: { kind: 'graph', id } as SheetRef, label: tr('Graph: {name}', { name: sheetName(p, { kind: 'graph', id }) }) }));
    }
    return [];
  }
  const out: { ref: SheetRef; label: string }[] = [];
  const t = p.tables.find((x) => x.id === tableId);
  if (t) out.push({ ref: { kind: 'table', id: t.id }, label: tr('Data table: {name}', { name: t.name }) });
  p.analyses.filter((a) => a.tableId === tableId).forEach((a) => out.push({ ref: { kind: 'analysis', id: a.id }, label: tr('Results: {name}', { name: a.name }) }));
  p.graphs.filter((g) => g.tableId === tableId).forEach((g) => out.push({ ref: { kind: 'graph', id: g.id }, label: tr('Graph: {name}', { name: g.name }) }));
  return out.filter((x) => !sameSheet(x.ref, ref));
}

function goTo(p: Project, ref: SheetRef): MenuEntry | false {
  const links = linkedSheets(p, ref);
  if (!links.length) return false;
  const select = useStore.getState().select;
  return { kind: 'sub', label: msg('Go to'), items: links.map((l) => ({ label: l.label, run: () => select(l.ref) })) };
}

export function analyzeItem(tableId: string | null): MenuAction {
  return {
    label: msg('Analyze…'),
    accent: true,
    disabled: tableId ? false : msg('Choose a data table first'),
    run: () => tableId && app.analyze(tableId),
  };
}

export function pictureItems(ref: SheetRef): MenuSource {
  const isLayout = ref.kind === 'layout';
  return [
    { label: isLayout ? msg('Copy figure') : msg('Copy graph'), shortcut: 'Mod+Shift+C', run: () => app.picture(ref, 'copy') },
    !isLayout && { label: msg('Copy graph with its link'), run: () => app.picture(ref, 'copy-link') },
    {
      kind: 'sub',
      label: msg('Export'),
      items: PICTURE_FORMATS.map((f) => ({ label: f.label, run: () => app.picture(ref, f.v) })),
    },
  ];
}

/**
 * The menu for a sheet as a whole: its navigator item, and the blank parts of its page.
 * `rename` is given where the sheet's name can be edited in place.
 */
export function sheetMenu(ref: SheetRef, opts: { rename?: () => void; open?: boolean; pictures?: boolean; extra?: MenuSource } = {}): MenuSource {
  const s = useStore.getState();
  const p = s.project;
  const tableId = familyTableId(p, ref);
  const isCurrent = sameSheet(ref, s.current);
  return [
    opts.open !== false && { label: msg('Open'), primary: true, shortcut: 'Enter', disabled: isCurrent ? 'Already open' : false, run: () => s.select(ref) },
    opts.rename && { label: msg('Rename'), shortcut: 'F2', run: opts.rename },
    SEP,
    ref.kind === 'table' && analyzeItem(ref.id),
    ref.kind === 'table' && builderItem(p, ref.id),
    ref.kind === 'analysis' && { label: msg('Change parameters…'), run: () => app.changeParameters(ref.id) },
    ref.kind === 'analysis' && runOnOthersItem(p, ref.id),
    !!tableId && ref.kind !== 'analysis' && { label: msg('New graph of this table'), run: () => { s.addGraph(tableId!); } },
    ref.kind === 'analysis' && analysisGraphItem(p, ref.id),
    // A results page's own menu has this item for the tab on screen.
    (ref.kind === 'table' || (ref.kind === 'analysis' && opts.open !== false)) && {
      label: msg('Make a presentation table'),
      run: () => makePresentationTable(ref.kind === 'analysis' ? { analysisId: ref.id } : { tableId: ref.id }),
    },
    ref.kind === 'graph' && opts.open !== false && graphTypeItem(ref.id),
    SEP,
    ...(opts.pictures !== false && (ref.kind === 'graph' || ref.kind === 'layout') ? pictureItems(ref) : []),
    ref.kind === 'table' && { label: msg('Change table type…'), run: () => app.changeTableType(ref.id) },
    ref.kind === 'table' && { kind: 'sub', label: msg('Export'), items: [{ label: msg('CSV, for R, Python or Excel'), run: () => exportTableCSV(ref.id) }] },
    SEP,
    canDeleteSheet(ref) && { label: msg('Duplicate'), run: () => runCopy(duplicateSheet(useStore.getState().project, ref)) },
    ref.kind === 'table' && { label: msg('Duplicate with results and graphs'), run: () => runCopy(duplicateFamily(useStore.getState().project, ref.id)) },
    ref.kind === 'table' && { label: msg('Same analyses on new data'), run: () => runCopy(duplicateFamily(useStore.getState().project, ref.id, false)) },
    canDeleteSheet(ref) && moveSheet(p, ref, -1) !== p && { label: msg('Move up'), run: () => useStore.getState().update((q) => moveSheet(q, ref, -1)) },
    canDeleteSheet(ref) && moveSheet(p, ref, 1) !== p && { label: msg('Move down'), run: () => useStore.getState().update((q) => moveSheet(q, ref, 1)) },
    ...(opts.extra ?? []),
    SEP,
    goTo(p, ref),
    SEP,
    canDeleteSheet(ref) && { label: msg('Delete…'), shortcut: opts.open !== false ? 'Del' : undefined, run: () => deleteSheet(ref) },
  ];
}

/** "Run on other tables": the same analysis, same settings, on tables of the same kind. */
function runOnOthersItem(p: Project, analysisId: string): MenuEntry | false {
  const others = similarTables(p, analysisId);
  const a = p.analyses.find((x) => x.id === analysisId);
  if (!others.length || !a) return false;
  const run = (ids: string[]) => {
    const s = useStore.getState();
    const r = runOnTables(s.project, analysisId, ids);
    if (!r.created.length) return;
    s.update(() => r.project);
    s.select({ kind: 'analysis', id: r.created[0] });
    useUI.getState().toast(r.created.length > 1 ? tr('Ran {name} on {n} more tables. The results are under each table.', { name: a.name, n: r.created.length }) : tr('Ran {name} on 1 more table. The results are under each table.', { name: a.name }));
  };
  return {
    kind: 'sub',
    label: msg('Run on other tables'),
    items: [
      others.length > 1 && { label: tr('All {n} similar tables', { n: others.length }), primary: true, run: () => run(others.map((t) => t.id)) },
      others.length > 1 && SEP,
      ...others.map((t) => ({ label: t.name, run: () => run([t.id]) })),
    ],
  };
}

/** "Show on graph": which graph draws this analysis's brackets or curve. */
function analysisGraphItem(p: Project, analysisId: string): MenuEntry | false {
  const a = p.analyses.find((x) => x.id === analysisId);
  if (!a) return false;
  const kind = draws(a.type);
  if (kind !== 'comparisons' && kind !== 'curve') return false;
  const key = kind === 'comparisons' ? 'comparisonsFrom' : 'fitFrom';
  const graphs = p.graphs.filter((g) => g.tableId === a.tableId);
  if (!graphs.length) return false;
  const s = useStore.getState();
  return {
    kind: 'sub',
    label: kind === 'comparisons' ? msg('Show brackets on') : msg('Draw the curve on'),
    items: graphs.map((g) => {
      const on = g.options[key] === a.id;
      return {
        label: g.name,
        role: 'checkbox' as const,
        checked: on,
        run: () => s.updateGraph(g.id, { [key]: on ? null : a.id }),
      };
    }),
  };
}

/** Apply a duplicate as one undo step and open the copy. */
function runCopy(r: { project: Project; copy: SheetRef } | null) {
  if (!r) return;
  const s = useStore.getState();
  s.update(() => r.project);
  s.select(r.copy);
}

export function exportTableCSV(tableId: string) {
  const t = useStore.getState().project.tables.find((x) => x.id === tableId);
  if (t) download(`${safeName(t.name)}.csv`, new Blob([tableCSV(t)], { type: 'text/csv' }));
}

/** Menu for a navigator section heading. */
export function sectionMenu(section: 'tables' | 'results' | 'graphs' | 'layouts' | 'reports'): MenuSource {
  const s = useStore.getState();
  const family = familyTableId(s.project, s.current);
  const help = [SEP, { label: msg('Go to…'), shortcut: 'Mod+K', run: () => app.goTo() }, { label: msg('Keyboard shortcuts'), shortcut: 'Mod+/', run: () => app.shortcuts() }];
  if (section === 'tables') return [{ label: msg('New data table…'), primary: true, run: () => app.newTable() }, ...help];
  if (section === 'results') return [analyzeItem(family), ...help];
  if (section === 'graphs')
    return [{ label: msg('New graph of the selected table'), primary: true, disabled: family ? false : 'Choose a data table first', run: () => family && s.addGraph(family) }, ...help];
  if (section === 'reports') return [{ kind: 'heading', label: msg('New report from a template') }, ...reportTemplateItems(), ...help];
  return [{ label: msg('New layout'), primary: true, disabled: s.project.graphs.length ? false : 'Make a graph first', run: () => s.addLayout() }, ...help];
}

/** "Graph builder…" for tables it can read. */
function builderItem(p: Project, tableId: string): MenuAction | false {
  const t = p.tables.find((x) => x.id === tableId);
  return !!t && builderTakes(t) && { label: msg('Graph builder…'), run: () => useBuilder.getState().open(tableId) };
}

/** One menu item per report template; each makes the report and opens it. */
export function reportTemplateItems(): MenuEntry[] {
  return REPORT_TEMPLATES.map((tp) => ({ label: tp.label, run: () => { const st = useStore.getState(); st.addReport(newReport(st.project, tp.id)); } }));
}

/** "Change graph type" for a graph's navigator item, the same list as the Format panel. */
function graphTypeItem(graphId: string): MenuSub | null {
  const s = useStore.getState();
  const g = s.project.graphs.find((x) => x.id === graphId);
  const t = g && s.project.tables.find((x) => x.id === g.tableId);
  return g && t ? graphTypeMenu(g, t, (patch) => useStore.getState().updateGraph(g.id, patch)) : null;
}
