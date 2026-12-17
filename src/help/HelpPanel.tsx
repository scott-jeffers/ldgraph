import { useEffect, useMemo, useRef, useState } from 'react';
import { useHelp } from './state';
import { TOPICS, searchTopics, topicById, type HelpGroup, type HelpTopic } from './topics';
import { assumptionChecks, type Check } from './checks';
import { useStore } from '../model/store';
import { analysisDef } from '../analysis/registry';
import { useTour } from '../components/tourState';
import { useLearn } from '../learn/learnState';
import { localTopic, useHelpTexts } from './localized';
import { msg, t as tr, useLang, useT } from '../i18n';
import './HelpPanel.css';

const GROUPS: HelpGroup[] = ['Start here', 'Analyses', 'Ideas', 'Data tables', 'Graphs and layouts'];
const STATUS_WORD: Record<Check['status'], string> = { ok: msg('Looks fine'), warn: msg('Check'), judge: msg('Your call') };
const GROUP_NAME: Record<HelpGroup, string> = { 'Start here': msg('Start here'), Analyses: msg('Analyses'), Ideas: msg('Ideas'), 'Data tables': msg('Data tables'), 'Graphs and layouts': msg('Graphs and layouts') };

/**
 * Help, in a panel at the right edge that sits over the sheet without moving it. Opens with
 * F1, the ? button in the navigator, or About this test on a results sheet, where it also
 * checks the analysis's assumptions against the data.
 */
export function HelpPanel() {
  const { open, topicId, analysisId, go, close, toggle } = useHelp();
  useT();
  const texts = useHelpTexts();
  const loc = (t: HelpTopic) => localTopic(t, texts);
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

  const found = topicId ? topicById(topicId) : undefined;
  const topic = found && loc(found);
  if (!open) return null;

  return (
    <aside className="help" ref={panel} aria-label={tr('Help')}>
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
            placeholder={tr('Search help: tests, graphs, ideas')}
            aria-label={tr('Search help')}
            onChange={(e) => {
              setQ(e.target.value);
              go(null);
            }}
          />
        </div>
        <button className="help-close" onClick={close} aria-label={tr('Close help')} title={tr('Close help (F1)')}>
          ×
        </button>
      </header>
      <div className="help-body">
        {topic ? <TopicPage topic={topic} analysisId={analysisId} onBack={() => go(null)} onGo={go} loc={loc} /> : <TopicList q={q} onGo={go} loc={loc} />}
      </div>
    </aside>
  );
}

function TopicList({ q, onGo, loc }: { q: string; onGo: (id: string) => void; loc: (t: HelpTopic) => HelpTopic }) {
  // loc changes with the language, and with it the search.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const found = useMemo(() => searchTopics(q, loc), [q, loc]);
  if (q.trim()) {
    return found.length ? (
      <ul className="help-list" aria-label={tr('Search results')}>
        {found.map((t) => (
          <TopicLink key={t.id} t={loc(t)} onGo={onGo} />
        ))}
      </ul>
    ) : (
      <p className="help-empty">{tr('Nothing matches “{q}”. Try a test name, such as t test, or an idea, such as P value.', { q: q.trim() })}</p>
    );
  }
  return (
    <>
      {GROUPS.map((g) => (
        <section key={g} className="help-group">
          <h2>{tr(GROUP_NAME[g])}</h2>
          <ul className="help-list">
            {TOPICS.filter((t) => t.group === g).map((t) => (
              <TopicLink key={t.id} t={loc(t)} onGo={onGo} />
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

function TopicPage({ topic, analysisId, onBack, onGo, loc }: { topic: HelpTopic; analysisId: string | null; onBack: () => void; onGo: (id: string) => void; loc: (t: HelpTopic) => HelpTopic }) {
  const project = useStore((s) => s.project);
  const analysis = analysisId ? project.analyses.find((a) => a.id === analysisId && a.type === topic.analysis) : undefined;
  const table = analysis ? project.tables.find((t) => t.id === analysis.tableId) : undefined;
  const lang = useLang((l) => l.lang);
  // Labels come out in the chosen language; the topic's own checks are matched to their translations.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const checks = useMemo(() => (analysis ? assumptionChecks(analysis, table) : []), [analysis, table, lang]);
  const english = topicById(topic.id);
  const label = (c: string) => {
    const i = english?.checks?.indexOf(c) ?? -1;
    return i >= 0 && topic.checks?.[i] ? topic.checks[i] : c;
  };

  return (
    <article className="help-topic">
      <button className="help-back" onClick={onBack}>
        ‹ {tr('All help')}
      </button>
      <h1>{topic.title}</h1>
      <p className="help-summary">{topic.summary}</p>

      {analysis && checks.length > 0 && (
        <section className="help-checks" aria-label={tr('Checks on your data')}>
          <h2>{tr('Checks for {name}', { name: analysis.name })}</h2>
          <ul>
            {checks.map((c) => (
              <li key={c.label}>
                <span className={`chip ${c.status}`}>{tr(STATUS_WORD[c.status])}</span>
                <span>
                  <b>{label(c.label)}</b>
                  {c.detail && <span className="help-detail">{c.detail}</span>}
                  {c.suggest && c.status === 'warn' && table && (
                    <button className="linkish" onClick={() => onGo(`analysis-${c.suggest}`)}>
                      {tr('About {name}', { name: tr(analysisDef(c.suggest as never, table.kind).name) })}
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
            title={useStore.getState().projectId ? undefined : tr('Open or start a project first')}
            onClick={() => {
              useHelp.getState().close();
              useTour.getState().start();
            }}
          >
            {tr('Take the four-step tour')}
          </button>{' '}
          <button
            className="linkish"
            onClick={() => {
              useHelp.getState().close();
              useLearn.getState().show();
            }}
          >
            {tr('Walkthroughs that wait for you')}
          </button>
        </p>
      )}

      {!analysis && topic.checks && (
        <>
          <h2>{tr('Before you trust the result')}</h2>
          <ul className="help-bullets">
            {topic.checks.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </>
      )}

      {topic.defaults && (
        <>
          <h2>{tr('Defaults {app} uses', { app: 'LDGraph' })}</h2>
          <p>{topic.defaults}</p>
        </>
      )}

      {topic.cite && (
        <>
          <h2>{tr('Method')}</h2>
          <ul className="help-cite">
            {topic.cite.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </>
      )}

      {topic.related && (
        <>
          <h2>{tr('Read next')}</h2>
          <ul className="help-related">
            {topic.related.map((id) => {
              const found = topicById(id);
              const r = found && loc(found);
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
          {tr('Open this page on the documentation site')}
        </a>
      </p>
    </article>
  );
}
