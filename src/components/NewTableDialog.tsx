import { useState } from 'react';
import { Modal } from './Modal';
import { useStore } from '../model/store';
import { SAMPLES } from '../model/samples';
import { newTable } from '../model/factory';
import type { TableKind } from '../model/types';

type Kind = TableKind | 'grouped' | 'contingency' | 'survival' | 'parts' | 'multi' | 'nested';

const KINDS: { k: Kind; name: string; ready: boolean; what: string; example: string }[] = [
  { k: 'xy', name: 'XY', ready: true, what: 'Each row has an X value and one or more Y values.', example: 'Dose-response, time courses, standard curves.' },
  { k: 'column', name: 'Column', ready: true, what: 'Each column is a group. Each row is one replicate.', example: 'Control vs. treated, several treatments, before and after.' },
  { k: 'grouped', name: 'Grouped', ready: false, what: 'Two grouping variables: rows and columns.', example: 'Genotype × treatment, for two-way ANOVA.' },
  { k: 'contingency', name: 'Contingency', ready: false, what: 'Counts of subjects in each category.', example: "Chi-square and Fisher's exact test." },
  { k: 'survival', name: 'Survival', ready: false, what: 'Time to event, with censoring.', example: 'Kaplan-Meier curves and log-rank tests.' },
  { k: 'parts', name: 'Parts of whole', ready: false, what: 'Values that add up to a total.', example: 'Pie and stacked charts.' },
  { k: 'multi', name: 'Multiple variables', ready: false, what: 'Each row is a case, each column a variable.', example: 'Correlation matrices, multiple regression.' },
  { k: 'nested', name: 'Nested', ready: false, what: 'Replicates nested within subgroups.', example: 'Several cells measured from each of several animals.' },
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
        <text x="66" y="10" fontSize="8" textAnchor="middle" style={{ fill: 'var(--muted)' }}>Y replicates</text>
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
  return (
    <svg viewBox="0 0 150 80" className="diagram muted" aria-hidden>
      {[0, 1, 2, 3, 4].map((r) => [0, 1, 2, 3].map((c) => cell(c * 30, 14 + r * 12, 'var(--surface-2)')))}
    </svg>
  );
}

export function NewTableDialog({ onClose, first, onExamples }: { onClose: () => void; first?: boolean; onExamples: () => void }) {
  const addTable = useStore((s) => s.addTable);
  const count = useStore((s) => s.project.tables.length);
  const [kind, setKind] = useState<Kind>('column');
  const [start, setStart] = useState<'empty' | string>('empty');
  const [reps, setReps] = useState(1);
  const k = KINDS.find((x) => x.k === kind)!;
  const samples = SAMPLES.filter((s) => s.kind === kind);

  function create() {
    if (!k.ready) return;
    if (start !== 'empty') {
      const s = SAMPLES.find((x) => x.key === start)!;
      addTable(s.kind, s.name, s.build());
    } else {
      const t = newTable(kind as TableKind, `Data ${count + 1}`, { replicates: reps, datasets: kind === 'xy' ? 1 : 3 });
      addTable(t.kind, t.name, t);
    }
    onClose();
  }

  return (
    <Modal
      wide
      title={first ? 'Start with a data table' : 'New data table'}
      onClose={onClose}
      footer={
        <>
          <button className="btn link ex-link" onClick={onExamples}>
            Or open an example from published research
          </button>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={create} disabled={!k.ready}>
            Create table
          </button>
        </>
      }
    >
      <div className="nt">
        <div className="nt-kinds" role="listbox" aria-label="Table type">
          <p className="nt-q">What kind of data do you have?</p>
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
              {x.name}
              {!x.ready && <small>Planned</small>}
            </button>
          ))}
        </div>
        <div className="nt-detail">
          <Diagram k={kind} />
          <h3>{k.name} table</h3>
          <p>{k.what}</p>
          <p className="muted">{k.example}</p>
          {k.ready ? (
            <>
              <fieldset>
                <legend>Start with</legend>
                <label className="radio">
                  <input type="radio" name="start" checked={start === 'empty'} onChange={() => setStart('empty')} />
                  An empty table to enter or paste data
                </label>
                {kind === 'xy' && start === 'empty' && (
                  <label className="field inline">
                    <span>Y replicates per row</span>
                    <input type="number" min={1} max={20} value={reps} onChange={(e) => setReps(Math.max(1, Math.min(20, +e.target.value || 1)))} />
                  </label>
                )}
                {samples.map((s) => (
                  <label className="radio" key={s.key}>
                    <input type="radio" name="start" checked={start === s.key} onChange={() => setStart(s.key)} />
                    <span>
                      Sample data: {s.name}
                      <small>{s.description}</small>
                    </span>
                  </label>
                ))}
              </fieldset>
            </>
          ) : (
            <p className="later-note">This table type is on the roadmap. XY and Column tables are ready now.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
