import { create } from 'zustand';

/** The picture digitiser: open or not, and the picture it starts with. */
export const useDigitize = create<{ open: boolean; src: string | null; name: string; show: (src?: string, name?: string) => void; close: () => void }>((set) => ({
  open: false,
  src: null,
  name: '',
  show: (src, name) => set({ open: true, src: src ?? null, name: name ?? '' }),
  close: () => set({ open: false, src: null, name: '' }),
}));

/** Read a picture file as a data URL for the digitiser. */
export function pictureUrl(f: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(f);
  });
}
