import type { Example } from '../examples';
import type { DataTable, Project } from '../model/types';
import { emptyProject, newGraph } from '../model/factory';
import { importPzfx } from './pzfx';
import { newProject } from './library';
import { useBuilder } from '../builder/state';

/** A placeholder name such as "Data 1", which says nothing about the data. */
const GENERIC = /^(data|table|sheet)\s*\d*$/i;

/**
 * The example's tables with credit on each, and with placeholder names ("Data 1")
 * replaced by the example's title so the navigator says what the data is.
 */
/** The tables in an example's file: a .pzfx, or an LDGraph project file. */
export function exampleFileTables(ex: Example, text: string): DataTable[] {
  if (ex.file?.endsWith('.ldgraph')) return (JSON.parse(text) as Project).tables;
  return importPzfx(text).tables;
}

export function exampleTables(ex: Example, xml: string): DataTable[] {
  const tables = exampleFileTables(ex, xml);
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
  // A whole example project (its own analyses, graphs and layouts) opens as it was made.
  const whole = ex.file?.endsWith('.ldgraph') ? (JSON.parse(xml) as Project) : null;
  if (whole?.graphs?.length) await newProject({ ...whole, tables });
  else await newProject({ ...emptyProject(), info: { title: ex.title, experimenter: '', notes: '' }, tables, graphs: tables.map((t) => newGraph(t)) });
  if (ex.builder && tables[0]) useBuilder.getState().open(tables[0].id);
  return tables.length;
}
