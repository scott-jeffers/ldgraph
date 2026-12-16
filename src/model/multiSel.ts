/**
 * Several sheets picked at once, in the navigator or the sheet tabs, with Ctrl/Cmd+click
 * (add or remove one) and Shift+click (everything between, in the order on screen).
 * A plain click still opens one sheet and resets the pick to it. The picked sheets
 * share one right-click menu (src/menu/bulk.ts). Kept apart from the project so picking
 * is not an undo step.
 */
import { create } from 'zustand';
import type { SheetRef } from './types';

export type PickScope = 'nav' | 'tabs';

export const sheetKey = (r: SheetRef) => `${r.kind}:${'id' in r ? r.id : ''}`;

export function keyRef(key: string): SheetRef {
  const [kind, id] = key.split(':');
  return (id ? { kind, id } : { kind }) as SheetRef;
}

/** Sheets that can join a pick: the ones that can be deleted or copied. */
export const pickable = (r: SheetRef) => r.kind === 'table' || r.kind === 'analysis' || r.kind === 'graph' || r.kind === 'layout';

interface MultiSel {
  scope: PickScope | null;
  /** Picked sheets, in screen order. Fewer than two means "just the open sheet". */
  keys: string[];
  /** Where the last plain or Ctrl click landed; Shift+click ranges from here. */
  anchor: string | null;
  set: (scope: PickScope, keys: string[], anchor: string | null) => void;
  clear: () => void;
}

export const useMultiSel = create<MultiSel>((set) => ({
  scope: null,
  keys: [],
  anchor: null,
  set: (scope, keys, anchor) => set({ scope, keys, anchor }),
  clear: () => set({ scope: null, keys: [], anchor: null }),
}));

export interface PickClick {
  ctrl: boolean;
  shift: boolean;
}

/**
 * The pick after a click on `key`, given every pickable key in screen order and the
 * open sheet. Returns null for a plain click, which opens the sheet instead.
 */
export function nextPick(
  prev: { keys: string[]; anchor: string | null },
  order: string[],
  key: string,
  current: string,
  click: PickClick,
): { keys: string[]; anchor: string } | null {
  if (!click.ctrl && !click.shift) return null;
  const base = prev.keys.length ? prev.keys : order.includes(current) ? [current] : [];
  if (click.shift) {
    const from = prev.anchor && order.includes(prev.anchor) ? prev.anchor : order.includes(current) ? current : key;
    const a = order.indexOf(from);
    const b = order.indexOf(key);
    if (a < 0 || b < 0) return { keys: [key], anchor: key };
    const range = order.slice(Math.min(a, b), Math.max(a, b) + 1);
    // Ctrl+Shift adds the range to what is picked; Shift alone replaces it.
    const keys = click.ctrl ? [...new Set([...base, ...range])] : range;
    return { keys: order.filter((k) => keys.includes(k)), anchor: from };
  }
  const keys = base.includes(key) ? base.filter((k) => k !== key) : [...base, key];
  return { keys: order.filter((k) => keys.includes(k)), anchor: key };
}

/** Keys of the pickable items inside an element, in screen (document) order. */
export function screenOrder(root: Element | null): string[] {
  if (!root) return [];
  return [...root.querySelectorAll<HTMLElement>('[data-sheet]')].map((el) => el.dataset.sheet!).filter(Boolean);
}
