/**
 * Small floating panels over the data table, as a spreadsheet's: filter a column, sort by
 * several columns, a cell note, Go to, and splitting text into columns. Plus the hint shown
 * while typing a formula. They float at the table's top right like Find, so opening one
 * never moves the table.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { t, useT } from '../i18n';
import type { ColumnFilter } from '../model/types';
import { argumentAt, FUNCTION_HELP, suggestFunctions } from '../model/formulaHelp';
import './GridTools.css';

function Panel({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useT();
  return (
    <div
      className={wide ? 'gridpop wide' : 'gridpop'}
      role="dialog"
      aria-label={title}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="gp-head">
        <b>{title}</b>
        <button className="gp-x" onClick={onClose} aria-label={t('Close')}>
          ×
        </button>
      </div>
      {children}
    </div>
  );
}

/** Pick the values to keep (or a number range) for one column. */
export function FilterPanel({ name, values, numeric, current, onApply, onClose }: { name: string; values: { text: string; n: number }[]; numeric: boolean; current?: ColumnFilter; onApply: (f: ColumnFilter | null) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [keep, setKeep] = useState<Set<string>>(() => new Set(current?.values ?? values.map((v) => v.text)));
  const [min, setMin] = useState(current?.min != null ? String(current.min) : '');
  const [max, setMax] = useState(current?.max != null ? String(current.max) : '');
  const shown = values.filter((v) => !q || v.text.toLowerCase().includes(q.toLowerCase()));
  const all = shown.every((v) => keep.has(v.text));
  const apply = () => {
    const lo = min.trim() === '' ? null : Number(min);
    const hi = max.trim() === '' ? null : Number(max);
    const f: ColumnFilter = {};
    if (keep.size < values.length) f.values = [...keep];
    if (lo !== null && Number.isFinite(lo)) f.min = lo;
    if (hi !== null && Number.isFinite(hi)) f.max = hi;
    onApply(Object.keys(f).length ? f : null);
  };
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), []);
  return (
    <Panel title={t('Filter rows by {name}', { name })} onClose={onClose}>
      <input ref={first} className="gp-input" placeholder={t('Search values')} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && apply()} />
      <div className="gp-list" role="group" aria-label={t('Values to show')}>
        <label className="gp-check all">
          <input
            type="checkbox"
            checked={all}
            onChange={() => {
              const next = new Set(keep);
              for (const v of shown) {
                if (all) next.delete(v.text);
                else next.add(v.text);
              }
              setKeep(next);
            }}
          />
          {t('Select all')}
        </label>
        {shown.map((v) => (
          <label key={v.text} className="gp-check">
            <input
              type="checkbox"
              checked={keep.has(v.text)}
              aria-label={v.text === '' ? t('(Empty)') : v.text}
              onChange={() => {
                const next = new Set(keep);
                if (next.has(v.text)) next.delete(v.text);
                else next.add(v.text);
                setKeep(next);
              }}
            />
            <span className="gp-val">{v.text === '' ? t('(Empty)') : v.text}</span>
            <small>{v.n}</small>
          </label>
        ))}
      </div>
      {numeric && (
        <div className="gp-range">
          <label>
            {t('From')}
            <input className="gp-input" inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} placeholder={t('Any')} />
          </label>
          <label>
            {t('To')}
            <input className="gp-input" inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} placeholder={t('Any')} />
          </label>
        </div>
      )}
      <div className="gp-actions">
        <button className="gp-btn" onClick={() => onApply(null)}>
          {t('Clear filter')}
        </button>
        <button className="gp-btn primary" onClick={apply}>
          {t('Filter')}
        </button>
      </div>
    </Panel>
  );
}

export interface SortLevel {
  key: string;
  dir: 1 | -1;
}

/** Sort rows by one column, then by the next to break ties, and so on. */
export function SortPanel({ columns, first, onApply, onClose }: { columns: { key: string; label: string }[]; first?: string; onApply: (levels: SortLevel[]) => void; onClose: () => void }) {
  const [levels, setLevels] = useState<SortLevel[]>([{ key: first ?? columns[0]?.key ?? '', dir: 1 }]);
  const set = (i: number, patch: Partial<SortLevel>) => setLevels(levels.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  return (
    <Panel title={t('Sort rows')} onClose={onClose} wide>
      <ol className="gp-levels">
        {levels.map((l, i) => (
          <li key={i}>
            <span className="gp-then">{i === 0 ? t('Sort by') : t('Then by')}</span>
            <select value={l.key} onChange={(e) => set(i, { key: e.target.value })} aria-label={i === 0 ? t('Sort by') : t('Then by')}>
              {columns.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
            <select value={l.dir} onChange={(e) => set(i, { dir: Number(e.target.value) as 1 | -1 })} aria-label={t('Order')}>
              <option value={1}>{t('Smallest or A first')}</option>
              <option value={-1}>{t('Largest or Z first')}</option>
            </select>
            {levels.length > 1 && (
              <button className="gp-x" onClick={() => setLevels(levels.filter((_, k) => k !== i))} aria-label={t('Remove this level')}>
                ×
              </button>
            )}
          </li>
        ))}
      </ol>
      <div className="gp-actions">
        <button className="gp-btn" disabled={levels.length >= columns.length} onClick={() => setLevels([...levels, { key: columns.find((c) => !levels.some((l) => l.key === c.key))?.key ?? columns[0].key, dir: 1 }])}>
          {t('Add a level')}
        </button>
        <button className="gp-btn primary" onClick={() => onApply(levels)}>
          {t('Sort')}
        </button>
      </div>
    </Panel>
  );
}

/** Write, change or delete a note on one cell. */
export function NotePanel({ where, text, onSave, onClose }: { where: string; text: string; onSave: (text: string | null) => void; onClose: () => void }) {
  const [v, setV] = useState(text);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <Panel title={t('Note on {cell}', { cell: where })} onClose={onClose}>
      <textarea
        ref={ref}
        className="gp-input gp-note"
        rows={4}
        value={v}
        placeholder={t('What to remember about this value')}
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) onSave(v.trim() || null);
        }}
      />
      <div className="gp-actions">
        {text && (
          <button className="gp-btn" onClick={() => onSave(null)}>
            {t('Delete note')}
          </button>
        )}
        <button className="gp-btn primary" onClick={() => onSave(v.trim() || null)}>
          {t('Save note')}
        </button>
      </div>
    </Panel>
  );
}

