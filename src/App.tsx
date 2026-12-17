import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { familyTableId, useStore } from './model/store';
import { Toolbar } from './components/Toolbar';
import { openWithPicker, saveProject, saveProjectAs } from './io/projectFile';
import { Navigator } from './components/Navigator';
import { DataGrid } from './components/DataGrid';
import { ResultsView } from './components/ResultsView';
import { GraphView } from './components/GraphView';
import { InfoView } from './components/InfoView';
import { LayoutView, LayoutsEmpty } from './components/LayoutView';

// Reports pull in the server renderer for layouts, so they load when first opened.
const GraphBuilder = lazy(() => import('./builder/GraphBuilder').then((m) => ({ default: m.GraphBuilder })));
const ReportView = lazy(() => import('./components/ReportView').then((m) => ({ default: m.ReportView })));
import { NewTableDialog } from './components/NewTableDialog';
import { ExamplesDialog } from './components/ExamplesDialog';
import { CreditLine } from './components/CreditLine';
import { AnalyzeDialog } from './components/AnalyzeDialog';
import { copyGraphImage, exportPicture, type PictureFormat } from './graph/exportGraph';
import { graphLink, linkInPicture } from './io/pngLink';
import { useBuilder } from './builder/state';
import { pictureUrl, useDigitize } from './digitize/state';
import { ContextMenu } from './components/ContextMenu';
import { menuHandler } from './menu/menu';
import { app, sameSheet, setAppActions, sheetMenu, sheetName } from './menu/sheets';
import type { AnalysisType, SheetRef, TableKind } from './model/types';
import { Welcome } from './components/Welcome';
import { FamilyTabs } from './components/FamilyTabs';
import { goBack, goForward, stepFamily } from './model/sheetHistory';
import { newProject, viewSharedProject } from './io/library';
import { decodeProject, isShareHash } from './io/shareLink';
import { importDataFile, DATA_EXTENSIONS } from './io/openFile';
import { openAndReport } from './io/projectFile';
import { NewGraphDialog } from './components/NewGraphDialog';
import { ChangeTableDialog } from './components/ChangeTableDialog';
import { Modal } from './components/Modal';
import { ShortcutSheet } from './components/ShortcutSheet';
import { useUI } from './model/ui';
import { installHelp, VERSION } from './pwa';
import { RELEASES } from './changelog';
import { APP_NAME, SOURCE_URL } from './brand';
import { assetUrl } from './examples';
import type { DataTable } from './model/types';
import { KINDS } from './model/kinds';
import { isSummary, Y_FORMATS } from './model/summary';
import type { YFormat } from './model/types';
import { QuickSwitch } from './components/QuickSwitch';
import { useFormFactor } from './ui/formFactor';
import { msg, t, t as tr, useT } from './i18n';
import { PhoneBar } from './components/mobile/PhoneBar';
import { PhoneNav } from './components/mobile/PhoneNav';
import { TabletRail } from './components/mobile/TabletRail';
import { IconAnalyze } from './components/icons';
import { PowerDialog } from './components/PowerDialog';
import { DesignDialog } from './components/DesignDialog';
import { ShareDialog } from './components/ShareDialog';
import { SharedBanner } from './components/SharedBanner';

type Dialog = { kind: 'newTable'; first?: boolean; initialKind?: TableKind } | { kind: 'analyze'; analysisId?: string; start?: AnalysisType } | { kind: 'installHelp' } | { kind: 'whatsNew' } | { kind: 'examples' } | { kind: 'newGraph' } | { kind: 'shortcuts' } | { kind: 'goto' } | { kind: 'changeTable'; tableId: string; to?: TableKind } | null;

/** Summary-data formats as they read mid-sentence ("entered as mean, SD and n"), listed so every dictionary keeps them. */
const ENTERED_AS: string[] = [
  msg('mean, SD and n'),
  msg('mean, SEM and n'),
  msg('mean, %CV and n'),
  msg('mean and SD'),
  msg('mean and SEM'),
  msg('mean and %CV'),
  msg('mean with + and − error'),
  msg('mean with upper and lower limits'),
];

/** The table's type under its name, in the interface language. */
function kindLabelFor(k: TableKind, reps: number, entered?: string): string {
  const kind = tr(KINDS[k].name);
  if (entered) return tr('{kind} table, entered as {format}', { kind, format: ENTERED_AS.includes(entered) ? tr(entered) : entered });
  if (k === 'nested') return tr('Nested table, {n} subcolumns per group', { n: reps });
  return KINDS[k].allowReps && reps > 1 ? tr('{kind} table, {n} replicates', { kind, n: reps }) : tr('{kind} table', { kind });
}

