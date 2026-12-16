import { PICTURE_FORMATS, type PictureFormat } from '../graph/exportGraph';
import { useRef } from 'react';
import { useStore } from '../model/store';
import { APP_NAME } from '../brand';
import { download, safeName } from '../graph/exportGraph';
import { exportPzfx, pzfxUnsupported } from '../io/pzfx';
import { canSaveInPlace, downloadProjectCopy, importWithPicker, openAndReport, openWithPicker, saveProject, saveProjectAs } from '../io/projectFile';
import { backUpAllProjects, closeProject } from '../io/library';
import { OPEN_ACCEPT } from '../io/openFile';
import { SEP, tidy } from '../menu/model';
import { SaveStatus } from './SaveStatus';
import { useUI } from '../model/ui';
import { useMenu } from '../menu/menu';
import { canDeleteSheet, deleteSheet } from '../menu/sheets';
import { install, isInstalled, updateNow } from '../pwa';
import { IconHome, IconInstall, IconRefresh, IconAnalyze, IconExport, IconGraph, IconNew, IconOpen, IconRedo, IconSave, IconTable, IconTrash, IconUndo } from './icons';

interface Props {
  onNewTable: () => void;
  onAnalyze: () => void;
  onNewGraph: () => void;
  onExportGraph: (kind: PictureFormat) => void;
  canExport: boolean;
  onInstallHelp: () => void;
  onExamples: () => void;
}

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

  return (
    <header className="toolbar">
      <div className="brand" title={APP_NAME}>
        <button className="brand-logo" onClick={goHome} title="Start screen" aria-label="Start screen">
        <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
          <rect x="1" y="1" width="20" height="20" rx="5" fill="#1E1C3B" />
          <path d="M5.5 15.5V6.5M5.5 15.5h11" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="9" cy="12" r="1.5" fill="#D23F74" />
          <circle cx="12.5" cy="9.5" r="1.5" fill="#fff" />
          <circle cx="15.5" cy="7" r="1.5" fill="#D23F74" />
        </svg>
        </button>
        <div className="brand-text">
          <span>{APP_NAME}</span>
          <SaveStatus />
        </div>
      </div>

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

      <div className="tb-group" aria-label="Export">
        <div className="tb-buttons">
          <button
            className="tb"
            disabled={!canExport && !s.project.graphs.length}
            aria-haspopup="menu"
            title="Save this graph or layout, or every graph at once, as PDF, SVG, PNG or TIFF"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              useMenu.getState().show(
                r.left,
                r.bottom + 4,
                tidy([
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
                ]),
                'Export picture',
                e.currentTarget,
              );
            }}
          >
            <IconExport /> Picture
          </button>
          <button
            className="tb"
            disabled={!s.project.tables.length}
            onClick={() => {
              download(`${safeName(s.project.info.title)}.pzfx`, new Blob([exportPzfx(s.project)], { type: 'application/xml' }));
              const left = pzfxUnsupported(s.project);
              if (left.length) toast(`Left out of the .pzfx file: ${left.map((t) => t.name).join(', ')}. Multiple-variable and nested tables have no .pzfx form; save an ${APP_NAME} project to keep them.`);
            }}
            title="Save the data tables as a .pzfx file"
          >
            <IconExport /> .pzfx
          </button>
          <button
            className="tb"
            disabled={!s.project.tables.length}
            aria-haspopup="menu"
            title="Every table, graph and result in one document"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const p = s.project;
              const report = () => import('../io/projectReport');
              useMenu.getState().show(
                r.left,
                r.bottom + 4,
                [
                  { label: 'Print report or save as PDF…', primary: true, run: () => void report().then((m) => m.printProjectReport(p)) },
                  { label: 'Report as a web page (.html)', run: () => void report().then((m) => m.downloadProjectReport(p)) },
                  { label: 'All results in one Excel workbook', disabled: !p.analyses.length && 'This project has no analyses yet', run: () => void report().then((m) => m.downloadAllResults(p)) },
                ],
                'Project report',
                e.currentTarget,
              );
            }}
          >
            <IconExport /> Report
          </button>
        </div>
        <span className="tb-label">Export</span>
      </div>

      {(updateReady || !installed || canInstall) && (
        <div className="tb-group tb-app" aria-label="App">
          <div className="tb-buttons">
            {updateReady && (
              <button className="tb update" onClick={() => void updateNow()} title="A new version is ready. Your project and undo history are kept.">
                <IconRefresh /> Update
              </button>
            )}
            {!installed && (
              <button
                className="tb"
                onClick={async () => {
                  if ((await install()) === 'help') onInstallHelp();
                }}
                title={`Install ${APP_NAME} as an app on this computer`}
              >
                <IconInstall /> Install app
              </button>
            )}
          </div>
          <span className="tb-label">App</span>
        </div>
      )}
    </header>
  );
}
