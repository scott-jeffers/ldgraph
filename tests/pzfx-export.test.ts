import { describe, expect, it } from 'vitest';
import { emptyProject, newTable } from '../src/model/factory';
import '../server/src/dom';
import { exportPzfx, importPzfx } from '../src/io/pzfx';

describe('.pzfx export follows openly shared files', () => {
  const p = emptyProject();
  const xy = newTable('xy', 'Release', { datasets: 2, replicates: 3, rows: 3 });
  xy.xTitle = 'Time (h)';
  xy.x = [4, 24, 50];
  xy.datasets[0].values = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
  const col = newTable('column', 'Groups', { datasets: 2, rows: 3 });
  col.datasets[0].values = [[1], [2], [3]];
  p.tables = [xy, col];
  const xml = exportPzfx(p);

  it('uses the format namespace and the standard info constants', () => {
    expect(xml).toContain('<GraphPadPrismFile xmlns="http://graphpad.com/prism/Prism.htm" PrismXMLVersion="5.00">');
    expect(xml).toContain('<TableSequence Selected="1">');
    for (const c of ['Experiment Date', 'Experiment ID', 'Notebook ID', 'Project', 'Experimenter', 'Protocol']) expect(xml).toContain(`<Name>${c}</Name>`);
  });
  it('writes an advanced X column for XY tables and no YFormat on column tables', () => {
    expect(xml).toMatch(/<\/XColumn>\n?<XAdvancedColumn Version="1"/);
    expect(xml).toMatch(/<Table ID="Table1" XFormat="none" TableType="OneWay"/);
  });
  it('reads back the same data', () => {
    const back = importPzfx(xml).tables;
    expect(back.map((t) => t.kind)).toEqual(['xy', 'column']);
    expect(back[0].x.slice(0, 3)).toEqual([4, 24, 50]);
    expect(back[0].xTitle).toBe('Time (h)');
    expect(back[0].datasets[0].values[1]).toEqual([4, 5, 6]);
    expect(back[1].datasets[0].values.slice(0, 3)).toEqual([[1], [2], [3]]);
  });
});
