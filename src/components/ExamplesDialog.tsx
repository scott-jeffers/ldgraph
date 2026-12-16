import { useEffect, useState } from 'react';
import { Modal } from './Modal';
import { EXAMPLES, CORPUS_URL, assetUrl, exampleFileUrl, type Example } from '../examples';
import { importPzfx } from '../io/pzfx';
import { newGraph } from '../model/factory';
import { useStore } from '../model/store';
import { useUI } from '../model/ui';
import { GraphSVG } from '../graph/GraphSVG';
import { openExample } from '../io/openExample';
import type { DataTable } from '../model/types';

type Loaded = { xml: string; tables: DataTable[] } | { error: string };

// Parsed files are kept for the session so moving between examples is instant.
const cache = new Map<string, Promise<Loaded>>();

function load(e: Example): Promise<Loaded> {
  let p = cache.get(e.id);
  if (!p) {
    p = fetch(exampleFileUrl(e))
      .then((r) => {
        if (!r.ok) throw new Error(`The example file could not be loaded (${r.status}).`);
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
function previewGraph(t: DataTable, title: string) {
  const g = newGraph(t);
  if (!t.name.trim() || /^(data|table)\s*\d*$/i.test(t.name.trim())) g.options.title = title;
  if (g.options.style === 'scatter') g.options.yFromZero = false;
  return g;
}

const GROUPS: { kind: Example['kind']; label: string }[] = [
  { kind: 'column', label: 'Column tables' },
  { kind: 'xy', label: 'XY tables' },
];

export function ExamplesDialog({ onClose }: { onClose: () => void }) {
  const [id, setId] = useState(EXAMPLES[0].id);
  const [loaded, setLoaded] = useState<Record<string, Loaded>>({});
  const importTables = useStore((s) => s.importTables);
  const toast = useUI((s) => s.toast);
  const ex = EXAMPLES.find((e) => e.id === id)!;
  const got = loaded[id];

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
      void openExample(ex, got.xml).then((n) => toast(`Opened ${ex.title}: ${n} data table${n > 1 ? 's' : ''}. Data by ${ex.author}, ${ex.license} license.`));
      onClose();
      return;
    }
    // Parse again so every table gets fresh ids, and the same example can be added twice.
    const tables = importPzfx(got.xml).tables.map((t) => ({
      ...t,
      credit: { example: ex.title, author: ex.author, license: ex.license, licenseFile: ex.licenseFile, sourceUrl: ex.sourceUrl },
    }));
    importTables(tables);
    toast(`Added ${ex.title}: ${tables.length} data table${tables.length > 1 ? 's' : ''}. Data by ${ex.author}, ${ex.license} license.`);
    onClose();
  }

  const preview = got && 'tables' in got ? got.tables[0] : undefined;

  return (
    <Modal
      wide
      title="Examples"
      onClose={onClose}
      footer={
        <>
          <span className="ex-foot">
            Real data shared openly by researchers. <a href={CORPUS_URL} target="_blank" rel="noreferrer">See the whole collection</a>
          </span>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={add} disabled={!got || 'error' in got}>
            {projectOpen ? 'Add to project' : 'Open example'}
          </button>
        </>
      }
    >
      <div className="ex">
        <div className="ex-list" role="listbox" aria-label="Examples">
          {GROUPS.map((g) => (
            <div key={g.kind} role="group" aria-label={g.label}>
              <p className="ex-group">{g.label}</p>
              {EXAMPLES.filter((e) => e.kind === g.kind).map((e) => (
                <button key={e.id} role="option" aria-selected={e.id === id} className={`ex-item${e.id === id ? ' on' : ''}`} onClick={() => setId(e.id)} onDoubleClick={add}>
                  {e.title}
                </button>
              ))}
            </div>
          ))}
        </div>
        <div className="ex-detail">
          <figure className="ex-slide" aria-live="polite">
            {preview ? (
              <GraphSVG table={preview} graph={previewGraph(preview, ex.title)} />
            ) : (
              <span className="ex-wait">{got && 'error' in got ? got.error : 'Loading the data…'}</span>
            )}
          </figure>
          <h3>{ex.title}</h3>
          <p>{ex.description}</p>
          <p className="ex-try">
            <strong>Try this:</strong> {ex.tryThis}
          </p>
          {got && 'tables' in got && got.tables.length > 1 && (
            <details className="ex-tables">
              <summary>{got.tables.length} data tables</summary>
              <ul>
                {got.tables.map((t) => (
                  <li key={t.id}>{t.name}</li>
                ))}
              </ul>
            </details>
          )}
          <dl className="ex-credit">
            <dt>Data by</dt>
            <dd>{ex.author}</dd>
            <dt>License</dt>
            <dd>
              <a href={assetUrl(ex.licenseFile)} target="_blank" rel="noreferrer">
                {ex.license}
              </a>
            </dd>
            <dt>Source</dt>
            <dd>
              <a href={ex.sourceUrl} target="_blank" rel="noreferrer">
                Original file on GitHub
              </a>
            </dd>
          </dl>
        </div>
      </div>
    </Modal>
  );
}
