import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { useStore } from '../model/store';
import { familySheets } from '../model/sheetHistory';
import { sheetName } from '../menu/sheets';
import { menuHandler } from '../menu/menu';
import { sheetMenu } from '../menu/sheets';
import { bulkMenu, deleteAll } from '../menu/bulk';
import { placeSheets } from '../model/sheetOps';
import { keyRef, nextPick, screenOrder, sheetKey, useMultiSel } from '../model/multiSel';
import type { SheetRef } from '../model/types';
import { t, useT } from '../i18n';
import { useUI } from '../model/ui';
import { useViewPrefs } from '../model/viewPrefs';
import { IconAnalyze, IconGraph, IconPlus, IconResults, IconTable } from './icons';

/** Sheet tabs are optional: the navigator lists every sheet too. */
export function tabsToggle() {
  const { sheetTabs, setView } = useViewPrefs.getState();
  return { label: sheetTabs ? t('Hide sheet tabs') : t('Show sheet tabs'), run: () => setView({ sheetTabs: !sheetTabs }) };
}

const ICON = { table: IconTable, analysis: IconResults, graph: IconGraph } as const;

/** Pixels a tab must travel before a press becomes a drag. */
const DRAG_START = 5;

interface Drag {
  kind: 'analysis' | 'graph';
  keys: string[];
  /** Key of the tab the dragged ones land before, or null for after the last of their kind. */
  before: string | null;
  /** Caret position, in px from the strip's left edge. */
  x: number;
  copy: boolean;
}

/**
 * Tabs for the open table's family: its data, each result and each graph, so the
 * three are one click apart. Analyze and Graph at the end add to the family.
 * Ctrl/Shift+click picks several (one menu for all); dragging a result or graph tab
 * moves it among its own kind, Ctrl+drag copies it, as with spreadsheet tabs.
 */
