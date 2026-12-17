import { useDigitize } from '../digitize/state';
import { PICTURE_FORMATS, download, safeName, type PictureFormat } from '../graph/exportGraph';
import { useStore } from '../model/store';
import { useUI } from '../model/ui';
import { APP_NAME } from '../brand';
import { exportPzfx, pzfxUnsupported } from '../io/pzfx';
import { tablesToXlsx } from '../io/exportResults';
import { canSaveInPlace, downloadProjectCopy, importWithPicker, openAndReport, openWithPicker, saveProject, saveProjectAs } from '../io/projectFile';
import { backUpAllProjects, closeProject } from '../io/library';
import { SEP, type MenuSource } from '../menu/model';
import { reportTemplateItems } from '../menu/sheets';
import { t, tn } from '../i18n';

/**
 * The File, Picture and Report menus. The desktop toolbar and the phone's More menu
 * build them from here, so both list the same commands in the same order.
 */

/** Ask for one file of the given type. */
export function pickFile(accept: string, then: (f: File) => void) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.onchange = () => {
    const f = input.files?.[0];
    if (f) then(f);
  };
  input.click();
}

/** Show the start screen over the open project. */
export function goHome() {
  useUI.getState().setHome(true);
}

/** Phones and tablets can't write back to a file: there, Save shares or downloads a copy. */
export function canShareFiles(): boolean {
  try {
    return typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [new File([''], 'x.ldgraph', { type: 'application/json' })] });
  } catch {
    return false;
  }
}

export function fileMenuItems(o: { openFallback: () => void; onExamples: () => void }): MenuSource {
  const s = useStore.getState();
  const toast = useUI.getState().toast;
  return [
    // The start screen lists every table type and the examples; the open project stays open behind it.
    { label: t('New project…'), run: goHome },
    { label: t('Open…'), shortcut: 'Mod+O', run: () => void openWithPicker(o.openFallback) },
    { label: t('Import data into this project…'), run: importWithPicker },
    { label: t('Examples…'), run: o.onExamples },
    { label: t('Read data from a graph picture…'), run: () => useDigitize.getState().show() },
    SEP,
    { label: s.file?.handle && canSaveInPlace ? t('Save to {file}', { file: s.file.name }) : canSaveInPlace ? t('Save') : canShareFiles() ? t('Share a copy') : t('Download a copy'), shortcut: 'Mod+S', primary: true, run: () => void saveProject() },
    canSaveInPlace && { label: t('Save as…'), shortcut: 'Mod+Shift+S', run: () => void saveProjectAs() },
    canSaveInPlace && { label: t('Download a copy'), run: downloadProjectCopy },
    { label: t('Share a link…'), run: () => useUI.getState().setShareOpen(true) },
    SEP,
    { label: t('Back up all projects (.zip)'), run: () => void backUpAllProjects().then((n) => toast(tn(n, 'Downloaded {n} project in one zip file.', 'Downloaded {n} projects in one zip file.'))) },
    { label: t('Restore projects from a backup…'), run: () => pickFile('.zip', (f) => void openAndReport(f)) },
    SEP,
    {
      label: t('Export data tables as an Excel workbook'),
      disabled: !s.project.tables.length && t('This project has no data tables yet'),
      run: () =>
        download(`${safeName(s.project.info.title)} data.xlsx`, new Blob([tablesToXlsx(s.project.tables) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })),
    },
    { label: t('Close project'), run: () => void closeProject() },
  ];
}

export function savePzfx() {
  const s = useStore.getState();
  download(`${safeName(s.project.info.title)}.pzfx`, new Blob([exportPzfx(s.project)], { type: 'application/xml' }));
  const left = pzfxUnsupported(s.project);
  if (left.length)
    useUI
      .getState()
      .toast(t('Left out of the .pzfx file: {names}. Multiple-variable and nested tables have no .pzfx form; save an {app} project to keep them.', { names: left.map((x) => x.name).join(', '), app: APP_NAME }));
}

export function pictureMenuItems(canExport: boolean, onExportGraph: (kind: PictureFormat) => void): MenuSource {
  const s = useStore.getState();
  const toast = useUI.getState().toast;
  return [
    ...PICTURE_FORMATS.map((f, k) => ({
      label: f.label,
      primary: k === 0,
      disabled: canExport ? (false as const) : t('Open a graph or layout first'),
      run: () => onExportGraph(f.v),
    })),
    SEP,
    s.project.graphs.length > 1 && {
      kind: 'sub' as const,
      label: t('Every graph ({n}) in one zip', { n: s.project.graphs.length }),
      items: PICTURE_FORMATS.map((f) => ({
        label: f.label,
        run: () => {
          toast(t('Exporting {n} graphs…', { n: s.project.graphs.length }));
          void import('../io/batchExport')
            .then((m) => m.exportAllGraphs(s.project, f.v))
            .then((n) => toast(t('Downloaded {n} graphs in one zip file.', { n })))
            .catch((err) => toast(err instanceof Error ? err.message : String(err)));
        },
      })),
    },
    (s.project.layouts?.length ?? 0) > 0 && {
      label: (s.project.layouts?.length ?? 0) > 1 ? t('Every layout ({n}) as one PDF, a page each', { n: s.project.layouts!.length }) : t('The layout as a PDF page'),
      run: () => void import('../io/batchExport').then((m) => m.exportLayoutsWithNotice(s.project)),
    },
  ];
}

export function reportMenuItems(): MenuSource {
  const p = useStore.getState().project;
  const report = () => import('../io/projectReport');
  return [
    { label: t('Print everything or save as PDF…'), primary: true, run: () => void report().then((m) => m.printProjectReport(p)) },
    { label: t('Report as a web page (.html)'), run: () => void report().then((m) => m.downloadProjectReport(p)) },
    { label: t('All results in one Excel workbook'), disabled: !p.analyses.length && t('This project has no analyses yet'), run: () => void report().then((m) => m.downloadAllResults(p)) },
    SEP,
    { kind: 'sub', label: t('Build your own report'), items: reportTemplateItems() },
  ];
}