/** Ctrl+G: type a cell (B12), a range (B2:D10), a row number or a data set's title. */
export function GoToPanel({ onGo, onClose }: { onGo: (text: string) => string | null; onClose: () => void }) {
  const [v, setV] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <Panel title={t('Go to')} onClose={onClose}>
      <input
        ref={ref}
        className="gp-input"
        value={v}
        placeholder={t('B12, B2:D10, a row number or a title')}
        aria-label={t('Cell, range, row or title')}
        onChange={(e) => (setV(e.target.value), setErr(null))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') setErr(onGo(v));
        }}
      />
      {err && <p className="gp-err">{err}</p>}
    </Panel>
  );
}

/** Text to columns: split the selected text cells at a separator into the columns to the right. */
export function SplitPanel({ sample, onApply, onClose }: { sample: string[]; onApply: (sep: string) => void; onClose: () => void }) {
  const [kind, setKind] = useState(() => (sample.some((s) => s.includes('\t')) ? '\t' : sample.some((s) => s.includes(';')) ? ';' : sample.some((s) => s.includes(',')) ? ',' : ' '));
  const [other, setOther] = useState('');
  const sep = kind === 'other' ? other : kind;
  const preview = useMemo(() => sample.slice(0, 4).map((s) => (sep ? s.split(sep) : [s])), [sample, sep]);
  return (
    <Panel title={t('Split text into columns')} onClose={onClose} wide>
      <div className="gp-seps" role="radiogroup" aria-label={t('Split at')}>
        {(
          [
            [',', t('Comma')],
            [';', t('Semicolon')],
            ['\t', t('Tab')],
            [' ', t('Space')],
            ['other', t('Other')],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="gp-check">
            <input type="radio" name="sep" checked={kind === k} onChange={() => setKind(k)} />
            {label}
          </label>
        ))}
        {kind === 'other' && <input className="gp-input small" value={other} maxLength={3} onChange={(e) => setOther(e.target.value)} aria-label={t('Separator')} />}
      </div>
      <table className="gp-preview">
        <tbody>
          {preview.map((row, i) => (
            <tr key={i}>
              {row.map((c, j) => (
                <td key={j}>{c.trim()}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="gp-note-text">{t('The first part stays in the cell; the others fill the columns to its right, replacing what is there.')}</p>
      <div className="gp-actions">
        <button className="gp-btn primary" disabled={!sep} onClick={() => onApply(sep)}>
          {t('Split')}
        </button>
      </div>
    </Panel>
  );
}

/**
 * Under a formula being typed: functions that match the name so far (Tab or a click takes the
 * first), or, inside a function's brackets, what it takes with the current argument in bold.
 */
export function FormulaHint({ text, caret, onPick }: { text: string; caret: number; onPick: (name: string) => void }) {
  useT();
  const names = suggestFunctions(text, caret).slice(0, 6);
  if (names.length)
    return (
      <div className="fx-hint" role="listbox" aria-label={t('Functions')}>
        {names.map((n, i) => (
          <button
            key={n}
            role="option"
            aria-selected={i === 0}
            className={i === 0 ? 'fx-sug on' : 'fx-sug'}
            onMouseDown={(e) => {
              e.preventDefault();
              onPick(n);
            }}
          >
            <b>{n}</b>
            <span>{t(FUNCTION_HELP[n]?.about ?? '')}</span>
            {i === 0 && <kbd>Tab</kbd>}
          </button>
        ))}
      </div>
    );
  const at = argumentAt(text, caret);
  if (!at) return null;
  const h = FUNCTION_HELP[at.name];
  const args = h.args ? h.args.split(', ') : [];
  const on = Math.min(at.arg, args.length - 1);
  return (
    <div className="fx-hint args" role="note">
      <span className="fx-sig">
        {at.name}(
        {args.map((a, i) => (
          <span key={i}>
            {i > 0 && ', '}
            {i === on || (a === '…' && at.arg >= i) ? <b>{a}</b> : a}
          </span>
        ))}
        )
      </span>
      <span className="fx-about">{t(h.about)}</span>
    </div>
  );
}
