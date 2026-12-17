import { useMemo, useState } from 'react';
import { Modal } from './Modal';
import { useStore } from '../model/store';
import { useUI } from '../model/ui';
import { newTable } from '../model/factory';
import { cohensF, detectable, power, sampleSize, spreadFor, type PowerInput, type PowerTest } from '../stats/power';
import { fmt } from '../stats/format';
import { msg, t } from '../i18n';
import { openHelp } from '../help/state';

/** Sample size and power for planning an experiment: no data table needed. */

const TESTS: { v: PowerTest; name: string; note: string }[] = [
  { v: 'ttest', name: msg('Compare two groups (unpaired t test)'), note: msg('Different subjects in each group.') },
  { v: 'paired', name: msg('Before and after, or matched pairs (paired t test)'), note: msg('Each subject measured twice, or one sample against a fixed value.') },
  { v: 'anova', name: msg('Compare three or more groups (one-way ANOVA)'), note: msg('Enter the group means you expect.') },
  { v: 'proportions', name: msg('Compare two proportions (chi-square)'), note: msg('Yes/no outcomes, such as the share of animals that respond.') },
  { v: 'correlation', name: msg('Detect a correlation'), note: msg('Pearson r between two measurements on each subject.') },
  { v: 'logrank', name: msg('Compare survival (log-rank test)'), note: msg('Time to an event in two groups, as a hazard ratio.') },
];

type Solve = 'n' | 'power' | 'effect';

/** Messages the statistics module throws, listed so the dictionaries carry them. */
msg('No sample size reaches that power: the effect may be zero.');
msg('Even the largest effect does not reach that power with this sample size.');

const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')));

