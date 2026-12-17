import { create } from 'zustand';

/** Which table the graph builder is open on, if any. */
export const useBuilder = create<{ tableId: string | null; open: (tableId: string) => void; close: () => void }>((set) => ({
  tableId: null,
  open: (tableId) => set({ tableId }),
  close: () => set({ tableId: null }),
}));
