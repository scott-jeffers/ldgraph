/**
 * Statistical process control: Shewhart control charts, run rules, process capability and
 * gauge repeatability and reproducibility.
 *
 * Methods:
 * - Control chart constants and limits: Montgomery DC (2019), Introduction to Statistical Quality
 *   Control, 8th ed., chapter 6; ASTM E2587-16, Standard Practice for Use of Control Charts in
 *   Statistical Process Control. d2 and d3 are the mean and SD of the range of n standard normal
 *   values (Tippett 1925); c4 = √(2/(n−1)) Γ(n/2) / Γ((n−1)/2).
 * - Run rules: Western Electric Company (1956), Statistical Quality Control Handbook; Nelson LS
 *   (1984), The Shewhart control chart: tests for special causes. J Qual Technol 16:237-9.
 * - Capability: Kane VE (1986), Process capability indices. J Qual Technol 18:41-52; confidence
 *   interval for Cpk from Bissell AF (1990), How reliable is your capability index? Appl Stat
 *   39:331-40; for Cp from the chi-square distribution of the variance.
 * - Gauge R&R: the ANOVA method of AIAG (2010), Measurement Systems Analysis, 4th ed., with the
 *   interaction pooled into repeatability when its P value is above 0.25.
 */
import { chiSqUpper, fUpper, lgamma, pnorm, qnorm } from './distributions';

/** d2 and d3 for subgroups of 2 to 25 (ASTM E2587 table; checked by numerical integration in validation/reference.py). */
const D2 = [NaN, NaN, 1.128, 1.693, 2.059, 2.326, 2.534, 2.704, 2.847, 2.97, 3.078, 3.173, 3.258, 3.336, 3.407, 3.472, 3.532, 3.588, 3.64, 3.689, 3.735, 3.778, 3.819, 3.858, 3.895, 3.931];
const D3 = [NaN, NaN, 0.853, 0.888, 0.88, 0.864, 0.848, 0.833, 0.82, 0.808, 0.797, 0.787, 0.778, 0.77, 0.763, 0.756, 0.75, 0.744, 0.739, 0.734, 0.729, 0.724, 0.72, 0.716, 0.712, 0.708];

export const MAX_SUBGROUP = 25;

export function d2(n: number): number {
  if (n < 2 || n > MAX_SUBGROUP) throw new Error(`Subgroups must have 2 to ${MAX_SUBGROUP} values.`);
  return D2[n];
}
export function d3(n: number): number {
  if (n < 2 || n > MAX_SUBGROUP) throw new Error(`Subgroups must have 2 to ${MAX_SUBGROUP} values.`);
  return D3[n];
}
export function c4(n: number): number {
  return Math.sqrt(2 / (n - 1)) * Math.exp(lgamma(n / 2) - lgamma((n - 1) / 2));
}

export type ChartKind = 'imr' | 'xbarr' | 'xbars';

export interface ChartPanel {
  /** "Individuals", "Moving range", "Mean", "Range" or "SD". */
  stat: string;
  y: (number | null)[];
  center: number;
  ucl: number;
  lcl: number | null;
  /** Point indexes that break a rule, with the rule numbers. */
  flags: { i: number; rules: number[] }[];
}

export interface ControlChart {
  kind: ChartKind;
  n: number;
  subgroups: number;
  /** Values left out because they did not fill a last subgroup. */
  leftOver: number;
  mean: number;
  /** Within-subgroup (short-term) SD estimate. */
  sigmaWithin: number;
  /** Overall SD (n − 1). */
  sigmaOverall: number;
  location: ChartPanel;
  dispersion: ChartPanel;
}

/** Western Electric: rules 1, 5, 6 and eight in a row on one side. Nelson: all eight. */
export type RuleSet = 'limits' | 'we' | 'nelson';

export const RULE_TEXT: Record<number, string> = {
  1: 'One point beyond the 3-sigma limits',
  2: 'Nine points in a row on one side of the center line',
  3: 'Six points in a row steadily increasing or decreasing',
  4: 'Fourteen points in a row alternating up and down',
  5: 'Two of three points beyond 2 sigma on the same side',
  6: 'Four of five points beyond 1 sigma on the same side',
  7: 'Fifteen points in a row within 1 sigma of the center line',
  8: 'Eight points in a row beyond 1 sigma on either side',
  9: 'Eight points in a row on one side of the center line',
};

