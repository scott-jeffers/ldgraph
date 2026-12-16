import { create } from 'zustand';

/** The help panel: whether it is open, the page shown, and the results it was opened from. */
interface HelpState {
  open: boolean;
  topicId: string | null;
  /** Analysis whose data the checks are run on, when opened from a results sheet. */
  analysisId: string | null;
  show: (topicId?: string | null, analysisId?: string | null) => void;
  go: (topicId: string | null) => void;
  close: () => void;
  toggle: () => void;
}

export const useHelp = create<HelpState>((set, get) => ({
  open: false,
  topicId: null,
  analysisId: null,
  show: (topicId = null, analysisId = null) => set({ open: true, topicId, analysisId }),
  go: (topicId) => set({ topicId }),
  close: () => set({ open: false }),
  toggle: () => (get().open ? set({ open: false }) : set({ open: true })),
}));

export const openHelp = (topicId?: string | null, analysisId?: string | null) => useHelp.getState().show(topicId, analysisId);
