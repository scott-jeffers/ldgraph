import { create } from 'zustand';

/** Which optional parts of the window show, kept in this browser. */
export interface ViewPrefs {
  /** Tabs above the sheet for the open table's family. The navigator already lists every sheet. */
  sheetTabs: boolean;
  /** Tiles for this browser's projects above the navigator tree. */
  projectTiles: boolean;
}

const KEY = 'ldgraph.view';
const DEFAULTS: ViewPrefs = { sheetTabs: true, projectTiles: true };

function load(): ViewPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<ViewPrefs>;
    return { sheetTabs: v.sheetTabs !== false, projectTiles: v.projectTiles !== false };
  } catch {
    return DEFAULTS;
  }
}

export const useViewPrefs = create<ViewPrefs & { setView: (p: Partial<ViewPrefs>) => void }>((set, get) => ({
  ...load(),
  setView(p) {
    set(p);
    const { sheetTabs, projectTiles } = get();
    try {
      localStorage.setItem(KEY, JSON.stringify({ sheetTabs, projectTiles }));
    } catch {
      /* private mode: the choice lasts for this visit */
    }
  },
}));
