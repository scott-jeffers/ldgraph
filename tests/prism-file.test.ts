import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { importPrism, parseCsv } from '../src/io/prismFile';

// A tiny project laid out the way .prism files store data: document.json lists the data
// sheets, each sheet points at a table whose values sit in data/tables/<uid>/data.csv.
function project(sheets: { id: string; title: string; table: Record<string, unknown>; csv: string; sets: Record<string, unknown> }[]) {
  const files: Record<string, Uint8Array> = {
    'document.json': strToU8(JSON.stringify({ sheets: { data: sheets.map((s) => s.id) } })),
  };
  for (const s of sheets) {
    files[`data/sheets/${s.id}/sheet.json`] = strToU8(JSON.stringify({ title: s.title, table: s.table }));
    files[`data/tables/${s.table.uid}/data.csv`] = strToU8(s.csv);
    for (const [id, body] of Object.entries(s.sets)) files[`data/sets/${id}.json`] = strToU8(JSON.stringify(body));
  }
  return zipSync(files);
}

describe('.prism import', () => {
  it('parses quoted CSV fields', () => {
    expect(parseCsv('a,"b, c",\n"say ""hi""",2\r\n')).toEqual([
      ['a', 'b, c', ''],
      ['say "hi"', '2'],
    ]);
  });

  it('reads XY tables with row titles, X and replicates', () => {
    const bytes = project([
      {
        id: 'S1',
        title: 'Dose response',
        table: { uid: 'T1', format: 'xy', dataFormat: 'y_replicates', replicatesCount: 2, dataSets: ['A', 'B'], xDataSet: 'X', xDataSetFormat: 'y_single', rowTitlesDataSet: 'R' },
        csv: 'first,1,10,11,20,21\n,2,12,,22,23\n',
        sets: { A: { title: { string: 'Control' } }, B: { title: 'Drug' }, X: { title: 'Dose' } },
      },
    ]);
    const r = importPrism(bytes);
    expect(r.skipped).toEqual([]);
    const t = r.tables[0];
    expect(t.kind).toBe('xy');
    expect(t.name).toBe('Dose response');
    expect(t.replicates).toBe(2);
    expect(t.xTitle).toBe('Dose');
    expect(t.x).toEqual([1, 2]);
    expect(t.datasets.map((d) => d.title)).toEqual(['Control', 'Drug']);
    expect(t.datasets[0].values).toEqual([[10, 11], [12, null]]);
    expect(t.datasets[1].values).toEqual([[20, 21], [22, 23]]);
  });

  it('builds X from a series', () => {
    const bytes = project([
      {
        id: 'S1',
        title: 'Time course',
        table: { uid: 'T1', format: 'xy', dataFormat: 'y_single', dataSets: ['A'], xDataSet: 'X', xDataSetFormat: 'series' },
        csv: '5\n6\n7\n',
        sets: { A: { title: 'Signal' }, X: { title: 'Minutes', replicates: [{ startValue: 0, interval: 15 }] } },
      },
    ]);
    const t = importPrism(bytes).tables[0];
    expect(t.x).toEqual([0, 15, 30]);
    expect(t.datasets[0].values).toEqual([[5], [6], [7]]);
  });

  it('reads nested and multiple-variable tables', () => {
    const bytes = project([
      {
        id: 'S1',
        title: 'Cells',
        table: { uid: 'T1', format: 'nested', dataFormat: 'y_replicates', replicatesCount: 2, dataSets: ['A', 'B'] },
        csv: '1,2,3,4\n5,,7,8\n,6,,\n',
        sets: { A: { title: 'WT' }, B: { title: 'KO' } },
      },
      {
        id: 'S2',
        title: 'Patients',
        table: { uid: 'T2', format: 'multivariable', dataFormat: 'y_single', dataSets: ['A', 'B'], rowTitlesDataSet: 'R' },
        csv: 'p1,60,1.7\np2,72,1.8\n',
        sets: { A: { title: 'Weight' }, B: { title: 'Height' } },
      },
    ]);
    const [nested, multi] = importPrism(bytes).tables;
    expect(nested.kind).toBe('nested');
    expect(nested.replicates).toBe(2);
    expect(nested.datasets[0].values).toEqual([[1, 2], [5, null], [null, 6]]);
    expect(nested.datasets[1].values).toEqual([[3, 4], [7, 8], [null, null]]);
    expect(multi.kind).toBe('multi');
    expect(multi.datasets.map((d) => d.title)).toEqual(['Weight', 'Height']);
    expect(multi.datasets[1].values).toEqual([[1.7], [1.8]]);
  });

  it('reads tables entered as mean, SD and n', () => {
    const bytes = project([
      {
        id: 'S1',
        title: 'Means',
        table: { uid: 'T1', format: 'grouped', dataFormat: 'y_sd_n', dataSets: ['A'] },
        csv: '1,2,3\n',
        sets: {},
      },
    ]);
    const r = importPrism(bytes);
    expect(r.skipped).toEqual([]);
    expect(r.tables[0].yFormat).toBe('sdn');
    expect(r.tables[0].replicates).toBe(3);
    expect(r.tables[0].datasets[0].values).toEqual([[1, 2, 3]]);
  });

  it('rejects files that are not zip archives', () => {
    expect(() => importPrism(strToU8('PCFFGRA4 old binary'))).toThrow(/older format/);
  });
});

describe('.prism graphs', () => {
  it('names graphs as the file does and shows only the data sets each graph drew', async () => {
    const files: Record<string, Uint8Array> = {
      'document.json': strToU8(JSON.stringify({ sheets: { data: ['S1'], graphs: ['G1', 'G2'] } })),
      'data/sheets/S1/sheet.json': strToU8(JSON.stringify({ title: 'Release', table: { uid: 'T1', format: 'xy', dataFormat: 'y_single', dataSets: ['A', 'B'], xDataSet: 'X', xDataSetFormat: 'y_single' } })),
      'data/tables/T1/data.csv': strToU8('1,10,20\n2,11,21\n'),
      'data/sets/A.json': strToU8(JSON.stringify({ title: 'Aggregate' })),
      'data/sets/B.json': strToU8(JSON.stringify({ title: 'Individual' })),
      'data/sets/X.json': strToU8(JSON.stringify({ title: 'Time (hr)' })),
      'graphs/G1/sheet.json': strToU8(JSON.stringify({ title: 'Aggregate release', inputDataSets: ['A'] })),
      'graphs/G2/sheet.json': strToU8(JSON.stringify({ title: { string: 'Both' }, inputDataSets: ['A', 'B'] })),
    };
    const r = importPrism(zipSync(files));
    expect(r.graphs).toEqual([
      { title: 'Aggregate release', table: 0, dataSets: [0] },
      { title: 'Both', table: 0, dataSets: [0, 1] },
    ]);
    const { graphsFor } = await import('../src/io/openFile');
    const gs = graphsFor(r);
    expect(gs.map((g) => g.name)).toEqual(['Aggregate release', 'Both']);
    const t = r.tables[0];
    expect(gs[0].options.series?.[t.datasets[1].id]?.hidden).toBe(true);
    expect(gs[0].options.series?.[t.datasets[0].id]?.hidden).toBe(false);
    expect(gs[1].options.series).toBeUndefined();
  });
});
