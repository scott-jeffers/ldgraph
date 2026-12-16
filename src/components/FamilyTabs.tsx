import { useStore } from '../model/store';
import { familySheets } from '../model/sheetHistory';
import { sheetName } from '../menu/sheets';
import { menuHandler } from '../menu/menu';
import { sheetMenu } from '../menu/sheets';
import type { SheetRef } from '../model/types';
import { t, useT } from '../i18n';
import { IconAnalyze, IconGraph, IconPlus, IconResults, IconTable } from './icons';

const ICON = { table: IconTable, analysis: IconResults, graph: IconGraph } as const;

/**
 * Tabs for the open table's family: its data, each result and each graph, so the
 * three are one click apart. Analyze and Graph at the end add to the family.
 */
export function FamilyTabs({ onAnalyze, onNewGraph }: { onAnalyze: () => void; onNewGraph: () => void }) {
  useT();
  const project = useStore((s) => s.project);
  const current = useStore((s) => s.current);
  const select = useStore((s) => s.select);
  const fam = familySheets(project, current);
  if (!fam.length) return null;
  const isCurrent = (r: SheetRef) => r.kind === current.kind && 'id' in r && 'id' in current && r.id === current.id;

  return (
    <nav className="family-tabs" aria-label={t('This table, its results and graphs')}>
      {fam.map((r) => {
        const Icon = ICON[r.kind as keyof typeof ICON];
        const name = sheetName(project, r);
        const on = isCurrent(r);
        return (
          <button
            key={`${r.kind}-${'id' in r ? r.id : ''}`}
            className={`family-tab${on ? ' on' : ''}`}
            aria-current={on ? 'page' : undefined}
            title={r.kind === 'table' ? t('Data table: {name}', { name }) : r.kind === 'analysis' ? t('Results: {name}', { name }) : t('Graph: {name}', { name })}
            onClick={() => select(r)}
            onContextMenu={menuHandler(name, () => sheetMenu(r, { open: !on }))}
          >
            <Icon />
            <span className="ft-label" data-label={name}>{name}</span>
            {r.kind === 'table' && <span className="ft-short">{t('Data')}</span>}
          </button>
        );
      })}
      <span className="family-add">
        <button className="family-tab add analyze" onClick={onAnalyze} title={t('Analyze this table')}>
          <IconAnalyze /> {t('Analyze')}
        </button>
        <button className="family-tab add" onClick={onNewGraph} title={t('Make another graph of this table')}>
          <IconPlus /> {t('Graph')}
        </button>
      </span>
    </nav>
  );
}
