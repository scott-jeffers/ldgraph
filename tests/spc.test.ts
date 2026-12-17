import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { c4, capability, controlChart, d2, d3, gaugeRR, runRules } from '../src/stats/spc';

const R = (ref as unknown as { spc: Record<string, any> }).spc;
const W: number[] = [247.7, 250.7, 251.9, 249.0, 247.5, 249.9, 250.9, 252.1, 247.7, 247.5, 251.3, 250.9, 252.9, 251.9, 249.8, 249.5, 254.9, 249.5, 248.5, 247.8, 250.2, 250.3, 249.3, 249.9, 250.5, 251.3, 252.1, 250.4, 246.6, 251.3, 247.3, 249.7, 247.2, 250.0, 248.5, 250.4, 256.3, 249.9, 251.6, 247.5, 249.5, 251.3, 249.8, 250.7, 250.2, 248.1, 251.1, 248.5, 253.6, 249.0, 251.3, 250.0, 251.8, 248.9, 251.9, 249.8, 252.4, 251.2, 250.3, 248.5, 251.5, 250.9, 253.1, 249.3, 251.1, 251.0, 250.5, 250.4, 250.3, 248.9, 248.1, 249.2, 251.1, 252.9, 251.9, 252.0, 251.5, 251.3, 250.3, 251.5, 253.4, 249.4, 248.7, 253.7, 250.5, 251.8, 251.7, 247.8, 254.6, 253.4, 250.3, 251.4, 250.2, 248.3, 249.8, 252.3, 253.7, 252.9, 251.7, 254.2, 250.2, 253.1, 253.7, 251.0, 248.2, 249.9, 252.1, 252.6, 254.5, 249.7, 251.6, 252.8, 251.3, 247.1, 253.1, 256.0, 253.5, 249.9, 250.8, 252.0, 256.3, 252.8, 251.8, 254.6, 251.4];
const close = (a: number, b: number, tol = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(tol * Math.max(1, Math.abs(b)));

describe('control chart constants', () => {
  it('d2 and d3 match numerical integration to the table precision', () => {
    for (const [n, v] of Object.entries(R.d2)) close(d2(+n), v as number, 6e-4);
    for (const [n, v] of Object.entries(R.d3)) close(d3(+n), v as number, 8e-4);
    for (const [n, v] of Object.entries(R.c4)) close(c4(+n), v as number, 1e-9);
  });
});

describe('control charts', () => {
  it('individuals and moving range', () => {
    const c = controlChart(W, 1);
    expect(c.kind).toBe('imr');
    close(c.mean, R.imr.mean);
    close(c.sigmaWithin, R.imr.sigma, 1e-3);
    close(c.location.ucl, R.imr.ucl, 1e-5);
    close(c.dispersion.ucl, R.imr.mr_ucl, 1e-3);
  });
  it('mean and range, mean and SD', () => {
    const r = controlChart(W, 5);
    expect(r.kind).toBe('xbarr');
    expect(r.subgroups).toBe(25);
    close(r.location.center, R.xbarr.grand);
    close(r.dispersion.center, R.xbarr.rbar);
    close(r.sigmaWithin, R.xbarr.sigma, 1e-3);
    close(r.location.ucl, R.xbarr.ucl, 1e-5);
    close(r.dispersion.ucl, R.xbarr.r_ucl, 1e-3);
    (r.location.y as number[]).forEach((m, i) => close(m, R.xbarr.means[i]));
    const s = controlChart(W, 5, 'xbars');
    close(s.dispersion.center, R.xbars.sbar);
    close(s.sigmaWithin, R.xbars.sigma);
    close(s.location.ucl, R.xbars.ucl);
    close(s.dispersion.ucl, R.xbars.s_ucl);
  });
  it('drops an incomplete last subgroup', () => {
    const c = controlChart(W.slice(0, 23), 5);
    expect(c.subgroups).toBe(4);
    expect(c.leftOver).toBe(3);
  });
  it('flags the shift at the end of the sample', () => {
    const c = controlChart(W, 5);
    expect(c.location.flags.length).toBeGreaterThan(0);
    expect(Math.min(...c.location.flags.map((f) => f.i))).toBeGreaterThanOrEqual(19);
  });
});

describe('run rules', () => {
  const s = (n: number) => Array(n).fill(1);
  it('rule 1: beyond 3 sigma', () => {
    expect(runRules([0, 0.5, 3.2, -0.1, -3.5], 0, s(5), 'limits')).toEqual([
      { i: 2, rules: [1] },
      { i: 4, rules: [1] },
    ]);
  });
  it('nine (Nelson) and eight (Western Electric) on one side', () => {
    const y = [0.2, 0.3, 0.1, 0.5, 0.4, 0.2, 0.6, 0.1, 0.3];
    expect(runRules(y, 0, s(9), 'nelson').map((f) => f.i)).toEqual([8]);
    expect(runRules(y, 0, s(9), 'we').map((f) => f.i)).toEqual([7, 8]);
  });
  it('six points steadily rising', () => {
    expect(runRules([-0.5, -0.4, -0.2, 0, 0.1, 0.3], 0, s(6), 'nelson')).toEqual([{ i: 5, rules: [3] }]);
  });
  it('fourteen alternating', () => {
    const y = Array.from({ length: 14 }, (_, i) => (i % 2 ? 0.5 : -0.5));
    expect(runRules(y, 0, s(14), 'nelson')).toEqual([{ i: 13, rules: [4] }]);
  });
  it('two of three beyond 2 sigma, four of five beyond 1 sigma', () => {
    expect(runRules([0, 2.5, 0.2, 2.2], 0, s(4), 'we')).toEqual([{ i: 3, rules: [5] }]);
    expect(runRules([1.5, 1.2, 0.3, 1.4, 1.1], 0, s(5), 'we')).toEqual([{ i: 4, rules: [6] }]);
  });
  it('fifteen hugging the center, eight avoiding it', () => {
    const hug = Array.from({ length: 15 }, (_, i) => (i % 3 === 0 ? 0.3 : -0.2));
    expect(runRules(hug, 0, s(15), 'nelson').find((f) => f.i === 14)?.rules).toContain(7);
    const avoid = [1.5, -1.5, 1.2, -1.3, 1.4, -1.6, 1.1, -1.2];
    expect(runRules(avoid, 0, s(8), 'nelson').find((f) => f.i === 7)?.rules).toContain(8);
  });
});

describe('process capability', () => {
  it('matches the reference with the within SD from the range chart', () => {
    const c = controlChart(W, 5);
    const cap = capability(W, c.sigmaWithin, 244, 256, 250);
    const r = R.capability;
    close(cap.cp!, r.cp, 1e-3);
    close(cap.cpk, r.cpk, 1e-3);
    close(cap.cpCI![0], r.cp_ci[0], 1e-3);
    close(cap.cpCI![1], r.cp_ci[1], 1e-3);
    close(cap.cpkCI[0], r.cpk_ci[0], 1e-3);
    close(cap.pp!, r.pp);
    close(cap.ppk, r.ppk);
    close(cap.cpm!, r.cpm);
    close(cap.ppmOverall, r.ppm_overall, 1e-6);
    close(cap.ppmWithin, r.ppm_within, 1e-2);
  });
  it('works with one limit', () => {
    const cap = capability(W, 2, undefined, 256);
    expect(cap.cp).toBeUndefined();
    close(cap.cpk, (256 - cap.mean) / 6);
  });
});

describe('gauge R&R', () => {
  const G: [number, string, number][] = (ref as any).spc_gauge_data;
  it('matches the ANOVA method', () => {
    const g = gaugeRR(G.map((x) => x[0]), G.map((x) => x[1]), G.map((x) => x[2]), 6);
    const r = R.gauge;
    expect(g.pooled).toBe(r.pooled);
    close(g.interactionP, r.p_int);
    const v = (n: string) => g.sources.find((s) => s.name === n)!;
    close(v('Repeatability').variance, r.v_rep);
    close(v('Operator').variance, r.v_op);
    close(v('Part × Operator').variance, r.v_int);
    close(v('Part-to-part').variance, r.v_part);
    close(v('Total gauge R&R').contribution, r.pct_contrib_grr);
    close(v('Total gauge R&R').studyVar, r.pct_sv_grr);
    close(v('Total gauge R&R').tolerance!, r.pct_tol_grr);
    expect(g.ndc).toBe(r.ndc);
  });
  it('needs a balanced study', () => {
    expect(() => gaugeRR([1, 1, 2], ['A', 'A', 'A'], [1, 2, 3])).toThrow(/same number of times/);
  });
});

describe('control chart and gauge R&R analyses', () => {
  it('runs on the samples', async () => {
    const { SAMPLES } = await import('../src/model/samples');
    const { runAnalysis } = await import('../src/analysis/run');
    const tw = SAMPLES.find((x) => x.key === 'tabletweight')!.build();
    const a = { id: 'a', type: 'spc', name: 'SPC', tableId: tw.id, datasetIds: tw.datasets.map((d) => d.id), options: { spcSubgroup: 5, specLSL: 244, specUSL: 256, specTarget: 250 } } as never;
    const out = runAnalysis(a, tw);
    expect(out.error).toBeUndefined();
    expect(out.tabs.map((x) => x.name)).toEqual(['Control chart', 'Control limits', 'Capability']);
    expect(out.spc?.charts[0].chart.kind).toBe('xbarr');
    expect(out.summary).toMatch(/out-of-control signal.*Cpk 0\.9/);
    const gs = SAMPLES.find((x) => x.key === 'gauge')!.build();
    const g = runAnalysis({ id: 'g', type: 'gaugerr', name: 'GRR', tableId: gs.id, datasetIds: gs.datasets.map((d) => d.id), options: { grrTolerance: 6 } } as never, gs);
    expect(g.error).toBeUndefined();
    expect(g.summary).toMatch(/20\.79% of the study variation and 30\.19% of the tolerance, with 6 distinct categories/);
  });
});
