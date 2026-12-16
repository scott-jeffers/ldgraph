import { useMemo, useState } from 'react';
import type { Analysis, DataTable } from '../model/types';
import { runAnalysis } from '../analysis/run';
import { analysisDef } from '../analysis/registry';
import { menuHandler } from '../menu/menu';
import { SEP } from '../menu/model';
import { sheetMenu } from '../menu/sheets';
import { resultTabTSV } from '../io/resultsText';
import { useUI } from '../model/ui';

export function ResultsView({ analysis, table, onChangeParams }: { analysis: Analysis; table: DataTable | undefined; onChangeParams: () => void }) {
  const out = useMemo(() => runAnalysis(analysis, table), [analysis, table]);
  const [tab, setTab] = useState(0);
  const t = out.tabs[Math.min(tab, out.tabs.length - 1)];
  const toast = useUI((u) => u.toast);
  const corner = analysisDef(analysis.type, table?.kind).name.replace(/ \(.*\)$/, '');

  const copy = (text: string, what: string) =>
    navigator.clipboard
      ?.writeText(text)
      .then(() => toast(`Copied ${what}.`))
      .catch(() => toast("The browser didn't allow copying. Select the text and press Ctrl+C."));

  const onMenu = menuHandler(analysis.name, (e) => {
    const picked = window.getSelection()?.toString().trim();
    const cell = (e.target as Element).closest('td, th');
    const cellText = cell?.textContent?.trim();
    const tabEl = (e.target as Element).closest('[role="tab"]');
    const tabIndex = tabEl ? out.tabs.findIndex((x) => x.name === tabEl.textContent) : -1;
    const target = tabIndex >= 0 ? out.tabs[tabIndex] : t;
    return [
      picked && { label: 'Copy selected text', shortcut: 'Mod+C', primary: true, run: () => copy(picked, 'the selected text') },
      !picked && cell && cellText && { label: `Copy “${cellText.length > 28 ? cellText.slice(0, 27) + '…' : cellText}”`, run: () => copy(cellText, 'the value') },
      target && !out.error && { label: tabIndex >= 0 || out.tabs.length > 1 ? `Copy the ${target.name} table` : 'Copy this table', run: () => copy(resultTabTSV(target, corner), 'the table. It pastes cell by cell into a spreadsheet') },
      out.summary && { label: 'Copy the summary sentence', run: () => copy(out.summary!, 'the summary') },
      SEP,
      ...sheetMenu({ kind: 'analysis', id: analysis.id }, { open: false }),
    ];
  });

  return (
    <div className="results" onContextMenu={onMenu}>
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
