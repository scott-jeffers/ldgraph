import { useEffect, useLayoutEffect, useState } from 'react';
import { useStore } from '../model/store';
import { seen, useTour } from './tourState';
import { useLearn } from '../learn/learnState';
import { formFactor } from '../ui/formFactor';
import './Tour.css';
import { msg, t, useT } from '../i18n';
import { APP_NAME } from '../brand';

/**
 * A short first-run walkthrough of the four moves that matter: the table, Analyze, graphs
 * and the navigator. Offered once, the first time a project with a table is open, and
 * never forced. It can be replayed from Help.
 */

interface Step {
  target: string;
  title: string;
  text: string;
}

const STEPS: Step[] = [
  { target: '.grid', title: msg('Your data'), text: msg('Each column is a data set. Type or paste values, right-click for more, and press Ctrl+F to find a value.') },
  { target: '.family-tabs [title="Analyze this table"]', title: msg('Ask a question of the data'), text: msg('Analyze lists the tests that fit this table. Not sure which? Choose Help me choose. Results update when the data change.') },
  { target: '.family-tabs [title="Make another graph of this table"]', title: msg('Graph it'), text: msg('Pick a style from the previews. Click any part of a graph to select and format it, or drag it to move it.') },
  { target: '.navigator', title: msg('Everything in one place'), text: msg('Each table keeps its results and graphs underneath it. Press Ctrl+K to jump anywhere, and F1 for help on any test.') },
];

export function Tour() {
  const { step, offer, set, dismiss } = useTour();
  // Not over a shared project someone is only viewing: the tour teaches editing.
  const hasTable = useStore((s) => s.projectId !== null && !s.viewOnly && s.current.kind === 'table');
  const [box, setBox] = useState<DOMRect | null>(null);
  useT();

  // Offer the tour once, the first time a table is on screen.
  useEffect(() => {
    // Not offered on phones: the steps point at desktop controls, and the card would cover the table.
    if (hasTable && !seen() && step === null && !offer && formFactor() !== 'phone') {
      const t = setTimeout(() => useTour.setState({ offer: true }), 600);
      return () => clearTimeout(t);
    }
  }, [hasTable, step, offer]);

  const s = step !== null ? STEPS[step] : null;
  useLayoutEffect(() => {
    if (!s) return;
    const measure = () => setBox(document.querySelector(s.target)?.getBoundingClientRect() ?? null);
    measure();
    window.addEventListener('resize', measure);
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    return () => {
      window.removeEventListener('resize', measure);
      ro.disconnect();
    };
  }, [s]);

  useEffect(() => {
    if (step === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
      else if (e.key === 'ArrowRight') set(step < STEPS.length - 1 ? step + 1 : step);
      else if (e.key === 'ArrowLeft') set(step > 0 ? step - 1 : step);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, set, dismiss]);

  if (offer && step === null) {
    return (
      <div className="tour-offer" role="dialog" aria-label={t('Take the tour')}>
        <b>{t('New to {app}?', { app: APP_NAME })}</b>
        <p>{t('Learn by doing: short walkthroughs that wait for you to do each step, or a one-minute look around.')}</p>
        <div className="tour-actions">
          <button className="tour-btn" onClick={dismiss}>
            {t('Not now')}
          </button>
          <button className="tour-btn" onClick={() => useTour.getState().start()}>
            {t('Look around')}
          </button>
          <button
            className="tour-btn pri"
            onClick={() => {
              dismiss();
              useLearn.getState().show();
            }}
            autoFocus
          >
            {t('Show walkthroughs')}
          </button>
        </div>
      </div>
    );
  }
  if (!s) return null;

  const pad = 6;
  const hole = box && { left: box.left - pad, top: box.top - pad, width: box.width + pad * 2, height: box.height + pad * 2 };
  // The card sits beside the highlighted part: below it when there's room, otherwise to its left or right.
  const cardW = 320;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let left = 16;
  let top = 16;
  if (hole) {
    const below = hole.top + hole.height + 12;
    if (hole.height < vh * 0.5 && below + 190 < vh) {
      top = below;
      left = Math.min(Math.max(16, hole.left), vw - cardW - 16);
    } else {
      top = Math.min(Math.max(16, hole.top + 24), vh - 220);
      left = hole.left + hole.width + 16 + cardW < vw ? hole.left + hole.width + 16 : Math.max(16, hole.left - cardW - 16);
    }
  }

  return (
    <div className="tour" role="dialog" aria-modal="false" aria-label={t('Tour, step {i} of {n}: {title}', { i: step! + 1, n: STEPS.length, title: t(s.title) })}>
      {hole ? <div className="tour-hole" style={hole} /> : <div className="tour-dim" />}
      <div className="tour-card" style={{ left, top, width: cardW }}>
        <span className="tour-count">
          {t('Step {i} of {n}', { i: step! + 1, n: STEPS.length })}
        </span>
        <h2>{t(s.title)}</h2>
        <p>{t(s.text)}</p>
        <div className="tour-actions">
          <span className="tour-dots" aria-hidden>
            {STEPS.map((_, i) => (
              <i key={i} className={i === step ? 'on' : ''} />
            ))}
          </span>
          <button className="tour-btn" onClick={dismiss}>
            {step === STEPS.length - 1 ? t('Close') : t('Skip')}
          </button>
          {step! > 0 && (
            <button className="tour-btn" onClick={() => set(step! - 1)}>
              {t('Back')}
            </button>
          )}
          {step! < STEPS.length - 1 ? (
            <button className="tour-btn pri" onClick={() => set(step! + 1)} autoFocus>
              {t('Next')}
            </button>
          ) : (
            <button className="tour-btn pri" onClick={dismiss} autoFocus>
              {t('Done')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
