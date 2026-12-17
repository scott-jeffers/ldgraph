/**
 * Right-click menus, the app side: which right-clicks LDGraph takes over, how the
 * keyboard (Shift+F10, the Menu key) and touch (long-press) open a menu, and the
 * small store the <ContextMenu> component draws from.
 *
 * Rules (see the plan in the project notes):
 * - Text fields and links keep the browser's menu (spellcheck, paste, open link).
 * - Shift+right-click always shows the browser's menu, as an escape hatch.
 * - Everywhere else the browser's menu never shows; a component that has
 *   something to offer opens ours with `onContextMenu={menuHandler(…)}`.
 * Keyboard opening follows the WAI-ARIA menu pattern: https://www.w3.org/WAI/ARIA/apg/patterns/menubar/
 */
import type React from 'react';
import { create } from 'zustand';
import { tidy, wantsNativeMenu, type MenuEntry, type MenuSource, type QuickGroup } from './model';

interface MenuState {
  open: { x: number; y: number; items: MenuEntry[]; label: string; returnFocus: HTMLElement | null; bar?: () => QuickGroup[] } | null;
  show: (x: number, y: number, items: MenuEntry[], label: string, returnFocus: HTMLElement | null, bar?: () => QuickGroup[]) => void;
  close: (restoreFocus?: boolean) => void;
}

export const useMenu = create<MenuState>((set, get) => ({
  open: null,
  show: (x, y, items, label, returnFocus, bar) => set({ open: { x, y, items, label, returnFocus, bar } }),
  close(restoreFocus = true) {
    const o = get().open;
    if (!o) return;
    set({ open: null });
    if (restoreFocus && o.returnFocus?.isConnected) o.returnFocus.focus({ preventScroll: true });
  },
}));

/** contextmenu events we made for the keyboard: placed by the element, not the pointer. */
const fromKeys = new WeakSet<Event>();

function nativeTarget(t: EventTarget | null): boolean {
  if (!(t instanceof Element)) return false;
  const el = t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], a[href]');
  if (!el) return false;
  return wantsNativeMenu(el.tagName, {
    editable: (el as HTMLElement).isContentEditable,
    href: el.hasAttribute('href'),
    type: el.getAttribute('type') ?? undefined,
  });
}

function focusTarget(): HTMLElement {
  const a = document.activeElement as HTMLElement | null;
  if (!a || a === document.body) return document.body;
  // A widget that manages its own focus (the data grid) marks the item that has it.
  return a.querySelector<HTMLElement>('[data-menu-focus]') ?? a;
}

function synth(target: Element, x: number, y: number, keyboard: boolean) {
  const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 2 });
  if (keyboard) fromKeys.add(ev);
  target.dispatchEvent(ev);
}

let installed = false;

/** Call once at start-up. */
export function installContextMenus() {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  let suppressNativeUntil = 0;
  let suppressClick = false;

  window.addEventListener(
    'contextmenu',
    (e) => {
      if (e.isTrusted && Date.now() < suppressNativeUntil) {
        // Android also fires its own event for the long-press we already handled.
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.isTrusted && e.shiftKey) return;
      if (nativeTarget(e.target)) return;
      e.preventDefault();
    },
    true,
  );

  window.addEventListener(
    'keydown',
    (e) => {
      const isMenuKey = e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey);
      if (!isMenuKey || useMenu.getState().open) return;
      if (nativeTarget(document.activeElement)) return;
      e.preventDefault();
      const t = focusTarget();
      const r = t.getBoundingClientRect();
      synth(t, r.left + Math.min(16, r.width / 2), Math.min(r.bottom, r.top + 28), true);
    },
    true,
  );

  // Long-press for touch and pen. iOS Safari never fires contextmenu, so this is the
  // only way there (https://bugs.webkit.org/show_bug.cgi?id=213953).
  let press: { id: number; x: number; y: number; target: Element; timer: ReturnType<typeof setTimeout> } | null = null;
  const cancel = () => {
    if (press) clearTimeout(press.timer);
    press = null;
  };
  window.addEventListener(
    'pointerdown',
    (e) => {
      cancel();
      if (e.pointerType === 'mouse' || !e.isPrimary || !(e.target instanceof Element) || nativeTarget(e.target)) return;
      const target = e.target;
      const { clientX: x, clientY: y, pointerId: id } = e;
      press = {
        id,
        x,
        y,
        target,
        timer: setTimeout(() => {
          press = null;
          suppressNativeUntil = Date.now() + 900;
          suppressClick = true;
          navigator.vibrate?.(8);
          synth(target, x, y, false);
        }, 500),
      };
    },
    true,
  );
  window.addEventListener(
    'pointermove',
    (e) => {
      if (press && e.pointerId === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) cancel();
    },
    true,
  );
  window.addEventListener('pointerup', cancel, true);
  window.addEventListener('pointercancel', cancel, true);
  window.addEventListener(
    'click',
    (e) => {
      if (!suppressClick) return;
      suppressClick = false;
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );
}

/**
 * onContextMenu handler that opens our menu with the items `build` returns.
 * `build` runs at click time, so it sees the current selection. Returning no
 * items shows nothing (and still no browser menu).
 */
export function menuHandler(label: string, build: (e: React.MouseEvent) => MenuSource | null | undefined, quick?: (e: React.MouseEvent) => (() => QuickGroup[]) | null | undefined) {
  return (e: React.MouseEvent) => {
    // The window listener left the event alone: a text field, link or Shift+right-click.
    if (!e.nativeEvent.defaultPrevented) return;
    e.stopPropagation();
    const src = build(e);
    const items = src ? tidy(src) : [];
    if (!items.length) return;
    const returnFocus = (document.activeElement as HTMLElement | null) ?? null;
    useMenu.getState().show(e.clientX, e.clientY, items, label, returnFocus === document.body ? (e.currentTarget as HTMLElement) : returnFocus, quick?.(e) ?? undefined);
  };
}

export function openedByKeyboard(e: React.MouseEvent | MouseEvent): boolean {
  return fromKeys.has('nativeEvent' in e ? e.nativeEvent : e);
}
