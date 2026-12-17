import { shapePath, type Shape } from '../graph/palette';
import { t } from '../i18n';
import { uiScale } from '../ui/zoom';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as RKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useMenu } from '../menu/menu';
import { findByPrefix, first, formatShortcut, last, placeAtPoint, placeBeside, step, type MenuAction, type MenuEntry, type QuickControl, type QuickGroup, type Rect } from '../menu/model';
import { useStore } from '../model/store';
import { typeIcon } from '../graph/typeIcons';

type Place = (w: number, h: number) => { left: number; top: number };

/** The app's own right-click menu. Mounted once; draws whatever useMenu holds. */
export function ContextMenu() {
  const open = useMenu((s) => s.open);
  const close = useMenu((s) => s.close);

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!(e.target instanceof Element) || !e.target.closest('.cm, .cm-quick')) close(false);
    };
    const onBlur = () => close(false);
    const onResize = () => close(false);
    window.addEventListener('pointerdown', outside, true);
    window.addEventListener('wheel', outside, { capture: true, passive: true });
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('wheel', outside, true);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
    };
  }, [open, close]);

  if (!open) return null;
  const { x, y, items, label, bar } = open;
  return createPortal(
    <div className="cm-layer">
      {bar && <QuickBar build={bar} menuAt={{ x, y }} />}
      <Panel
        key={`${x},${y}`}
        items={items}
        label={label}
        level={0}
        place={(w, h) => placeAtPoint(x, y, w, h, window.innerWidth, window.innerHeight)}
        onCloseAll={(restore) => close(restore)}
        onBack={() => close(true)}
      />
    </div>,
    document.body,
  );
}

