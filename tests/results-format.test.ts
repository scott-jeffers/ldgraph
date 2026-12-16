import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { emptyProject, newGraph, newTable } from '../src/model/factory';
import { findPick, graphableRow, leadNumber, listTitle, pickFor, resultsTable, resultsSuggestions } from '../src/analysis/resultsGraph';
import { runAnalysis } from '../src/analysis/run';
import { cleanTicks, GraphSVG, minorTicks } from '../src/graph/GraphSVG';
import { parseLabelList, parseTickList } from '../src/components/AxisDialog';
import { layoutTableData, layoutTableRows, roundCell } from '../src/model/layoutTable';
import { inkOn, layoutTableSvg, tableNaturalMm } from '../src/graph/layoutTableDraw';
import { clampPt, fontCss, fontInfo, pdfFontFile, pdfFontFor, stepSize } from '../src/graph/fonts';
import { graphElementMenu, textMenus } from '../src/menu/graphMenus';
import { tidy, type MenuAction, type MenuSub } from '../src/menu/model';
import type { Analysis, LayoutItem } from '../src/model/types';
import { existsSync } from 'node:fs';

function bp() {
  const t = newTable('column', 'Blood pressure', { datasets: 2, rows: 6 });
  t.datasets[0].title = 'Before';
  t.datasets[1].title = 'After';
  t.datasets[0].values = [150, 155, 160, 158, 152, 157].map((v) => [v]);
  t.datasets[1].values = [140, 148, 150, 146, 141, 147].map((v) => [v]);
  const a: Analysis = { id: 'tt', name: 'Unpaired t test', type: 'ttest', tableId: t.id, datasetIds: t.datasets.map((d) => d.id), options: {} };
  return { t, a, out: runAnalysis(a, t) };
}

describe('graphs of list results (a t test)', () => {
  it('reads the number at the start of a cell', () => {
    expect(leadNumber('−10.28 ± 1.383')).toBeCloseTo(-10.28);
    expect(leadNumber('156.4')).toBe(156.4);
    expect(leadNumber('t=7.4, df=78')).toBeNull();
    expect(listTitle('Difference between means (B − A) ± SEM')).toBe('B − A');
    expect(listTitle('Mean of Before')).toBe('Mean of Before');
  });

  it('makes value rows graphable, but not their interval rows or text', () => {
    const { out } = bp();
    const tab = out.tabs[0];
    const label = (l: string) => tab.rows.find((r) => r.label === l)!;
    expect(graphableRow(tab, label('Difference between means (B − A) ± SEM'))).toBe(true);
    expect(graphableRow(tab, label('Mean of Before'))).toBe(true);
    expect(graphableRow(tab, label('95% confidence interval'))).toBe(false);
    expect(graphableRow(tab, label('P value summary'))).toBe(false);
  });

  it('pairs the difference with the 95% CI under it and draws it as one data set', () => {
    const { a, out } = bp();
    const tab = out.tabs[0];
    const i = tab.rows.findIndex((r) => r.label.startsWith('Difference between means'));
    const pick = pickFor(a.id, tab, i);
    const f = findPick(out, pick)!;
    expect(f.ci?.label).toBe('95% confidence interval');
    expect(f.ciName).toBe('95% CI');
    const t = resultsTable(out, pick, 'g~results');
    expect(t.datasets).toHaveLength(1);
    expect(t.yFormat).toBe('ul');
    const [v, hi, lo] = t.datasets[0].values[0] as number[];
    expect(v).toBeLessThan(0);
    expect(lo).toBeLessThan(v);
    expect(hi).toBeGreaterThan(v);
    expect(t.datasets[0].title).toBe('After − Before');
  });

  it('suggests the difference with its CI first, then the data with the bracket', () => {
    const { a, out } = bp();
    const sug = resultsSuggestions(a, out, 0, 'comparisons');
    expect(sug[0].label).toBe('Difference with its 95% CI');
    expect(sug[1].label).toBe('The data, with this P value as a bracket');
  });

  it('draws a dashed zero line on a difference graph', () => {
    const { t } = bp();
    const g = newGraph(t);
    g.options = { ...g.options, zeroLine: true, yFromZero: true };
    t.datasets[0].values = [[-3], [-5], [-4]];
    t.datasets[1].values = [[-2], [-6], [-1]];
    const svg = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
    expect(svg).toContain('stroke-dasharray="4 3"');
  });
});

describe('custom axes', () => {
  it('parses typed ticks and labels', () => {
    expect(parseTickList('0, 50, 100')).toEqual([0, 50, 100]);
    expect(parseTickList('−1 0 1')).toEqual([-1, 0, 1]);
    expect(parseTickList('1, two')).toBeNull();
    expect(parseLabelList('low, mid, high')).toEqual(['low', 'mid', 'high']);
    expect(parseLabelList('1,000; 2,000')).toEqual(['1,000', '2,000']);
    expect(cleanTicks([3, 1, 1, NaN])).toEqual([1, 3]);
    expect(cleanTicks([])).toBeNull();
  });

  it('puts minor ticks between and beyond the major ticks', () => {
    expect(minorTicks([0, 10, 20], 1, [0, 25])).toEqual([5, 15]);
    expect(minorTicks([0, 10], 4, [0, 10])).toEqual([2, 4, 6, 8]);
    expect(minorTicks([10, 20], 1, [0, 30])).toEqual([15, 5, 25]);
    expect(minorTicks([0, 10], 0, [0, 10])).toEqual([]);
  });

  it('draws the typed ticks with their own labels and extends the axis to them', () => {
    const { t } = bp();
    const g = newGraph(t);
    g.options = { ...g.options, yFromZero: false, yTicks: [100, 140, 180], yTickLabels: ['low', '', 'high mmHg'], yMinor: 1 };
    const svg = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
    expect(svg).toContain('>low<');
    expect(svg).toContain('>high mmHg<');
    // A blank label keeps the number.
    expect(svg).toContain('>140<');
    expect(svg).not.toContain('>160<');
  });

  it('relabels category ticks without touching the data', () => {
    const { t } = bp();
    const g = newGraph(t);
    g.options = { ...g.options, xLabels: { [t.datasets[0].id]: 'Baseline' } };
    const svg = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
    expect(svg).toContain('Baseline');
    expect(t.datasets[0].title).toBe('Before');
  });

  it('offers custom ticks on the axis menu', () => {
    const { t } = bp();
    const g = newGraph(t);
    let opened = '';
    const items = tidy(graphElementMenu({ graph: g, table: t, set: () => {}, openFormat: () => {}, openAxis: (a) => (opened = a) }, { el: 'axis-y' }, null)!);
    const custom = items.find((e) => e.kind !== 'sep' && e.label === 'Custom range and ticks…') as MenuAction;
    custom.run();
    expect(opened).toBe('y');
    expect(items.some((e) => e.kind === 'sub' && e.label === 'Font')).toBe(true);
  });
});

