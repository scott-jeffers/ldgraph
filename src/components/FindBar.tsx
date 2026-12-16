import { useEffect, useMemo, useRef, useState } from 'react';
import type { DataTable } from '../model/types';
import { findCells, replaceCells, type FindHit } from '../model/find';
import { useStore } from '../model/store';
import { useUI } from '../model/ui';
import './FindBar.css';
import { t, tn, useT } from '../i18n';

/**
 * Find and replace over the data grid. It floats at the grid's top right, so opening it
 * never moves the table. Enter goes to the next match, Shift+Enter to the previous one.
 */
export function FindBar({ table, replace, onGo, onClose }: { table: DataTable; replace: boolean; onGo: (h: FindHit) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [rep, setRep] = useState('');
  const [part, setPart] = useState(false);
  const [askedReplace, setShowReplace] = useState(false);
  const showReplace = askedReplace || replace;
  const [at, setAt] = useState(0);
  const findRef = useRef<HTMLInputElement>(null);
  const editTable = useStore((s) => s.editTable);
  const toast = useUI((u) => u.toast);
  useT();

  const hits = useMemo(() => findCells(table, q, { part }), [table, q, part]);
  const idx = hits.length ? Math.min(at, hits.length - 1) : -1;

  useEffect(() => findRef.current?.select(), []);
  useEffect(() => {
    if (idx >= 0) onGo(hits[idx]);
    // Only when the match moves, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, q, part]);

  const step = (d: 1 | -1) => hits.length && setAt((idx + d + hits.length) % hits.length);

  const doReplace = (all: boolean) => {
    if (!hits.length) return;
    const chosen = all ? hits : [hits[idx]];
    const r = replaceCells(table, chosen, q, rep, { part });
    editTable(table.id, () => r.table);
    if (all) toast(r.skipped ? `${tn(r.replaced, 'Replaced {n} value.', 'Replaced {n} values.')} ${t("{n} left alone, because the result wouldn't be a number.", { n: r.skipped })}` : tn(r.replaced, 'Replaced {n} value.', 'Replaced {n} values.'));
    else if (r.skipped) toast(t("Left that value alone: the result wouldn't be a number."));
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'Enter' && (e.target as HTMLElement).dataset.role === 'find') {
      e.preventDefault();
      step(e.shiftKey ? -1 : 1);
    } else if (e.key === 'Enter' && (e.target as HTMLElement).dataset.role === 'replace') {
      e.preventDefault();
      doReplace(e.ctrlKey || e.metaKey);
    }
  };

  return (
    <div className="findbar" role="search" aria-label={t('Find in this table')} onKeyDown={onKey}>
      <div className="fb-row">
        <input ref={findRef} data-role="find" value={q} placeholder={t('Find')} aria-label={t('Find')} onChange={(e) => (setQ(e.target.value), setAt(0))} />
        <span className="fb-count" role="status">
          {q.trim() ? (hits.length ? t('{i} of {n}', { i: idx + 1, n: hits.length }) : t('No matches')) : ''}
        </span>
        <button className="fb-icon" onClick={() => step(-1)} disabled={!hits.length} aria-label={t('Previous match')} title={t('Previous (Shift+Enter)')}>
          ‹
        </button>
        <button className="fb-icon" onClick={() => step(1)} disabled={!hits.length} aria-label={t('Next match')} title={t('Next (Enter)')}>
          ›
        </button>
        <button className="fb-icon" onClick={onClose} aria-label={t('Close find')} title={t('Close (Esc)')}>
          ×
        </button>
      </div>
      {showReplace && (
        <div className="fb-row">
          <input data-role="replace" value={rep} placeholder={t('Replace with (blank clears)')} aria-label={t('Replace with')} onChange={(e) => setRep(e.target.value)} />
          <button className="fb-btn" onClick={() => doReplace(false)} disabled={!hits.length}>
            {t('Replace')}
          </button>
          <button className="fb-btn" onClick={() => doReplace(true)} disabled={!hits.length}>
            {t('All')}
          </button>
        </div>
      )}
      <div className="fb-opts">
        <label>
          <input type="checkbox" checked={part} onChange={(e) => setPart(e.target.checked)} /> {t('Match part of a cell')}
        </label>
        {!showReplace && (
          <button className="fb-link" onClick={() => setShowReplace(true)}>
            {t('Replace…')}
          </button>
        )}
      </div>
    </div>
  );
}
