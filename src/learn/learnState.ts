import { create } from 'zustand';
import type { Project } from '../model/types';
import { useStore } from '../model/store';

/** Walkthroughs finished on this computer, so the list can tick them. */
const DONE_KEY = 'ldgraph.learn.done';

function loadDone(): string[] {
  try {
    return JSON.parse(localStorage.getItem(DONE_KEY) ?? '[]');
  } catch {
    return [];
  }
}

interface LearnState {
  /** The Learn panel is showing. */
  open: boolean;
  /** Folded to a small bar, so it covers less of the work. */
  folded: boolean;
  active: string | null;
  step: number;
  /** The project as it was when the current step began. */
  base: Project | null;
  /** Shown after the last step of the active walkthrough. */
  finished: boolean;
  done: string[];
  show: () => void;
  close: () => void;
  fold: (v: boolean) => void;
  start: (id: string) => void;
  go: (step: number) => void;
  finish: () => void;
  leave: () => void;
}

export const useLearn = create<LearnState>((set, get) => ({
  open: false,
  folded: false,
  active: null,
  step: 0,
  base: null,
  finished: false,
  done: loadDone(),
  show: () => set({ open: true, folded: false }),
  close: () => set({ open: false, active: null, finished: false }),
  fold: (folded) => set({ folded }),
  start: (id) => set({ open: true, folded: false, active: id, step: 0, base: useStore.getState().project, finished: false }),
  go: (step) => set({ step, base: useStore.getState().project }),
  finish() {
    const id = get().active;
    const done = id && !get().done.includes(id) ? [...get().done, id] : get().done;
    try {
      localStorage.setItem(DONE_KEY, JSON.stringify(done));
    } catch {
      /* private mode */
    }
    set({ finished: true, done });
  },
  leave: () => set({ active: null, finished: false }),
}));
