import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { mixedRM } from '../src/stats/mixedRM';

const close = (a: number, b: number, tol: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));

describe('mixed-effects repeated measures', () => {
  it('matches statsmodels MixedLM (REML)', () => {
    const R = ref.mixedrm;
    const r = mixedRM(R.rows);
    r.means.forEach((m, j) => close(m, R.means[j], 1e-5));
    close(r.sigma2, R.sigma2, 1e-4);
    close(r.sigma2Subject, R.sigma2Subject, 1e-4);
    close(r.F, R.F, 1e-4);
    expect(r.dfd).toBe(R.dfd);
    close(r.reml, R.reml, 1e-6);
  });
});

import { runAnalysis } from '../src/analysis/run';
import { newTable } from '../src/model/factory';

describe('one-way RM ANOVA with gaps uses the mixed model', () => {
  it('reports the mixed-model F and Tukey comparisons', () => {
    const R = ref.mixedrm;
    const t = newTable('column', 'm', { datasets: 4, rows: R.rows.length });
    t.datasets.forEach((d, j) => (d.values = R.rows.map((row: (number | null)[]) => [row[j]])));
    const out = runAnalysis({ id: 'a', name: 'a', type: 'anova1', tableId: t.id, datasetIds: t.datasets.map((d) => d.id), options: { paired: true } }, t);
    expect(out.error).toBeUndefined();
    const fRow = out.tabs[0].rows.find((r) => r.label === 'F (DFn, DFd)');
    expect(fRow?.value).toContain('(3, 17)');
    expect(out.comparisons?.length).toBe(6);
  });
});
