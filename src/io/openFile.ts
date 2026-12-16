import { useStore } from '../model/store';
import type { Project } from '../model/types';
import { importPzfx } from './pzfx';
import { APP_NAME } from '../brand';

/** Open an LDGraph project, or add the data tables from a Prism XML (.pzfx) file. Returns a message for the person. */
export async function openFile(f: File): Promise<string | null> {
  const s = useStore.getState();
  if (f.name.toLowerCase().endsWith('.pzfx')) {
    const r = importPzfx(await f.text());
    s.importTables(r.tables);
    const parts = [
      r.tables.length
        ? `Added ${r.tables.length} data table${r.tables.length > 1 ? 's' : ''} from ${f.name}.`
        : `No XY or Column tables were found in ${f.name}.`,
      r.skipped.length ? `Not imported yet: ${r.skipped.join(', ')}.` : '',
    ].filter(Boolean);
    return parts.join(' ');
  }
  let p: Project;
  try {
    p = JSON.parse(await f.text()) as Project;
  } catch {
    throw new Error(`${f.name} isn't an ${APP_NAME} project.`);
  }
  if (p.format !== 'ldgraph-project') throw new Error(`${f.name} isn't an ${APP_NAME} project.`);
  s.loadProject(p);
  return `Opened ${f.name}.`;
}
