/**
 * A label field with bold, italic, superscript and subscript. The buttons (and Ctrl+B,
 * Ctrl+I, Ctrl+. and Ctrl+,) wrap the selected text in a tag; the graph shows the
 * result as you type.
 */
import { forwardRef, useImperativeHandle, useRef, type InputHTMLAttributes } from "react";
import { tagForKey, toggleTag, type RichTag } from "../graph/richText";
import { msg, t as tr } from "../i18n";

const TOOLS: { tag: RichTag; label: string; keys: string; face: React.ReactNode }[] = [
  { tag: "b", label: msg("Bold"), keys: "Ctrl+B", face: <b>B</b> },
  { tag: "i", label: msg("Italic"), keys: "Ctrl+I", face: <i>I</i> },
  { tag: "sup", label: msg("Superscript"), keys: "Ctrl+.", face: <span>x<sup>2</sup></span> },
  { tag: "sub", label: msg("Subscript"), keys: "Ctrl+,", face: <span>x<sub>2</sub></span> },
];

/** Applies a tag to an input's selection and reports the new value. */
export function applyTag(el: HTMLInputElement | HTMLTextAreaElement, tag: RichTag, onValue: (v: string) => void) {
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? start;
  const r = toggleTag(el.value, start, end, tag);
  onValue(r.value);
  requestAnimationFrame(() => {
    el.focus();
    el.setSelectionRange(r.start, r.end);
  });
}

/** Ctrl+B and friends in any label field. Returns true when the key was used. */
export function richKey(e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>, onValue: (v: string) => void): boolean {
  const tag = tagForKey(e);
  if (!tag) return false;
  e.preventDefault();
  e.stopPropagation();
  applyTag(e.currentTarget, tag, onValue);
  return true;
}

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "onKeyDown" | "onFocus"> & {
  value: string;
  onValue: (v: string) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  onFocus?: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  /** A text box of several lines (Enter starts a new line). */
  multiline?: boolean;
  rows?: number;
};

type Field = HTMLInputElement | HTMLTextAreaElement;

export const RichField = forwardRef<Field, Props>(function RichField({ value, onValue, onKeyDown, multiline, rows, ...rest }, ref) {
  const input = useRef<Field>(null);
  useImperativeHandle(ref, () => input.current!);
  const common = {
    value,
    onChange: (e: React.ChangeEvent<Field>) => onValue(e.target.value),
    onKeyDown: (e: React.KeyboardEvent<Field>) => {
      if (richKey(e, onValue)) return;
      onKeyDown?.(e);
    },
  };
  return (
    <span className={multiline ? "rich-field multi" : "rich-field"}>
      {multiline ? (
        <textarea ref={input as React.RefObject<HTMLTextAreaElement>} rows={rows} {...common} {...(rest as React.TextareaHTMLAttributes<HTMLTextAreaElement>)} />
      ) : (
        <input ref={input as React.RefObject<HTMLInputElement>} {...common} {...rest} />
      )}
      <span className="rich-tools" role="group" aria-label={tr("Text style")}>
        {TOOLS.map((t) => (
          <button
            key={t.tag}
            type="button"
            tabIndex={-1}
            title={`${tr(t.label)} (${t.keys})`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => input.current && applyTag(input.current, t.tag, onValue)}
          >
            <span aria-hidden>{t.face}</span>
            <span className="sr-only">{tr(t.label)}</span>
          </button>
        ))}
      </span>
    </span>
  );
});
