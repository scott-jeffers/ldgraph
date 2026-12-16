import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { strToU8, zipSync } from 'fflate';
// Workers have no DOMParser either; the server installs this same shim.
import '../server/src/dom';
import { buildProject } from '../src/api/build';
import { ldgraphFile } from '../src/api/outputs';
import { SpecError } from '../src/api/spec';
import { findTool } from '../src/api/tools';
import { decodeProject } from '../src/io/shareLink';

const open = (args: Record<string, unknown>) => Promise.resolve(findTool('open_file')!.run(args));
const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');

// A zipped project laid out like tests/prism-file.test.ts: one column table, two data sets.
function zippedProject() {
  return zipSync({
    'document.json': strToU8(JSON.stringify({ sheets: { data: ['S1'] } })),
    'data/sheets/S1/sheet.json': strToU8(
      JSON.stringify({ title: 'Day 21', table: { uid: 'T1', format: 'column', dataFormat: 'y_single', dataSets: ['A', 'B'] } }),
    ),
    'data/tables/T1/data.csv': strToU8('412,290\n388,305\n455,262\n501,318\n397,274\n430,301\n'),
    'data/sets/A.json': strToU8(JSON.stringify({ title: 'Vehicle' })),
    'data/sets/B.json': strToU8(JSON.stringify({ title: 'Drug' })),
  });
}

const linked = (url: string) => decodeProject(new URL(url).hash);

describe('API: open_file', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('opens a zipped project file, runs a t test and returns a link', async () => {
    const out = await open({ name: 'tumor.prism', content_base64: b64(zippedProject()), analyses: [{ type: 'ttest', table: 'Day 21' }], pictures: false });
    const tables = out.data.tables as { name: string; data_sets: string[] }[];
    expect(tables).toEqual([{ name: 'Day 21', type: 'column', data_sets: ['Vehicle', 'Drug'] }]);
    expect(out.text).toContain('Opened tumor.prism: 1 data table.');
    expect(out.text).toMatch(/P value/);
    const p = linked(out.data.link as string);
    expect(p.tables[0].datasets[1].values.map((r) => r[0])).toEqual([290, 305, 262, 318, 274, 301]);
    expect(p.analyses[0].type).toBe('ttest');
    // One graph per table by default.
    expect(p.graphs).toHaveLength(1);
  });

  it('opens an XML data-table file and writes one back', async () => {
    const xml = readFileSync('public/examples/cats.pzfx', 'utf8');
    const out = await open({ name: 'cats.pzfx', content_text: xml, pictures: false, pzfx: true });
    expect((out.data.tables as unknown[]).length).toBeGreaterThan(0);
    expect(out.files.some((f) => f.name.endsWith('.pzfx'))).toBe(true);
  });

  it('opens CSV text and draws a picture', async () => {
    const out = await open({ name: 'growth.csv', content_text: 'Time,Control,Treated\n0,1,1\n1,2,1.5\n2,4,2\n3,8,2.6\n' });
    expect(out.data.file).toBe('growth.csv');
    expect(out.graphs.length).toBe(1);
    expect(out.graphs[0].svg).toMatch(/<svg /);
  });

  it('opens an Excel workbook sent as base64', async () => {
    const out = await open({ name: 'sample.xlsx', content_base64: b64(readFileSync('tests/fixtures/sample.xlsx')), pictures: false });
    expect((out.data.tables as unknown[]).length).toBeGreaterThan(0);
  });

  it('keeps an .ldgraph project’s own analyses and graphs', async () => {
    const p = buildProject({
      title: 'Saved',
      tables: [{ name: 'T', type: 'column', data_sets: [{ title: 'A', values: [1, 2, 3] }, { title: 'B', values: [4, 5, 6] }] }],
      analyses: [{ type: 'ttest' }],
      graphs: [{ type: 'bars' }, { type: 'dots' }],
    });
    const out = await open({ name: 'saved.ldgraph', content_text: ldgraphFile(p), pictures: false });
    const again = linked(out.data.link as string);
    expect(again.analyses.map((a) => a.type)).toEqual(['ttest']);
    expect(again.graphs).toHaveLength(2);
  });

  it('downloads a file from an https link', async () => {
    const fetch = vi.fn(async () => new Response('Dose,Response\n1,10\n2,20\n3,30\n', { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const out = await open({ url: 'https://example.org/files/dose.csv', pictures: false });
    expect(fetch).toHaveBeenCalledOnce();
    expect(out.data.file).toBe('dose.csv');
  });

  it('refuses unclear or unreadable input', async () => {
    await expect(open({ name: 'a.csv', content_text: 'x', url: 'https://example.org/a.csv' })).rejects.toThrow(SpecError);
    await expect(open({ content_text: 'a,b\n1,2' })).rejects.toThrow(/name is needed/);
    await expect(open({ name: 'a.xlsx', content_base64: 'not base64!' })).rejects.toThrow(/base64/);
    await expect(open({ name: 'a.docx', content_base64: 'AAAA' })).rejects.toThrow(/can't read \.docx/);
    await expect(open({ url: 'http://example.org/a.csv' })).rejects.toThrow(/https/);
    await expect(open({ name: 'broken.ldgraph', content_text: '{' })).rejects.toThrow(/isn't an LDGraph project/);
  });
});
