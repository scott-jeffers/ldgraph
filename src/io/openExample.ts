import type { Example } from '../examples';
import { emptyProject, newGraph } from '../model/factory';
import { importPzfx } from './pzfx';
import { newProject } from './library';

/** Open an example as a project of its own, with credit on every table. */
export async function openExample(ex: Example, xml: string): Promise<number> {
  const tables = importPzfx(xml).tables.map((t) => ({
    ...t,
    credit: { example: ex.title, author: ex.author, license: ex.license, licenseFile: ex.licenseFile, sourceUrl: ex.sourceUrl },
  }));
  await newProject({ ...emptyProject(), info: { title: ex.title, experimenter: '', notes: '' }, tables, graphs: tables.map((t) => newGraph(t)) });
  return tables.length;
}

