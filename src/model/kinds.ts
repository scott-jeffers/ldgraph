/** How each table type lays out its data. One place, so the grid, graphs, analyses and file formats agree. */
import type { TableKind } from './types';

export interface KindInfo {
  name: string;
  /** A numeric X column on the left (XY, Survival). */
  hasX: boolean;
  /** A text column of row titles on the left (Grouped, Contingency, Parts of whole). */
  hasRowTitles: boolean;
  /** Side-by-side subcolumns per data set (replicates, or subjects in a Nested table). */
  allowReps: boolean;
  /** What each data set is called in the column header. */
  setWord: string;
  /** What a subcolumn is called. */
  subWord: string;
  defaultSets: number;
  defaultReps: number;
  defaultXTitle: string;
}

export const KINDS: Record<TableKind, KindInfo> = {
  xy: { name: 'XY', hasX: true, hasRowTitles: false, allowReps: true, setWord: 'Group', subWord: 'Y', defaultSets: 1, defaultReps: 1, defaultXTitle: 'X' },
  column: { name: 'Column', hasX: false, hasRowTitles: false, allowReps: false, setWord: 'Group', subWord: '', defaultSets: 3, defaultReps: 1, defaultXTitle: '' },
  grouped: { name: 'Grouped', hasX: false, hasRowTitles: true, allowReps: true, setWord: 'Group', subWord: 'Y', defaultSets: 2, defaultReps: 3, defaultXTitle: 'Row' },
  contingency: { name: 'Contingency', hasX: false, hasRowTitles: true, allowReps: false, setWord: 'Outcome', subWord: '', defaultSets: 2, defaultReps: 1, defaultXTitle: 'Group' },
  survival: { name: 'Survival', hasX: true, hasRowTitles: false, allowReps: false, setWord: 'Group', subWord: '', defaultSets: 2, defaultReps: 1, defaultXTitle: 'Days' },
  parts: { name: 'Parts of whole', hasX: false, hasRowTitles: true, allowReps: false, setWord: 'Data set', subWord: '', defaultSets: 1, defaultReps: 1, defaultXTitle: 'Part' },
  multi: { name: 'Multiple variables', hasX: false, hasRowTitles: false, allowReps: false, setWord: 'Variable', subWord: '', defaultSets: 3, defaultReps: 1, defaultXTitle: '' },
  nested: { name: 'Nested', hasX: false, hasRowTitles: false, allowReps: true, setWord: 'Group', subWord: '', defaultSets: 2, defaultReps: 3, defaultXTitle: '' },
};

export function kindInfo(k: TableKind): KindInfo {
  return KINDS[k];
}

/** Short description shown beside the sheet title. */
export function kindLabel(k: TableKind, reps: number, entered?: string): string {
  const i = KINDS[k];
  if (entered) return `${i.name} table, entered as ${entered}`;
  if (k === 'nested') return `Nested table, ${reps} subcolumns per group`;
  return `${i.name} table${i.allowReps && reps > 1 ? `, ${reps} replicates` : ''}`;
}
