import { useEffect, useRef, useState } from 'react';
import { APP_NAME } from '../brand';
import { EXAMPLES, exampleFileUrl, type Example } from '../examples';
import { importPzfx } from '../io/pzfx';
import { backUpAllProjects, deleteLibraryProject, duplicateLibraryProject, openLibraryProject, tablePreview, useLibrary, type LibraryEntry } from '../io/library';
import { openAndReport, openWithPicker } from '../io/projectFile';
import { OPEN_ACCEPT } from '../io/openFile';
import { openExample } from '../io/openExample';
import type { DataTable, TableKind } from '../model/types';
import { useUI } from '../model/ui';
import { useStore } from '../model/store';
import { menuHandler, useMenu } from '../menu/menu';
import { SEP, tidy, type MenuSource } from '../menu/model';
import { install, isInstalled } from '../pwa';
import { IconInstall, IconOpen } from './icons';

/** The table types, in the order scientists meet them, with a one-line use. */
const KINDS: { k: TableKind; name: string; use: string }[] = [
  { k: 'xy', name: 'XY', use: 'Dose-response, time course' },
  { k: 'column', name: 'Column', use: 'Groups side by side' },
  { k: 'grouped', name: 'Grouped', use: 'Two grouping factors' },
  { k: 'contingency', name: 'Contingency', use: 'Counts in categories' },
  { k: 'survival', name: 'Survival', use: 'Time to an event' },
  { k: 'parts', name: 'Parts of whole', use: 'Fractions of a total' },
  { k: 'multi', name: 'Multiple variables', use: 'One row per subject' },
  { k: 'nested', name: 'Nested', use: 'Replicates within subjects' },
];

/** The examples shown on the welcome screen; the rest are one click away. */
const FEATURED = ['temp_by_sex', 'bloodpressure'];
const FEATURED_XY = 2;

const INK = ['var(--select)', 'var(--kin)', 'var(--muted)'];

/** A tiny drawing of a project's first table, so projects are recognisable at a glance. */
export function Thumb({ preview, w = 62, h = 42 }: { preview: LibraryEntry['preview']; w?: number; h?: number }) {
  const pad = 5;
  const axis = <path d={`M${pad} ${pad - 1}V${h - pad}H${w - 2}`} fill="none" stroke="var(--rule-strong)" strokeWidth="1" />;
  if (!preview || !preview.series.some((s) => s.length)) {
    return (
      <svg className="thumb" viewBox={`0 0 ${w} ${h}`} aria-hidden>
        {axis}
      </svg>
    );
  }
  const all = preview.series.flat();
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const y = (v: number) => (hi === lo ? h / 2 : h - pad - 2 - ((v - lo) / (hi - lo)) * (h - 2 * pad - 4));
  const n = preview.series.length;
  let marks: React.ReactNode;
  if (preview.kind === 'parts') {
    const vals = preview.series[0].filter((v) => v > 0);
    const total = vals.reduce((a, b) => a + b, 0) || 1;
    const r = h / 2 - 4;
    const starts = vals.map((_, i) => -Math.PI / 2 + (vals.slice(0, i).reduce((x, y) => x + y, 0) / total) * 2 * Math.PI);
    marks = vals.map((v, i) => {
      const a0 = starts[i];
      const a1 = a0 + (v / total) * 2 * Math.PI;
      const large = a1 - a0 > Math.PI ? 1 : 0;
      const cx = w / 2;
      const cy = h / 2;
      const d = `M${cx} ${cy}L${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)}A${r} ${r} 0 ${large} 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)}Z`;
      return <path key={i} d={d} fill={INK[i % INK.length]} />;
    });
    return (
      <svg className="thumb" viewBox={`0 0 ${w} ${h}`} aria-hidden>
        {marks}
      </svg>
    );
  }
  if (preview.kind === 'xy' || preview.kind === 'survival') {
    // XY rows come in X order: points with a light line through them read as both curves and scatter.
    marks = preview.series.map((s, i) => {
      const step = (w - pad - 6) / Math.max(1, s.length - 1);
      const pts = s.map((v, j) => [pad + 3 + j * step, y(v)] as const);
      return (
        <g key={i}>
          <path d={`M${pts.map(([px, py]) => `${px.toFixed(1)} ${py.toFixed(1)}`).join('L')}`} fill="none" stroke={INK[i % INK.length]} strokeWidth="1" strokeOpacity={preview.kind === 'xy' ? 0.35 : 1} />
          {preview.kind === 'xy' && pts.map(([px, py], j) => <circle key={j} cx={px} cy={py} r="1.5" fill={INK[i % INK.length]} />)}
        </g>
      );
    });
  } else if (preview.kind === 'grouped' || preview.kind === 'contingency') {
    const bars = preview.series.flatMap((s, i) => s.slice(0, 4).map((v, j) => ({ v, i, j })));
    const bw = (w - pad - 6) / Math.max(1, bars.length) - 1;
    marks = bars.map((b, k) => <rect key={k} x={pad + 3 + k * (bw + 1)} y={y(Math.max(b.v, lo))} width={bw} height={h - pad - y(Math.max(b.v, lo))} fill={INK[b.i % INK.length]} />);
  } else {
    const colW = (w - pad - 4) / n;
    marks = preview.series.map((s, i) =>
      s.map((v, j) => <circle key={`${i}-${j}`} cx={pad + 4 + i * colW + colW / 2 + ((j % 3) - 1) * 2.5} cy={y(v)} r="1.6" fill={INK[i % INK.length]} />),
    );
  }
  return (
    <svg className="thumb" viewBox={`0 0 ${w} ${h}`} aria-hidden>
      {axis}
      {marks}
    </svg>
  );
}

