import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { CANVAS_EVENT, clampCanvas, stepCanvas, uiScale, type CanvasZoomDetail } from './zoom';
import { formatShortcut } from '../menu/model';

/** Zoom kept per sheet for this visit, so going back to a graph finds it as you left it. */
const remembered = new Map<string, number>();

interface Anchor {
  /** Point under the pointer, in unzoomed content pixels from the content's corner. */
  px: number;
  py: number;
  /** Where that point sat in the viewport. */
  x: number;
  y: number;
}

/**
 * Zoom and pan for a graph or layout canvas. The desk element scrolls; `content`
 * is what gets zoomed (through the --canvas-zoom variable). Returns the desk
 * props and the floating zoom control.
 */
export function useCanvasZoom(key: string) {
  const deskRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoomState] = useState(() => remembered.get(key) ?? 1);
  const anchor = useRef<Anchor | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  useEffect(() => {
    setZoomState(remembered.get(key) ?? 1);
  }, [key]);

  const content = () => deskRef.current?.querySelector<HTMLElement>('[data-canvas-content]') ?? null;

  const setZoom = useCallback(
    (z: number, at?: { x: number; y: number }) => {
      const next = clampCanvas(Math.round(z * 1000) / 1000);
      const el = content();
      const desk = deskRef.current;
      if (el && desk) {
        const r = el.getBoundingClientRect();
        const d = desk.getBoundingClientRect();
        // Zoom around the pointer, or around the middle of what's in view.
        const x = at?.x ?? d.left + d.width / 2;
        const y = at?.y ?? d.top + d.height / 2;
        anchor.current = { px: (x - r.left) / zoomRef.current, py: (y - r.top) / zoomRef.current, x, y };
      }
      remembered.set(key, next);
      setZoomState(next);
    },
    [key],
  );

  // After the zoom lands, scroll so the anchored point is back under the pointer.
  useLayoutEffect(() => {
    const a = anchor.current;
    const el = content();
    const desk = deskRef.current;
    anchor.current = null;
    if (!a || !el || !desk) return;
    const r = el.getBoundingClientRect();
    const s = uiScale();
    desk.scrollLeft += (r.left + a.px * zoom - a.x) / s;
    desk.scrollTop += (r.top + a.py * zoom - a.y) / s;
  }, [zoom]);

  const fit = useCallback(() => {
    const el = content();
    const desk = deskRef.current;
    if (!el || !desk) return;
    const svg = el.querySelector('svg');
    const paper = el.closest<HTMLElement>('.paper') ?? el;
    if (!svg) return;
    const s = uiScale();
    const sr = svg.getBoundingClientRect();
    const pr = paper.getBoundingClientRect();
    // The paper's margins don't zoom; only the drawing does.
    const padW = (pr.width - sr.width) / s;
    const padH = (pr.height - sr.height) / s;
    const w1 = sr.width / s / zoomRef.current;
    const h1 = sr.height / s / zoomRef.current;
    const availW = desk.clientWidth - 72 - padW;
    const availH = desk.clientHeight - 72 - padH;
    if (w1 <= 0 || h1 <= 0) return;
    const z = clampCanvas(Math.floor(Math.min(availW / w1, availH / h1) * 100) / 100);
    remembered.set(key, z);
    setZoomState(z);
  }, [key]);

  // The first time a sheet opens, shrink it to fit if it doesn't (a phone, a big figure).
  useLayoutEffect(() => {
    if (remembered.has(key)) return;
    const desk = deskRef.current;
    const svg = content()?.querySelector('svg');
    if (!desk || !svg) return;
    const s = uiScale();
    const r = svg.getBoundingClientRect();
    if (r.width / s > desk.clientWidth - 24 || r.height / s > desk.clientHeight - 24) fit();
    else remembered.set(key, zoomRef.current);
  }, [key, fit]);

  // Wheel, pinch and keys arrive from the app-wide zoom handler as one event.
  useEffect(() => {
    const desk = deskRef.current;
    if (!desk) return;
    const on = (e: Event) => {
      const d = (e as CustomEvent<CanvasZoomDetail>).detail;
      if (d.action === 'factor' && d.factor) setZoom(zoomRef.current * d.factor, d.x !== undefined ? { x: d.x, y: d.y! } : undefined);
      else if (d.action === 'in') setZoom(stepCanvas(zoomRef.current, 1));
      else if (d.action === 'out') setZoom(stepCanvas(zoomRef.current, -1));
      else if (d.action === 'fit') fit();
    };
    desk.addEventListener(CANVAS_EVENT, on);
    return () => desk.removeEventListener(CANVAS_EVENT, on);
  }, [setZoom, fit]);

  // Touch: two fingers pinch to zoom around their midpoint and pan as they move; one finger
  // on the desk or an empty part of the drawing pans. The page itself never zooms
  // (touch-action: none on the desk, see mobile.css). Parts of the graph and layout
  // items keep their own one-finger drag.
  useEffect(() => {
    const desk = deskRef.current;
    if (!desk) return;
    const pts = new Map<number, { x: number; y: number }>();
    let pinch: { d0: number; z0: number; mx: number; my: number } | null = null;
    let pan: { id: number; x: number; y: number; l: number; t: number } | null = null;
    const dist = () => {
      const [a, b] = [...pts.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    };
    const ownsDrag = (t: EventTarget | null) =>
      t instanceof Element && !!t.closest('[data-el], .rz, .free-item, .free-handle, .sel-card, button, input, textarea, select, .inline-text');
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        pan = null;
        const { d, mx, my } = dist();
        pinch = { d0: Math.max(1, d), z0: zoomRef.current, mx, my };
      } else if (pts.size === 1 && !ownsDrag(e.target)) {
        pan = { id: e.pointerId, x: e.clientX, y: e.clientY, l: desk.scrollLeft, t: desk.scrollTop };
      }
    };
    const move = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size >= 2) {
        e.preventDefault();
        const { d, mx, my } = dist();
        const s = uiScale();
        desk.scrollLeft -= (mx - pinch.mx) / s;
        desk.scrollTop -= (my - pinch.my) / s;
        pinch.mx = mx;
        pinch.my = my;
        const z = clampCanvas(pinch.z0 * (d / pinch.d0));
        if (Math.abs(z - zoomRef.current) > 0.005) setZoom(z, { x: mx, y: my });
      } else if (pan && e.pointerId === pan.id) {
        const s = uiScale();
        desk.scrollLeft = pan.l - (e.clientX - pan.x) / s;
        desk.scrollTop = pan.t - (e.clientY - pan.y) / s;
      }
    };
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (pan?.id === e.pointerId) pan = null;
    };
    desk.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move, { capture: true, passive: false });
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    return () => {
      desk.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
    };
  }, [setZoom]);

  // Pan: hold Space and drag, or drag with the middle button.
  const [spaceDown, setSpaceDown] = useState(false);
  const [panning, setPanning] = useState(false);
  useEffect(() => {
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    const over = () => !!deskRef.current?.matches(':hover');
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || typing(e.target) || !over()) return;
      e.preventDefault();
      setSpaceDown(true);
    };
    const up = (e: KeyboardEvent) => e.code === 'Space' && setSpaceDown(false);
    const blur = () => setSpaceDown(false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const desk = deskRef.current;
    if (!desk || !(e.button === 1 || (e.button === 0 && spaceDown))) return;
    e.preventDefault();
    const s = uiScale();
    const start = { x: e.clientX, y: e.clientY, l: desk.scrollLeft, t: desk.scrollTop };
    desk.setPointerCapture(e.pointerId);
    setPanning(true);
    const move = (ev: PointerEvent) => {
      desk.scrollLeft = start.l - (ev.clientX - start.x) / s;
      desk.scrollTop = start.t - (ev.clientY - start.y) / s;
    };
    const end = () => {
      setPanning(false);
      desk.removeEventListener('pointermove', move);
      desk.removeEventListener('pointerup', end);
      desk.removeEventListener('pointercancel', end);
    };
    desk.addEventListener('pointermove', move);
    desk.addEventListener('pointerup', end);
    desk.addEventListener('pointercancel', end);
  };

  const deskProps = {
    ref: deskRef,
    'data-canvas': '',
    'data-pan': panning ? 'active' : spaceDown ? 'ready' : undefined,
    style: { '--canvas-zoom': zoom } as React.CSSProperties,
    onPointerDown,
    // Middle-click would otherwise start the browser's autoscroll.
    onMouseDown: (e: React.MouseEvent) => e.button === 1 && e.preventDefault(),
  };

  const control: ReactNode = (
    <div className="zoom-ctl" role="group" aria-label="Zoom">
      <button type="button" onClick={() => setZoom(stepCanvas(zoom, -1))} disabled={zoom <= 0.25} aria-label="Zoom out" title={`Zoom out (${formatShortcut('Mod+-')})`}>
        <svg viewBox="0 0 14 14" aria-hidden><path d="M3 7h8" /></svg>
      </button>
      <button type="button" className="zoom-pct" onClick={() => setZoom(1)} title="Back to 100%" aria-label={`Zoom ${Math.round(zoom * 100)}%. Back to 100%`}>
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" onClick={() => setZoom(stepCanvas(zoom, 1))} disabled={zoom >= 6} aria-label="Zoom in" title={`Zoom in (${formatShortcut('Mod+=')})`}>
        <svg viewBox="0 0 14 14" aria-hidden><path d="M3 7h8M7 3v8" /></svg>
      </button>
      <span className="zoom-sep" aria-hidden />
      <button type="button" className="zoom-fit" onClick={fit} title={`Fit to the window (${formatShortcut('Mod+0')})`}>
        Fit
      </button>
    </div>
  );

  return { zoom, setZoom, fit, deskProps, control };
}
