import { describe as suite, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { cellStats, expandSummary, pseudoValues, readSummary } from '../src/model/summary';
import { newTable } from '../src/model/factory';
import { SAMPLES } from '../src/model/samples';
import { tTest } from '../src/stats/ttest';
import { oneWayAnova } from '../src/stats/anova';
import { twoWayAnova } from '../src/stats/anova2';
import { describe } from '../src/stats/descriptive';
import { runAnalysis } from '../src/analysis/run';

function close(actual: number, expected: number, rel = 1e-9) {
  const ok = Math.abs(actual - expected) <= Math.max(1e-12, rel * Math.abs(expected));
  if (!ok) throw new Error(`expected ${expected}, got ${actual}`);
}
const S = ref.summary;

suite('summary data (mean, SD, n)', () => {
  it('stand-in values reproduce the mean and SD exactly', () => {
    for (const [m, s, n] of [[10, 2, 5], [-3.2, 0.7, 2], [100, 15, 40], [5, 0, 3]] as const) {
      const d = describe(pseudoValues(m, s, n));
      expect(d.n).toBe(n);
      close(d.mean, m, 1e-12);
      close(d.sd, s, 1e-12);
    }
  });

  it('t tests match SciPy ttest_ind_from_stats', () => {
    const i = S.input;
    const a = pseudoValues(i.m1, i.s1, i.n1);
    const b = pseudoValues(i.m2, i.s2, i.n2);
    const pooled = tTest(a, b, 'unpaired');
    close(pooled.t, -S.pooled.t, 1e-10); // LDGraph reports B minus A
    close(pooled.p, S.pooled.p, 1e-9);
    const welch = tTest(a, b, 'welch');
    close(Math.abs(welch.t), Math.abs(S.welch.t), 1e-10);
    close(welch.p, S.welch.p, 1e-9);
  });

  it('one-way ANOVA matches the textbook formula on summaries', () => {
    const r = oneWayAnova(S.anova.groups.map(([m, s, n]) => pseudoValues(m, s, n)));
    close(r.F, S.anova.F, 1e-10);
    close(r.p, S.anova.p, 1e-9);
  });

  it('SEM and %CV formats convert to SD', () => {
    expect(readSummary('semn', [10, 1, 4])!.sd).toBeCloseTo(2, 12);
    expect(readSummary('cvn', [50, 10, 4])!.sd).toBeCloseTo(5, 12);
    const pm = readSummary('pm', [10, 2, 1])!;
    expect([pm.up, pm.down]).toEqual([2, 1]);
    const ul = readSummary('ul', [10, 13, 9])!;
    expect([ul.up, ul.down]).toEqual([3, 1]);
  });

  it('graph statistics come from the summary', () => {
    const t = newTable('xy', 'x', { datasets: 1, rows: 1, yFormat: 'semn' });
    t.datasets[0].values = [[10, 1, 4]];
    const c = cellStats(t, 0, 0)!;
    close(c.sd, 2);
    close(c.sem, 1);
    expect(c.points).toEqual([]);
  });

  it('two-way ANOVA on summaries equals the raw-data result', () => {
    const raw = SAMPLES.find((s) => s.key === 'tooth')!.build();
    const summ = newTable('grouped', 's', { datasets: 2, rows: 3, yFormat: 'sdn' });
    raw.datasets.forEach((d, i) => {
      summ.datasets[i].values = d.values.map((row) => {
        const v = describe(row.filter((x): x is number => x !== null));
        return [v.mean, v.sd, v.n];
      });
    });
    const cells = (t: typeof raw) => [0, 1, 2].map((r) => t.datasets.map((d) => d.values[r].filter((x): x is number => x !== null)));
    const a = twoWayAnova(cells(raw));
    const b = twoWayAnova(cells(expandSummary(summ)));
    expect(a.terms.filter((t) => Number.isFinite(t.F)).length).toBe(3);
    a.terms.forEach((term, k) => {
      if (!Number.isFinite(term.F)) return;
      close(b.terms[k].F, term.F, 1e-9);
      close(b.terms[k].p, term.p, 1e-8);
    });
  });

  it('refuses analyses that need the individual values', () => {
    const t = newTable('column', 'c', { datasets: 2, rows: 1, yFormat: 'sdn' });
    t.datasets[0].values = [[1, 1, 5]];
    t.datasets[1].values = [[2, 1, 5]];
    const ids = t.datasets.map((d) => d.id);
    const base = { id: 'a', name: 'a', tableId: t.id, datasetIds: ids };
    expect(runAnalysis({ ...base, type: 'nonparam', options: {} }, t).error).toMatch(/individual values/);
    expect(runAnalysis({ ...base, type: 'ttest', options: { tKind: 'paired' } }, t).error).toMatch(/paired/);
    const ok = runAnalysis({ ...base, type: 'ttest', options: { tKind: 'unpaired' } }, t);
    expect(ok.error).toBeUndefined();
    expect(ok.summary).toMatch(/Computed from the entered Mean, SD and N/);
  });
});
