import { useEffect, useMemo, useRef, useState } from 'react';
import { useHelp } from './state';
import { TOPICS, searchTopics, topicById, type HelpGroup, type HelpTopic } from './topics';
import { assumptionChecks, type Check } from './checks';
import { useStore } from '../model/store';
import { analysisDef } from '../analysis/registry';
import { useTour } from '../components/tourState';
import './HelpPanel.css';

const GROUPS: HelpGroup[] = ['Start here', 'Analyses', 'Ideas', 'Data tables', 'Graphs and layouts'];
const STATUS_WORD: Record<Check['status'], string> = { ok: 'Looks fine', warn: 'Check', judge: 'Your call' };

/**
 * Help, in a panel at the right edge that sits over the sheet without moving it. Opens with
 * F1, the ? button in the navigator, or About this test on a results sheet, where it also
 * checks the analysis's assumptions against the data.
 */
export function HelpPanel() {
  const { open, topicId, analysisId, go, close, toggle } = useHelp();
  const [q, setQ] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault();
        toggle();
      } else if (e.key === 'Escape' && useHelp.getState().open && panel.current?.contains(document.activeElement)) {
        close();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle, close]);

  useEffect(() => {
    if (open && !topicId) search.current?.focus();
  }, [open, topicId]);

  useEffect(() => {
    panel.current?.querySelector('.help-body')?.scrollTo(0, 0);
  }, [topicId]);

  const topic = topicId ? topicById(topicId) : undefined;
  if (!open) return null;

  return (
    <aside className="help" ref={panel} aria-label="Help">
      <header className="help-head">
        <div className="help-search">
          <svg viewBox="0 0 16 16" aria-hidden>
            <circle cx="7" cy="7" r="4.5" />
            <path d="m10.5 10.5 3 3" />
          </svg>
          <input
            ref={search}
            type="search"
            value={q}
            placeholder="Search help: tests, graphs, ideas"
            aria-label="Search help"
            onChange={(e) => {
              setQ(e.target.value);
              go(null);
            }}
          />
        </div>
        <button className="help-close" onClick={close} aria-label="Close help" title="Close help (F1)">
          ×
        </button>
      </header>
      <div className="help-body">
        {topic ? <TopicPage topic={topic} analysisId={analysisId} onBack={() => go(null)} onGo={go} /> : <TopicList q={q} onGo={go} />}
      </div>
    </aside>
  );
}

function TopicList({ q, onGo }: { q: string; onGo: (id: string) => void }) {
  const found = useMemo(() => searchTopics(q), [q]);
  if (q.trim()) {
    return found.length ? (
      <ul className="help-list" aria-label="Search results">
        {found.map((t) => (
          <TopicLink key={t.id} t={t} onGo={onGo} />
        ))}
      </ul>
    ) : (
      <p className="help-empty">Nothing matches “{q.trim()}”. Try a test name, such as t test, or an idea, such as P value.</p>
    );
  }
  return (
    <>
      {GROUPS.map((g) => (
        <section key={g} className="help-group">
          <h2>{g}</h2>
          <ul className="help-list">
            {TOPICS.filter((t) => t.group === g).map((t) => (
              <TopicLink key={t.id} t={t} onGo={onGo} />
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function TopicLink({ t, onGo }: { t: HelpTopic; onGo: (id: string) => void }) {
  return (
    <li>
      <button onClick={() => onGo(t.id)}>
        <b>{t.title}</b>
        <span>{t.summary}</span>
      </button>
    </li>
  );
}

function TopicPage({ topic, analysisId, onBack, onGo }: { topic: HelpTopic; analysisId: string | null; onBack: () => void; onGo: (id: string) => void }) {
  const project = useStore((s) => s.project);
  const analysis = analysisId ? project.analyses.find((a) => a.id === analysisId && a.type === topic.analysis) : undefined;
  const table = analysis ? project.tables.find((t) => t.id === analysis.tableId) : undefined;
  const checks = useMemo(() => (analysis ? assumptionChecks(analysis, table) : []), [analysis, table]);

  return (
    <article className="help-topic">
      <button className="help-back" onClick={onBack}>
        ‹ All help
      </button>
      <h1>{topic.title}</h1>
      <p className="help-summary">{topic.summary}</p>

      {analysis && checks.length > 0 && (
        <section className="help-checks" aria-label="Checks on your data">
          <h2>Checks for {analysis.name}</h2>
          <ul>
            {checks.map((c) => (
              <li key={c.label}>
                <span className={`chip ${c.status}`}>{STATUS_WORD[c.status]}</span>
                <span>
                  <b>{c.label}</b>
                  {c.detail && <span className="help-detail">{c.detail}</span>}
                  {c.suggest && c.status === 'warn' && table && (
                    <button className="linkish" onClick={() => onGo(`analysis-${c.suggest}`)}>
                      About {analysisDef(c.suggest as never, table.kind).name}
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {topic.body?.map((p, i) => <p key={i}>{p}</p>)}
      {topic.id === 'start' && (
        <p>
          <button
            className="linkish"
            disabled={!useStore.getState().projectId}
            title={useStore.getState().projectId ? undefined : 'Open or start a project first'}
            onClick={() => {
              useHelp.getState().close();
              useTour.getState().start();
            }}
          >
            Take the four-step tour
          </button>
        </p>
      )}

      {!analysis && topic.checks && (
        <>
          <h2>Before you trust the result</h2>
          <ul className="help-bullets">
            {topic.checks.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </>
      )}

      {topic.defaults && (
        <>
          <h2>Defaults LDGraph uses</h2>
          <p>{topic.defaults}</p>
        </>
      )}

      {topic.cite && (
        <>
          <h2>Method</h2>
          <ul className="help-cite">
            {topic.cite.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </>
      )}

      {topic.related && (
        <>
          <h2>Read next</h2>
          <ul className="help-related">
            {topic.related.map((id) => {
              const r = topicById(id);
              return r ? (
                <li key={id}>
                  <button className="linkish" onClick={() => onGo(id)}>
                    {r.title}
                  </button>
                </li>
              ) : null;
            })}
          </ul>
        </>
      )}
      <p className="help-web">
        <a href={`${import.meta.env.BASE_URL}docs/${topic.id}.html`} target="_blank" rel="noopener">
          Open this page on the documentation site
        </a>
      </p>
    </article>
  );
}
