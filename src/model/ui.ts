import { create } from 'zustand';

interface Toast {
  id: number;
  text: string;
}

export type LinkAsk = { kind: 'lock'; hash: string } | { kind: 'parts'; id: string; n: number; have: number[] };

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
  /** A link that needs something before it opens: a passphrase, or the rest of its pieces. */
  linkAsk: LinkAsk | null;
  setLinkAsk: (a: LinkAsk | null) => void;
  setShareOpen: (v: boolean) => void;
  /** The sample size and power calculator is open. */
  powerOpen: boolean;
  designOpen: boolean;
  setDesignOpen: (v: boolean) => void;
  setPowerOpen: (v: boolean) => void;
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
  linkAsk: null,
  setLinkAsk: (a) => set({ linkAsk: a }),
  setShareOpen: (v) => set({ shareOpen: v }),
  powerOpen: false,
  designOpen: false,
  setDesignOpen: (v) => set({ designOpen: v }),
  setPowerOpen: (v) => set({ powerOpen: v }),
}));
