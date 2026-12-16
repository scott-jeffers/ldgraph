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

/**
 * Keep the app the height of what's visible. When a phone's on-screen keyboard opens,
 * iOS shrinks only the visual viewport, so without this the entry bar and the field
 * being typed in would sit under the keyboard. `kb-open` on <html> lets CSS hide the
 * navigator bar while typing.
 */
export function installViewportHeight() {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null;
  if (!vv) return;
  const root = document.documentElement;
  const update = () => {
    root.style.setProperty('--app-h', `${Math.round(vv.height)}px`);
    root.classList.toggle('kb-open', vv.height < window.innerHeight * 0.8 && matchMedia('(pointer: coarse)').matches);
    if (vv.offsetTop && matchMedia(PHONE).matches) window.scrollTo(0, 0);
  };
  vv.addEventListener('resize', update);
  vv.addEventListener('scroll', update);
  update();
}
