import { useEffect, useState } from 'react';
import { Modal } from './Modal';
import { EXAMPLES, CORPUS_URL, assetUrl, exampleFileUrl, type Example } from '../examples';
import { importPzfx } from '../io/pzfx';
import { newGraph } from '../model/factory';
import { useStore } from '../model/store';
import { useUI } from '../model/ui';
import { GraphSVG } from '../graph/GraphSVG';
import { exampleTables, openExample } from '../io/openExample';
import type { DataTable } from '../model/types';
import { KINDS } from '../model/kinds';
import { msg, t, tn } from '../i18n';

type Loaded = { xml: string; tables: DataTable[] } | { error: string };

// Parsed files are kept for the session so moving between examples is instant.
const cache = new Map<string, Promise<Loaded>>();

function load(e: Example): Promise<Loaded> {
  let p = cache.get(e.id);
  if (!p) {
    p = fetch(exampleFileUrl(e))
      .then((r) => {
        if (!r.ok) throw new Error(t('The example file could not be loaded ({status}).', { status: r.status }));
        return r.text();
      })
      .then((xml) => ({ xml, tables: importPzfx(xml).tables }))
      .catch((err: unknown) => {
        cache.delete(e.id);
        return { error: err instanceof Error ? err.message : String(err) };
      });
    cache.set(e.id, p);
  }
  return p;
}

/**
 * The preview graph: the table's default graph, titled with the example's name when the table
 * has only a generic one ("Data 1"), and with a dot plot's Y axis fitted to the data.
 */
function previewGraph(tb: DataTable, title: string) {
  const g = newGraph(tb);
  if (!tb.name.trim() || /^(data|table)\s*\d*$/i.test(tb.name.trim())) g.options.title = title;
  if (g.options.style === 'scatter') g.options.yFromZero = false;
  return g;
}

const GROUPS: { kind: Example['kind']; label: string }[] = [
  { kind: 'column', label: msg('Column tables') },
  { kind: 'xy', label: msg('XY tables') },
  { kind: 'grouped', label: msg('Grouped tables') },
  { kind: 'contingency', label: msg('Contingency tables') },
  { kind: 'survival', label: msg('Survival tables') },
  { kind: 'parts', label: msg('Parts of whole tables') },
  { kind: 'multi', label: msg('Multiple variables tables') },
  { kind: 'nested', label: msg('Nested tables') },
];

