import { useState, type ReactNode } from 'react';
import { familyTableId, useStore } from '../model/store';
import type { SheetRef } from '../model/types';
import { VERSION } from '../pwa';
import { SOURCE_URL } from '../brand';
import { THEMES, applyTheme, initialTheme, type ThemeKey } from '../theme';
import { menuHandler } from '../menu/menu';
import { deleteSheet, sectionMenu, sheetMenu } from '../menu/sheets';
import { IconGraph, IconInfo, IconLayout, IconPlus, IconResults, IconTable } from './icons';

interface Props {
  onNewTable: () => void;
  onAnalyze: () => void;
  onWhatsNew: () => void;
}

function same(a: SheetRef, b: SheetRef) {
  return a.kind === b.kind && ('id' in a ? a.id : '') === ('id' in b ? b.id : '');
}

interface ItemProps {
sheet: SheetRef;
name: string;
tableId: string | null;
icon: ReactNode;
current: SheetRef;
family: string | null;
editing: string | null;
setEditing: (k: string | null) => void;
select: (r: SheetRef) => void;
renameSheet: (r: SheetRef, name: string) => void;
}

function Item({ sheet, name, tableId, icon, current, family, editing, setEditing, select, renameSheet }: ItemProps) {
  const key = `${sheet.kind}:${'id' in sheet ? sheet.id : ''}`;
  const active = same(sheet, current);
  const kin = !active && tableId !== null && tableId === family;
  const renamable = sheet.kind !== 'info' && sheet.kind !== 'layouts';
  return (
    <li>
      {editing === key ? (
        <input
          className="nav-rename"
          autoFocus
          defaultValue={name}
          onBlur={(e) => {
            if (e.target.value.trim()) renameSheet(sheet, e.target.value.trim());
            setEditing(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            if (e.key === 'Escape') setEditing(null);
          }}
        />
      ) : (
        <button
          className={`nav-item${active ? ' active' : ''}${kin ? ' kin' : ''}`}
          onClick={() => select(sheet)}
          onDoubleClick={() => renamable && setEditing(key)}
          onKeyDown={(e) => {
            if (e.key === 'F2' && renamable) {
              e.preventDefault();
              setEditing(key);
            } else if ((e.key === 'Delete' || e.key === 'Backspace') && !e.ctrlKey && !e.metaKey) {
              e.preventDefault();
              deleteSheet(sheet);
            }
          }}
          onContextMenu={menuHandler(name, () => sheetMenu(sheet, { rename: renamable ? () => setEditing(key) : undefined }))}
          aria-current={active ? 'page' : undefined}
          title={kin ? `${name} (linked to the selected table)` : name}
        >
          {icon}
          <span>{name}</span>
        </button>
      )}
    </li>
  );
}


export function Navigator({ onNewTable, onAnalyze, onWhatsNew }: Props) {
  const { project, current, select, renameSheet, addGraph, addLayout } = useStore();
  const family = familyTableId(project, current);
  const [editing, setEditing] = useState<string | null>(null);
  const common = { current, family, editing, setEditing, select, renameSheet };

  const tableOf = (id: string) => project.tables.find((t) => t.id === id);

  return (
    <nav className="navigator" aria-label="Project">
      <div className="nav-project">{project.info.title}</div>

      <section onContextMenu={menuHandler('Data Tables', () => sectionMenu('tables'))}>
        <h2>
          Data Tables
          <button className="nav-add" onClick={onNewTable} title="New data table" aria-label="New data table">
            <IconPlus />
          </button>
        </h2>
        <ul>
          {project.tables.map((t) => (
            <Item {...common} key={t.id} sheet={{ kind: 'table', id: t.id }} name={t.name} tableId={t.id} icon={<IconTable />} />
          ))}
          {!project.tables.length && <li className="nav-empty">No tables yet</li>}
        </ul>
      </section>

      <section>
        <h2>Info</h2>
        <ul>
          <Item {...common} sheet={{ kind: 'info' }} name="Project info" tableId={null} icon={<IconInfo />} />
        </ul>
      </section>

      <section onContextMenu={menuHandler('Results', () => sectionMenu('results'))}>
        <h2>
          Results
          <button className="nav-add" onClick={onAnalyze} title="Analyze" aria-label="New analysis" disabled={!family}>
            <IconPlus />
          </button>
        </h2>
        <ul>
          {project.analyses.map((a) => (
            <Item {...common} key={a.id} sheet={{ kind: 'analysis', id: a.id }} name={a.name} tableId={a.tableId} icon={<IconResults />} />
          ))}
          {!project.analyses.length && <li className="nav-empty">Click Analyze on a table</li>}
        </ul>
      </section>

      <section onContextMenu={menuHandler('Graphs', () => sectionMenu('graphs'))}>
        <h2>
          Graphs
          <button
            className="nav-add"
            onClick={() => family && addGraph(family)}
            title="New graph of the selected table"
            aria-label="New graph"
            disabled={!family}
          >
            <IconPlus />
          </button>
        </h2>
        <ul>
          {project.graphs.map((g) => (
            <Item
              {...common}
              key={g.id}
              sheet={{ kind: 'graph', id: g.id }}
              name={g.name || tableOf(g.tableId)?.name || 'Graph'}
              tableId={g.tableId}
              icon={<IconGraph />}
            />
          ))}
        </ul>
      </section>

      <section onContextMenu={menuHandler('Layouts', () => sectionMenu('layouts'))}>
        <h2>
          Layouts
          <button className="nav-add" onClick={() => addLayout()} title="New layout" aria-label="New layout" disabled={!project.graphs.length}>
            <IconPlus />
          </button>
        </h2>
        <ul>
          {(project.layouts ?? []).map((l) => (
            <Item {...common} key={l.id} sheet={{ kind: 'layout', id: l.id }} name={l.name} tableId={null} icon={<IconLayout />} />
          ))}
          {!project.layouts?.length && <Item {...common} sheet={{ kind: 'layouts' }} name="New figure layout" tableId={null} icon={<IconLayout />} />}
        </ul>
      </section>

      <div className="nav-foot">
        <label className="nav-theme">
          <span>Look</span>
          <select defaultValue={initialTheme()} onChange={(e) => applyTheme(e.target.value as ThemeKey)}>
            {THEMES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <p>Saved in this browser. Your data never leaves this computer.</p>
        <button className="nav-version" onClick={onWhatsNew}>
          Version {VERSION}: about and what's new
        </button>
        <p>
          Free software under the AGPL.{' '}
          <a className="nav-link" href={SOURCE_URL} target="_blank" rel="noreferrer">
            Source code
          </a>
        </p>
      </div>
    </nav>
  );
}
