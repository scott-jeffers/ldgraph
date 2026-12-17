/**
 * Right-click menus: the item model and the pure helpers the menu uses for
 * keyboard movement, type-to-find and placement. No DOM here, so it is unit tested.
 */

export interface MenuAction {
  kind?: 'item';
  label: string;
  run: () => void;
  /** Shortcut in portable form, e.g. "Mod+C", "Shift+F10", "Del". Shown on the right. */
  shortcut?: string;
  /** Why it can't run now. A disabled item stays focusable and reads its reason. */
  disabled?: string | false;
  /** The double-click action for this target. Drawn bold, listed first. */
  primary?: boolean;
  /** The one eosin item (Analyze). */
  accent?: boolean;
  /** Toggle (menuitemcheckbox) or one-of (menuitemradio). */
  checked?: boolean;
  role?: 'checkbox' | 'radio';
  /** A small picture before the label, by name (see graph/typeIcons). */
  icon?: string;
  /** A short tag after the label, such as "suggested". */
  badge?: string;
  /** Color dots after the label, for palettes. */
  swatches?: string[];
  /** A color square before the label, for picking one color. */
  swatch?: string;
  /** A marker before the label, drawn in its color, for picking a marker shape. */
  marker?: { shape: string; color: string; open?: boolean };
  /** The label drawn in this CSS font family, for picking a font. */
  font?: string;
}

export interface MenuSub {
  kind: 'sub';
  label: string;
  /** The current choice, shown on the submenu's own row. */
  swatch?: string;
  marker?: { shape: string; color: string; open?: boolean };
  /** The current value, written small at the right, such as "Arial" or "8 pt". */
  value?: string;
  /** Falsy entries are dropped when the menu opens (see tidy). */
  items: MenuSource;
  disabled?: string | false;
}

export interface MenuSeparator {
  kind: 'sep';
}

/** A small label over a group of items. It can't be focused or run. */
export interface MenuHeading {
  kind: 'heading';
  label: string;
}

export type MenuEntry = MenuAction | MenuSub | MenuSeparator | MenuHeading;

/**
 * The quick bar over a right-click menu: the few formatting controls people reach for most,
 * which apply at once and keep the menu open. Built afresh after every change.
 */
export type QuickControl =
  | { kind: 'swatch'; label: string; color: string; on: boolean; run: () => void }
  | { kind: 'marker'; label: string; shape: string; color: string; open?: boolean; on: boolean; disabled?: string | false; run: () => void }
  | { kind: 'step'; label: string; value: string; dec?: () => void; inc?: () => void }
  | { kind: 'toggle'; label: string; glyph: 'B' | 'I'; on: boolean; run: () => void }
  | { kind: 'text'; label: string; value: string; placeholder?: string; run: (value: string) => void };

export interface QuickGroup {
  label: string;
  controls: QuickControl[];
}

/** Items that can take focus: everything but separators and headings. */
export const focusable = (e: MenuEntry): e is MenuAction | MenuSub => e.kind !== 'sep' && e.kind !== 'heading';

/** Falsy entries are dropped, so callers can write `cond && {…}`. */
export type MenuSource = (MenuEntry | false | null | undefined | '' | 0)[];

/** Drop falsy entries, and separators at the ends or doubled up. */
export function tidy(src: MenuSource): MenuEntry[] {
  const out: MenuEntry[] = [];
  for (const e of src) {
    if (!e) continue;
    // A heading with nothing under it before the next separator heads nothing.
    if (e.kind === 'sep' && out[out.length - 1]?.kind === 'heading') out.pop();
    if (e.kind === 'sep' && (!out.length || out[out.length - 1].kind === 'sep')) continue;
    if (e.kind === 'sub') {
      const items = tidy(e.items);
      if (!items.length) continue;
      out.push({ ...e, items });
      continue;
    }
    out.push(e);
  }
  while (out.length && (out[out.length - 1].kind === 'sep' || out[out.length - 1].kind === 'heading')) out.pop();
  return out;
}

