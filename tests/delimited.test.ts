import { describe, expect, it } from 'vitest';
import { parseDelimited, tableFromDelimited } from '../src/io/delimited';

describe('CSV and TSV import', () => {
  it('splits quoted fields, doubled quotes and CRLF line ends', () => {
    expect(parseDelimited('a,"b, c","say ""hi"""\r\n1,2,3\r\n')).toEqual([
      ['a', 'b, c', 'say "hi"'],
      ['1', '2', '3'],
    ]);
  });
  it('reads tab-separated text', () => {
    expect(parseDelimited('x\ty\n1\t2')).toEqual([
      ['x', 'y'],
      ['1', '2'],
    ]);
  });
  it('makes an XY table when the first column is an X variable', () => {
    const t = tableFromDelimited('Dose,Rep A,Rep B\n0.1,5,6\n1,20,\n', 'dose')!;
    expect(t.kind).toBe('xy');
    expect(t.xTitle).toBe('Dose');
    expect(t.x).toEqual([0.1, 1]);
    expect(t.datasets.map((d) => d.title)).toEqual(['Rep A', 'Rep B']);
    expect(t.datasets[1].values).toEqual([[6], [null]]);
  });
  it('makes a Column table otherwise, with blanks and text as empty cells', () => {
    const t = tableFromDelimited('Control,Treated\n4.2,5.9\n5.1,n/a\n,6.1\n', 'plant')!;
    expect(t.kind).toBe('column');
    expect(t.datasets[0].values).toEqual([[4.2], [5.1], [null]]);
    expect(t.datasets[1].values).toEqual([[5.9], [null], [6.1]]);
  });
  it('names columns A, B… when there is no header row', () => {
    const t = tableFromDelimited('1,2\n3,4\n', 'n')!;
    expect(t.datasets.map((d) => d.title)).toEqual(['A', 'B']);
    expect(t.datasets[0].values).toEqual([[1], [3]]);
  });
});