/**
 * Run rules on a chart with a center line and sigma of the plotted statistic (s), which may
 * differ by point when subgroups differ in size. Rule 9 is the Western Electric eight-in-a-row
 * form of Nelson's rule 2.
 */
export function runRules(y: (number | null)[], center: number, s: number[], set: RuleSet): { i: number; rules: number[] }[] {
  const rules = set === 'limits' ? [1] : set === 'we' ? [1, 5, 6, 9] : [1, 2, 3, 4, 5, 6, 7, 8];
  const pts = y.map((v, i) => ({ v, i })).filter((p): p is { v: number; i: number } => p.v != null && Number.isFinite(p.v));
  const z = pts.map((p) => (p.v - center) / s[p.i]);
  const hit = new Map<number, Set<number>>();
  const mark = (k: number, r: number) => {
    const i = pts[k].i;
    if (!hit.has(i)) hit.set(i, new Set());
    hit.get(i)!.add(r);
  };
  const sign = (v: number) => (v > 0 ? 1 : v < 0 ? -1 : 0);
  for (let k = 0; k < pts.length; k++) {
    if (rules.includes(1) && Math.abs(z[k]) > 3) mark(k, 1);
    const run = (len: number, ok: (j: number) => boolean) => k >= len - 1 && Array.from({ length: len }, (_, q) => k - q).every(ok);
    for (const [r, len] of [
      [2, 9],
      [9, 8],
    ] as const)
      if (rules.includes(r) && run(len, (j) => sign(z[j]) === sign(z[k]) && sign(z[k]) !== 0)) mark(k, r);
    // Six points steadily rising or falling: five differences of one sign.
    if (rules.includes(3) && k >= 5) {
      const d = Array.from({ length: 5 }, (_, q) => pts[k - q].v - pts[k - q - 1].v);
      if (d.every((x) => x > 0) || d.every((x) => x < 0)) mark(k, 3);
    }
    // Fourteen points alternating: thirteen differences that flip sign each time.
    if (rules.includes(4) && k >= 13) {
      const d = Array.from({ length: 13 }, (_, q) => sign(pts[k - q].v - pts[k - q - 1].v));
      if (d.every((x, q) => x !== 0 && (q === 0 || x === -d[q - 1]))) mark(k, 4);
    }
    const kOfM = (kk: number, m: number, lim: number) => {
      if (k < m - 1) return false;
      for (const sg of [1, -1]) {
        if (sg * z[k] <= lim) continue;
        let c = 0;
        for (let q = 0; q < m; q++) if (sg * z[k - q] > lim) c++;
        if (c >= kk) return true;
      }
      return false;
    };
    if (rules.includes(5) && kOfM(2, 3, 2)) mark(k, 5);
    if (rules.includes(6) && kOfM(4, 5, 1)) mark(k, 6);
    if (rules.includes(7) && run(15, (j) => Math.abs(z[j]) < 1)) mark(k, 7);
    if (rules.includes(8) && run(8, (j) => Math.abs(z[j]) > 1) && !run(8, (j) => sign(z[j]) === sign(z[k]))) mark(k, 8);
  }
  return [...hit.entries()].sort((a, b) => a[0] - b[0]).map(([i, r]) => ({ i, rules: [...r].sort((a, b) => a - b) }));
}

const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
const sd = (a: number[]) => {
  const m = mean(a);
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1));
};

