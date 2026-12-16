import { describe, expect, it } from 'vitest';
import { projectReportHtml } from '../src/io/projectReport';
import { emptyProject, newGraph, newTable } from '../src/model/factory';

describe('project report', () => {
  it('includes every table, its graph and its results', () => {
    const p = emptyProject();
    const t = newTable('column', 'Plant growth', { datasets: 2, rows: 4 });
    t.datasets.forEach((d, i) => (d.values = [[1 + i], [2 + i], [3 + i], [4.5 + i]]));
    p.tables.push(t);
    p.graphs.push(newGraph(t));
    p.analyses.push({ id: 'a1', name: 'Unpaired t test', type: 'ttest', tableId: t.id, datasetIds: t.datasets.map((d) => d.id), options: {} });
    const html = projectReportHtml(p);
    expect(html).toContain('Plant growth');
    expect(html).toContain('<svg');
    expect(html).toContain('<table class="data">');
    expect(html).toContain('Unpaired t test');
    expect(html).not.toContain('class="err"');
  });
});