function Panel({
  items,
  label,
  level,
  place,
  onCloseAll,
  onBack,
  takeFocus = true,
}: {
  items: MenuEntry[];
  label: string;
  level: number;
  place: Place;
  onCloseAll: (restoreFocus: boolean) => void;
  /** Esc or Left: close this level only. */
  onBack: () => void;
  /** False when a submenu opened on hover: focus stays in the parent until the pointer moves in. */
  takeFocus?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const rows = useRef<(HTMLElement | null)[]>([]);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [active, setActive] = useState(() => first(items));
  const [sub, setSub] = useState<{ index: number; focus: boolean } | null>(null);
  const mayFocus = useRef(takeFocus);
  const typed = useRef({ text: '', at: 0 });
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hasChecks = items.some((e) => e.kind !== 'sep' && e.kind !== 'heading' && e.kind !== 'sub' && e.checked !== undefined);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setPos(place(el.offsetWidth, el.offsetHeight));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (pos && mayFocus.current && (!sub || !sub.focus)) rows.current[active]?.focus({ preventScroll: true });
  }, [pos, active, sub]);

  useEffect(() => () => clearTimeout(hoverTimer.current), []);

  function run(i: number) {
    const e = items[i];
    if (!e || e.kind === 'sep' || e.kind === 'heading' || e.disabled) return;
    if (e.kind === 'sub') return setSub({ index: i, focus: true });
    onCloseAll(true);
    (e as MenuAction).run();
  }

  function onKey(ev: RKeyboardEvent) {
    // Keys belong to the deepest open level.
    if (sub?.focus) return;
    const k = ev.key;
    const cur = items[active];
    const handled = () => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    if (k === 'ArrowDown') return handled(), setActive(step(items, active, 1));
    if (k === 'ArrowUp') return handled(), setActive(step(items, active, -1));
    if (k === 'Home' || k === 'PageUp') return handled(), setActive(first(items));
    if (k === 'End' || k === 'PageDown') return handled(), setActive(last(items));
    if (k === 'Enter' || k === ' ') return handled(), run(active);
    if (k === 'ArrowRight') {
      handled();
      if (cur?.kind === 'sub' && !cur.disabled) setSub({ index: active, focus: true });
      return;
    }
    if (k === 'ArrowLeft') {
      handled();
      if (level > 0) onBack();
      return;
    }
    if (k === 'Escape') return handled(), level > 0 ? onBack() : onCloseAll(true);
    if (k === 'Tab') return handled(), onCloseAll(true);
    if (k.length === 1 && !ev.ctrlKey && !ev.metaKey && !ev.altKey && k !== ' ') {
      handled();
      const now = Date.now();
      typed.current = { text: now - typed.current.at < 600 ? typed.current.text + k : k, at: now };
      const i = findByPrefix(items, active, typed.current.text);
      if (i >= 0) setActive(i);
    }
  }

  const subEntry = sub && items[sub.index]?.kind === 'sub' ? (items[sub.index] as Extract<MenuEntry, { kind: 'sub' }>) : null;

  return (
    <>
      <div
        ref={ref}
        className={`cm${level ? ' cm-sub' : ''}`}
        role="menu"
        aria-label={t(label)}
        style={pos ? { left: pos.left / uiScale(), top: pos.top / uiScale() } : { visibility: 'hidden', left: 0, top: 0 }}
        onKeyDown={onKey}
        onContextMenu={(e) => e.preventDefault()}
      >
        {level > 0 && (
          // Phones show each menu as a sheet over the last, so a submenu needs a way back.
          <button type="button" className="cm-back" tabIndex={-1} onClick={() => onBack()}>
            ‹ {t('Back')}
          </button>
        )}
        {items.map((e, i) => {
          if (e.kind === 'sep') return <div key={i} className="cm-sep" role="separator" />;
          if (e.kind === 'heading')
            return (
              <div key={i} className="cm-heading" role="presentation">
                {t(e.label)}
              </div>
            );
          const isSub = e.kind === 'sub';
          const a = e as MenuAction;
          const role = isSub ? 'menuitem' : a.role === 'checkbox' ? 'menuitemcheckbox' : a.role === 'radio' ? 'menuitemradio' : 'menuitem';
          const reason = e.disabled || undefined;
          return (
            <div
              key={i}
              ref={(el) => {
                rows.current[i] = el;
              }}
              role={role}
              tabIndex={-1}
              aria-disabled={reason ? true : undefined}
              aria-haspopup={isSub ? 'menu' : undefined}
              aria-expanded={isSub ? sub?.index === i : undefined}
              aria-checked={!isSub && a.checked !== undefined ? a.checked : undefined}
              aria-description={reason && t(reason)}
              title={reason && t(reason)}
              className={`cm-item${i === active ? ' on' : ''}${!isSub && a.primary ? ' primary' : ''}${!isSub && a.accent ? ' accent' : ''}${reason ? ' off' : ''}`}
              onPointerEnter={() => {
                mayFocus.current = true;
                setActive(i);
                clearTimeout(hoverTimer.current);
                if (isSub && !reason) hoverTimer.current = setTimeout(() => setSub({ index: i, focus: false }), 140);
                else if (sub) hoverTimer.current = setTimeout(() => setSub(null), 200);
              }}
              onClick={() => run(i)}
            >
              {hasChecks && <span className="cm-check" aria-hidden>{!isSub && a.checked ? (a.role === 'radio' ? '●' : '✓') : ''}</span>}
              {!isSub && a.icon && <span className="cm-icon" aria-hidden>{typeIcon(a.icon)}</span>}
              {!isSub && a.swatch && <span className="cm-swatch" aria-hidden style={{ background: a.swatch }} />}
              {!isSub && a.marker && (
                <svg className="cm-marker" viewBox="-7 -7 14 14" aria-hidden>
                  <path d={shapePath(a.marker.shape as Shape, 4.6)} fill={a.marker.open ? '#fff' : a.marker.color} stroke={a.marker.color} strokeWidth={a.marker.open ? 1.4 : 0} />
                </svg>
              )}
              <span className="cm-label" style={!isSub && a.font ? { fontFamily: a.font } : undefined}>{t(e.label)}</span>
              {!isSub && a.badge && <span className="cm-badge">{t(a.badge)}</span>}
              {!isSub && a.swatches && (
                <span className="cm-swatches" aria-hidden>
                  {a.swatches.map((c, k) => (
                    <i key={k} style={{ background: c }} />
                  ))}
                </span>
              )}
              {isSub && (e.swatch || e.marker || e.value) && (
                <span className="cm-current" aria-hidden>
                  {e.value}
                  {e.swatch && <i className="cm-swatch" style={{ background: e.swatch }} />}
                  {e.marker && (
                    <svg className="cm-marker" viewBox="-7 -7 14 14">
                      <path d={shapePath(e.marker.shape as Shape, 4.6)} fill={e.marker.open ? '#fff' : e.marker.color} stroke={e.marker.color} strokeWidth={e.marker.open ? 1.4 : 0} />
                    </svg>
                  )}
                </span>
              )}
              {isSub ? (
                <span className="cm-more" aria-hidden>
                  ›
                </span>
              ) : (
                a.shortcut && <kbd className="cm-key">{formatShortcut(a.shortcut)}</kbd>
              )}
            </div>
          );
        })}
      </div>
      {subEntry && pos && (
        <Panel
          key={`${sub!.index}-${sub!.focus}`}
          items={subEntry.items as MenuEntry[]}
          label={subEntry.label}
          level={level + 1}
          place={(w, h) => {
            const row = rows.current[sub!.index]!.getBoundingClientRect();
            const par = ref.current!.getBoundingClientRect();
            const r = (d: DOMRect): Rect => ({ x: d.left, y: d.top, w: d.width, h: d.height });
            return placeBeside(r(row), r(par), w, h, window.innerWidth, window.innerHeight);
          }}
          onCloseAll={onCloseAll}
          onBack={() => {
            const i = sub!.index;
            setSub(null);
            setActive(i);
            rows.current[i]?.focus({ preventScroll: true });
          }}
          takeFocus={sub!.focus}
        />
      )}
    </>
  );
}