export function PowerDialog({ onClose }: { onClose: () => void }) {
  const [test, setTest] = useState<PowerTest>('ttest');
  const [solve, setSolve] = useState<Solve>('n');
  const [alpha, setAlpha] = useState('0.05');
  const [target, setTarget] = useState('0.8');
  const [nIn, setNIn] = useState('10');
  const [diff, setDiff] = useState('5');
  const [sd, setSd] = useState('6');
  const [ratio, setRatio] = useState('1');
  const [means, setMeans] = useState('10, 12, 15');
  const [p1, setP1] = useState('0.3');
  const [p2, setP2] = useState('0.15');
  const [r, setR] = useState('0.5');
  const [hr, setHr] = useState('0.5');
  const [events, setEvents] = useState('60');
  const [share, setShare] = useState('50');

  const meanList = means.split(/[,;\s]+/).map(num).filter((v) => Number.isFinite(v));
  const inp: PowerInput = {
    test,
    alpha: num(alpha),
    diff: num(diff),
    sd: num(sd),
    ratio: test === 'ttest' || test === 'proportions' ? num(ratio) : 1,
    means: meanList,
    p1: num(p1),
    p2: num(p2),
    r: num(r),
    hr: num(hr),
    eventProb: num(events) / 100,
    share: num(share) / 100,
  };
  const goal = num(target);
  const nGiven = num(nIn);

  /** What is wrong with the inputs, in words, or null. */
  const problem = (() => {
    if (!(inp.alpha > 0 && inp.alpha < 0.5)) return t('Alpha must be between 0 and 0.5.');
    if (solve !== 'power' && !(goal > inp.alpha && goal < 1)) return t('Power must be above alpha and below 1.');
    if (solve !== 'n' && !(nGiven > (test === 'correlation' ? 3 : 1))) return t('Enter a sample size.');
    if ((test === 'ttest' || test === 'proportions') && !(inp.ratio! > 0)) return t('The size of group 2 relative to group 1 must be above zero.');
    switch (test) {
      case 'ttest':
      case 'paired':
        if (!(inp.sd! > 0)) return t('Enter an SD above zero.');
        if (solve !== 'effect' && !(Math.abs(inp.diff!) > 0)) return t('Enter a difference other than zero.');
        return null;
      case 'anova':
        if (!(inp.sd! > 0)) return t('Enter an SD above zero.');
        if (meanList.length < 2) return t('Enter at least two group means, separated by commas.');
        if (solve !== 'effect' && !(cohensF(meanList, inp.sd!) > 0)) return t('The means are all the same, so there is nothing to detect.');
        return null;
      case 'proportions':
        if (!(inp.p2! > 0 && inp.p2! < 1)) return t('Proportions are between 0 and 1, such as 0.25 for 25%.');
        if (solve !== 'effect' && !(inp.p1! > 0 && inp.p1! < 1 && inp.p1 !== inp.p2)) return t('Proportions are between 0 and 1, such as 0.25 for 25%.');
        return null;
      case 'correlation':
        if (solve !== 'effect' && !(Math.abs(inp.r!) > 0 && Math.abs(inp.r!) < 1)) return t('r must be between −1 and 1, and not zero.');
        return null;
      case 'logrank':
        if (!(inp.eventProb! > 0 && inp.eventProb! <= 1)) return t('The chance of an event is a percent above 0 and up to 100.');
        if (!(inp.share! > 0 && inp.share! < 1)) return t('The share in group 1 is a percent between 0 and 100.');
        if (solve !== 'effect' && !(inp.hr! > 0 && inp.hr !== 1)) return t('Enter a hazard ratio above zero and other than 1.');
        return null;
    }
  })();

  const result = useMemo(() => {
    if (problem) return null;
    try {
      if (solve === 'n') {
        const exact = sampleSize(inp, goal);
        const n = Math.ceil(exact - 1e-9);
        return { n, pow: power(inp, n), inp };
      }
      if (solve === 'power') return { n: nGiven, pow: power(inp, nGiven), inp };
      const e = detectable(inp, nGiven, goal);
      const at: PowerInput =
        test === 'ttest' || test === 'paired' ? { ...inp, diff: e } : test === 'anova' ? { ...inp, means: spreadFor(meanList.length, e * inp.sd!) } : test === 'proportions' ? { ...inp, p1: e } : test === 'correlation' ? { ...inp, r: e } : { ...inp, hr: e };
      return { n: nGiven, pow: goal, inp: at, effect: e };
    } catch (err) {
      return { error: (err as Error).message };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(inp), solve, goal, nGiven, problem]);

  const pct = (p: number) => `${fmt(100 * p, 3)}%`;
  const a = fmt(inp.alpha);

  const nWord: Record<PowerTest, string> = {
    ttest: msg('Subjects in group 1'),
    paired: msg('Pairs (subjects)'),
    anova: msg('Subjects per group'),
    proportions: msg('Subjects in group 1'),
    correlation: msg('Subjects (pairs of values)'),
    logrank: msg('Subjects in all'),
  };

  /** The headline and the sentence under it. */
  const words = (() => {
    if (!result || 'error' in result) return null;
    const { n, pow } = result;
    const R = inp.ratio ?? 1;
    const effectText = (() => {
      const x = result.inp;
      switch (test) {
        case 'ttest':
          return t("a difference of {d} (Cohen's d = {e})", { d: fmt(Math.abs(x.diff!)), e: fmt(Math.abs(x.diff!) / x.sd!) });
        case 'paired':
          return t("a mean difference of {d} (Cohen's d = {e})", { d: fmt(Math.abs(x.diff!)), e: fmt(Math.abs(x.diff!) / x.sd!) });
        case 'anova':
          return 'effect' in result && result.effect !== undefined ? t("a spread of means with Cohen's f = {f}", { f: fmt(result.effect) }) : t("these means (Cohen's f = {f})", { f: fmt(cohensF(x.means!, x.sd!)) });
        case 'proportions':
          return t('{a} against {b}', { a: pct(x.p1!), b: pct(x.p2!) });
        case 'correlation':
          return t('r = {r}', { r: fmt(Math.abs(x.r!)) });
        case 'logrank':
          return t('a hazard ratio of {h}', { h: fmt(x.hr!) });
      }
    })();
    const sizeText = (() => {
      const nn = solve === 'n' ? n : n;
      switch (test) {
        case 'ttest':
        case 'proportions':
          return R === 1 ? t('{n} per group ({m} in all)', { n: fmt(nn), m: fmt(nn * 2) }) : t('{n} in group 1 and {m} in group 2', { n: fmt(nn), m: fmt(Math.ceil(nn * R - 1e-9)) });
        case 'paired':
          return t('{n} pairs', { n: fmt(nn) });
        case 'anova':
          return t('{n} per group ({m} in all)', { n: fmt(nn), m: fmt(nn * inp.means!.length) });
        case 'correlation':
          return t('{n} subjects', { n: fmt(nn) });
        case 'logrank':
          return t('{n} subjects, about {e} with an event', { n: fmt(nn), e: fmt(Math.ceil(nn * inp.eventProb! - 1e-9)) });
      }
    })();
    if (solve === 'n')
      return {
        head: t('Use {size}.', { size: sizeText }),
        body: t('That gives {p} power to detect {effect} with a two-sided test at alpha {a}.', { p: pct(pow), effect: effectText, a }),
      };
    if (solve === 'power')
      return { head: t('Power is {p}.', { p: pct(pow) }), body: t('With {size}, a two-sided test at alpha {a} detects {effect} {p} of the time.', { size: sizeText, a, effect: effectText, p: pct(pow) }) };
    return { head: t('The smallest effect you can detect is {effect}.', { effect: effectText }), body: t('With {size}, at {p} power and two-sided alpha {a}.', { size: sizeText, p: pct(pow), a }) };
  })();

  // The power curve: power against n, from small to well past the answer.
  const curve = useMemo(() => {
    if (!result || 'error' in result) return null;
    const ci = result.inp;
    const nMark = result.n;
    const lo = test === 'correlation' ? 4 : 2;
    const hi = Math.max(lo + 4, Math.ceil(nMark * 2.2));
    const pts: [number, number][] = [];
    const steps = 80;
    for (let i = 0; i <= steps; i++) {
      const n = lo + ((hi - lo) * i) / steps;
      const p = power(ci, n);
      if (Number.isFinite(p)) pts.push([n, p]);
    }
    return { pts, lo, hi, nMark, pMark: power(ci, nMark), inp: ci };
  }, [result, test]);

  const makeTable = () => {
    if (!curve) return;
    const scales = [0.75, 1, 1.25];
    const ns = Array.from(new Set(Array.from({ length: 25 }, (_, i) => Math.round(curve.lo + ((curve.hi - curve.lo) * i) / 24))));
    const tb = newTable('xy', t('Power curve'), { datasets: scales.length, rows: ns.length });
    tb.xTitle = t(nWord[test]);
    tb.x = ns;
    scales.forEach((s, k) => {
      const x = scaleEffect(curve.inp, s);
      tb.datasets[k].title = s === 1 ? t('Planned effect') : t('{p}% of the effect', { p: String(Math.round(s * 100)) });
      tb.datasets[k].values = ns.map((n) => {
        const p = power(x, n);
        return [Number.isFinite(p) ? Math.round(p * 10000) / 100 : null];
      });
    });
    useStore.getState().addTable('xy', tb.name, tb);
    useUI.getState().toast(t('Made a table of power (%) against sample size, with its graph.'));
    onClose();
  };

  const copy = () => {
    if (!words) return;
    void navigator.clipboard?.writeText(`${words.head} ${words.body}`).then(() => useUI.getState().toast(t('Copied the result.')));
  };

  const field = (label: string, value: string, set: (v: string) => void, hint?: string) => (
    <label className="field inline">
      <span>{label}</span>
      <input type="text" inputMode="decimal" value={value} onChange={(e) => set(e.target.value)} />
      {hint && <small className="pw-hint">{hint}</small>}
    </label>
  );

  return (
    <Modal
      wide
      title={t('Sample size and power')}
      onClose={onClose}
      footer={
        <>
          <span className="foot-msg" role="status">
            {problem ?? (result && 'error' in result ? t(result.error ?? '') : '')}
          </span>
          <button className="btn ghost" onClick={() => openHelp('idea-power')}>
            {t('How this works')}
          </button>
          <button className="btn ghost" onClick={makeTable} disabled={!curve}>
            {t('Make a power curve table')}
          </button>
          <button className="btn ghost" onClick={copy} disabled={!words}>
            {t('Copy result')}
          </button>
          <button className="btn primary" onClick={onClose}>
            {t('Done')}
          </button>
        </>
      }
    >
      <div className="pw">
        <div className="pw-tests" role="radiogroup" aria-label={t('What will you compare?')}>
          <h4>{t('What will you compare?')}</h4>
          {TESTS.map((x) => (
            <button key={x.v} role="radio" aria-checked={test === x.v} className={`an-item${test === x.v ? ' on' : ''}`} data-test={x.v} onClick={() => setTest(x.v)}>
              <span>{t(x.name)}</span>
            </button>
          ))}
        </div>
        <div className="pw-main">
          <p className="muted">{t(TESTS.find((x) => x.v === test)!.note)}</p>
          <div className="pw-solve" role="radiogroup" aria-label={t('Find')}>
            <span>{t('Find')}</span>
            {(
              [
                ['n', msg('Sample size')],
                ['power', msg('Power')],
                ['effect', msg('Smallest effect')],
              ] as const
            ).map(([v, l]) => (
              <button key={v} role="radio" aria-checked={solve === v} className={solve === v ? 'on' : ''} onClick={() => setSolve(v)}>
                {t(l)}
              </button>
            ))}
          </div>
          <div className="pw-fields">
            <fieldset>
              <legend>{t('What you expect')}</legend>
              {(test === 'ttest' || test === 'paired') && (
                <>
                  {solve !== 'effect' && field(test === 'paired' ? t('Mean difference') : t('Difference between means'), diff, setDiff)}
                  {field(test === 'paired' ? t('SD of the differences') : t('SD (within each group)'), sd, setSd, t('From a pilot study or published data.'))}
                </>
              )}
              {test === 'anova' && (
                <>
                  {solve !== 'effect' && field(t('Group means'), means, setMeans, t('Separated by commas.'))}
                  {solve === 'effect' && field(t('Number of groups'), String(meanList.length || 3), (v) => setMeans(Array.from({ length: Math.max(2, Math.min(20, Math.round(num(v)) || 2)) }, (_, i) => i).join(', ')))}
                  {field(t('SD (within each group)'), sd, setSd, t('From a pilot study or published data.'))}
                </>
              )}
              {test === 'proportions' && (
                <>
                  {solve !== 'effect' && field(t('Proportion in group 1'), p1, setP1)}
                  {field(t('Proportion in group 2'), p2, setP2, t('Such as 0.15 for 15%.'))}
                </>
              )}
              {test === 'correlation' && solve !== 'effect' && field(t('Correlation (r)'), r, setR)}
              {test === 'logrank' && (
                <>
                  {solve !== 'effect' && field(t('Hazard ratio'), hr, setHr, t('Below 1 when the treatment lowers the risk.'))}
                  {field(t('Chance of an event during the study (%)'), events, setEvents)}
                  {field(t('Subjects in group 1 (%)'), share, setShare)}
                </>
              )}
              {(test === 'ttest' || test === 'proportions') && field(t('Size of group 2, as a multiple of group 1'), ratio, setRatio)}
            </fieldset>
            <fieldset>
              <legend>{t('Test')}</legend>
              {field(t('Alpha (two-sided)'), alpha, setAlpha)}
              {solve !== 'power' && field(t('Power'), target, setTarget, t('0.8 means an 80% chance of a significant result if the effect is real.'))}
              {solve !== 'n' && field(t(nWord[test]), nIn, setNIn)}
            </fieldset>
          </div>
          <div className="pw-answer" aria-live="polite">
            {words ? (
              <>
                <p className="pw-head">{words.head}</p>
                <p className="pw-body">{words.body}</p>
              </>
            ) : (
              <p className="pw-body muted">{problem ?? (result && 'error' in result ? t(result.error ?? '') : '')}</p>
            )}
            {curve && <PowerCurve c={curve} xLabel={t(nWord[test])} goal={solve === 'power' ? undefined : goal} />}
          </div>
        </div>
      </div>
    </Modal>
  );
}

/** The same test with the effect scaled: the difference, the spread of means, the gap between proportions, r, or log(HR). */
function scaleEffect(x: PowerInput, s: number): PowerInput {
  switch (x.test) {
    case 'ttest':
    case 'paired':
      return { ...x, diff: x.diff! * s };
    case 'anova': {
      const m = x.means!.reduce((a, b) => a + b, 0) / x.means!.length;
      return { ...x, means: x.means!.map((v) => m + (v - m) * s) };
    }
    case 'proportions':
      return { ...x, p1: Math.min(0.999, Math.max(0.001, x.p2! + (x.p1! - x.p2!) * s)) };
    case 'correlation':
      return { ...x, r: Math.max(-0.999, Math.min(0.999, x.r! * s)) };
    case 'logrank':
      return { ...x, hr: Math.exp(Math.log(x.hr!) * s) };
  }
}

function PowerCurve({ c, xLabel, goal }: { c: { pts: [number, number][]; lo: number; hi: number; nMark: number; pMark: number }; xLabel: string; goal?: number }) {
  const W = 420;
  const H = 180;
  const L = 40;
  const B = 34;
  const T = 10;
  const Rr = 12;
  const sx = (n: number) => L + ((n - c.lo) / (c.hi - c.lo)) * (W - L - Rr);
  const sy = (p: number) => T + (1 - p) * (H - T - B);
  const d = c.pts.map(([n, p], i) => `${i ? 'L' : 'M'}${sx(n).toFixed(1)},${sy(p).toFixed(1)}`).join('');
  const ticks = niceTicks(c.lo, c.hi);
  return (
    <svg className="pw-curve" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('Power against sample size')}>
      {[0, 0.25, 0.5, 0.75, 1].map((p) => (
        <g key={p}>
          <line x1={L} x2={W - Rr} y1={sy(p)} y2={sy(p)} className="pw-grid" />
          <text x={L - 6} y={sy(p) + 3} textAnchor="end">{`${p * 100}%`}</text>
        </g>
      ))}
      {ticks.map((n) => (
        <text key={n} x={sx(n)} y={H - B + 14} textAnchor="middle">
          {n}
        </text>
      ))}
      <text x={(L + W - Rr) / 2} y={H - 4} textAnchor="middle" className="pw-axis">
        {xLabel}
      </text>
      {goal !== undefined && <line x1={L} x2={W - Rr} y1={sy(goal)} y2={sy(goal)} className="pw-goal" />}
      <path d={d} className="pw-line" />
      {c.nMark >= c.lo && c.nMark <= c.hi && (
        <g>
          <line x1={sx(c.nMark)} x2={sx(c.nMark)} y1={sy(c.pMark)} y2={H - B} className="pw-drop" />
          <circle cx={sx(c.nMark)} cy={sy(c.pMark)} r={4.5} className="pw-dot" />
        </g>
      )}
    </svg>
  );
}

function niceTicks(lo: number, hi: number): number[] {
  const span = hi - lo;
  const raw = span / 5;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? mag * 10;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v));
  return out;
}