export default function App() {
  useT();
  const s = useStore();
  const { project, current } = s;
  const [dialog, setDialog] = useState<Dialog>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const ff = useFormFactor();

  const familyId = familyTableId(project, current);
  const familyTable = project.tables.find((t) => t.id === familyId);

  const toast = useUI((u) => u.toast);
  const home = useUI((u) => u.home);
  const shareOpen = useUI((u) => u.shareOpen);
  const powerOpen = useUI((u) => u.powerOpen);
  const designOpen = useUI((u) => u.designOpen);
  const builderFor = useBuilder((b) => b.tableId);
  // Opening or starting any project leaves the start screen.
  useEffect(() => useUI.getState().setHome(false), [s.projectId]);
  useEffect(() => {
    function render(svg: SVGSVGElement, name: string, what: PictureFormat | 'copy' | 'copy-link', ref: SheetRef) {
      // A graph's PNG and SVG carry a link to the graph and its data; dropping the file back reopens it.
      const link = ref.kind === 'graph' ? graphLink(useStore.getState().project, ref.id) : null;
      if (what !== 'copy' && what !== 'copy-link') exportPicture(svg, name, what, link)?.catch((e) => toast(e instanceof Error ? e.message : String(e)));
      else
        copyGraphImage(svg, link, what === 'copy-link')
          .then(() => toast(what === 'copy-link' ? tr('Copied the graph and its link. Anyone with the link can open the graph and its data.') : tr('Copied. Paste it into your slides or document.')))
          .catch((e) => toast(e instanceof Error && e.name !== 'NotAllowedError' ? e.message : "The picture couldn't be copied. Use Export PNG instead."));
    }
    setAppActions({
      shortcuts: () => setDialog({ kind: 'shortcuts' }),
      goTo: () => setDialog({ kind: 'goto' }),
      changeTableType: (tableId, to) => setDialog({ kind: 'changeTable', tableId, to }),
      analyze(tableId, start) {
        const st = useStore.getState();
        if (familyTableId(st.project, st.current) !== tableId) st.select({ kind: 'table', id: tableId });
        setDialog({ kind: 'analyze', start });
      },
      changeParameters(analysisId) {
        useStore.getState().select({ kind: 'analysis', id: analysisId });
        setDialog({ kind: 'analyze', analysisId });
      },
      newTable: () => setDialog({ kind: 'newTable' }),
      newGraph: () => setDialog({ kind: 'newGraph' }),
      picture(ref: SheetRef, what) {
        const st = useStore.getState();
        const name = sheetName(st.project, ref);
        // The current sheet renders now, inside the click, which Safari needs for the clipboard.
        if (sameSheet(ref, st.current) && svgRef.current) return render(svgRef.current, name, what, ref);
        st.select(ref);
        requestAnimationFrame(() => requestAnimationFrame(() => svgRef.current && render(svgRef.current, name, what, ref)));
      },
    });
  }, [toast]);

  // Files dropped on the window: a project opens as its own project; a data file is
  // added to the open project, or opens as a new one from the welcome screen.
  useEffect(() => {
    const over = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      const files = [...(e.dataTransfer?.files ?? [])];
      if (!files.length) return;
      e.preventDefault();
      void (async () => {
        for (const f of files) {
          // A graph picture exported from here holds a link to the graph: open that.
          if (/\.(png|svg|jpe?g|gif|webp)$/i.test(f.name) || f.type.startsWith('image/')) {
            const link = await linkInPicture(f).catch(() => null);
            const hash = link ? link.slice(link.indexOf('#')) : '';
            if (link && isShareHash(hash)) {
              try {
                const opened = decodeProject(hash);
                await viewSharedProject(opened);
                if (opened.graphs[0]) useStore.getState().select({ kind: 'graph', id: opened.graphs[0].id });
                toast(tr('Opened the graph saved inside {name}.', { name: f.name }));
              } catch (err) {
                toast(err instanceof Error ? err.message : String(err));
              }
            } else if (f.type !== 'image/svg+xml') {
              // Any other picture of a graph: offer to read its numbers off it.
              useDigitize.getState().show(await pictureUrl(f), f.name);
            } else toast(tr("{name} doesn't hold a graph link. Only PNG and SVG files exported from this app do.", { name: f.name }));
            continue;
          }
          const isData = DATA_EXTENSIONS.some((x) => f.name.toLowerCase().endsWith(x));
          if (isData && useStore.getState().projectId) {
            try {
              toast(await importDataFile(f));
            } catch (err) {
              toast(err instanceof Error ? err.message : String(err));
            }
          } else await openAndReport(f);
        }
      })();
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, [toast]);

  // Back and forward through visited sheets: Alt+Left and Alt+Right, or the mouse's side buttons.
  // Alt+PageUp and Alt+PageDown step through the open table's tabs.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || !useStore.getState().projectId) return;
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"]')) return;
      const done =
        e.key === 'ArrowLeft' ? goBack() : e.key === 'ArrowRight' ? goForward() : e.key === 'PageUp' ? stepFamily(-1) : e.key === 'PageDown' ? stepFamily(1) : null;
      if (done !== null) e.preventDefault();
    };
    const onMouse = (e: MouseEvent) => {
      if (!useStore.getState().projectId || (e.button !== 3 && e.button !== 4)) return;
      e.preventDefault();
      if (e.button === 3) goBack();
      else goForward();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mouseup', onMouse);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mouseup', onMouse);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const inField = (e.target as HTMLElement).closest('input, textarea, select');
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void (e.shiftKey ? saveProjectAs() : saveProject());
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void openWithPicker(() => document.querySelector<HTMLInputElement>('input.open-input')?.click());
      } else if (mod && !inField && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) useStore.getState().redo();
        else useStore.getState().undo();
      } else if (mod && e.shiftKey && !inField && e.key.toLowerCase() === 'c') {
        const cur = useStore.getState().current;
        if (cur.kind === 'graph' || cur.kind === 'layout') {
          e.preventDefault();
          app.picture(cur, 'copy');
        }
      } else if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (useStore.getState().projectId && !useUI.getState().home) setDialog((d) => (d?.kind === 'goto' ? null : { kind: 'goto' }));
      } else if ((mod && (e.key === '/' || e.key === '?')) || (!mod && !e.altKey && e.key === '?' && !inField && !(e.target as HTMLElement).closest('.grid'))) {
        e.preventDefault();
        setDialog({ kind: 'shortcuts' });
      } else if (mod && !inField && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        useStore.getState().redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  let title = '';
  let kindLabel = '';
  let body: React.ReactNode = null;
  let credited: DataTable | undefined;
  if (current.kind === 'table') {
    const t = project.tables.find((x) => x.id === current.id);
    if (t) {
      title = t.name;
      kindLabel = kindLabelFor(t.kind, t.replicates, isSummary(t) ? Y_FORMATS[t.yFormat as Exclude<YFormat, 'replicates'>].label.replace(/^Mean/, 'mean') : undefined);
      body = <DataGrid key={t.id} table={t} />;
      credited = t;
    }
  } else if (current.kind === 'analysis') {
    const a = project.analyses.find((x) => x.id === current.id);
    if (a) {
      title = a.name;
      kindLabel = tr('Results of {name}', { name: project.tables.find((x) => x.id === a.tableId)?.name ?? tr('a deleted table') });
      credited = project.tables.find((t) => t.id === a.tableId);
      body = <ResultsView analysis={a} table={project.tables.find((t) => t.id === a.tableId)} onChangeParams={() => setDialog({ kind: 'analyze', analysisId: a.id })} />;
    }
  } else if (current.kind === 'graph') {
    const g = project.graphs.find((x) => x.id === current.id);
    const t = g && project.tables.find((x) => x.id === g.tableId);
    if (g && t) {
      title = g.name;
      const ra = g.options.fromResults && project.analyses.find((a) => a.id === g.options.fromResults!.analysisId);
      kindLabel = ra ? tr('Graph of results: {name}', { name: ra.name }) : tr('Graph of {name}', { name: t.name });
      body = <GraphView ref={svgRef} graph={g} table={t} onChangeTable={s.viewOnly || g.options.fromResults ? undefined : () => setDialog({ kind: 'changeTable', tableId: t.id, to: g.options.view?.kind })} />;
      credited = t;
    }
  } else if (current.kind === 'info') {
    title = tr('Project info');
    body = <InfoView />;
  } else if (current.kind === 'layout') {
    const l = (project.layouts ?? []).find((x) => x.id === current.id);
    if (l) {
      title = l.name;
      kindLabel =
        l.mode === 'free'
          ? (l.items?.length ?? 0) === 1
            ? tr('Free-form layout, 1 item')
            : tr('Free-form layout, {n} items', { n: l.items?.length ?? 0 })
          : l.rows * l.cols > 1
            ? tr('Layout, {n} panels', { n: l.rows * l.cols })
            : tr('Layout, 1 panel');
      body = <LayoutView ref={svgRef} layout={l} />;
    }
  } else if (current.kind === 'report') {
    const r = (project.reports ?? []).find((x) => x.id === current.id);
    if (r) {
      title = r.name;
      kindLabel = r.blocks.length === 1 ? tr('Report, 1 part') : tr('Report, {n} parts', { n: r.blocks.length });
      body = (
        <Suspense fallback={<p className="report-loading">{tr('Loading…')}</p>}>
          <ReportView report={r} />
        </Suspense>
      );
    }
  } else {
    title = tr('Figure layouts');
    body = <LayoutsEmpty />;
  }

  // Graphs and layouts both export through the toolbar.
  const currentGraph =
    current.kind === 'graph'
      ? project.graphs.find((g) => g.id === current.id)
      : current.kind === 'layout'
        ? (project.layouts ?? []).find((l) => l.id === current.id)
        : undefined;

  function exportGraph(kind: PictureFormat) {
    if (!svgRef.current || !currentGraph) return;
    const link = current.kind === 'graph' ? graphLink(project, current.id) : null;
    exportPicture(svgRef.current, currentGraph.name, kind, link)?.catch((e) => toast(e instanceof Error ? e.message : String(e)));
  }

  const editableTitle = current.kind === 'table' || current.kind === 'analysis' || current.kind === 'graph' || current.kind === 'report';

  const sharedDialogs = (
    <>
      <Toasts />
      <ContextMenu />
      {shareOpen && s.projectId && <ShareDialog />}
      {powerOpen && <PowerDialog onClose={() => useUI.getState().setPowerOpen(false)} />}
      {designOpen && <DesignDialog onClose={() => useUI.getState().setDesignOpen(false)} />}
      {builderFor && (
        <Suspense fallback={null}>
          <GraphBuilder />
        </Suspense>
      )}
      {dialog?.kind === 'newTable' && (
        <NewTableDialog first={dialog.first} initialKind={dialog.initialKind} onClose={() => setDialog(null)} onExamples={() => setDialog({ kind: 'examples' })} />
      )}
      {dialog?.kind === 'examples' && <ExamplesDialog onClose={() => setDialog(null)} />}
      {dialog?.kind === 'changeTable' && <ChangeTableDialog tableId={dialog.tableId} initialTo={dialog.to} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'installHelp' && (
        <Modal
          title={`Install ${APP_NAME}`}
          onClose={() => setDialog(null)}
          footer={
            <button className="btn primary" onClick={() => setDialog(null)}>
              OK
            </button>
          }
        >
          <div className="prose">
            <p>{installHelp()}</p>
            <p className="muted">
              It's the same app as this page in its own window: no installer, no admin rights, it works offline, and it keeps your project. Updates install themselves.
            </p>
          </div>
        </Modal>
      )}
    </>
  );

  if (!s.projectId || home) {
    return (
      <>
        <Welcome
          resume={s.projectId ? { title: s.project.info.title, sheet: title, preview: s.project.tables[0] } : undefined}
          onNewTable={(kind) => void newProject().then(() => setDialog({ kind: 'newTable', first: true, initialKind: kind }))}
          onExamples={() => setDialog({ kind: 'examples' })}
          onInstallHelp={() => setDialog({ kind: 'installHelp' })}
        />
        {sharedDialogs}
      </>
    );
  }

  return (
    <div className={`app ff-${ff}`}>
      {ff === 'phone' ? (
        <PhoneBar
          onNewTable={() => setDialog({ kind: 'newTable' })}
          onNewGraph={() => setDialog({ kind: 'newGraph' })}
          onExamples={() => setDialog({ kind: 'examples' })}
          onInstallHelp={() => setDialog({ kind: 'installHelp' })}
          onExportGraph={exportGraph}
          canExport={!!currentGraph}
        />
      ) : (
        <Toolbar
          onNewTable={() => setDialog({ kind: 'newTable' })}
          onAnalyze={() => familyTable && setDialog({ kind: 'analyze' })}
          onExportGraph={exportGraph}
          canExport={!!currentGraph}
          onInstallHelp={() => setDialog({ kind: 'installHelp' })}
          onExamples={() => setDialog({ kind: 'examples' })}
          onNewGraph={() => setDialog({ kind: 'newGraph' })}
        />
      )}
      {ff !== 'phone' &&
        (() => {
          const nav = (
            <Navigator
              onNewTable={() => setDialog({ kind: 'newTable' })}
              onAnalyze={() => familyTable && setDialog({ kind: 'analyze' })}
              onWhatsNew={() => setDialog({ kind: 'whatsNew' })}
              onNewGraph={() => setDialog({ kind: 'newGraph' })}
            />
          );
          return ff === 'tablet' ? <TabletRail navigator={nav} /> : nav;
        })()}
      <main className="sheet">
        <SharedBanner />
        <div className="sheet-head" onContextMenu={menuHandler(title || 'Sheet', () => sheetMenu(current, { open: false }))}>
          <div className="sheet-title">
            {editableTitle ? (
              <input
                key={'id' in current ? current.id : 'static'}
                className="sheet-name"
                defaultValue={title}
                aria-label="Sheet name"
                onBlur={(e) => e.target.value.trim() && e.target.value !== title && s.renameSheet(current, e.target.value.trim())}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
            ) : (
              <h1 className="sheet-name">{title}</h1>
            )}
            {kindLabel && <span className="sheet-kind">{kindLabel}</span>}
            {current.kind === 'table' && !s.viewOnly && (
              <button className="linkish sheet-kind-change" onClick={() => setDialog({ kind: 'changeTable', tableId: current.id })}>
                {tr('Change type…')}
              </button>
            )}
          </div>
          {ff === 'phone' && familyTable && (current.kind === 'table' || current.kind === 'analysis' || current.kind === 'graph') && (
            <button className="analyze-cta phone-analyze" onClick={() => setDialog({ kind: 'analyze' })}>
              <IconAnalyze /> {t('Analyze')}
            </button>
          )}
          <FamilyTabs onAnalyze={() => familyTable && setDialog({ kind: 'analyze' })} onNewGraph={() => setDialog({ kind: 'newGraph' })} />
        </div>
        {credited?.credit && <CreditLine credit={credited.credit} />}
        <div className="sheet-body">{body}</div>
      </main>
      {ff === 'phone' && (
        <PhoneNav
          onNewTable={() => setDialog({ kind: 'newTable' })}
          onNewGraph={() => setDialog({ kind: 'newGraph' })}
          onAnalyze={() => (familyTable ? setDialog({ kind: 'analyze' }) : project.tables[0] && app.analyze(project.tables[0].id))}
        />
      )}

      {dialog?.kind === 'shortcuts' && <ShortcutSheet onClose={() => setDialog(null)} />}
      {dialog?.kind === 'goto' && (
        <QuickSwitch
          onClose={() => setDialog(null)}
          actions={{
            newTable: () => setDialog({ kind: 'newTable' }),
            newGraph: () => setDialog({ kind: 'newGraph' }),
            examples: () => setDialog({ kind: 'examples' }),
            shortcuts: () => setDialog({ kind: 'shortcuts' }),
            whatsNew: () => setDialog({ kind: 'whatsNew' }),
          }}
        />
      )}
      {dialog?.kind === 'whatsNew' && (
        <Modal
          title={`About ${APP_NAME} and what's new`}
          onClose={() => setDialog(null)}
          footer={
            <>
              <button className="btn" onClick={() => setDialog({ kind: 'shortcuts' })}>
                Keyboard shortcuts
              </button>
              <button className="btn primary" onClick={() => setDialog(null)}>
                Close
              </button>
            </>
          }
        >
          <div className="prose">
            <section className="about">
              <h3>About {APP_NAME}</h3>
              <p>
                {APP_NAME} is free software under the GNU AGPL-3.0-or-later.{' '}
                <a href={SOURCE_URL} target="_blank" rel="noreferrer">
                  Get the source code
                </a>{' '}
                or read the{' '}
                <a href={assetUrl('THIRD_PARTY_NOTICES.txt')} target="_blank" rel="noreferrer">
                  licenses of the libraries and fonts it uses
                </a>
                .
              </p>
              <p>Your data stays on this computer. {APP_NAME} has no accounts and collects nothing about you or your work.</p>
              <p>
                Results come with no warranty. Check them before you publish, and don't use {APP_NAME} for clinical diagnosis or treatment.
              </p>
            </section>
            {RELEASES.map((r) => (
              <section key={r.version}>
                <h3>
                  {r.version}
                  {r.version === VERSION && <span className="badge">You have this version</span>}
                </h3>
                <ul>
                  {r.notes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Modal>
      )}
      {sharedDialogs}
      {dialog?.kind === 'newGraph' && <NewGraphDialog initialTableId={familyId} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'analyze' && familyTable && (
        <AnalyzeDialog
          table={familyTable}
          existing={dialog.analysisId ? project.analyses.find((a) => a.id === dialog.analysisId) : undefined}
          start={dialog.start}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}

function Toasts() {
  const { toasts, dismiss } = useUI();
  if (!toasts.length) return null;
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="toast">
          <span>{t.text}</span>
          <button onClick={() => dismiss(t.id)} aria-label="Dismiss">
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
