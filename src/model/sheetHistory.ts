// Back and forward through the sheets you've looked at, like a browser's history.
// Alt+Left and Alt+Right, or a mouse's back and forward buttons, move through it.

import { create } from 'zustand';
import type { Project, SheetRef } from './types';
import { familyTableId, useStore } from './store';

const LIMIT = 100;
const same = (a: SheetRef, b: SheetRef) => a.kind === b.kind && ('id' in a ? a.id : '') === ('id' in b ? b.id : '');

function exists(p: Project, r: SheetRef): boolean {
  switch (r.kind) {
    case 'table':
      return p.tables.some((t) => t.id === r.id);
    case 'analysis':
      return p.analyses.some((a) => a.id === r.id);
    case 'graph':
      return p.graphs.some((g) => g.id === r.id);
    case 'layout':
      return (p.layouts ?? []).some((l) => l.id === r.id);
    default:
      return true;
  }
}

export const useSheetHistory = create<{ back: SheetRef[]; forward: SheetRef[] }>(() => ({ back: [], forward: [] }));

let moving = false;
let lastProject: string | null = null;

// Record every change of sheet, unless it came from Back or Forward. A new project starts a fresh history.
useStore.subscribe((s, prev) => {
  if (s.projectId !== lastProject) {
    lastProject = s.projectId;
    useSheetHistory.setState({ back: [], forward: [] });
    return;
  }
  if (moving || same(s.current, prev.current)) return;
  useSheetHistory.setState((h) => ({ back: [...h.back.slice(-LIMIT + 1), prev.current], forward: [] }));
});

function go(from: 'back' | 'forward'): boolean {
  const st = useStore.getState();
  const h = useSheetHistory.getState();
  const stack = [...h[from]];
  let target: SheetRef | undefined;
  while ((target = from === 'back' ? stack.pop() : stack.shift()) && !exists(st.project, target));
  if (!target) {
    useSheetHistory.setState({ [from]: [] });
    return false;
  }
  const other = from === 'back' ? [st.current, ...h.forward] : [...h.back, st.current];
  useSheetHistory.setState(from === 'back' ? { back: stack, forward: other } : { back: other, forward: stack });
  moving = true;
  st.select(target);
  moving = false;
  return true;
}

export const goBack = () => go('back');
export const goForward = () => go('forward');

/** The current table's family: the table, then its results, then its graphs. */
export function familySheets(p: Project, current: SheetRef): SheetRef[] {
  const tid = familyTableId(p, current);
  if (!tid) return [];
  return [
    { kind: 'table', id: tid },
    ...p.analyses.filter((a) => a.tableId === tid).map((a) => ({ kind: 'analysis', id: a.id }) as SheetRef),
    ...p.graphs.filter((g) => g.tableId === tid).map((g) => ({ kind: 'graph', id: g.id }) as SheetRef),
  ];
}

/** Move to the previous or next tab in the family, wrapping around. */
export function stepFamily(dir: 1 | -1): boolean {
  const st = useStore.getState();
  const fam = familySheets(st.project, st.current);
  if (fam.length < 2) return false;
  const i = fam.findIndex((r) => same(r, st.current));
  st.select(fam[(i + dir + fam.length) % fam.length]);
  return true;
}
