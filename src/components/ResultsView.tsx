import { useEffect, useMemo, useState } from 'react';
import type { Analysis, DataTable } from '../model/types';
import { useAnalysisOutput } from '../analysis/useOutput';
import type { AnalysisOutput } from '../analysis/output';
import { analysisDef } from '../analysis/registry';
import { menuHandler, useMenu } from '../menu/menu';
import { downloadCSV, downloadXlsx, printResults } from '../io/exportResults';
import { IconExport } from './icons';
import { SEP } from '../menu/model';
import { app, sheetMenu } from '../menu/sheets';
import { analysisFits } from '../model/changeKind';
import { KINDS } from '../model/kinds';
import { resultTabTSV } from '../io/resultsText';
import { useUI } from '../model/ui';
import { tableFromResults } from '../model/reuse';
import { useStore } from '../model/store';
import { openHelp } from '../help/state';
import { topicForAnalysis } from '../help/topics';
import { t as tr } from '../i18n';
import { localizeOutput, translateLabel, useResultsTranslator } from '../i18n/results';

const EMPTY: AnalysisOutput = { tabs: [] };

/** Shown while an analysis runs in the background, or after it was canceled. */
function Working({ name, startedAt, canceled, onCancel, onRetry }: { name: string; startedAt: number; canceled: boolean; onCancel: () => void; onRetry: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (canceled) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [canceled]);
  const secs = Math.max(0, Math.floor((now - startedAt) / 1000));
  return (
    <div className={`results-working${canceled ? ' stopped' : ''}`} role="status" aria-live="polite">
      {canceled ? (
        <>
          <strong>{tr('Stopped.')}</strong>
          <span>{tr("{name} didn't finish, and nothing in the project changed.", { name })}</span>
          <button className="btn primary" onClick={onRetry}>{tr('Run again')}</button>
        </>
      ) : (
        <>
          <strong>{tr('Running {name}…', { name })}</strong>
          <span className="rw-bar" aria-hidden="true"><span /></span>
          <span className="rw-time">{secs < 1 ? tr('Just started.') : tr('{n} s.', { n: secs })} {tr('You can keep working while it runs.')}</span>
          <button className="btn ghost" onClick={onCancel}>{tr('Cancel')}</button>
        </>
      )}
    </div>
  );
}

