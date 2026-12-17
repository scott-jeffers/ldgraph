/**
 * Design an experiment: choose factors and a classic design, and get a data table of runs in a
 * random order with empty response columns. Designs follow the NIST/SEMATECH e-Handbook of
 * Statistical Methods, section 5.3 (two-level factorials, fractions, Plackett-Burman, central
 * composite and Box-Behnken designs).
 */
import { useMemo, useState } from 'react';
import { Modal } from './Modal';
import { useStore } from '../model/store';
import { useUI } from '../model/ui';
import { newTable } from '../model/factory';
import { FRACTIONS, PB_SIZES, ccdAlpha, makeDesign, resolution, runOrder, type DesignKind, type DesignSpec } from '../stats/doe';
import { fmt } from '../stats/format';
import { msg, t } from '../i18n';
import { openHelp } from '../help/state';

interface Factor {
  name: string;
  low: string;
  high: string;
}

const KINDS: { v: DesignKind; name: string; note: string; min: number; max: number }[] = [
  { v: 'full', name: msg('Full factorial'), note: msg('Every combination of low and high settings. Estimates every effect and interaction.'), min: 1, max: 7 },
  { v: 'fractional', name: msg('Fractional factorial'), note: msg('A balanced half, quarter or smaller share of the full factorial. Some interactions are confused with each other.'), min: 3, max: 8 },
  { v: 'pb', name: msg('Screening (Plackett-Burman)'), note: msg('The fewest runs to find which of many factors matter. Main effects only.'), min: 2, max: 31 },
  { v: 'ccd', name: msg('Central composite'), note: msg('A factorial plus axial and center runs, to fit curvature and find an optimum.'), min: 2, max: 6 },
  { v: 'bbd', name: msg('Box-Behnken'), note: msg('Three levels per factor, no corner runs. Fits curvature without extreme combinations.'), min: 3, max: 5 },
];

const LETTERS = 'ABCDEFGHJKLMNOPQRSTUVWXYZ';
const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')));

