import { useUI } from '../model/ui';
import { useState } from 'react';
import { Modal } from './Modal';
import { useStore } from '../model/store';
import { SAMPLES } from '../model/samples';
import { newTable } from '../model/factory';
import { KINDS as KIND_INFO } from '../model/kinds';
import type { TableKind, YFormat } from '../model/types';
import { SUMMARY_KINDS, Y_FORMATS } from '../model/summary';
import { msg, t } from '../i18n';

/** Y_FORMATS labels live in a worker module, so their keys are listed here. */
const FORMAT_WORDS: string[] = [msg('Mean, SD and n'), msg('Mean, SEM and n'), msg('Mean, %CV and n'), msg('Mean and SD'), msg('Mean and SEM'), msg('Mean and %CV'), msg('Mean with + and − error'), msg('Mean with upper and lower limits')];
const fmtLabel = (l: string) => (FORMAT_WORDS.includes(l) ? t(l) : l);

type Kind = TableKind;

const KINDS: { k: Kind; name: string; ready: boolean; what: string; example: string }[] = [
  { k: 'xy', name: msg('XY'), ready: true, what: msg('Each row has an X value and one or more Y values.'), example: msg('Dose-response, time courses, standard curves.') },
  { k: 'column', name: msg('Column'), ready: true, what: msg('Each column is a group. Each row is one replicate.'), example: msg('Control vs. treated, several treatments, before and after.') },
  { k: 'grouped', name: msg('Grouped'), ready: true, what: msg('Two grouping variables: one in rows, one in columns.'), example: msg('Genotype × treatment, for two-way ANOVA or multiple t tests.') },
  { k: 'contingency', name: msg('Contingency'), ready: true, what: msg('Counts of subjects in each combination of group and outcome.'), example: msg("Chi-square and Fisher's exact test, relative risk, odds ratio.") },
  { k: 'survival', name: msg('Survival'), ready: true, what: msg('Time to an event for each subject, with censoring.'), example: msg('Kaplan-Meier curves and log-rank tests.') },
  { k: 'parts', name: msg('Parts of whole'), ready: true, what: msg('Values that add up to a total.'), example: msg('Fraction of total, pie charts.') },
  { k: 'multi', name: msg('Multiple variables'), ready: true, what: msg('Each row is a case, and each column a variable.'), example: msg('Correlation matrices.') },
  { k: 'nested', name: msg('Nested'), ready: true, what: msg('Replicate values nested within subjects, within groups.'), example: msg('Several cells measured from each of several animals, for a nested t test.') },
];