export function ResultsView({ analysis, table, onChangeParams }: { analysis: Analysis; table: DataTable | undefined; onChangeParams: () => void }) {
  const st = useAnalysisOutput(analysis, table);
  const translator = useResultsTranslator();
  const raw: AnalysisOutput = st.out ?? EMPTY;
  // Results are built in English; show (and export) them in the interface language.
  const out = useMemo(() => localizeOutput(raw, translator), [raw, translator]);
  const waiting = st.running || st.canceled;
  const paused = !!table && !analysisFits(analysis, table.kind);
  const [tab, setTab] = useState(0);
  const t = out.tabs[Math.min(tab, out.tabs.length - 1)];
  const toast = useUI((u) => u.toast);
  const corner = translateLabel(analysisDef(analysis.type, table?.kind).name.replace(/ \(.*\)$/, ''), translator);
  const subtitle = table ? tr('Data table: {name}', { name: table.name }) : undefined;

  const copy = (text: string, done: string) =>
    navigator.clipboard
      ?.writeText(text)
      .then(() => toast(done))
      .catch(() => toast(tr("The browser didn't allow copying. Select the text and press Ctrl+C.")));

  // Ctrl+P (Cmd+P) prints the results cleanly instead of the whole app window.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'p' && !out.error) {
        e.preventDefault();
        printResults([{ title: analysis.name, subtitle, out, corner }], analysis.name);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [out, analysis.name, subtitle, corner]);

  const onMenu = menuHandler(analysis.name, (e) => {
    const picked = window.getSelection()?.toString().trim();
    const cell = (e.target as Element).closest('td, th');
    const cellText = cell?.textContent?.trim();
    const tabEl = (e.target as Element).closest('[role="tab"]');
    const tabIndex = tabEl ? out.tabs.findIndex((x) => x.name === tabEl.textContent) : -1;
    const target = tabIndex >= 0 ? out.tabs[tabIndex] : t;
    return [
      picked && { label: tr('Copy selected text'), shortcut: 'Mod+C', primary: true, run: () => copy(picked, tr('Copied the selected text.')) },
      !picked && cell && cellText && { label: tr('Copy “{text}”', { text: cellText.length > 28 ? cellText.slice(0, 27) + '…' : cellText }), run: () => copy(cellText, tr('Copied the value.')) },
      target && !out.error && { label: tabIndex >= 0 || out.tabs.length > 1 ? tr('Copy the {name} table', { name: target.name }) : tr('Copy this table'), run: () => copy(resultTabTSV(target, corner), tr('Copied the table. It pastes cell by cell into a spreadsheet.')) },
      out.summary && { label: tr('Copy the summary sentence'), run: () => copy(out.summary!, tr('Copied the summary.')) },
      SEP,
      target && !out.error && {
        label: tr('Make a data table from “{name}”', { name: target.name }),
        run: () => {
          const t = tableFromResults(target, `${analysis.name}: ${target.name}`);
          if (!t) return useUI.getState().toast(tr('These results have no plain numbers to put in a table.'));
          const s = useStore.getState();
          s.importTables([t]);
          s.select({ kind: 'table', id: t.id });
          useUI.getState().toast(tr("Made a Grouped data table from {name}. It doesn't update when the results change.", { name: target.name }));
        },
      },
      !out.error && {
        kind: 'sub',
        label: tr('Export results'),
        items: [
          { label: tr('Excel workbook (.xlsx)'), run: () => downloadXlsx([{ title: analysis.name, out, corner }], analysis.name) },
          { label: tr('CSV file'), run: () => downloadCSV(out, analysis.name, corner) },
        ],
      },
      !out.error && { label: tr('Print or save as PDF…'), shortcut: 'Mod+P', run: () => printResults([{ title: analysis.name, subtitle, out, corner }], analysis.name) },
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
        <span className="results-actions">
          <button
            className="btn ghost"
            disabled={!!out.error || waiting}
            aria-haspopup="menu"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const items = { title: analysis.name, subtitle, out, corner };
              useMenu.getState().show(
                r.left,
                r.bottom + 4,
                [
                  { label: tr('Excel workbook (.xlsx)'), primary: true, run: () => downloadXlsx([items], analysis.name) },
                  { label: tr('CSV file'), run: () => downloadCSV(out, analysis.name, corner) },
                  { label: tr('Print or save as PDF…'), shortcut: 'Mod+P', run: () => printResults([items], analysis.name) },
                ],
                tr('Export results'),
                e.currentTarget,
              );
            }}
          >
            <IconExport /> {tr('Export')}
          </button>
          <button className="btn ghost" onClick={onChangeParams}>
            {tr('Change parameters')}
          </button>
          {topicForAnalysis(analysis.type) && (
            <button className="btn ghost" onClick={() => openHelp(topicForAnalysis(analysis.type)!.id, analysis.id)} title={tr('What this test asks, the checks on your data, the defaults and the method (F1)')}>
              {tr('About this test')}
            </button>
          )}
        </span>
      </div>

      {waiting ? (
        <Working name={analysis.name} startedAt={st.startedAt} canceled={st.canceled} onCancel={st.cancel} onRetry={st.retry} />
      ) : paused && table ? (
        <div className="paused-banner" role="status">
          <p>
            <b>{tr('Paused.')}</b>{' '}
            {tr('This analysis needs a {need} table, and {name} is now a {kind} table. It is kept, and runs again if the table changes back.', {
              need: analysisDef(analysis.type).tables.map((k) => tr(KINDS[k].name)).join(' / '),
              name: table.name,
              kind: tr(KINDS[table.kind].name),
            })}
          </p>
          <span>
            <button className="btn" onClick={() => app.changeTableType(table.id)}>{tr('Change table type…')}</button>
            <button className="btn ghost" onClick={() => app.analyze(table.id)}>{tr('Analyze this table')}</button>
          </span>
        </div>
      ) : out.error ? (
        <div className="results-error">
          <strong>{tr("This analysis can't run yet.")}</strong> {out.error} {tr('Edit the data table or change the parameters.')}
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
                      <th>{corner}</th>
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