export const SEP: MenuSeparator = { kind: 'sep' };

export function isMacLike(platform = typeof navigator !== 'undefined' ? navigator.platform || navigator.userAgent : ''): boolean {
  return /Mac|iPhone|iPad|iPod/i.test(platform);
}

const MAC_KEYS: Record<string, string> = { Mod: '⌘', Shift: '⇧', Alt: '⌥', Ctrl: '⌃' };
const WORDS: Record<string, string> = { Del: 'Del', Up: '↑', Down: '↓', Left: '←', Right: '→', Plus: '+', Minus: '−' };

/** "Mod+Shift+C" → "Ctrl+Shift+C" on Windows and Linux, "⇧⌘C" on a Mac. */
export function formatShortcut(s: string, mac = isMacLike()): string {
  const parts = s.split('+').map((p) => WORDS[p] ?? p);
  if (!mac) return parts.map((p) => (p === 'Mod' ? 'Ctrl' : p)).join('+');
  const mods = parts.slice(0, -1);
  const key = parts[parts.length - 1];
  const order = ['Ctrl', 'Alt', 'Shift', 'Mod'];
  return mods.sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((m) => MAC_KEYS[m] ?? m).join('') + (key === 'Del' ? '⌫' : key);
}

/** Next focusable index moving by `dir` (wrapping), skipping separators. -1 if none. */
export function step(items: MenuEntry[], from: number, dir: 1 | -1): number {
  const n = items.length;
  for (let k = 1; k <= n; k++) {
    const i = (((from + dir * k) % n) + n) % n;
    if (focusable(items[i])) return i;
  }
  return -1;
}

export function first(items: MenuEntry[]): number {
  return step(items, -1, 1);
}

export function last(items: MenuEntry[]): number {
  return step(items, items.length, -1);
}

/** Type-to-find: the next item after `from` whose label starts with `prefix`. */
export function findByPrefix(items: MenuEntry[], from: number, prefix: string): number {
  const p = prefix.toLowerCase();
  const n = items.length;
  // A repeated single letter cycles; a longer prefix keeps the current item if it still matches.
  const start = p.length > 1 ? 0 : 1;
  for (let k = start; k <= n; k++) {
    const i = (((from + k) % n) + n) % n;
    const e = items[i];
    if (focusable(e) && e.label.toLowerCase().startsWith(p)) return i;
  }
  return -1;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Where to put a menu of size (w, h) opened at point (x, y), inside the viewport
 * (vw, vh) with a margin. It opens down and right, flips up or left when there
 * isn't room, and is clamped as a last resort.
 */
export function placeAtPoint(x: number, y: number, w: number, h: number, vw: number, vh: number, m = 6): { left: number; top: number } {
  let left = x + w + m <= vw ? x : x - w;
  let top = y + h + m <= vh ? y : y - h;
  left = Math.max(m, Math.min(left, vw - w - m));
  top = Math.max(m, Math.min(top, vh - h - m));
  return { left, top };
}

/** A submenu beside its parent row: right of the parent menu if it fits, else left. */
export function placeBeside(row: Rect, parent: Rect, w: number, h: number, vw: number, vh: number, m = 6): { left: number; top: number } {
  const right = parent.x + parent.w - 2;
  let left = right + w + m <= vw ? right : parent.x - w + 2;
  left = Math.max(m, Math.min(left, vw - w - m));
  let top = row.y - 5;
  if (top + h + m > vh) top = vh - h - m;
  return { left, top: Math.max(m, top) };
}

/** Elements where the browser's own menu is the useful one (spellcheck, paste, open link). */
export function wantsNativeMenu(tag: string, opts: { editable?: boolean; href?: boolean; type?: string }): boolean {
  const t = tag.toLowerCase();
  if (opts.editable) return true;
  if (t === 'textarea' || t === 'select') return true;
  if (t === 'input') return !['checkbox', 'radio', 'button', 'submit', 'range', 'color', 'file'].includes((opts.type ?? 'text').toLowerCase());
  if (t === 'a' && opts.href) return true;
  return false;
}
