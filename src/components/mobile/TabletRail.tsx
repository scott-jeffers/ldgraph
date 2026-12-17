import { useEffect, useState, type ReactNode } from 'react';
import { useStore } from '../../model/store';
import type { SheetRef } from '../../model/types';
import { t, useT } from '../../i18n';
import { IconGraph, IconInfo, IconLayout, IconResults, IconTable } from '../icons';

const SECTION: Record<SheetRef['kind'], string> = { table: 'data', analysis: 'results', graph: 'graphs', layout: 'layouts', layouts: 'layouts', info: 'info', report: 'layouts' };

/**
 * Tablets in portrait: the navigator folds into a narrow ink rail so the sheet keeps the
 * width. A section opens the full navigator as a drawer over the sheet; choosing a sheet
 * closes it again.
 */
export function TabletRail({ navigator }: { navigator: ReactNode }) {
  useT();
  const current = useStore((s) => s.current);
  const select = useStore((s) => s.select);
  const [open, setOpen] = useState(false);
  const here = SECTION[current.kind];

  useEffect(() => setOpen(false), [current]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const items = [
    { k: 'data', label: t('Data'), Icon: IconTable },
    { k: 'results', label: t('Results'), Icon: IconResults },
    { k: 'graphs', label: t('Graphs'), Icon: IconGraph },
    { k: 'layouts', label: t('Layouts'), Icon: IconLayout },
    { k: 'info', label: t('Info'), Icon: IconInfo },
  ];

  return (
    <>
      <nav className="tablet-rail" aria-label={t('Project')}>
        {items.map(({ k, label, Icon }) => (
          <button
            key={k}
            className={here === k ? 'on' : ''}
            aria-expanded={k === 'info' ? undefined : open}
            onClick={() => (k === 'info' ? select({ kind: 'info' }) : setOpen(!open || here !== k ? true : false))}
          >
            <Icon width={20} height={20} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
      {open && (
        <>
          <div className="rail-scrim" onClick={() => setOpen(false)} />
          <div className="rail-drawer">{navigator}</div>
        </>
      )}
    </>
  );
}
