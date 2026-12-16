import { useStore } from '../model/store';
import { confirmReplace } from './projectFile';
import type { Project } from '../model/types';
import { importPzfx, type PzfxImport } from './pzfx';
import { importPrism } from './prismFile';
import { APP_NAME } from '../brand';

/**
 * Open an LDGraph project, or add the data tables from a .pzfx or .prism file. Returns a message for the person.
 * With a file handle (Chromium), Save later writes back to the same file.
 */
export async function openFile(f: File, handle?: FileSystemFileHandle): Promise<string | null> {
  const s = useStore.getState();
  const lower = f.name.toLowerCase();
  if (lower.endsWith('.pzfx') || lower.endsWith('.prism')) {
    const r: PzfxImport = lower.endsWith('.prism') ? importPrism(new Uint8Array(await f.arrayBuffer())) : importPzfx(await f.text());
    s.importTables(r.tables);
    const parts = [
      r.tables.length
        ? `Added ${r.tables.length} data table${r.tables.length > 1 ? 's' : ''} from ${f.name}.`
        : `No data tables ${APP_NAME} can read were found in ${f.name}.`,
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
  if (!confirmReplace(`Open ${f.name}?`)) return null;
  s.loadProject(p, { name: f.name, handle });
  return `Opened ${f.name}.`;
}