function KindGlyph({ k }: { k: TableKind }) {
  const s = 'var(--nav-fg)';
  const a = 'var(--nav-active-icon)';
  const grid = (
    <>
      <rect x="3" y="4" width="26" height="18" fill="none" stroke={s} strokeOpacity=".55" />
      <path d="M3 10h26M3 16h26M12 4v18M21 4v18" stroke={s} strokeOpacity=".55" />
    </>
  );
  const body: Record<TableKind, React.ReactNode> = {
    xy: (
      <>
        <path d="M4 3v20h26" fill="none" stroke={s} strokeOpacity=".55" />
        <path d="M6 20C14 20 14 6 28 6" fill="none" stroke={s} strokeWidth="1.5" />
        <circle cx="11" cy="17" r="1.6" fill={a} />
        <circle cx="19" cy="9" r="1.6" fill={a} />
      </>
    ),
    column: (
      <>
        <path d="M4 3v20h26" fill="none" stroke={s} strokeOpacity=".55" />
        {[9, 11, 13, 16].map((y, i) => <circle key={i} cx={10 + (i % 2) * 2} cy={y} r="1.4" fill={s} />)}
        {[7, 9, 6, 11].map((y, i) => <circle key={i} cx={21 + (i % 2) * 2} cy={y} r="1.4" fill={a} />)}
      </>
    ),
    grouped: (
      <>
        <path d="M4 3v20h26" fill="none" stroke={s} strokeOpacity=".55" />
        <rect x="8" y="12" width="4" height="11" fill={s} />
        <rect x="12" y="8" width="4" height="15" fill={a} />
        <rect x="19" y="14" width="4" height="9" fill={s} />
        <rect x="23" y="6" width="4" height="17" fill={a} />
      </>
    ),
    contingency: grid,
    survival: (
      <>
        <path d="M4 3v20h26" fill="none" stroke={s} strokeOpacity=".55" />
        <path d="M5 6h6v4h6v5h6v4h6" fill="none" stroke={s} strokeWidth="1.5" />
        <path d="M5 6h9v2h7v3h8" fill="none" stroke={a} strokeWidth="1.5" />
      </>
    ),
    parts: (
      <>
        <circle cx="16" cy="13" r="9" fill={s} fillOpacity=".55" />
        <path d="M16 13V4A9 9 0 0 1 24.5 16Z" fill={a} />
      </>
    ),
    multi: grid,
    nested: (
      <>
        {grid}
        <circle cx="7.5" cy="7" r="1.6" fill={a} />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 32 26" width="32" height="26" aria-hidden>
      {body[k]}
    </svg>
  );
}

function when(t: number): string {
  const mins = Math.round((Date.now() - t) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const d = new Date(t);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}

function plural(n: number, one: string) {
  return `${n} ${one}${n === 1 ? '' : 's'}`;
}

function EntryChip({ e }: { e: LibraryEntry }) {
  if (e.file && !e.file.dirty)
    return (
      <span className="save-chip ok" title={e.file.handle ? `Every change is in ${e.file.name}` : `Same as ${e.file.name}`}>
        {e.file.handle ? `Saved to ${e.file.name}` : `Matches ${e.file.name}`}
      </span>
    );
  if (e.file)
    return (
      <span className="save-chip warn" title={`Changes since ${e.file.name} are kept in this browser`}>
        Unsaved changes
      </span>
    );
  return (
    <span className="save-chip" title="Kept in this browser. Open it and use Save to keep a file too.">
      In this browser only
    </span>
  );
}

type Featured = { ex: Example; tables: DataTable[] | null; xml: string | null };

function useFeatured(): Featured[] {
  const picks = [...EXAMPLES.filter((e) => FEATURED.includes(e.id)), ...EXAMPLES.filter((e) => e.kind === 'xy').slice(0, FEATURED_XY)];
  const [loaded, setLoaded] = useState<Record<string, { tables: DataTable[]; xml: string }>>({});
  useEffect(() => {
    let live = true;
    for (const ex of picks)
      fetch(exampleFileUrl(ex))
        .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
        .then((xml) => live && setLoaded((m) => ({ ...m, [ex.id]: { xml, tables: importPzfx(xml).tables } })))
        .catch(() => {});
    return () => {
      live = false;
    };
    // The featured list is fixed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return picks.map((ex) => ({ ex, tables: loaded[ex.id]?.tables ?? null, xml: loaded[ex.id]?.xml ?? null }));
}

interface Props {
  /** The project that stays open behind the start screen, when it was reached with Home. */
  resume?: { title: string; sheet: string; preview?: DataTable };
  onNewTable: (kind: TableKind) => void;
  onExamples: () => void;
  onInstallHelp: () => void;
}

/**
 * The start screen: new project by table type, recent projects kept in this
 * browser, and real example data to try. Files dropped anywhere on it open.
 */
export function Welcome({ resume, onNewTable, onExamples, onInstallHelp }: Props) {
  const openId = useStore((s) => s.projectId);
  const back = () => useUI.getState().setHome(false);
  // Esc goes back to the open project, as long as no dialog or menu is taking the key.
  useEffect(() => {
    if (!resume) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role="dialog"], [role="menu"]')) back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [resume]);
  const entries = useLibrary((l) => l.entries);
  const toast = useUI((u) => u.toast);
  const featured = useFeatured();
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? entries : entries.slice(0, 6);
  const installed = isInstalled();
  const input = useRef<HTMLInputElement>(null);
  const pick = () => void openWithPicker(() => input.current?.click());

  function rowMenu(e: LibraryEntry): MenuSource {
    return [
      { label: 'Open', primary: true, run: () => void openLibraryProject(e.id) },
      { label: 'Duplicate', run: () => void duplicateLibraryProject(e.id) },
      SEP,
      {
        label: 'Delete from this browser…',
        run: () => {
          const file = e.file ? ` Your file ${e.file.name} on this computer is not affected.` : ' It has no file on this computer, so it will be gone.';
          if (confirm(`Delete “${e.title}” from this browser?${file}`)) void deleteLibraryProject(e.id).then(() => toast(`Deleted ${e.title}.`));
        },
      },
    ];
  }

  return (
    <div className="welcome-app">
      <header className="welcome-bar">
        <div className="brand" title={APP_NAME}>
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
            <rect x="1" y="1" width="20" height="20" rx="5" fill="#1E1C3B" />
            <path d="M5.5 15.5V6.5M5.5 15.5h11" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="9" cy="12" r="1.5" fill="#D23F74" />
            <circle cx="12.5" cy="9.5" r="1.5" fill="#fff" />
            <circle cx="15.5" cy="7" r="1.5" fill="#D23F74" />
          </svg>
          <span>{APP_NAME}</span>
        </div>
        <span className="spacer" />
        <button className="btn ghost" onClick={pick}>
          <IconOpen /> Open file
        </button>
        {!installed && (
          <button className="btn ghost" onClick={async () => (await install()) === 'help' && onInstallHelp()}>
            <IconInstall /> Install app
          </button>
        )}
      </header>

      <div className="welcome">
        <aside className="welcome-kinds" aria-label="New project">
          <h2>New project</h2>
          <p>Pick the kind of data you have.</p>
          <ul>
            {KINDS.map((k) => (
              <li key={k.k}>
                <button className="kind-btn" onClick={() => onNewTable(k.k)}>
                  <KindGlyph k={k.k} />
                  <span>
                    <b>{k.name}</b>
                    <small>{k.use}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="welcome-foot">
            Projects stay in this browser and are saved as you work. Nothing is uploaded.
            {entries.length > 0 && (
              <>
                {' '}
                <button className="linkish" onClick={() => void backUpAllProjects().then((n) => toast(`Downloaded ${plural(n, 'project')} in one zip file.`))}>
                  Back up all projects
                </button>
              </>
            )}
          </p>
        </aside>

        <main className="welcome-main">
          {resume && (
            <div className="resume">
              <Thumb preview={resume.preview ? tablePreview(resume.preview, 14) : null} />
              <span className="resume-name">
                <b>Continue {resume.title}</b>
                <small>{resume.sheet ? `You were on ${resume.sheet}` : 'Still open'}</small>
              </span>
              <button className="btn primary" onClick={back} autoFocus>
                Back to the project
              </button>
            </div>
          )}
          <div className="welcome-head">
            <div>
              <h1>{entries.length ? 'Welcome back' : `Welcome to ${APP_NAME}`}</h1>
              <p>{entries.length ? 'Pick up where you left off, or start something new.' : 'Free graphing and statistics for scientists. Start with your own data or open an example.'}</p>
            </div>
            <div className="drop-hint">
              <span>Drop an {APP_NAME} project, a CSV or an Excel file anywhere</span>
              <button className="btn ghost" onClick={pick}>
                Open file
              </button>
            </div>
          </div>

          <section aria-labelledby="recent-h">
            <div className="welcome-sec">
              <h2 id="recent-h">Recent projects</h2>
              {entries.length > 0 && <span>{plural(entries.length, 'project')} in this browser</span>}
              {entries.length > 6 && (
                <button className="linkish" onClick={() => setShowAll((v) => !v)}>
                  {showAll ? 'Show fewer' : 'Show all'}
                </button>
              )}
            </div>
            {entries.length ? (
              <ul className="recent-list">
                {shown.map((e) => (
                  <li key={e.id} onContextMenu={menuHandler(e.title, () => rowMenu(e))}>
                    <button className="recent-row" onClick={() => (e.id === openId ? back() : void openLibraryProject(e.id))}>
                      <Thumb preview={e.preview} />
                      <span className="recent-name">
                        <b>{e.title}</b>
                        <small>
                          {[plural(e.tables, 'table'), e.graphs ? plural(e.graphs, 'graph') : '', e.layouts ? plural(e.layouts, 'layout') : ''].filter(Boolean).join(', ')}
                        </small>
                      </span>
                      <EntryChip e={e} />
                      <span className="recent-when">{when(e.updatedAt)}</span>
                    </button>
                    <button
                      className="recent-more"
                      aria-label={`More for ${e.title}`}
                      aria-haspopup="menu"
                      onClick={(ev) => {
                        const r = ev.currentTarget.getBoundingClientRect();
                        useMenu.getState().show(r.right - 200, r.bottom + 4, tidy(rowMenu(e)), e.title, ev.currentTarget);
                      }}
                    >
                      ⋯
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="recent-empty">Your projects will show up here.</p>
            )}
          </section>

          <section aria-labelledby="ex-h">
            <div className="welcome-sec">
              <h2 id="ex-h">Try an example</h2>
              <span>Real data shared openly by researchers</span>
              <button className="linkish" onClick={onExamples}>
                All {EXAMPLES.length} examples
              </button>
            </div>
            <ul className="ex-cards">
              {featured.map(({ ex, tables, xml }) => (
                <li key={ex.id}>
                  <button
                    className="ex-card"
                    disabled={!xml}
                    onClick={() => xml && void openExample(ex, xml).then((n) => toast(`Opened ${ex.title}: ${plural(n, 'data table')}. Data by ${ex.author}, ${ex.license} license.`))}
                  >
                    {tables?.[0] ? <Thumb preview={tablePreview(tables[0], 14)} w={170} h={70} /> : <span className="thumb ex-loading" />}
                    <b>{ex.title}</b>
                    <small>{ex.tryThis.split('.')[0]}.</small>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </main>
      </div>
      <input
        ref={input}
        type="file"
        accept={OPEN_ACCEPT}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void openAndReport(f);
          e.target.value = '';
        }}
      />
    </div>
  );
}
