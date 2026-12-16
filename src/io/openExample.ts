import type { Example } from '../examples';
import type { DataTable } from '../model/types';
import { emptyProject, newGraph } from '../model/factory';
import { importPzfx } from './pzfx';
import { newProject } from './library';

/** A placeholder name such as "Data 1", which says nothing about the data. */
const GENERIC = /^(data|table|sheet)\s*\d*$/i;

/**
 * The example's tables with credit on each, and with placeholder names ("Data 1")
 * replaced by the example's title so the navigator says what the data is.
 */
export function exampleTables(ex: Example, xml: string): DataTable[] {
  const tables = importPzfx(xml).tables;
  const generic = tables.filter((t) => GENERIC.test(t.name.trim()));
  let n = 0;
  return tables.map((t) => ({
    ...t,
    name: GENERIC.test(t.name.trim()) ? (generic.length > 1 ? `${ex.title} ${++n}` : ex.title) : t.name,
    credit: { example: ex.title, author: ex.author, license: ex.license, licenseFile: ex.licenseFile, sourceUrl: ex.sourceUrl },
  }));
}

/** Open an example as a project of its own, with credit on every table. */
export async function openExample(ex: Example, xml: string): Promise<number> {
  const tables = exampleTables(ex, xml);
  await newProject({ ...emptyProject(), info: { title: ex.title, experimenter: '', notes: '' }, tables, graphs: tables.map((t) => newGraph(t)) });
  return tables.length;
}