export function DesignDialog({ onClose }: { onClose: () => void }) {
  const [factors, setFactors] = useState<Factor[]>([
    { name: t('Temperature'), low: '40', high: '60' },
    { name: t('Time'), low: '10', high: '30' },
    { name: t('Concentration'), low: '1', high: '3' },
  ]);
  const [kind, setKind] = useState<DesignKind>('ccd');
  const [p, setP] = useState(1);
  const [face, setFace] = useState(true);
  const [center, setCenter] = useState('4');
  const [reps, setReps] = useState('1');
  const [responses, setResponses] = useState(t('Yield'));
  const [randomize, setRandomize] = useState(true);

  const k = factors.length;
  const def = KINDS.find((x) => x.v === kind)!;
  const fracs = Object.keys(FRACTIONS[k] ?? {}).map(Number);
  const pUse = fracs.includes(p) ? p : fracs[0];
  const centerN = Math.max(0, Math.min(20, Math.round(num(center)) || 0));
  const repN = Math.max(1, Math.min(10, Math.round(num(reps)) || 1));

  const problem = (() => {
    if (k < def.min || k > def.max) return t('{design} designs here take {min} to {max} factors.', { design: t(def.name), min: def.min, max: def.max });
    for (const f of factors) {
      if (!f.name.trim()) return t('Name every factor.');
      if (!(Number.isFinite(num(f.low)) && Number.isFinite(num(f.high)) && num(f.low) < num(f.high))) return t('The low setting of {name} must be below its high setting.', { name: f.name });
    }
    if (new Set(factors.map((f) => f.name.trim())).size < k) return t('Give each factor a different name.');
    return null;
  })();

  const spec: DesignSpec = { kind, k, p: pUse, face, center: centerN, replicates: repN };
  const coded = useMemo(() => {
    if (problem) return null;
    try {
      return makeDesign(spec);
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problem, kind, k, pUse, face, centerN, repN]);

  const respNames = responses
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const actual = (j: number, c: number) => {
    const lo = num(factors[j].low);
    const hi = num(factors[j].high);
    return +((lo + hi) / 2 + (c * (hi - lo)) / 2).toPrecision(6);
  };

  const about = (() => {
    if (!coded) return '';
    if (kind === 'fractional') {
      const r = resolution(k, pUse);
      return t('Resolution {r}: {meaning}', {
        r: ['', '', '', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][r] ?? String(r),
        meaning:
          r >= 5
            ? t('main effects and two-factor interactions are all estimable.')
            : r === 4
              ? t('main effects are clear, but two-factor interactions are confused with each other.')
              : t('main effects are confused with two-factor interactions. Use it for screening only.'),
      });
    }
    if (kind === 'pb') return t('{n} base runs. Main effects are partly confused with interactions, so follow up on the factors that matter.', { n: PB_SIZES.find((n) => n > k) ?? 0 });
    if (kind === 'ccd')
      return face
        ? t('Face-centred: axial runs sit at your low and high settings, so every run stays inside the range you entered.')
        : t('Rotatable: axial runs sit {a} times half the range beyond the center, outside your low and high settings. Check those settings are safe to run.', { a: fmt(ccdAlpha(k, false)) });
    if (kind === 'bbd') return t('Each run sets two factors to their low or high settings and the rest to the middle.');
    return '';
  })();

  const make = () => {
    if (!coded) return;
    const n = coded.length;
    const order = randomize ? runOrder(n, Math.floor(Math.random() * 2 ** 31)) : coded.map((_, i) => i);
    const resp = respNames.length ? respNames : [t('Response')];
    const tb = newTable('multi', t('Design: {design}', { design: t(def.name) }), { datasets: 2 + k + resp.length, rows: n });
    const titles = [t('Run order'), t('Standard order'), ...factors.map((f) => f.name.trim()), ...resp];
    titles.forEach((ti, i) => (tb.datasets[i].title = ti));
    order.forEach((std, run) => {
      tb.datasets[0].values[run][0] = run + 1;
      tb.datasets[1].values[run][0] = std + 1;
      for (let j = 0; j < k; j++) tb.datasets[2 + j].values[run][0] = actual(j, coded[std][j]);
    });
    const st = useStore.getState();
    st.addTable('multi', tb.name, tb);
    useUI.getState().toast(t('Made a table of {n} runs. Enter the results, then choose Analyze > Fit a designed experiment.', { n }));
    onClose();
  };

  const setF = (i: number, patch: Partial<Factor>) => setFactors((fs) => fs.map((f, q) => (q === i ? { ...f, ...patch } : f)));
  const kindOk = (x: (typeof KINDS)[number]) => k >= x.min && k <= x.max;

  return (
    <Modal
      wide
      title={t('Design an experiment')}
      onClose={onClose}
      footer={
        <>
          <span className="foot-msg" role="status">
            {problem}
          </span>
          <button className="btn ghost" onClick={() => openHelp('idea-doe')}>
            {t('How this works')}
          </button>
          <button className="btn ghost" onClick={onClose}>
            {t('Cancel')}
          </button>
          <button className="btn primary" onClick={make} disabled={!coded} data-make-design="">
            {coded ? t('Make the table ({n} runs)', { n: coded.length }) : t('Make the table')}
          </button>
        </>
      }
    >
      <div className="dx">
        <section className="dx-factors" aria-label={t('Factors')}>
          <h4>{t('Factors')}</h4>
          <p className="muted">{t('The settings you will change, with the lowest and highest values to try.')}</p>
          <div className="dx-ftable" role="table">
            <div className="dx-frow head" role="row">
              <span role="columnheader" aria-hidden />
              <span role="columnheader">{t('Name')}</span>
              <span role="columnheader">{t('Low')}</span>
              <span role="columnheader">{t('High')}</span>
              <span role="columnheader" aria-hidden />
            </div>
            {factors.map((f, i) => (
              <div className="dx-frow" role="row" key={i}>
                <span className="dx-letter" aria-hidden>
                  {LETTERS[i]}
                </span>
                <input aria-label={t('Factor {n} name', { n: i + 1 })} value={f.name} onChange={(e) => setF(i, { name: e.target.value })} />
                <input aria-label={t('Factor {n} low', { n: i + 1 })} inputMode="decimal" value={f.low} onChange={(e) => setF(i, { low: e.target.value })} />
                <input aria-label={t('Factor {n} high', { n: i + 1 })} inputMode="decimal" value={f.high} onChange={(e) => setF(i, { high: e.target.value })} />
                <button
                  type="button"
                  className="icon-btn dx-remove"
                  aria-label={t('Remove {name}', { name: f.name || LETTERS[i] })}
                  disabled={k <= 1}
                  onClick={() => setFactors((fs) => fs.filter((_, q) => q !== i))}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="btn ghost dx-add"
            disabled={k >= 12}
            onClick={() => setFactors((fs) => [...fs, { name: t('Factor {n}', { n: fs.length + 1 }), low: '-1', high: '1' }])}
          >
            {t('Add a factor')}
          </button>
          <label className="field dx-resp">
            <span>{t('Responses to measure')}</span>
            <input value={responses} onChange={(e) => setResponses(e.target.value)} />
            <small className="pw-hint">{t('Separated by commas. Each gets an empty column.')}</small>
          </label>

          {coded && k >= 2 && <DesignMap rows={coded} names={[factors[0].name, factors[1].name]} lo={[num(factors[0].low), num(factors[1].low)]} hi={[num(factors[0].high), num(factors[1].high)]} />}
        </section>

        <section className="dx-main">
          <div className="dx-kinds" role="radiogroup" aria-label={t('Design')}>
            {KINDS.map((x) => {
              const ok = kindOk(x);
              let runs = '';
              if (ok) {
                try {
                  runs = String(makeDesign({ ...spec, kind: x.v, p: x.v === 'fractional' ? pUse : spec.p }).length);
                } catch {
                  runs = '';
                }
              }
              return (
                <button
                  key={x.v}
                  type="button"
                  role="radio"
                  aria-checked={kind === x.v}
                  className={`dx-kind${kind === x.v ? ' on' : ''}`}
                  disabled={!ok}
                  data-design={x.v}
                  onClick={() => setKind(x.v)}
                >
                  <span className="dx-kname">{t(x.name)}</span>
                  <span className="dx-runs">{ok && runs ? t('{n} runs', { n: runs }) : t('{min} to {max} factors', { min: x.min, max: x.max })}</span>
                  <small>{t(x.note)}</small>
                </button>
              );
            })}
          </div>

          <div className="dx-opts">
            {kind === 'fractional' && fracs.length > 0 && (
              <label className="field inline">
                <span>{t('Fraction')}</span>
                <select value={pUse} onChange={(e) => setP(+e.target.value)}>
                  {fracs.map((q) => (
                    <option key={q} value={q}>
                      {t('1/{d} ({n} runs)', { d: 1 << q, n: 1 << (k - q) })}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {kind === 'ccd' && (
              <div className="pw-solve" role="radiogroup" aria-label={t('Axial runs')}>
                <span>{t('Axial runs')}</span>
                <button type="button" role="radio" aria-checked={face} className={face ? 'on' : ''} onClick={() => setFace(true)}>
                  {t('Face-centred')}
                </button>
                <button type="button" role="radio" aria-checked={!face} className={!face ? 'on' : ''} onClick={() => setFace(false)}>
                  {t('Rotatable')}
                </button>
              </div>
            )}
            <label className="field inline">
              <span>{t('Center runs')}</span>
              <input inputMode="numeric" value={center} onChange={(e) => setCenter(e.target.value)} />
            </label>
            <label className="field inline">
              <span>{t('Replicates')}</span>
              <input inputMode="numeric" value={reps} onChange={(e) => setReps(e.target.value)} />
            </label>
            <label className="check">
              <input type="checkbox" checked={randomize} onChange={(e) => setRandomize(e.target.checked)} />
              <span>{t('Randomize the run order')}</span>
            </label>
          </div>
          {about && <p className="dx-about">{about}</p>}
          {centerN > 0 && kind !== 'pb' && <p className="dx-about muted">{t('Center runs repeat the middle setting. They give an estimate of pure error and a test for curvature.')}</p>}

        </section>
      </div>
    </Modal>
  );
}

/** The design's runs projected onto the first two factors; the dashed square is the low–high range entered. */
function DesignMap({ rows, names, lo, hi }: { rows: number[][]; names: string[]; lo: number[]; hi: number[] }) {
  const S = 180;
  const M = 30;
  const ext = Math.max(1, ...rows.map((r) => Math.max(Math.abs(r[0]), Math.abs(r[1]))));
  const P = (c: number) => M + ((c + ext) / (2 * ext)) * (S - 2 * M);
  const Q = (c: number) => S - P(c);
  const counts = new Map<string, { x: number; y: number; n: number }>();
  for (const r of rows) {
    const key = `${r[0].toFixed(4)},${r[1].toFixed(4)}`;
    const c = counts.get(key) ?? { x: r[0], y: r[1], n: 0 };
    c.n++;
    counts.set(key, c);
  }
  return (
    <figure className="dx-map">
      <svg viewBox={`0 0 ${S} ${S}`} role="img" aria-label={t('Runs over {a} and {b}', { a: names[0], b: names[1] })}>
        <rect x={P(-1)} y={Q(1)} width={P(1) - P(-1)} height={Q(-1) - Q(1)} className="dx-box" />
        {[...counts.values()].map((c, i) => (
          <g key={i}>
            <circle cx={P(c.x)} cy={Q(c.y)} r={4 + Math.min(4, c.n - 1)} className={Math.abs(c.x) > 1.0001 || Math.abs(c.y) > 1.0001 ? 'dx-pt out' : 'dx-pt'} />
            {c.n > 1 && (
              <text x={P(c.x) + 9} y={Q(c.y) - 6} className="dx-n">
                ×{c.n}
              </text>
            )}
          </g>
        ))}
        <text x={P(-1)} y={S - 8} textAnchor="middle" className="dx-tick">
          {fmt(lo[0])}
        </text>
        <text x={P(1)} y={S - 8} textAnchor="middle" className="dx-tick">
          {fmt(hi[0])}
        </text>
        <text x={8} y={Q(-1) + 3} className="dx-tick">
          {fmt(lo[1])}
        </text>
        <text x={8} y={Q(1) + 3} className="dx-tick">
          {fmt(hi[1])}
        </text>
      </svg>
      <figcaption>
        {t('Runs seen from {a} (across) and {b} (up). Other factors are stacked; a number shows repeats at the same point.', { a: names[0], b: names[1] })}
      </figcaption>
    </figure>
  );
}