/** Whether an example matches typed words, in its title or description, in any order. */
function matches(e: Example, q: string): boolean {
  const hay = `${t(e.title)} ${t(e.description)} ${e.title} ${e.author}`.toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

export function ExamplesDialog({ onClose }: { onClose: () => void }) {
  const [id, setId] = useState(EXAMPLES[0].id);
  const [kind, setKind] = useState<Example['kind'] | 'all'>('all');
  const [query, setQuery] = useState('');
  const shown = EXAMPLES.filter((e) => (kind === 'all' || e.kind === kind) && matches(e, query));
  const kinds = GROUPS.filter((g) => EXAMPLES.some((e) => e.kind === g.kind));
  const [loaded, setLoaded] = useState<Record<string, Loaded>>({});
  const importTables = useStore((s) => s.importTables);
  const toast = useUI((s) => s.toast);
  // The picked example follows the filter: when it is filtered out, the first one shown is picked.
  const ex = shown.find((e) => e.id === id) ?? shown[0] ?? EXAMPLES.find((e) => e.id === id)!;
  const got = loaded[ex.id];

  useEffect(() => {
    let live = true;
    void load(ex).then((r) => live && setLoaded((m) => ({ ...m, [ex.id]: r })));
    return () => {
      live = false;
    };
  }, [ex]);

  // On the start screen an example opens as its own project, even while one is open behind it.
  const onHome = useUI((s) => s.home);
  const projectOpen = useStore((s) => s.projectId !== null) && !onHome;

  function add() {
    if (!got || 'error' in got) return;
    if (!projectOpen) {
      // From the welcome screen, an example opens as a project of its own.
      void openExample(ex, got.xml).then((n) => toast(t('Opened {title}: {tables}. Data by {author}, {license} license.', { title: t(ex.title), tables: tn(n, '{n} data table', '{n} data tables'), author: ex.author, license: ex.license })));
      onClose();
      return;
    }
    // Parse again so every table gets fresh ids, and the same example can be added twice.
    const tables = exampleTables(ex, got.xml);
    importTables(tables);
    toast(t('Added {title}: {tables}. Data by {author}, {license} license.', { title: t(ex.title), tables: tn(tables.length, '{n} data table', '{n} data tables'), author: ex.author, license: ex.license }));
    onClose();
  }

  const preview = got && 'tables' in got ? got.tables[0] : undefined;

  return (
    <Modal
      wide
      title={t('Examples')}
      onClose={onClose}
      footer={
        <>
          <span className="ex-foot">
            {t('Real data shared openly by researchers.')} <a href={CORPUS_URL} target="_blank" rel="noreferrer">{t('See the whole collection')}</a>
          </span>
          <button className="btn ghost" onClick={onClose}>
            {t('Cancel')}
          </button>
          <button className="btn primary" onClick={add} disabled={!got || 'error' in got}>
            {projectOpen ? t('Add to project') : t('Open example')}
          </button>
        </>
      }
    >
      <div className="ex-filters">
        <div className="ex-chips" role="group" aria-label={t('Table type')}>
          <button className={kind === 'all' ? 'on' : ''} aria-pressed={kind === 'all'} onClick={() => setKind('all')}>
            {t('All')} <span>{EXAMPLES.length}</span>
          </button>
          {kinds.map((g) => (
            <button key={g.kind} className={kind === g.kind ? 'on' : ''} aria-pressed={kind === g.kind} onClick={() => setKind(g.kind)}>
              {t(KINDS[g.kind].name)} <span>{EXAMPLES.filter((e) => e.kind === g.kind).length}</span>
            </button>
          ))}
        </div>
        <input
          className="ex-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('Search the examples')}
          aria-label={t('Search the examples')}
        />
      </div>
      <div className="ex">
        <div className="ex-list" role="listbox" aria-label={t('Examples')}>
          {!shown.length && <p className="ex-none">{t('No example matches. Try fewer words or another table type.')}</p>}
          {kinds.map((g) => (
            <div key={g.kind} role="group" aria-label={t(g.label)} hidden={!shown.some((e) => e.kind === g.kind)}>
              <p className="ex-group">{t(g.label)}</p>
              {shown.filter((e) => e.kind === g.kind).map((e) => (
                <button key={e.id} role="option" aria-selected={e.id === ex.id} className={`ex-item${e.id === ex.id ? ' on' : ''}`} onClick={() => setId(e.id)} onDoubleClick={add}>
                  {t(e.title)}
                </button>
              ))}
            </div>
          ))}
        </div>
        <div className="ex-detail">
          <figure className="ex-slide" aria-live="polite">
            {preview ? (
              <GraphSVG table={preview} graph={previewGraph(preview, t(ex.title))} />
            ) : (
              <span className="ex-wait">{got && 'error' in got ? got.error : t('Loading the data…')}</span>
            )}
          </figure>
          <h3>{t(ex.title)}</h3>
          <p>{t(ex.description)}</p>
          <p className="ex-try">
            <strong>{t('Try this:')}</strong> {t(ex.tryThis)}
          </p>
          {got && 'tables' in got && got.tables.length > 1 && (
            <details className="ex-tables">
              <summary>{tn(got.tables.length, '{n} data table', '{n} data tables')}</summary>
              <ul>
                {got.tables.map((tb) => (
                  <li key={tb.id}>{tb.name}</li>
                ))}
              </ul>
            </details>
          )}
          <dl className="ex-credit">
            <dt>{t('Data by')}</dt>
            <dd>{ex.author}</dd>
            <dt>{t('License')}</dt>
            <dd>
              <a href={assetUrl(ex.licenseFile)} target="_blank" rel="noreferrer">
                {ex.license}
              </a>
            </dd>
            <dt>{t('Source')}</dt>
            <dd>
              <a href={ex.sourceUrl} target="_blank" rel="noreferrer">
                {ex.sourceUrl.startsWith('https://github.com/') ? t('Original file on GitHub') : t('Original data set')}
              </a>
            </dd>
          </dl>
        </div>
      </div>
    </Modal>
  );
}