describe('fonts and text sizes', () => {
  it('names each font and its free twin for PDFs', () => {
    expect(fontCss(undefined)).toMatch(/^Arial/);
    expect(fontInfo('times').name).toBe('Times New Roman');
    expect(pdfFontFor(fontCss('times'))).toBe('tinos');
    expect(pdfFontFor(fontCss('calibri'))).toBe('carlito');
    expect(pdfFontFor('Arial, Helvetica, sans-serif')).toBe('arimo');
    for (const fam of ['arimo', 'tinos', 'gelasio', 'carlito', 'caladea', 'cousine'] as const)
      for (const st of ['normal', 'bold', 'italic', 'bolditalic'] as const) expect(existsSync(`public/fonts/${pdfFontFile(fam, st)}`), `${fam} ${st}`).toBe(true);
  });

  it('steps sizes and keeps them in range', () => {
    expect(stepSize(8, 1)).toBe(9);
    expect(stepSize(8, -1)).toBe(7);
    expect(stepSize(24, 1)).toBe(30);
    expect(clampPt(200)).toBe(72);
    expect(clampPt(2)).toBe(4);
  });

  it('draws the graph in the chosen font and title size', () => {
    const { t } = bp();
    const g = newGraph(t);
    g.options = { ...g.options, title: 'BP', fontFamily: 'georgia', titlePt: 18 };
    const svg = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
    expect(svg).toContain('font-family="Georgia, Gelasio, serif"');
    expect(svg).toContain(`font-size="${18 * (96 / 72)}"`);
  });

  it('lists fonts in their own face and sizes with the current one checked', () => {
    const { t } = bp();
    const g = newGraph(t);
    const [font, size] = textMenus({ ...g.options, fontPt: 10 }, () => {}, () => {}) as MenuSub[];
    expect((font.items as MenuAction[]).every((i) => !!i.font)).toBe(true);
    expect((size.items as MenuAction[]).find((i) => i.checked)?.label).toBe('10 pt');
    expect(size.value).toBe('10 pt');
  });
});

describe('presentation tables', () => {
  function proj() {
    const { t, a } = bp();
    const p = emptyProject();
    p.tables.push(t);
    p.analyses.push(a);
    return { p, t, a };
  }
  const item = (patch: Partial<LayoutItem>): LayoutItem => ({ id: 'i1', kind: 'table', x: 0, y: 0, w: 120, h: 80, ...patch });

  it('rounds numbers in cells but leaves P values written with < alone', () => {
    expect(roundCell('156.4321', 1)).toBe('156.4');
    expect(roundCell('−13.0312 to −7.5211', 2)).toBe('−13.03 to −7.52');
    expect(roundCell('<0.0001', 2)).toBe('<0.0001');
    expect(roundCell('t=7.42821, df=78', 2)).toBe('t=7.43, df=78');
  });

  it('leaves out picked rows, renames the title and drops empty headings', () => {
    const { p, a } = proj();
    const rows = layoutTableRows(p, item({ analysisId: a.id }));
    expect(rows.some((r) => r.label === 'P value')).toBe(true);
    const sectionRows = rows.filter((r) => !r.section);
    const d = layoutTableData(p, item({ analysisId: a.id, hiddenRows: sectionRows.map((r) => r.key).filter((k) => k !== 'P value'), title: 'Table 1' }))!;
    expect(d.title).toBe('Table 1');
    expect(d.rows.filter((r) => !r.section).map((r) => r.cells[0])).toEqual(['P value', 'P value']);
    expect(d.rows.every((r, k) => !r.section || (d.rows[k + 1] && !d.rows[k + 1].section))).toBe(true);
  });

  it('draws each style and sizes the box to the table', () => {
    const { p, t } = proj();
    const d = layoutTableData(p, item({ tableId: t.id }))!;
    for (const st of ['journal', 'grid', 'banded', 'plain'] as const) {
      const svg = renderToStaticMarkup(createElement('svg', null, layoutTableSvg('x', d, 0, 0, 400, 300, 10, { tableStyle: st, fontFamily: 'times' })));
      expect(svg).toContain('Times New Roman');
      if (st === 'banded') expect(svg).toContain('#3B4BA8');
    }
    const nat = tableNaturalMm(d, 10);
    expect(nat.w).toBeGreaterThan(20);
    expect(nat.h).toBeGreaterThan(20);
    expect(inkOn('#1E1C3B')).toBe('#fff');
    expect(inkOn('#ECEEF8')).toBe('#000');
  });
});
