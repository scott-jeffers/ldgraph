import { useRef } from 'react';
import { useStore } from '../model/store';
import { APP_NAME, FILE_EXTENSION } from '../brand';
import { download, safeName } from '../graph/exportGraph';
import type { Project } from '../model/types';
import { exportPzfx, importPzfx } from '../io/pzfx';
import { IconAnalyze, IconExport, IconGraph, IconNew, IconOpen, IconRedo, IconSave, IconTable, IconTrash, IconUndo } from './icons';

interface Props {
  onNewTable: () => void;
  onAnalyze: () => void;
  onExportGraph: (kind: 'svg' | 'png') => void;
  canExport: boolean;
}

export function saveProject(p: Project) {
  download(`${safeName(p.info.title)}${FILE_EXTENSION}`, new Blob([JSON.stringify(p, null, 1)], { type: 'application/json' }));
}

export function Toolbar({ onNewTable, onAnalyze, onExportGraph, canExport }: Props) {
  const s = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const cur = s.current;
  const canDelete = cur.kind === 'table' || cur.kind === 'analysis' || cur.kind === 'graph';
  const tableId =
    cur.kind === 'table'
      ? cur.id
      : cur.kind === 'analysis'
        ? s.project.analyses.find((a) => a.id === cur.id)?.tableId
        : cur.kind === 'graph'
          ? s.project.graphs.find((g) => g.id === cur.id)?.tableId
          : undefined;

  async function open(f: File) {
    if (f.name.toLowerCase().endsWith('.pzfx')) {
      try {
        const r = importPzfx(await f.text());
        s.importTables(r.tables);
        const msg = [
          r.tables.length ? `Added ${r.tables.length} data table${r.tables.length > 1 ? 's' : ''} from ${f.name}.` : `No XY or Column tables were found in ${f.name}.`,
          r.skipped.length ? `Not imported yet: ${r.skipped.join(', ')}.` : '',
        ].filter(Boolean);
        if (!r.tables.length || r.skipped.length) alert(msg.join('\n\n'));
      } catch (e) {
        alert(e instanceof Error ? e.message : String(e));
      }
      return;
    }
    try {
      const p = JSON.parse(await f.text()) as Project;
      if (p.format !== 'ldgraph-project') throw new Error();
      s.loadProject(p);
    } catch {
      alert(`That file isn't an ${APP_NAME} project.`);
    }
  }

  return (
    <header className="toolbar">
      <div className="brand" title={APP_NAME}>
        <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
          <rect x="1" y="1" width="20" height="20" rx="5" fill="#1E1C3B" />
          <path d="M5.5 15.5V6.5M5.5 15.5h11" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="9" cy="12" r="1.5" fill="#D23F74" />
          <circle cx="12.5" cy="9.5" r="1.5" fill="#fff" />
          <circle cx="15.5" cy="7" r="1.5" fill="#D23F74" />
        </svg>
        <span>{APP_NAME}</span>
      </div>

      <div className="tb-group" aria-label="File">
        <div className="tb-buttons">
          <button className="tb" onClick={() => confirm('Start a new project? Unsaved changes in this one will be replaced.') && s.newProject()}>
            <IconNew /> New
          </button>
          <button className="tb" onClick={() => fileRef.current?.click()} title={`Open an ${APP_NAME} project, or import data tables from a Prism .pzfx file`}>
            <IconOpen /> Open
          </button>
          <button className="tb" onClick={() => saveProject(s.project)} title="Save a copy of the project to your computer (Ctrl+S)">
            <IconSave /> Save
          </button>
          <input
            ref={fileRef}
            type="file"
            accept={`${FILE_EXTENSION},.json,.pzfx`}
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) open(f);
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
            onClick={() => {
              const msg = cur.kind === 'table' ? 'Delete this data table and its results and graphs?' : 'Delete this sheet?';
              if (confirm(msg)) s.removeSheet(cur);
            }}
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
          <button className="tb" disabled={!tableId} onClick={() => tableId && s.addGraph(tableId)}>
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
          <button className="tb" disabled={!canExport} onClick={() => onExportGraph('svg')} title="Vector file for journals and Illustrator">
            <IconExport /> SVG
          </button>
          <button className="tb" disabled={!canExport} onClick={() => onExportGraph('png')} title="600 dpi image">
            <IconExport /> PNG
          </button>
          <button
            className="tb"
            disabled={!s.project.tables.length}
            onClick={() =>
              download(`${safeName(s.project.info.title)}.pzfx`, new Blob([exportPzfx(s.project)], { type: 'application/xml' }))
            }
            title="Save the data tables as a .pzfx file that GraphPad Prism can open"
          >
            <IconExport /> .pzfx
          </button>
        </div>
        <span className="tb-label">Export</span>
      </div>
    </header>
  );
}
