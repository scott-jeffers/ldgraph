import { PICTURE_FORMATS, type PictureFormat } from '../graph/exportGraph';
import { useLayoutEffect, useRef, useState } from 'react';
import { useStore } from '../model/store';
import { APP_NAME } from '../brand';
import { download, safeName } from '../graph/exportGraph';
import { exportPzfx, pzfxUnsupported } from '../io/pzfx';
import { tablesToXlsx } from '../io/exportResults';
import { canSaveInPlace, downloadProjectCopy, importWithPicker, openAndReport, openWithPicker, saveProject, saveProjectAs } from '../io/projectFile';
import { backUpAllProjects, closeProject } from '../io/library';
import { OPEN_ACCEPT } from '../io/openFile';
import { SEP, tidy, type MenuSource } from '../menu/model';
import { SaveStatus } from './SaveStatus';
import { Brand } from './Brand';
import { useUI } from '../model/ui';
import { useMenu } from '../menu/menu';
import { canDeleteSheet, deleteSheet } from '../menu/sheets';
import { install, isInstalled, updateNow } from '../pwa';
import { IconHome, IconInstall, IconMore, IconRefresh, IconAnalyze, IconExport, IconGraph, IconNew, IconOpen, IconRedo, IconSave, IconTable, IconTrash, IconUndo } from './icons';

interface Props {
  onNewTable: () => void;
  onAnalyze: () => void;
  onNewGraph: () => void;
  onExportGraph: (kind: PictureFormat) => void;
  canExport: boolean;
  onInstallHelp: () => void;
  onExamples: () => void;
}

/** Ask for one file of the given type. */
function pickFile(accept: string, then: (f: File) => void) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.onchange = () => {
    const f = input.files?.[0];
    if (f) then(f);
  };
  input.click();
}

/** Room the More button takes, in pixels. */
const MORE_W = 84;

/** Show the start screen over the open project. */
function goHome() {
  useUI.getState().setHome(true);
}

