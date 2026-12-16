import { useSyncExternalStore } from 'react';

/**
 * Three widths, three layouts. Phones (under 600 px) get the touch frame: a fixed app bar,
 * the ink navigator bar at the bottom and sheets that slide up. Tablets (600 to 1023 px)
 * keep the desktop structure with a navigator rail. From 1024 px the desktop layout.
 * The same breakpoints are in mobile.css.
 */
export type FormFactor = 'phone' | 'tablet' | 'desktop';

const PHONE = '(max-width: 599px)';
const TABLET = '(max-width: 1023px)';

function read(): FormFactor {
  if (typeof matchMedia === 'undefined') return 'desktop';
  return matchMedia(PHONE).matches ? 'phone' : matchMedia(TABLET).matches ? 'tablet' : 'desktop';
}

function subscribe(cb: () => void) {
  if (typeof matchMedia === 'undefined') return () => {};
  const qs = [matchMedia(PHONE), matchMedia(TABLET)];
  qs.forEach((q) => q.addEventListener('change', cb));
  return () => qs.forEach((q) => q.removeEventListener('change', cb));
}

export function formFactor(): FormFactor {
  return read();
}

export function useFormFactor(): FormFactor {
  return useSyncExternalStore(subscribe, read, () => 'desktop');
}

/** A finger rather than a mouse is the main pointer. */
export function isTouch(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
}
