import { create } from 'zustand';

interface Toast {
  id: number;
  text: string;
}

interface UI {
  toasts: Toast[];
  toast: (text: string) => void;
  dismiss: (id: number) => void;
  canInstall: boolean;
  updateReady: boolean;
  setCanInstall: (v: boolean) => void;
  setUpdateReady: (v: boolean) => void;
  /** The start screen is showing over the open project (Home). */
  home: boolean;
  setHome: (v: boolean) => void;
  /** A cell for the data grid to select when it next shows this table ("Show in table" on a graph point). */
  gotoCell: GotoCell | null;
  setGotoCell: (c: GotoCell | null) => void;
  /** The Share dialog is open. */
  shareOpen: boolean;
  setShareOpen: (v: boolean) => void;
}

export interface GotoCell {
  tableId: string;
  /** Data set, row and replicate (subcolumn). */
  ds: number;
  row: number;
  rep: number;
}

let n = 0;
export const useUI = create<UI>((set) => ({
  toasts: [],
  toast(text) {
    const id = ++n;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 7000);
  },
  dismiss(id) {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
  canInstall: false,
  updateReady: false,
  setCanInstall: (v) => set({ canInstall: v }),
  setUpdateReady: (v) => set({ updateReady: v }),
  home: false,
  setHome: (v) => set({ home: v }),
  gotoCell: null,
  setGotoCell: (c) => set({ gotoCell: c }),
  shareOpen: false,
  setShareOpen: (v) => set({ shareOpen: v }),
}));