export function Toolbar({ onNewTable, onAnalyze, onNewGraph, onExportGraph, canExport, onInstallHelp, onExamples }: Props) {
  const s = useStore();
  const { toast, canInstall, updateReady } = useUI();
  const installed = isInstalled();
  const fileRef = useRef<HTMLInputElement>(null);
  const cur = s.current;
  const canDelete = canDeleteSheet(cur);
  const tableId =
    cur.kind === 'table'
      ? cur.id
      : cur.kind === 'analysis'
        ? s.project.analyses.find((a) => a.id === cur.id)?.tableId
        : cur.kind === 'graph'
          ? s.project.graphs.find((g) => g.id === cur.id)?.tableId
          : undefined;

  // Groups at the end fold into a More menu when the window is too narrow to show them all,
  // so nothing is ever cut off or needs sideways scrolling. Widths are measured while shown.
  const barRef = useRef<HTMLElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<HTMLDivElement>(null);
  const widths = useRef({ export: 0, app: 0 });
  const [folded, setFolded] = useState(0);
  const hasApp = updateReady || !installed || canInstall;
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const fit = () => {
      if (exportRef.current && !exportRef.current.hidden) widths.current.export = exportRef.current.offsetWidth;
      if (appRef.current && !appRef.current.hidden) widths.current.app = appRef.current.offsetWidth;
      const shown = bar.scrollWidth - (folded >= 2 ? 0 : widths.current.export) - (folded >= 1 || !hasApp ? 0 : widths.current.app);
      const base = folded > 0 ? shown - MORE_W : shown;
      const room = bar.clientWidth;
      const next = base + widths.current.export + (hasApp ? widths.current.app : 0) <= room ? 0 : hasApp && base + widths.current.export + MORE_W <= room ? 1 : 2;
      if (next !== folded) setFolded(next);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(bar);
    return () => ro.disconnect();
  }, [folded, hasApp]);

  const openMenu = (el: HTMLElement, items: MenuSource, label: string) => {
    const r = el.getBoundingClientRect();
    useMenu.getState().show(r.left, r.bottom + 4, tidy(items), label, el);
  };
  const installApp = async () => {
    if ((await install()) === 'help') onInstallHelp();
  };
  const savePzfx = () => {
    download(`${safeName(s.project.info.title)}.pzfx`, new Blob([exportPzfx(s.project)], { type: 'application/xml' }));
    const left = pzfxUnsupported(s.project);
    if (left.length) toast(`Left out of the .pzfx file: ${left.map((t) => t.name).join(', ')}. Multiple-variable and nested tables have no .pzfx form; save an ${APP_NAME} project to keep them.`);
  };
  const pictureItems = (): MenuSource => [
    ...PICTURE_FORMATS.map((f, k) => ({
      label: f.label,
      primary: k === 0,
      disabled: canExport ? (false as const) : 'Open a graph or layout first',
      run: () => onExportGraph(f.v),
    })),
    SEP,
    s.project.graphs.length > 1 && {
      kind: 'sub' as const,
      label: `Every graph (${s.project.graphs.length}) in one zip`,
      items: PICTURE_FORMATS.map((f) => ({
        label: f.label,
        run: () => {
          toast(`Exporting ${s.project.graphs.length} graphs…`);
          void import('../io/batchExport')
            .then((m) => m.exportAllGraphs(s.project, f.v))
            .then((n) => toast(`Downloaded ${n} graphs in one zip file.`))
            .catch((err) => toast(err instanceof Error ? err.message : String(err)));
        },
      })),
    },
    (s.project.layouts?.length ?? 0) > 0 && {
      label: (s.project.layouts?.length ?? 0) > 1 ? `Every layout (${s.project.layouts!.length}) as one PDF, a page each` : 'The layout as a PDF page',
      run: () => exportLayouts(),
    },
  ];
  const exportLayouts = () => void import('../io/batchExport').then((m) => m.exportLayoutsWithNotice(s.project));
  const reportItems = (): MenuSource => {
    const p = s.project;
    const report = () => import('../io/projectReport');
    return [
      { label: 'Print report or save as PDF…', primary: true, run: () => void report().then((m) => m.printProjectReport(p)) },
      { label: 'Report as a web page (.html)', run: () => void report().then((m) => m.downloadProjectReport(p)) },
      { label: 'All results in one Excel workbook', disabled: !p.analyses.length && 'This project has no analyses yet', run: () => void report().then((m) => m.downloadAllResults(p)) },
    ];
  };

  return (
    <header className="toolbar" ref={barRef}>
      <Brand onLogo={goHome} status={<SaveStatus />} />

      <div className="tb-group" aria-label="File">
        <div className="tb-buttons">
          <button className="tb home-btn" onClick={goHome} title="Start screen: recent projects, new projects and examples. Your project stays open.">
            <IconHome /> Home
          </button>
          <button
            className="tb"
            aria-haspopup="menu"
            title="New, open, import, save and back up projects"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              useMenu.getState().show(
                r.left,
                r.bottom + 4,
                tidy([
                  // The start screen lists every table type and the examples; the open project stays open behind it.
                  { label: 'New project…', run: goHome },
                  { label: 'Open…', shortcut: 'Mod+O', run: () => void openWithPicker(() => fileRef.current?.click()) },
                  { label: 'Import data into this project…', run: importWithPicker },
                  { label: 'Examples…', run: onExamples },
                  SEP,
                  { label: s.file?.handle && canSaveInPlace ? `Save to ${s.file.name}` : 'Save', shortcut: 'Mod+S', primary: true, run: () => void saveProject() },
                  canSaveInPlace && { label: 'Save as…', shortcut: 'Mod+Shift+S', run: () => void saveProjectAs() },
                  canSaveInPlace && { label: 'Download a copy', run: downloadProjectCopy },
                  SEP,
                  { label: 'Back up all projects (.zip)', run: () => void backUpAllProjects().then((n) => toast(`Downloaded ${n} project${n === 1 ? '' : 's'} in one zip file.`)) },
                  { label: 'Restore projects from a backup…', run: () => pickFile('.zip', (f) => void openAndReport(f)) },
                  SEP,
                  {
                    label: 'Export data tables as an Excel workbook',
                    disabled: !s.project.tables.length && 'This project has no data tables yet',
                    run: () =>
                      download(`${safeName(s.project.info.title)} data.xlsx`, new Blob([tablesToXlsx(s.project.tables) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })),
                  },
                  { label: 'Close project', run: () => void closeProject() },
                ]),
                'File',
                e.currentTarget,
              );
            }}
          >
            <IconNew /> File
          </button>
          <button className="tb" onClick={() => void openWithPicker(() => fileRef.current?.click())} title={`Open an ${APP_NAME} project, CSV or Excel file as its own project (Ctrl+O)`}>
            <IconOpen /> Open
          </button>
          <button
            className="tb"
            onClick={() => void saveProject()}
            title={
              canSaveInPlace
                ? s.file?.handle
                  ? `Save to ${s.file.name} (Ctrl+S). Save as a new file: Ctrl+Shift+S`
                  : 'Save the project to a file on your computer (Ctrl+S)'
                : 'Download a copy of the project to your computer (Ctrl+S)'
            }
          >
            <IconSave /> {canSaveInPlace ? 'Save' : 'Download'}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept={OPEN_ACCEPT}
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void openAndReport(f);
              e.target.value = '';
            }}
          />
        </div>
        <span className="tb-label">File</span>
      </div>

      <div className="tb-group" aria-label="Edit">
        <div className="tb-buttons">
          <button className="tb icon-only" onClick={s.undo} disabled={!s.past.length} title="Undo (Ctrl+Z)" aria-label="Undo">
            <IconUndo />
          </button>
          <button className="tb icon-only" onClick={s.redo} disabled={!s.future.length} title="Redo (Ctrl+Shift+Z)" aria-label="Redo">
            <IconRedo />
          </button>
          <button
            className="tb icon-only"
            disabled={!canDelete}
            title="Delete this sheet"
            aria-label="Delete this sheet"
            onClick={() => deleteSheet(cur)}
          >
            <IconTrash />
          </button>
        </div>
        <span className="tb-label">Edit</span>
      </div>

      <div className="tb-group" aria-label="Sheet">
        <div className="tb-buttons">
          <button className="tb" onClick={onNewTable}>
            <IconTable /> New table
          </button>
          <button className="tb" disabled={!s.project.tables.length} onClick={onNewGraph}>
            <IconGraph /> New graph
          </button>
        </div>
        <span className="tb-label">Sheet</span>
      </div>

      <div className="tb-group" aria-label="Analysis">
        <div className="tb-buttons">
          <button className="tb analyze" disabled={!tableId} onClick={onAnalyze} title="Analyze the data in this table">
            <IconAnalyze /> Analyze
          </button>
        </div>
        <span className="tb-label">Analysis</span>
      </div>

      <div className="tb-group" aria-label="Export" ref={exportRef} hidden={folded >= 2}>
        <div className="tb-buttons">
          <button
            className="tb"
            disabled={!canExport && !s.project.graphs.length}
            aria-haspopup="menu"
            title="Save this graph or layout, or every graph at once, as PDF, SVG, PNG or TIFF"
            onClick={(e) => openMenu(e.currentTarget, pictureItems(), 'Export picture')}
          >
            <IconExport /> Picture
          </button>
          <button className="tb" disabled={!s.project.tables.length} onClick={savePzfx} title="Save the data tables as a .pzfx file">
            <IconExport /> .pzfx
          </button>
          <button
            className="tb"
            disabled={!s.project.tables.length}
            aria-haspopup="menu"
            title="Every table, graph and result in one document"
            onClick={(e) => openMenu(e.currentTarget, reportItems(), 'Project report')}
          >
            <IconExport /> Report
          </button>
        </div>
        <span className="tb-label">Export</span>
      </div>

      {hasApp && (
        <div className="tb-group tb-app" aria-label="App" ref={appRef} hidden={folded >= 1}>
          <div className="tb-buttons">
            {updateReady && (
              <button className="tb update" onClick={() => void updateNow()} title="A new version is ready. Your project and undo history are kept.">
                <IconRefresh /> Update
              </button>
            )}
            {!installed && (
              <button className="tb" onClick={() => void installApp()} title={`Install ${APP_NAME} as an app on this computer`}>
                <IconInstall /> Install app
              </button>
            )}
          </div>
          <span className="tb-label">App</span>
        </div>
      )}

      {folded > 0 && (
        <div className="tb-group" aria-label="More">
          <div className="tb-buttons">
            <button
              className={`tb${updateReady ? ' update' : ''}`}
              aria-haspopup="menu"
              title="Export and app commands that don't fit in this window"
              onClick={(e) =>
                openMenu(
                  e.currentTarget,
                  [
                    folded >= 2 && { kind: 'sub', label: 'Picture', items: pictureItems() },
                    folded >= 2 && { label: 'Save tables as .pzfx', disabled: !s.project.tables.length && 'This project has no tables yet', run: savePzfx },
                    folded >= 2 && { kind: 'sub', label: 'Report', items: reportItems() },
                    SEP,
                    updateReady && { label: 'Update to the new version', primary: true, run: () => void updateNow() },
                    !installed && { label: 'Install app', run: () => void installApp() },
                  ],
                  'More',
                )
              }
            >
              <IconMore /> More
            </button>
          </div>
          <span className="tb-label">{updateReady ? 'Update ready' : folded >= 2 ? 'Export, app' : 'App'}</span>
        </div>
      )}
    </header>
  );
}