export function FamilyTabs({ onAnalyze, onNewGraph }: { onAnalyze: () => void; onNewGraph: () => void }) {
  useT();
  const project = useStore((s) => s.project);
  const current = useStore((s) => s.current);
  const select = useStore((s) => s.select);
  const ms = useMultiSel();
  const stripRef = useRef<HTMLElement>(null);
  const [drag, setDragState] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const setDrag = (d: Drag | null) => {
    dragRef.current = d;
    setDragState(d);
  };
  /** Set after a drag so the click that ends it doesn't also open the tab. */
  const swallowClick = useRef(false);
  const showTabs = useViewPrefs((v) => v.sheetTabs);
  const family = familySheets(project, current);
  const fam = showTabs ? family : [];
  const currentKey = sheetKey(current);
  const picked = new Set(ms.scope === 'tabs' && ms.keys.length > 1 ? ms.keys : []);

  useEffect(() => {
    const st = useMultiSel.getState();
    if (st.scope === 'tabs' && st.keys.length && !st.keys.includes(currentKey)) st.clear();
  }, [currentKey]);

  if (!family.length) return null;
  const isCurrent = (r: SheetRef) => sheetKey(r) === currentKey;

  const onClick = (e: React.MouseEvent, r: SheetRef) => {
    if (swallowClick.current) {
      swallowClick.current = false;
      return;
    }
    const key = sheetKey(r);
    const st = useMultiSel.getState();
    const prev = st.scope === 'tabs' ? st : { keys: [], anchor: null };
    const next = nextPick(prev, screenOrder(stripRef.current), key, currentKey, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey });
    if (!next) {
      st.set('tabs', [], key);
      select(r);
      return;
    }
    e.preventDefault();
    st.set('tabs', next.keys, next.anchor);
  };

  /** Where a drag at clientX would land among tabs of `kind`. */
  const slot = (clientX: number, kind: Drag['kind'], keys: string[]): { before: string | null; x: number } => {
    const strip = stripRef.current!;
    const left = strip.getBoundingClientRect().left - strip.scrollLeft;
    const tabs = [...strip.querySelectorAll<HTMLElement>(`[data-sheet^="${kind}:"]`)];
    for (const el of tabs) {
      const r = el.getBoundingClientRect();
      if (clientX < r.left + r.width / 2) return { before: el.dataset.sheet!, x: r.left - left - 1 };
    }
    const last = tabs[tabs.length - 1]?.getBoundingClientRect();
    void keys;
    return { before: null, x: last ? last.right - left + 1 : 0 };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>, r: SheetRef) => {
    if (e.button !== 0 || (r.kind !== 'analysis' && r.kind !== 'graph') || e.shiftKey) return;
    const kind = r.kind;
    const key = sheetKey(r);
    const el = e.currentTarget;
    const startX = e.clientX;
    const startY = e.clientY;
    const id = e.pointerId;
    let started = false;
    const keys = picked.has(key) ? [...picked].filter((k) => k.startsWith(`${kind}:`)) : [key];
    const move = (ev: PointerEvent) => {
      if (!started) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < DRAG_START) return;
        started = true;
        el.setPointerCapture(id);
      }
      const s = slot(ev.clientX, kind, keys);
      setDrag({ kind, keys, ...s, copy: ev.ctrlKey || ev.metaKey || ev.altKey });
    };
    const end = (ev: PointerEvent, cancel = false) => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancelled);
      window.removeEventListener('keydown', esc, true);
      const d = dragRef.current;
      setDrag(null);
      if (!started) return;
      swallowClick.current = true;
      // The click that follows a drag only fires on the same element; clear the flag soon either way.
      setTimeout(() => (swallowClick.current = false), 0);
      if (cancel || !d) return;
      const copy = ev.ctrlKey || ev.metaKey || ev.altKey;
      const ids = d.keys.map((k) => k.split(':')[1]);
      const beforeId = d.before && !d.keys.includes(d.before) ? d.before.split(':')[1] : d.before ? nextOutside(d) : null;
      const st = useStore.getState();
      const res = placeSheets(st.project, kind, ids, beforeId, copy);
      if (res.project === st.project) return;
      st.update(() => res.project);
      if (copy) {
        useUI.getState().toast(res.placed.length === 1 ? t('Copied “{name}”.', { name: sheetName(res.project, res.placed[0]) }) : t('Copied {n} tabs.', { n: res.placed.length }));
        if (res.placed.length === 1) st.select(res.placed[0]);
      }
    };
    /** Dropping onto one of the dragged tabs lands before the next tab that isn't dragged. */
    const nextOutside = (d: Drag): string | null => {
      const order = screenOrder(stripRef.current).filter((k) => k.startsWith(`${kind}:`));
      for (let i = order.indexOf(d.before!); i >= 0 && i < order.length; i++) if (!d.keys.includes(order[i])) return order[i].split(':')[1];
      return null;
    };
    const up = (ev: PointerEvent) => end(ev);
    const cancelled = (ev: PointerEvent) => end(ev, true);
    const esc = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      ev.preventDefault();
      ev.stopPropagation();
      started = false;
      end(new PointerEvent('pointercancel'), true);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancelled);
    window.addEventListener('keydown', esc, true);
  };

  const copying = !!drag?.copy;

  return (
    <nav
      className={`family-tabs${drag ? ' dragging' : ''}${copying ? ' copying' : ''}${showTabs ? '' : ' no-tabs'}`}
      aria-label={t('This table, its results and graphs')}
      ref={stripRef}
      onContextMenu={(e) => {
        if (e.target !== e.currentTarget) return;
        menuHandler(t('Sheet tabs'), () => [tabsToggle()])(e);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && picked.size) {
          e.preventDefault();
          ms.clear();
        }
      }}
    >
      {fam.map((r) => {
        const Icon = ICON[r.kind as keyof typeof ICON];
        const name = sheetName(project, r);
        const on = isCurrent(r);
        const key = sheetKey(r);
        const isPicked = picked.has(key);
        const lifted = !!drag && drag.keys.includes(key) && !drag.copy;
        return (
          <button
            key={key}
            data-sheet={key}
            data-kind={r.kind}
            className={`family-tab${on ? ' on' : ''}${isPicked ? ' picked' : ''}${lifted ? ' lifted' : ''}`}
            aria-current={on ? 'page' : undefined}
            aria-selected={picked.size ? isPicked : undefined}
            title={
              (r.kind === 'table' ? t('Data table: {name}', { name }) : r.kind === 'analysis' ? t('Results: {name}', { name }) : t('Graph: {name}', { name })) +
              (r.kind === 'table' ? '' : `\n${t('Drag to move, Ctrl+drag to copy')}`)
            }
            onMouseDown={(e) => {
              if (e.shiftKey) e.preventDefault();
            }}
            onPointerDown={(e) => onPointerDown(e, r)}
            onClick={(e) => onClick(e, r)}
            onKeyDown={(e) => {
              if ((e.key === 'Delete' || e.key === 'Backspace') && isPicked) {
                e.preventDefault();
                deleteAll([...picked].map(keyRef));
              }
            }}
            onContextMenu={menuHandler(name, () =>
              isPicked
                ? bulkMenu([...picked].map(keyRef), { clicked: r, done: () => useMultiSel.getState().clear() })
                : [...sheetMenu(r, { open: !on }), { kind: 'sep' as const }, tabsToggle()],
            )}
          >
            <Icon />
            <span className="ft-label" data-label={name}>{name}</span>
            {r.kind === 'table' && <span className="ft-short">{t('Data')}</span>}
          </button>
        );
      })}
      {drag && (
        <span className="tab-caret" style={{ left: drag.x }} aria-hidden>
          {copying && <span className="tab-caret-plus">+</span>}
        </span>
      )}
      <span className="family-add">
        <button className="family-tab add analyze" data-learn="analyze" onClick={onAnalyze} title={t('Analyze this table')}>
          <IconAnalyze /> {t('Analyze')}
        </button>
        <button className="family-tab add" data-learn="new-graph" onClick={onNewGraph} title={t('Make another graph of this table')}>
          <IconPlus /> {t('Graph')}
        </button>
      </span>
    </nav>
  );
}
