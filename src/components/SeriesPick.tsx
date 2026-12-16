import { NAMED_COLORS, SHAPE_NAMES, SHAPES, shapePath, type Shape } from "../graph/palette";
import { t } from "../i18n";

/**
 * A data set's color, picked from swatches you can see: the palette's own color first (the
 * default), then every named color. Arrow keys move along the row, as in a radio group.
 */
export function ColorSwatches({ label, current, own, palette, onPick, field }: { label: string; current: string; own: boolean; palette: string; onPick: (color: string | undefined) => void; field?: string }) {
  const opts: { color: string; name: string; value: string | undefined }[] = [
    { color: palette, name: t("Palette color"), value: undefined },
    ...NAMED_COLORS.filter((c) => c.color.toUpperCase() !== palette.toUpperCase()).map((c) => ({ color: c.color, name: t(c.name), value: c.color })),
  ];
  const on = (v: string | undefined) => (v === undefined ? !own : own && v.toUpperCase() === current.toUpperCase());
  const ownElsewhere = own && !opts.some((o) => o.value && on(o.value));
  const move = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!(e.key in keys)) return;
    e.preventDefault();
    const btns = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
    const at = btns.indexOf(document.activeElement as HTMLButtonElement);
    const next = btns[(Math.max(0, at) + keys[e.key] + btns.length) % btns.length];
    next?.focus();
    next?.click();
  };
  return (
    <div className="swatch-pick" role="radiogroup" aria-label={label} onKeyDown={move}>
      {opts.map((o, k) => (
        <button
          key={k}
          type="button"
          role="radio"
          aria-checked={on(o.value)}
          tabIndex={on(o.value) || (ownElsewhere && k === 0) ? 0 : -1}
          data-field={on(o.value) || (ownElsewhere && k === 0) ? field : undefined}
          className={`${on(o.value) ? "on" : ""}${k === 0 ? " palette" : ""}`}
          style={{ background: o.color }}
          title={o.name}
          aria-label={o.name}
          onClick={() => onPick(o.value)}
        />
      ))}
      {ownElsewhere && <span className="swatch-own" style={{ background: current }} title={t("Your own color")} aria-label={t("Your own color")} role="img" />}
    </div>
  );
}

/** A data set's marker shape, as a row of the shapes themselves. Shapes in use by another data set are dimmed. */
export function ShapeButtons({ label, current, color, open, used, onPick }: { label: string; current: Shape; color: string; open: boolean; used: (string | null)[]; onPick: (shape: Shape) => void }) {
  const move = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!(e.key in keys)) return;
    e.preventDefault();
    const btns = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
    const at = btns.indexOf(document.activeElement as HTMLButtonElement);
    const next = btns[(Math.max(0, at) + keys[e.key] + btns.length) % btns.length];
    next?.focus();
    next?.click();
  };
  return (
    <div className="shape-pick" role="radiogroup" aria-label={label} onKeyDown={move}>
      {SHAPES.map((sh) => {
        const taken = used.includes(sh) && current !== sh;
        return (
          <button
            key={sh}
            type="button"
            role="radio"
            aria-checked={current === sh}
            tabIndex={current === sh ? 0 : -1}
            disabled={taken}
            className={current === sh ? "on" : undefined}
            title={taken ? t("Another data set uses this shape. Every data set keeps its own.") : t(SHAPE_NAMES[sh])}
            aria-label={t(SHAPE_NAMES[sh])}
            onClick={() => onPick(sh)}
          >
            <svg viewBox="-7 -7 14 14" aria-hidden>
              <path d={shapePath(sh, 4.6)} fill={open ? "#fff" : color} stroke={color} strokeWidth={open ? 1.4 : 0} />
            </svg>
          </button>
        );
      })}
    </div>
  );
}
