import { create } from 'zustand';

/** First-run tour state, kept apart from the component so the tour can be started from Help. */
const SEEN_KEY = 'ldgraph.tour';

export const seen = () => {
  try {
    return !!localStorage.getItem(SEEN_KEY);
  } catch {
    return true;
  }
};
const markSeen = () => {
  try {
    localStorage.setItem(SEEN_KEY, 'seen');
  } catch {
    /* private mode */
  }
};

export const useTour = create<{ step: number | null; offer: boolean; start: () => void; set: (s: number | null) => void; dismiss: () => void }>((set) => ({
  step: null,
  offer: false,
  start: () => set({ step: 0, offer: false }),
  set: (step) => set({ step }),
  dismiss: () => {
    markSeen();
    set({ step: null, offer: false });
  },
}));