/** Shewhart chart for values in time order, in subgroups of n consecutive values (n = 1: individuals). */
export function controlChart(values: number[], n: number, kind: ChartKind | 'auto' = 'auto', rules: RuleSet = 'we'): ControlChart {
  const k: ChartKind = kind === 'auto' ? (n <= 1 ? 'imr' : n <= 9 ? 'xbarr' : 'xbars') : kind;
  if (k === 'imr') {
    if (values.length < 3) throw new Error('A control chart needs at least three values.');
    const mr = values.slice(1).map((v, i) => Math.abs(v - values[i]));
    const mrBar = mean(mr);
    const sigma = mrBar / d2(2);
    const m = mean(values);
    const loc: ChartPanel = { stat: 'Individuals', y: values, center: m, ucl: m + 3 * sigma, lcl: m - 3 * sigma, flags: [] };
    loc.flags = runRules(values, m, values.map(() => sigma), rules);
    const dUcl = (1 + (3 * d3(2)) / d2(2)) * mrBar;
    const disp: ChartPanel = { stat: 'Moving range', y: [null, ...mr], center: mrBar, ucl: dUcl, lcl: null, flags: [] };
    disp.flags = [null, ...mr].flatMap((v, i) => (v != null && v > dUcl ? [{ i, rules: [1] }] : []));
    return { kind: k, n: 1, subgroups: values.length, leftOver: 0, mean: m, sigmaWithin: sigma, sigmaOverall: sd(values), location: loc, dispersion: disp };
  }
  if (n < 2) throw new Error('Mean charts need subgroups of two or more values.');
  if (n > MAX_SUBGROUP) throw new Error(`Subgroups must have 2 to ${MAX_SUBGROUP} values.`);
  const g = Math.floor(values.length / n);
  if (g < 2) throw new Error('A control chart needs at least two complete subgroups.');
  const groups = Array.from({ length: g }, (_, i) => values.slice(i * n, i * n + n));
  const used = groups.flat();
  const means = groups.map(mean);
  const grand = mean(means);
  let sigma: number;
  let disp: ChartPanel;
  if (k === 'xbarr') {
    const r = groups.map((x) => Math.max(...x) - Math.min(...x));
    const rBar = mean(r);
    sigma = rBar / d2(n);
    const D3c = Math.max(0, 1 - (3 * d3(n)) / d2(n));
    const D4c = 1 + (3 * d3(n)) / d2(n);
    disp = { stat: 'Range', y: r, center: rBar, ucl: D4c * rBar, lcl: D3c > 0 ? D3c * rBar : null, flags: [] };
    const rs = (d3(n) / d2(n)) * rBar;
    disp.flags = r.flatMap((v, i) => (Math.abs(v - rBar) > 3 * rs ? [{ i, rules: [1] }] : []));
  } else {
    const s = groups.map(sd);
    const sBar = mean(s);
    const c = c4(n);
    sigma = sBar / c;
    const w = (3 / c) * Math.sqrt(1 - c * c);
    const B3 = Math.max(0, 1 - w);
    disp = { stat: 'SD', y: s, center: sBar, ucl: (1 + w) * sBar, lcl: B3 > 0 ? B3 * sBar : null, flags: [] };
    disp.flags = s.flatMap((v, i) => (v > (1 + w) * sBar || (B3 > 0 && v < B3 * sBar) ? [{ i, rules: [1] }] : []));
  }
  const se = sigma / Math.sqrt(n);
  const loc: ChartPanel = { stat: 'Mean', y: means, center: grand, ucl: grand + 3 * se, lcl: grand - 3 * se, flags: [] };
  loc.flags = runRules(means, grand, means.map(() => se), rules);
  return { kind: k, n, subgroups: g, leftOver: values.length - g * n, mean: grand, sigmaWithin: sigma, sigmaOverall: sd(used), location: loc, dispersion: disp };
}