/**
 * The quick bar over the menu: colors, markers and sizes that apply at once and leave the
 * menu open, so several can be tried in a row. It redraws after each change.
 */
function QuickBar({ build, menuAt }: { build: () => QuickGroup[]; menuAt: { x: number; y: number } }) {
  useStore((s) => s.project);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const groups = build().filter((g) => g.controls.length);
  useEffect(() => {
    // Measured once the menu has placed itself.
    const id = requestAnimationFrame(() => {
      const el = ref.current;
      const menu = document.querySelector<HTMLElement>('.cm:not(.cm-sub)');
      if (!el || !menu) return;
      const m = menu.getBoundingClientRect();
      const w = el.offsetWidth * uiScale();
      const h = el.offsetHeight * uiScale();
      const left = Math.max(6, Math.min(m.left, window.innerWidth - w - 6));
      // Above the menu when there is room, else below it.
      const top = m.top - h - 6 >= 6 ? m.top - h - 6 : Math.min(window.innerHeight - h - 6, m.bottom + 6);
      setPos({ left, top });
    });
    return () => cancelAnimationFrame(id);
  }, [menuAt.x, menuAt.y]);
  if (!groups.length) return null;
  return (
    <div
      ref={ref}
      className="cm-quick"
      role="toolbar"
      aria-label={t('Quick format')}
      style={pos ? { left: pos.left / uiScale(), top: pos.top / uiScale() } : { visibility: 'hidden', left: 0, top: 0 }}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        useMenu.getState().close(true);
      }}
    >
      {groups.map((g) => (
        <div key={g.label} className="cm-quick-group" role="group" aria-label={t(g.label)}>
          {g.controls.map((c, i) => {
            if (c.kind === 'swatch')
              return (
                <button key={i} type="button" className={`cm-q-swatch${c.on ? ' on' : ''}`} aria-pressed={c.on} aria-label={t(c.label)} title={t(c.label)} onClick={c.run}>
                  <i style={{ background: c.color }} />
                </button>
              );
            if (c.kind === 'toggle')
              return (
                <button key={i} type="button" className={`cm-q-toggle${c.on ? ' on' : ''}`} aria-pressed={c.on} aria-label={t(c.label)} title={t(c.label)} onClick={c.run}>
                  <span style={c.glyph === 'B' ? { fontWeight: 800 } : { fontStyle: 'italic', fontFamily: 'Georgia, serif' }}>{c.glyph}</span>
                </button>
              );
            if (c.kind === 'text') return <QuickText key={i} c={c} />;
            if (c.kind === 'marker')
              return (
                <button
                  key={i}
                  type="button"
                  className={`cm-q-marker${c.on ? ' on' : ''}`}
                  aria-pressed={c.on}
                  aria-label={t(c.label)}
                  title={c.disabled ? t(c.disabled) : t(c.label)}
                  disabled={!!c.disabled}
                  onClick={c.run}
                >
                  <svg viewBox="-7 -7 14 14" aria-hidden>
                    <path d={shapePath(c.shape as Shape, 4.6)} fill={c.open ? '#fff' : c.color} stroke={c.color} strokeWidth={c.open ? 1.4 : 0} />
                  </svg>
                </button>
              );
            return (
              <span key={i} className="cm-q-step">
                <button type="button" disabled={!c.dec} aria-label={t('Smaller {what}', { what: t(c.label) })} title={t('Smaller {what}', { what: t(c.label) })} onClick={c.dec}>
                  −
                </button>
                <span className="cm-q-value" title={t(c.label)}>
                  <small>{t(c.label)}</small>
                  {c.value}
                </span>
                <button type="button" disabled={!c.inc} aria-label={t('Larger {what}', { what: t(c.label) })} title={t('Larger {what}', { what: t(c.label) })} onClick={c.inc}>
                  +
                </button>
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** A short text field on the quick bar (a point's label): Enter or leaving the field applies it. */
function QuickText({ c }: { c: Extract<QuickControl, { kind: 'text' }> }) {
  const [v, setV] = useState(c.value);
  const done = useRef(c.value);
  const apply = () => {
    if (v === done.current) return;
    done.current = v;
    c.run(v);
  };
  return (
    <label className="cm-q-text">
      <small>{t(c.label)}</small>
      <input
        type="text"
        value={v}
        maxLength={80}
        placeholder={c.placeholder ? t(c.placeholder) : undefined}
        aria-label={t(c.label)}
        onChange={(e) => setV(e.target.value)}
        onBlur={apply}
        onKeyDown={(e) => {
          // Typing goes to the field, not to the menu's own keys.
          if (e.key === 'Escape') return;
          e.stopPropagation();
          if (e.key === 'Enter') {
            e.preventDefault();
            apply();
            useMenu.getState().close(true);
          }
        }}
      />
    </label>
  );
}
