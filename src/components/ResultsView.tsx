import { useMemo, useState } from 'react';
import type { Analysis, DataTable } from '../model/types';
import { runAnalysis } from '../analysis/run';
import { analysisDef } from '../analysis/registry';

export function ResultsView({ analysis, table, onChangeParams }: { analysis: Analysis; table: DataTable | undefined; onChangeParams: () => void }) {
  const out = useMemo(() => runAnalysis(analysis, table), [analysis, table]);
  const [tab, setTab] = useState(0);
  const t = out.tabs[Math.min(tab, out.tabs.length - 1)];

  return (
    <div className="results">
      <div className="results-bar">
        <div className="tabs" role="tablist">
          {out.tabs.map((x, i) => (
            <button key={x.name} role="tab" aria-selected={i === tab} className={i === tab ? 'tab active' : 'tab'} onClick={() => setTab(i)}>
              {x.name}
            </button>
          ))}
        </div>
        <button className="btn ghost" onClick={onChangeParams}>
          Change parameters
        </button>
      </div>

      {out.error ? (
        <div className="results-error">
          <strong>This analysis can't run yet.</strong> {out.error} Edit the data table or change the parameters.
        </div>
      ) : (
        <>
          {out.summary && <p className="results-summary">{out.summary}</p>}
          {t && (
            <div className="results-sheet">
              <table>
                {t.columns && t.columns.some((c) => c) && (
                  <thead>
                    <tr>
                      <th>{analysisDef(analysis.type, table?.kind).name.replace(/ \(.*\)$/, '')}</th>
                      {t.columns.map((c, i) => (
                        <th key={i}>{c}</th>
                      ))}
                    </tr>
                  </thead>
                )}
                <tbody>
                  {t.rows.map((row, i) =>
                    row.section ? (
                      <tr key={i} className="section">
                        {row.values ? (
                          <>
                            <th scope="rowgroup">{row.label}</th>
                            {row.values.map((v, j) => (
                              <th key={j}>{v}</th>
                            ))}
                          </>
                        ) : (
                          <th scope="rowgroup" colSpan={1 + Math.max(1, t.columns?.length ?? 1)}>
                            {row.label}
                          </th>
                        )}
                      </tr>
                    ) : (
                      <tr key={i}>
                        <th scope="row">{row.label}</th>
                        {row.values ? row.values.map((v, j) => <td key={j}>{v}</td>) : <td colSpan={Math.max(1, t.columns?.length ?? 1)}>{row.value}</td>}
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