/** Chi-square quantile by bisection on the upper tail. */
export function qchisq(p: number, df: number): number {
  let lo = 0;
  let hi = Math.max(10, df * 10);
  while (1 - chiSqUpper(hi, df) < p) hi *= 2;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (1 - chiSqUpper(mid, df) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export interface Capability {
  n: number;
  mean: number;
  sigmaWithin: number;
  sigmaOverall: number;
  lsl?: number;
  usl?: number;
  target?: number;
  cp?: number;
  cpCI?: [number, number];
  cpk: number;
  cpkCI: [number, number];
  cpl?: number;
  cpu?: number;
  pp?: number;
  ppk: number;
  ppkCI: [number, number];
  cpm?: number;
  /** Observed share of values outside the limits. */
  observedOut: number;
  /** Expected parts per million outside, from the normal distribution with the within and overall SD. */
  ppmWithin: number;
  ppmOverall: number;
}

/**
 * Process capability for values with known within and overall SDs. At least one of LSL and USL.
 * CIs: Cp by the chi-square distribution of s² with n − 1 df; Cpk and Ppk by Bissell (1990).
 */
export function capability(values: number[], sigmaWithin: number, lsl?: number, usl?: number, target?: number, level = 0.95): Capability {
  const hasL = lsl != null && Number.isFinite(lsl);
  const hasU = usl != null && Number.isFinite(usl);
  if (!hasL && !hasU) throw new Error('Enter a lower or upper specification limit, or both.');
  if (hasL && hasU && !(lsl! < usl!)) throw new Error('The lower specification limit must be below the upper one.');
  const n = values.length;
  const m = mean(values);
  const so = sd(values);
  const z = qnorm(1 - (1 - level) / 2);
  const one = (s: number) => {
    const lo = hasL ? (m - lsl!) / (3 * s) : Infinity;
    const hi = hasU ? (usl! - m) / (3 * s) : Infinity;
    return { k: Math.min(lo, hi), lo, hi };
  };
  const w = one(sigmaWithin);
  const o = one(so);
  const bissell = (c: number): [number, number] => {
    const h = z * Math.sqrt(1 / (9 * n) + (c * c) / (2 * (n - 1)));
    return [c - h, c + h];
  };
  const out: Capability = {
    n,
    mean: m,
    sigmaWithin,
    sigmaOverall: so,
    lsl: hasL ? lsl : undefined,
    usl: hasU ? usl : undefined,
    target,
    cpk: w.k,
    cpkCI: bissell(w.k),
    ppk: o.k,
    ppkCI: bissell(o.k),
    observedOut: values.filter((v) => (hasL && v < lsl!) || (hasU && v > usl!)).length / n,
    ppmWithin: 1e6 * ((hasL ? pnorm((lsl! - m) / sigmaWithin) : 0) + (hasU ? 1 - pnorm((usl! - m) / sigmaWithin) : 0)),
    ppmOverall: 1e6 * ((hasL ? pnorm((lsl! - m) / so) : 0) + (hasU ? 1 - pnorm((usl! - m) / so) : 0)),
  };
  if (hasL) out.cpl = w.lo;
  if (hasU) out.cpu = w.hi;
  if (hasL && hasU) {
    out.cp = (usl! - lsl!) / (6 * sigmaWithin);
    const df = n - 1;
    out.cpCI = [out.cp * Math.sqrt(qchisq((1 - level) / 2, df) / df), out.cp * Math.sqrt(qchisq(1 - (1 - level) / 2, df) / df)];
    out.pp = (usl! - lsl!) / (6 * so);
    const T = target != null && Number.isFinite(target) ? target : (lsl! + usl!) / 2;
    const ms = values.reduce((s, v) => s + (v - T) ** 2, 0) / (n - 1);
    out.cpm = (usl! - lsl!) / (6 * Math.sqrt(ms));
  }
  return out;
}

export interface GaugeSource {
  name: string;
  variance: number;
  sd: number;
  /** Share of the total variance. */
  contribution: number;
  /** SD as a share of the total SD (the study variation is 6 SD, so the ratio is the same). */
  studyVar: number;
  /** 6 SD as a share of the tolerance. */
  tolerance?: number;
}

export interface GaugeRR {
  parts: number;
  operators: number;
  reps: number;
  anova: { name: string; df: number; ss: number; ms: number; F?: number; p?: number }[];
  pooled: boolean;
  interactionP: number;
  sources: GaugeSource[];
  ndc: number;
}

/**
 * Crossed gauge R&R by the AIAG ANOVA method. Needs every part measured by every operator the
 * same number of times (at least twice). Variance components below zero are set to zero.
 */
export function gaugeRR(part: (string | number)[], operator: (string | number)[], y: number[], tolerance?: number): GaugeRR {
  const P = [...new Set(part.map(String))];
  const O = [...new Set(operator.map(String))];
  const p = P.length;
  const o = O.length;
  if (p < 2) throw new Error('Gauge R&R needs at least two parts.');
  if (o < 1) throw new Error('Gauge R&R needs at least one operator.');
  const cells = new Map<string, number[]>();
  y.forEach((v, i) => {
    const key = `${P.indexOf(String(part[i]))}|${O.indexOf(String(operator[i]))}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key)!.push(v);
  });
  const counts = [...cells.values()].map((c) => c.length);
  const r = counts[0];
  if (cells.size !== p * o || counts.some((c) => c !== r)) throw new Error('Every part must be measured by every operator the same number of times.');
  if (r < 2) throw new Error('Each operator must measure each part at least twice.');
  const N = y.length;
  const gm = mean(y);
  const cellMean = (a: number, b: number) => mean(cells.get(`${a}|${b}`)!);
  const pm = P.map((_, a) => mean(O.map((__, b) => cellMean(a, b))));
  const om = O.map((_, b) => mean(P.map((__, a) => cellMean(a, b))));
  const ssP = o * r * pm.reduce((s, v) => s + (v - gm) ** 2, 0);
  const ssO = p * r * om.reduce((s, v) => s + (v - gm) ** 2, 0);
  let ssPO = 0;
  let ssE = 0;
  for (let a = 0; a < p; a++)
    for (let b = 0; b < o; b++) {
      const c = cells.get(`${a}|${b}`)!;
      const cm = mean(c);
      ssPO += r * (cm - pm[a] - om[b] + gm) ** 2;
      ssE += c.reduce((s, v) => s + (v - cm) ** 2, 0);
    }
  const dfP = p - 1;
  const dfO = o - 1;
  const dfPO = dfP * dfO;
  const dfE = p * o * (r - 1);
  const msP = ssP / dfP;
  const msE = ssE / dfE;
  const anova: GaugeRR['anova'] = [];
  let interactionP = NaN;
  let pooled = false;
  let vRep: number;
  let vInt = 0;
  let vOp = 0;
  let vPart: number;
  if (o > 1) {
    const msO = ssO / dfO;
    const msPO = ssPO / dfPO;
    interactionP = fUpper(msPO / msE, dfPO, dfE);
    if (interactionP > 0.25) {
      // Pool the interaction into repeatability (AIAG).
      pooled = true;
      const dfE2 = dfE + dfPO;
      const msE2 = (ssE + ssPO) / dfE2;
      anova.push(
        { name: 'Part', df: dfP, ss: ssP, ms: msP, F: msP / msE2, p: fUpper(msP / msE2, dfP, dfE2) },
        { name: 'Operator', df: dfO, ss: ssO, ms: msO, F: msO / msE2, p: fUpper(msO / msE2, dfO, dfE2) },
        { name: 'Repeatability', df: dfE2, ss: ssE + ssPO, ms: msE2 },
      );
      vRep = msE2;
      vOp = Math.max(0, (msO - msE2) / (p * r));
      vPart = Math.max(0, (msP - msE2) / (o * r));
    } else {
      anova.push(
        { name: 'Part', df: dfP, ss: ssP, ms: msP, F: msP / msPO, p: fUpper(msP / msPO, dfP, dfPO) },
        { name: 'Operator', df: dfO, ss: ssO, ms: msO, F: msO / msPO, p: fUpper(msO / msPO, dfO, dfPO) },
        { name: 'Part × Operator', df: dfPO, ss: ssPO, ms: msPO, F: msPO / msE, p: interactionP },
        { name: 'Repeatability', df: dfE, ss: ssE, ms: msE },
      );
      vRep = msE;
      vInt = Math.max(0, (msPO - msE) / r);
      vOp = Math.max(0, (msO - msPO) / (p * r));
      vPart = Math.max(0, (msP - msPO) / (o * r));
    }
  } else {
    anova.push({ name: 'Part', df: dfP, ss: ssP, ms: msP, F: msP / msE, p: fUpper(msP / msE, dfP, dfE) }, { name: 'Repeatability', df: dfE, ss: ssE, ms: msE });
    vRep = msE;
    vPart = Math.max(0, (msP - msE) / r);
  }
  anova.push({ name: 'Total', df: N - 1, ss: y.reduce((s, v) => s + (v - gm) ** 2, 0), ms: NaN });
  const vRepro = vOp + vInt;
  const vGRR = vRep + vRepro;
  const vTot = vGRR + vPart;
  const src = (name: string, v: number): GaugeSource => ({
    name,
    variance: v,
    sd: Math.sqrt(v),
    contribution: v / vTot,
    studyVar: Math.sqrt(v / vTot),
    tolerance: tolerance && tolerance > 0 ? (6 * Math.sqrt(v)) / tolerance : undefined,
  });
  const sources = [src('Total gauge R&R', vGRR), src('Repeatability', vRep), src('Reproducibility', vRepro)];
  if (o > 1) sources.push(src('Operator', vOp));
  if (o > 1 && !pooled) sources.push(src('Part × Operator', vInt));
  sources.push(src('Part-to-part', vPart), src('Total variation', vTot));
  return { parts: p, operators: o, reps: r, anova, pooled, interactionP, sources, ndc: vGRR > 0 ? Math.max(1, Math.floor(1.41 * Math.sqrt(vPart / vGRR))) : Infinity };
}
