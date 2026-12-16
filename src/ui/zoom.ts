import { create } from 'zustand';
import { useUI } from '../model/ui';

/*
  Zoom inside the app, never the browser's page zoom.

  Ctrl/Cmd + wheel, a trackpad pinch (which browsers report as Ctrl + wheel, or as
  gesture events in Safari) and Ctrl/Cmd + plus, minus and 0 are all caught here.
  Over a graph or layout canvas they zoom that canvas around the pointer. Anywhere
  else they change the app's own interface scale, so people can still enlarge text.
  The browser's own View menu zoom can't be blocked, and doesn't need to be.
*/

export const UI_STEPS = [0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
export const CANVAS_MIN = 0.25;
export const CANVAS_MAX = 6;
const KEY = 'ldgraph.uiScale';

function readScale(): number {
  try {
    const v = Number(localStorage.getItem(KEY));
    return UI_STEPS.includes(v) ? v : 1;
  } catch {
    return 1;
  }
}

interface ScaleState {
  scale: number;
  setScale: (s: number) => void;
}

export const useScale = create<ScaleState>((set) => ({
  scale: readScale(),
  setScale(s) {
    try {
      if (s === 1) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, String(s));
    } catch {
      /* private mode: the scale lasts for this visit only */
    }
    applyScale(s);
    set({ scale: s });
  },
}));

/** The interface scale lives on the root element as CSS zoom. */
export function applyScale(s: number) {
  const root = document.documentElement;
  if (s === 1) root.style.removeProperty('zoom');
  else root.style.setProperty('zoom', String(s));
}

/** Current interface scale; fixed-position things divide viewport coordinates by it. */
export const uiScale = () => useScale.getState().scale;

/** Next interface step up (dir 1) or down (dir -1); 0 resets. */
export function stepScale(s: number, dir: 1 | -1 | 0): number {
  if (dir === 0) return 1;
  const i = UI_STEPS.indexOf(s);
  const at = i >= 0 ? i : UI_STEPS.indexOf(1);
  return UI_STEPS[Math.max(0, Math.min(UI_STEPS.length - 1, at + dir))];
}

/** Multiply a canvas zoom by a factor, clamped to the canvas range. */
export function clampCanvas(z: number) {
  return Math.min(CANVAS_MAX, Math.max(CANVAS_MIN, z));
}

/** Canvas zoom steps for the buttons and keys: whole and familiar percentages. */
const CANVAS_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5, 6];
export function stepCanvas(z: number, dir: 1 | -1): number {
  if (dir > 0) return CANVAS_STEPS.find((s) => s > z + 0.001) ?? CANVAS_MAX;
  return [...CANVAS_STEPS].reverse().find((s) => s < z - 0.001) ?? CANVAS_MIN;
}

/** A canvas listens for this event: zoom by `factor` around a viewport point, or step, fit or reset. */
export interface CanvasZoomDetail {
  action: 'factor' | 'in' | 'out' | 'fit';
  factor?: number;
  x?: number;
  y?: number;
}
export const CANVAS_EVENT = 'ldgraph:canvaszoom';

let lastPointer: EventTarget | null = null;

function canvasFor(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>('[data-canvas]') : null;
}

function sendCanvas(el: HTMLElement, detail: CanvasZoomDetail) {
  el.dispatchEvent(new CustomEvent<CanvasZoomDetail>(CANVAS_EVENT, { detail }));
}

let toastTimer = 0;
function changeScale(dir: 1 | -1 | 0) {
  const { scale, setScale } = useScale.getState();
  const next = stepScale(scale, dir);
  if (next === scale) return;
  setScale(next);
  // One quiet note, not a stack: wait for the wheel or keys to settle.
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    const s = useScale.getState().scale;
    useUI.getState().toast(
      s === 1 ? 'Interface size reset to 100%.' : `Interface size ${Math.round(s * 100)}%. Press Ctrl+0 (⌘0 on a Mac) to reset.`,
    );
  }, 450);
}

/** Wheel deltas arrive in lines or pixels; turn one into a smooth zoom factor. */
export function wheelFactor(e: Pick<WheelEvent, 'deltaY' | 'deltaMode'>): number {
  const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
  // A mouse notch (about 100 px) is clamped to one comfortable 22% step; a trackpad
  // pinch sends many small deltas, which add up smoothly.
  return Math.exp(-Math.max(-50, Math.min(50, px)) * 0.004);
}

export function installZoom() {
  applyScale(useScale.getState().scale);
  let wheelAcc = 0;
  let wheelTimer = 0;

  window.addEventListener('pointermove', (e) => (lastPointer = e.target), { passive: true, capture: true });

  window.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const canvas = canvasFor(e.target);
      if (canvas) {
        sendCanvas(canvas, { action: 'factor', factor: wheelFactor(e), x: e.clientX, y: e.clientY });
        return;
      }
      // The interface steps in fixed sizes, so collect a pinch or a flick into one step.
      wheelAcc += e.deltaMode === 0 ? e.deltaY : e.deltaY * 16;
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => (wheelAcc = 0), 250);
      if (Math.abs(wheelAcc) >= 40) {
        changeScale(wheelAcc < 0 ? 1 : -1);
        wheelAcc = 0;
      }
    },
    { passive: false, capture: true },
  );

  // Safari reports a trackpad pinch as gesture events instead of Ctrl + wheel.
  let lastGesture = 1;
  const gesture = (e: Event & { scale?: number; clientX?: number; clientY?: number }) => {
    e.preventDefault();
    const scale = e.scale ?? 1;
    const factor = scale / lastGesture;
    lastGesture = e.type === 'gestureend' ? 1 : scale;
    const canvas = canvasFor(e.target);
    if (canvas && e.type === 'gesturechange') sendCanvas(canvas, { action: 'factor', factor, x: e.clientX, y: e.clientY });
    // A finger pinch on a phone or tablet outside a canvas does nothing: the page never zooms.
    else if (!canvas && e.type === 'gestureend' && Math.abs(scale - 1) > 0.15 && !matchMedia('(pointer: coarse)').matches) changeScale(scale > 1 ? 1 : -1);
  };
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) {
    window.addEventListener(t, (e) => {
      if (t === 'gesturestart') lastGesture = 1;
      gesture(e as Event & { scale?: number });
    }, { passive: false, capture: true } as AddEventListenerOptions);
  }

  window.addEventListener(
    'keydown',
    (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const dir = e.key === '=' || e.key === '+' || e.code === 'NumpadAdd' ? 1 : e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract' ? -1 : e.key === '0' || e.code === 'Numpad0' ? 0 : null;
      if (dir === null) return;
      e.preventDefault();
      // A canvas takes the keys when it has focus, or when the pointer rests on it.
      const canvas = canvasFor(document.activeElement) ?? canvasFor(lastPointer);
      if (canvas) sendCanvas(canvas, { action: dir === 1 ? 'in' : dir === -1 ? 'out' : 'fit' });
      else changeScale(dir);
    },
    { capture: true },
  );
}
