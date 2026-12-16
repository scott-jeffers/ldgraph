import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { zipSync, strToU8 } from 'fflate';
import { readXlsx, tablesFromXlsx } from '../src/io/xlsx';

const sample = new Uint8Array(readFileSync(new URL('./fixtures/sample.xlsx', import.meta.url)));

describe('Excel import', () => {
  it('reads every sheet with names and values', () => {
    const s = readXlsx(sample);
    expect(s.map((x) => x.name)).toEqual(['Growth', 'Weights & sizes', 'Notes', 'Empty']);
    expect(s[0].rows[0]).toEqual(['Time', 'Control', 'Drug']);
    expect(s[1].rows[2]).toEqual(['4.5']);
  });
  it('makes one table per sheet with numbers', () => {
    const r = tablesFromXlsx(sample);
    expect(r.tables.map((t) => [t.name, t.kind])).toEqual([
      ['Growth', 'xy'],
      ['Weights & sizes', 'column'],
    ]);
    expect(r.tables[0].x).toEqual([0, 1, 2, 4]);
    expect(r.tables[1].datasets[1].values).toEqual([[3.1], [null], [2.8]]);
    expect(r.skipped).toEqual([]);
  });
  it('reads inline strings, cached formula values and skipped cells', () => {
    const files = {
      'xl/workbook.xml': strToU8('<workbook><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>'),
      'xl/_rels/workbook.xml.rels': strToU8('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'),
      'xl/worksheets/sheet1.xml': strToU8(
        '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Dose</t></is></c><c r="C1" t="inlineStr"><is><t>R&amp;D</t></is></c></row>' +
          '<row r="3"><c r="A3"><v>1</v></c><c r="C3"><f>A3*2</f><v>2</v></c></row></sheetData></worksheet>',
      ),
    };
    const [s] = readXlsx(zipSync(files));
    expect(s.rows).toEqual([['Dose', '', 'R&D'], [], ['1', '', '2']]);
  });
  it('explains a file that is not a workbook', () => expect(() => readXlsx(new Uint8Array([1, 2, 3]))).toThrow(/xlsx/));
});