function Diagram({ k }: { k: Kind }) {
  // Small schematic of how data is laid out in each table type.
  const cell = (x: number, y: number, fill = 'var(--paper)', key?: string) => (
    <rect key={key ?? `${x}-${y}`} x={x} y={y} width="26" height="12" style={{ fill, stroke: 'var(--rule-strong)' }} />
  );
  if (k === 'xy')
    return (
      <svg viewBox="0 0 150 80" className="diagram" aria-hidden>
        <text x="13" y="10" fontSize="8" textAnchor="middle" style={{ fill: 'var(--muted)' }}>X</text>
        <text x="66" y="10" fontSize="8" textAnchor="middle" style={{ fill: 'var(--muted)' }}>{t('Y replicates')}</text>
        {[0, 1, 2, 3, 4].map((r) => [cell(0, 14 + r * 12, 'var(--x-tint)', `x${r}`), cell(30, 14 + r * 12, undefined, `a${r}`), cell(56, 14 + r * 12, undefined, `b${r}`), cell(82, 14 + r * 12, undefined, `c${r}`)])}
        <path d="M118 74L146 18" stroke="#D23F74" strokeWidth="1.5" />
        <g fill="#3B4BA8"><circle cx="122" cy="66" r="2" /><circle cx="130" cy="52" r="2" /><circle cx="138" cy="35" r="2" /><circle cx="144" cy="24" r="2" /></g>
      </svg>
    );
  if (k === 'column')
    return (
      <svg viewBox="0 0 150 80" className="diagram" aria-hidden>
        {['A', 'B', 'C'].map((l, i) => (
          <text key={l} x={13 + i * 30} y="10" fontSize="8" textAnchor="middle" style={{ fill: 'var(--muted)' }}>{l}</text>
        ))}
        {[0, 1, 2, 3, 4].map((r) => [0, 1, 2].map((c) => cell(c * 30, 14 + r * 12)))}
        <g fill="#3B4BA8"><circle cx="110" cy="56" r="2" /><circle cx="114" cy="60" r="2" /><circle cx="108" cy="62" r="2" /></g>
        <g fill="#D23F74"><circle cx="126" cy="38" r="2" /><circle cx="130" cy="34" r="2" /><circle cx="124" cy="30" r="2" /></g>
        <g fill="#B86E00"><circle cx="142" cy="48" r="2" /><circle cx="146" cy="44" r="2" /><circle cx="140" cy="42" r="2" /></g>
        <path d="M106 59h10M122 34h10M138 45h10" style={{ stroke: 'var(--text)' }} strokeWidth="1.2" />
      </svg>
    );
  const head = (labels: string[], x0 = 0) =>
    labels.map((l, i) => (
      <text key={l + i} x={x0 + 13 + i * 30} y="10" fontSize="8" textAnchor="middle" style={{ fill: 'var(--muted)' }}>
        {l}
      </text>
    ));
  const grid = (c0: number, nc: number, nr: number, tint?: number) =>
    Array.from({ length: nr }, (_, r) => Array.from({ length: nc }, (_, c) => cell((c0 + c) * 30, 14 + r * 12, c0 + c === tint ? 'var(--x-tint)' : undefined, `${c0 + c}-${r}`)));
  if (k === 'grouped')
    return (
      <svg viewBox="0 0 150 80" className="diagram" aria-hidden>
        {head(['', 'A', 'B'])}
        {grid(0, 3, 3, 0)}
        <g>
          <rect x="104" y="44" width="7" height="22" fill="#3B4BA8" />
          <rect x="112" y="34" width="7" height="32" fill="#D23F74" />
          <rect x="126" y="38" width="7" height="28" fill="#3B4BA8" />
          <rect x="134" y="22" width="7" height="44" fill="#D23F74" />
        </g>
      </svg>
    );
  if (k === 'contingency')
    return (
      <svg viewBox="0 0 150 80" className="diagram" aria-hidden>
        {head(['', t('Yes'), t('No')])}
        {grid(0, 3, 2, 0)}
        <text x="44" y="23" fontSize="8" textAnchor="middle" style={{ fill: 'var(--text)' }}>12</text>
        <text x="74" y="23" fontSize="8" textAnchor="middle" style={{ fill: 'var(--text)' }}>38</text>
        <text x="44" y="35" fontSize="8" textAnchor="middle" style={{ fill: 'var(--text)' }}>27</text>
        <text x="74" y="35" fontSize="8" textAnchor="middle" style={{ fill: 'var(--text)' }}>23</text>
      </svg>
    );
  if (k === 'survival')
    return (
      <svg viewBox="0 0 150 80" className="diagram" aria-hidden>
        {head(['X', 'A', 'B'])}
        {grid(0, 3, 5, 0)}
        <path d="M100 20H112V32H124V44H136V56H146" fill="none" stroke="#3B4BA8" strokeWidth="1.5" />
        <path d="M100 20H106V40H116V60H124V72" fill="none" stroke="#D23F74" strokeWidth="1.5" />
      </svg>
    );
  if (k === 'parts')
    return (
      <svg viewBox="0 0 150 80" className="diagram" aria-hidden>
        {head(['', 'A'])}
        {grid(0, 2, 4, 0)}
        <g transform="translate(118 44)">
          <path d="M0 0V-24A24 24 0 0 1 22.8 7.4Z" fill="#3B4BA8" />
          <path d="M0 0L22.8 7.4A24 24 0 0 1 -14.1 19.4Z" fill="#D23F74" />
          <path d="M0 0L-14.1 19.4A24 24 0 0 1 0 -24Z" fill="#B86E00" />
        </g>
      </svg>
    );
  if (k === 'multi')
    return (
      <svg viewBox="0 0 150 80" className="diagram" aria-hidden>
        {head(['V1', 'V2', 'V3', 'V4'])}
        {grid(0, 4, 5)}
      </svg>
    );
  // Nested: subcolumns inside each group.
  return (
    <svg viewBox="0 0 150 80" className="diagram" aria-hidden>
      <text x="28" y="10" fontSize="8" textAnchor="middle" style={{ fill: 'var(--muted)' }}>A</text>
      <text x="100" y="10" fontSize="8" textAnchor="middle" style={{ fill: 'var(--muted)' }}>B</text>
      {Array.from({ length: 5 }, (_, r) =>
        [0, 1].map((g) =>
          [0, 1].map((c) => (
            <rect key={`${g}-${c}-${r}`} x={g * 72 + c * 28} y={14 + r * 12} width="26" height="12" style={{ fill: 'var(--paper)', stroke: 'var(--rule-strong)' }} />
          )),
        ),
      )}
    </svg>
  );
}

