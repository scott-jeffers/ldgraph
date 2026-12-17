import { useEffect, useState } from 'react';
import { useStore } from '../../model/store';
import { menuHandler } from '../../menu/menu';
import { app, sheetMenu, sheetName } from '../../menu/sheets';
import type { SheetRef } from '../../model/types';
import { t, useT } from '../../i18n';
import { IconGraph, IconInfo, IconLayout, IconPlus, IconResults, IconTable } from '../icons';

type Section = 'data' | 'results' | 'graphs' | 'layouts';

const SECTION_OF: Record<SheetRef['kind'], Section | 'info'> = {
  table: 'data',
  analysis: 'results',
  graph: 'graphs',
  layout: 'layouts',
  layouts: 'layouts',
  report: 'layouts',
  info: 'info',
} as Record<SheetRef['kind'], Section | 'info'>;

interface Props {
  onNewTable: () => void;
  onNewGraph: () => void;
  onAnalyze: () => void;
}

/**
 * The phone's navigator: an ink bar along the bottom with the four sections and Info. A
 * section opens as a full list over the sheet, so the sheet keeps the whole screen the
 * rest of the time. Long-press a sheet in a list for the same menu as right-click.
 */
export function PhoneNav({ onNewTable, onNewGraph, onAnalyze }: Props) {
  useT();
  const project = useStore((s) => s.project);
  const current = useStore((s) => s.current);
  const select = useStore((s) => s.select);
  const [open, setOpen] = useState<Section | null>(null);
  const here = SECTION_OF[current.kind] ?? 'data';

  // Choosing a sheet anywhere (a family chip, Go to, a new result) closes the list.
  useEffect(() => setOpen(null), [current]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const go = (r: SheetRef) => {
    select(r);
    setOpen(null);
  };
  const isOn = (r: SheetRef) => r.kind === current.kind && 'id' in r && 'id' in current && r.id === current.id;

  const row = (r: SheetRef, icon: React.ReactNode, child = false, note?: string) => {
    const name = sheetName(project, r);
    return (
      <li key={`${r.kind}-${'id' in r ? r.id : ''}`}>
        <button
          className={`pn-item${child ? ' child' : ''}${isOn(r) ? ' on' : ''}`}
          aria-current={isOn(r) ? 'page' : undefined}
          onClick={() => go(r)}
          onContextMenu={menuHandler(name, () => sheetMenu(r, { open: !isOn(r) }))}
        >
          {icon}
          <span className="pn-name">{name}</span>
          {note && <em>{note}</em>}
        </button>
      </li>
    );
  };
  const add = (label: string, run: () => void, disabled = false) => (
    <li>
      <button className="pn-item add" disabled={disabled} onClick={() => (setOpen(null), run())}>
        <IconPlus />
        <span className="pn-name">{label}</span>
      </button>
    </li>
  );

  const tableName = (id: string) => project.tables.find((x) => x.id === id)?.name ?? '';
  let list: React.ReactNode = null;
  if (open === 'data')
    list = (
      <ul>
        {project.tables.map((tb) => [
          row({ kind: 'table', id: tb.id }, <IconTable />),
          ...project.analyses.filter((a) => a.tableId === tb.id).map((a) => row({ kind: 'analysis', id: a.id }, <IconResults />, true)),
          ...project.graphs.filter((g) => g.tableId === tb.id).map((g) => row({ kind: 'graph', id: g.id }, <IconGraph />, true)),
        ])}
        {!project.tables.length && <li className="pn-empty">{t('No tables yet')}</li>}
        {add(t('New data table'), onNewTable)}
      </ul>
    );
  else if (open === 'results')
    list = (
      <ul>
        {project.analyses.map((a) => row({ kind: 'analysis', id: a.id }, <IconResults />, false, tableName(a.tableId)))}
        {!project.analyses.length && <li className="pn-empty">{t('Open a table and tap Analyze')}</li>}
        {add(t('Analyze a table'), onAnalyze, !project.tables.length)}
      </ul>
    );
  else if (open === 'graphs')
    list = (
      <ul>
        {project.graphs.map((g) => row({ kind: 'graph', id: g.id }, <IconGraph />, false, tableName(g.tableId)))}
        {!project.graphs.length && <li className="pn-empty">{t('No graphs yet')}</li>}
        {add(t('New graph'), onNewGraph, !project.tables.length)}
      </ul>
    );
  else if (open === 'layouts')
    list = (
      <ul>
        {(project.layouts ?? []).map((l) => row({ kind: 'layout', id: l.id }, <IconLayout />))}
        {!(project.layouts ?? []).length && <li className="pn-empty">{t('No layouts yet')}</li>}
        {add(t('New layout'), () => useStore.getState().addLayout(), !project.graphs.length)}
      </ul>
    );

  const TABS: { k: Section | 'info'; label: string; Icon: typeof IconTable; n: number }[] = [
    { k: 'data', label: t('Data'), Icon: IconTable, n: project.tables.length },
    { k: 'results', label: t('Results'), Icon: IconResults, n: project.analyses.length },
    { k: 'graphs', label: t('Graphs'), Icon: IconGraph, n: project.graphs.length },
    { k: 'layouts', label: t('Layouts'), Icon: IconLayout, n: project.layouts?.length ?? 0 },
    { k: 'info', label: t('Info'), Icon: IconInfo, n: 0 },
  ];
  const lit = open ?? here;

  return (
    <>
      {open && (
        <div className="pn-panel" role="dialog" aria-label={TABS.find((x) => x.k === open)?.label}>
          <button className="pn-search" onClick={() => (setOpen(null), app.goTo())}>
            {t('Go to a sheet or command')}
          </button>
          {list}
        </div>
      )}
      <nav className="phone-nav" aria-label={t('Project')}>
        {TABS.map(({ k, label, Icon, n }) => (
          <button
            key={k}
            className={lit === k ? 'on' : ''}
            aria-current={lit === k && !open ? 'page' : undefined}
            aria-expanded={k === 'info' ? undefined : open === k}
            onClick={() => {
              if (k === 'info') go({ kind: 'info' } as SheetRef);
              else setOpen(open === k ? null : k);
            }}
          >
            <Icon width={20} height={20} />
            <span>{label}</span>
            {n > 0 && k !== 'info' && <i className="pn-count">{n}</i>}
          </button>
        ))}
      </nav>
    </>
  );
}
