import { useState } from 'react';
import { Modal } from './Modal';
import { useStore } from '../model/store';
import { ANALYSES, PLANNED, analysisDef } from '../analysis/registry';
import type { Analysis, AnalysisType, DataTable } from '../model/types';
import { letter } from '../model/factory';

interface Props {
  table: DataTable;
  existing?: Analysis;
  onClose: () => void;
}

const T_KINDS = [
  { v: 'unpaired', name: 'Unpaired t test', note: 'Different subjects in each group, and you assume both groups have the same SD.' },
  { v: 'welch', name: "Unpaired t test with Welch's correction", note: "Different subjects, and you don't assume equal SDs." },
  { v: 'paired', name: 'Paired t test', note: 'Each row is one subject measured twice, or matched pairs.' },
] as const;

export function AnalyzeDialog({ table, existing, onClose }: Props) {
  const { addAnalysis, updateAnalysis } = useStore();
  const available = ANALYSES.filter((a) => a.tables.includes(table.kind));
  const [type, setType] = useState<AnalysisType>(existing?.type ?? (table.kind === 'xy' ? 'linreg' : table.datasets.length === 2 ? 'ttest' : 'anova1'));
  const def = analysisDef(type);
  const [chosen, setChosen] = useState<string[]>(existing?.datasetIds ?? table.datasets.map((d) => d.id));
  const [tKind, setTKind] = useState<'unpaired' | 'welch' | 'paired'>(existing?.options.tKind ?? 'unpaired');

  const picked = table.datasets.filter((d) => chosen.includes(d.id)).map((d) => d.id);
  const tooFew = picked.length < def.minSets;
  const tooMany = def.maxSets !== undefined && picked.length > def.maxSets;

  function run() {
    if (tooFew || tooMany) return;
    const options = type === 'ttest' ? { tKind } : {};
    if (existing) {
      updateAnalysis(existing.id, { type, datasetIds: picked, options });
    } else {
      const base = def.name.replace(/ \(.*\)$/, '');
      const nm = type === 'ttest' ? T_KINDS.find((k) => k.v === tKind)!.name : base;
      addAnalysis({ type, tableId: table.id, datasetIds: picked, options, name: `${nm} of ${table.name}` });
    }
    onClose();
  }

  const groups = [...new Set([...available.map((a) => a.group), ...PLANNED.map((p) => p.group)])];

  return (
    <Modal
      wide
      title={existing ? 'Change analysis parameters' : `Analyze ${table.name}`}
      onClose={onClose}
      footer={
        <>
          <span className="foot-msg" role="status">
            {tooFew ? `Choose at least ${def.minSets} data set${def.minSets > 1 ? 's' : ''}.` : tooMany ? `Choose exactly ${def.maxSets} data sets.` : ''}
          </span>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={tooFew || tooMany} onClick={run}>
            {existing ? 'Update results' : 'Run analysis'}
          </button>
        </>
      }
    >
      <div className="an">
        <div className="an-list">
          {groups.map((g) => {
            const ready = available.filter((a) => a.group === g);
            const later = PLANNED.find((p) => p.group === g)?.names ?? [];
            if (!ready.length && !later.length) return null;
            return (
              <div key={g} className="an-group">
                <h4>{g}</h4>
                {ready.map((a) => (
                  <button key={a.type} className={`an-item${type === a.type ? ' on' : ''}`} onClick={() => setType(a.type)} aria-pressed={type === a.type}>
                    {a.name}
                  </button>
                ))}
                {later.map((n) => (
                  <div key={n} className="an-item later" aria-disabled>
                    {n}
                    <small>Planned</small>
                  </div>
                ))}
              </div>
            );
          })}
        </div>

        <div className="an-detail">
          <h3>{def.name}</h3>
          <p className="muted">{def.blurb}</p>

          <fieldset>
            <legend>Data sets to analyze</legend>
            <div className="ds-list">
              {table.datasets.map((d, i) => (
                <label key={d.id} className="check">
                  <input
                    type="checkbox"
                    checked={chosen.includes(d.id)}
                    onChange={(e) => setChosen(e.target.checked ? [...chosen, d.id] : chosen.filter((x) => x !== d.id))}
                  />
                  <span className="ds-letter">{letter(i)}</span> {d.title || `Data set ${letter(i)}`}
                </label>
              ))}
            </div>
          </fieldset>

          {type === 'ttest' && (
            <fieldset>
              <legend>Experimental design</legend>
              {T_KINDS.map((k) => (
                <label key={k.v} className="radio">
                  <input type="radio" name="tkind" checked={tKind === k.v} onChange={() => setTKind(k.v)} />
                  <span>
                    {k.name}
                    <small>{k.note}</small>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {type === 'anova1' && (
            <fieldset>
              <legend>Multiple comparisons</legend>
              <label className="radio">
                <input type="radio" checked readOnly />
                <span>
                  Compare the mean of each column with every other mean (Tukey)
                  <small>Dunnett (each vs. control) and Šídák are planned.</small>
                </span>
              </label>
            </fieldset>
          )}
          <p className="defaults">All P values are two-tailed. Confidence intervals are 95%.</p>
        </div>
      </div>
    </Modal>
  );
}
