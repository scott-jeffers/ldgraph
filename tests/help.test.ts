import { describe, expect, it } from 'vitest';
import { ANALYSES } from '../src/analysis/registry';
import { TOPICS, searchTopics, topicById, topicForAnalysis } from '../src/help/topics';
import { assumptionChecks } from '../src/help/checks';
import { newTable } from '../src/model/factory';
import type { Analysis, DataTable } from '../src/model/types';

function column(cols: number[][]): DataTable {
  const t = newTable('column', 'T', { datasets: cols.length, rows: Math.max(...cols.map((c) => c.length)) });
  cols.forEach((c, i) => c.forEach((v, r) => (t.datasets[i].values[r][0] = v)));
  return t;
}
const analysis = (t: DataTable, type: Analysis['type'], options: Analysis['options'] = {}): Analysis => ({
  id: 'a',
  name: 'A',
  type,
  tableId: t.id,
  datasetIds: t.datasets.map((d) => d.id),
  options,
});

describe('help topics', () => {
  it('has a page for every analysis', () => {
    for (const a of ANALYSES) expect(topicForAnalysis(a.type), a.type).toBeTruthy();
  });
  it('has unique ids and working links', () => {
    expect(new Set(TOPICS.map((t) => t.id)).size).toBe(TOPICS.length);
    for (const t of TOPICS) for (const r of t.related ?? []) expect(topicById(r), `${t.id} -> ${r}`).toBeTruthy();
  });
  it('finds tests by name and by keyword', () => {
    expect(searchTopics('t test')[0].id).toBe('analysis-ttest');
    expect(searchTopics('ec50').map((t) => t.id)).toContain('analysis-nonlin');
    expect(searchTopics('sem')[0].id).toBe('idea-sd-sem');
    expect(searchTopics('zzzz')).toEqual([]);
  });
  it('never names other products', () => {
    const text = JSON.stringify(TOPICS).toLowerCase();
    for (const w of ['prism', 'graphpad', 'pzfx']) expect(text).not.toContain(w);
  });
});

describe('assumption checks', () => {
  // Plant growth data (Dobson 1983), the classic one-way ANOVA example.
  const ctrl = [4.17, 5.58, 5.18, 6.11, 4.5, 4.61, 5.17, 4.53, 5.33, 5.14];
  const trt1 = [4.81, 4.17, 4.41, 3.59, 5.87, 3.83, 6.03, 4.89, 4.32, 4.69];
  const trt2 = [6.31, 5.12, 5.54, 5.5, 5.37, 5.29, 4.92, 6.15, 5.8, 5.26];

  it('passes well-behaved ANOVA data', () => {
    const t = column([ctrl, trt1, trt2]);
    const c = assumptionChecks(analysis(t, 'anova1'), t);
    expect(c.map((x) => x.status)).toEqual(['ok', 'ok', 'judge']);
    expect(c[1].detail).toMatch(/Brown-Forsythe/);
  });

  it('flags unequal SDs unless Welch was chosen', () => {
    const wide = ctrl.map((v) => 5 + (v - 5) * 12);
    const t = column([ctrl, wide]);
    expect(assumptionChecks(analysis(t, 'ttest'), t)[1].status).toBe('warn');
    expect(assumptionChecks(analysis(t, 'ttest', { tKind: 'welch' }), t)[1].status).toBe('ok');
  });

  it('flags skewed values and suggests a rank test', () => {
    const skewed = [1, 1.1, 1.2, 1.2, 1.3, 1.4, 1.5, 2, 4, 15, 40];
    const t = column([skewed, skewed.map((v) => v * 1.5)]);
    const c = assumptionChecks(analysis(t, 'ttest'), t)[0];
    expect(c.status).toBe('warn');
    expect(c.suggest).toBe('nonparam');
  });

  it('tests paired differences, and says when there are too few values', () => {
    const t = column([[1, 2, 3, 4], [2, 3, 5, 4]]);
    const c = assumptionChecks(analysis(t, 'ttest', { tKind: 'paired' }), t);
    expect(c[0].label).toBe('Gaussian differences');
    expect(c[0].status).toBe('judge');
  });

  it('lists the page checks for other analyses', () => {
    const t = newTable('xy', 'XY');
    const c = assumptionChecks(analysis(t, 'linreg'), t);
    expect(c.length).toBe(topicForAnalysis('linreg')!.checks!.length);
    expect(c.every((x) => x.status === 'judge')).toBe(true);
  });
});