export function NewTableDialog({ onClose, first, onExamples, initialKind = 'column' }: { onClose: () => void; first?: boolean; onExamples: () => void; initialKind?: Kind }) {
  const addTable = useStore((s) => s.addTable);
  const count = useStore((s) => s.project.tables.length);
  const [kind, setKind] = useState<Kind>(initialKind);
  const [start, setStart] = useState<'empty' | string>('empty');
  const [repsByKind, setRepsByKind] = useState<Partial<Record<Kind, number>>>({});
  const reps = repsByKind[kind] ?? KIND_INFO[kind].defaultReps;
  const [yFormat, setYFormat] = useState<YFormat>('replicates');
  const canSummarize = SUMMARY_KINDS.includes(kind);
  const setReps = (n: number) => setRepsByKind((m) => ({ ...m, [kind]: n }));
  const k = KINDS.find((x) => x.k === kind)!;
  const samples = SAMPLES.filter((s) => s.kind === kind);

  function create() {
    if (!k.ready) return;
    if (start !== 'empty') {
      const s = SAMPLES.find((x) => x.key === start)!;
      addTable(s.kind, s.name, s.build());
    } else {
      const tb = newTable(kind, `Data ${count + 1}`, { replicates: reps, yFormat: canSummarize ? yFormat : 'replicates' });
      addTable(tb.kind, tb.name, tb);
    }
    onClose();
  }

  return (
    <Modal
      wide
      title={first ? t('Start with a data table') : t('New data table')}
      onClose={onClose}
      footer={
        <>
          <button className="btn link ex-link" onClick={onExamples}>
            {t('Or open an example from published research')}
          </button>
          <button className="btn ghost" onClick={onClose}>
            {t('Cancel')}
          </button>
          <button className="btn primary" onClick={create} disabled={!k.ready}>
            {t('Create table')}
          </button>
        </>
      }
    >
      <div className="nt">
        <div className="nt-kinds" role="listbox" aria-label={t('Table type')}>
          <p className="nt-q">{t('What kind of data do you have?')}</p>
          {KINDS.map((x) => (
            <button
              key={x.k}
              role="option"
              aria-selected={kind === x.k}
              className={`nt-kind${kind === x.k ? ' on' : ''}${x.ready ? '' : ' later'}`}
              onClick={() => {
                setKind(x.k);
                setStart('empty');
              }}
            >
              {t(x.name)}
              {!x.ready && <small>{t('Planned')}</small>}
            </button>
          ))}
        </div>
        <div className="nt-detail">
          <Diagram k={kind} />
          <h3>{t('{kind} table', { kind: t(k.name) })}</h3>
          <p>{t(k.what)}</p>
          <p className="muted">{t(k.example)}</p>
          {kind === 'multi' && (
            <p className="nt-design">
              {t('Planning an experiment with several factors?')}{' '}
              <button
                type="button"
                className="btn link"
                onClick={() => {
                  onClose();
                  useUI.getState().setDesignOpen(true);
                }}
              >
                {t('Design an experiment…')}
              </button>
            </p>
          )}
          {k.ready ? (
            <>
              <fieldset>
                <legend>{t('Start with')}</legend>
                <label className="radio">
                  <input type="radio" name="start" checked={start === 'empty'} onChange={() => setStart('empty')} />
                  {t('An empty table to enter or paste data')}
                </label>
                {canSummarize && start === 'empty' && (
                  <label className="field inline">
                    <span>{t('Enter')}</span>
                    <select value={yFormat} onChange={(e) => setYFormat(e.target.value as YFormat)}>
                      <option value="replicates">{kind === 'column' ? t('Individual values') : t('Individual replicate values')}</option>
                      <optgroup label={t('Already summarized elsewhere')}>
                        {Object.entries(Y_FORMATS).map(([f, fi]) => (
                          <option key={f} value={f}>
                            {fmtLabel(fi.label)}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </label>
                )}
                {KIND_INFO[kind].allowReps && start === 'empty' && !(canSummarize && yFormat !== 'replicates') && (
                  <label className="field inline">
                    <span>{kind === 'nested' ? t('Subcolumns (subjects) per group') : t('Y replicates per row')}</span>
                    <input type="number" min={1} max={20} value={reps} onChange={(e) => setReps(Math.max(1, Math.min(20, +e.target.value || 1)))} />
                  </label>
                )}
                {samples.map((s) => (
                  <label className="radio" key={s.key}>
                    <input type="radio" name="start" checked={start === s.key} onChange={() => setStart(s.key)} />
                    <span>
                      {t('Sample data: {name}', { name: s.name })}
                      <small>{t(s.description)}</small>
                    </span>
                  </label>
                ))}
              </fieldset>
            </>
          ) : (
            <p className="later-note">{t('This table type is on the roadmap. XY and Column tables are ready now.')}</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
