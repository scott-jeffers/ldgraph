import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useStore } from '../model/store';
import type { Cell, DataTable, YFormat } from '../model/types';
import { letter, usedRows } from '../model/factory';
import { KINDS } from '../model/kinds';
import { isSummary, Y_FORMATS } from '../model/summary';
import { menuHandler } from '../menu/menu';
import { SEP, type MenuSource } from '../menu/model';
import { analyzeItem } from '../menu/sheets';

const HINTS: Partial<Record<DataTable['kind'], string>> = {
  grouped: 'Rows are one grouping variable and columns the other. Side-by-side subcolumns hold replicates.',
  contingency: 'Enter counts: how many subjects in each row group had each outcome.',
  survival: "Each row is one subject. Enter the time in X, then 1 for an event (death) or 0 for censored in that subject's group column.",
  parts: "Enter a value for each part. Results show each part's share of the total.",
  multi: 'Each row is one case or subject, and each column is one variable.',
  nested: 'Each subcolumn is one subject or experiment within the group. Rows are replicate measurements of it.',
};

/** One visible grid column: row titles (col = -2), the X column (col = -1) or a Y subcolumn. */
interface GCol {
  col: number;
  rep: number;
}

interface Range {
  r0: number;
  r1: number;
  c0: number;
  c1: number;
}

interface Pos {
  r: number;
  c: number;
}

function parseCell(s: string): Cell | 'invalid' {
  const t = s.trim().replace(/−/g, '-');
  if (t === '') return null;
  const n = Number(t.replace(/,(?=\d{3}\b)/g, ''));
  return Number.isFinite(n) ? n : 'invalid';
}

function display(v: Cell | undefined) {
  if (v === null || v === undefined) return '';
  return String(v).replace('-', '−');
}

export function DataGrid({ table }: { table: DataTable }) {
  const { setCell, setCells, renameDataSet, setXTitle, addDataSet, setRowTitles } = useStore();
  const info = KINDS[table.kind];
  const cols: GCol[] = useMemo(() => {
    const out: GCol[] = [];
    if (KINDS[table.kind].hasRowTitles) out.push({ col: -2, rep: 0 });
    if (KINDS[table.kind].hasX) out.push({ col: -1, rep: 0 });
    table.datasets.forEach((_, i) => {
      for (let k = 0; k < table.replicates; k++) out.push({ col: i, rep: k });
    });
    return out;
  }, [table.kind, table.datasets, table.replicates]);

  const nRows = Math.max(40, usedRows(table) + 25);
  const [anchor, setAnchor] = useState<Pos>({ r: 0, c: 0 });
  const [focus, setFocus] = useState<Pos>({ r: 0, c: 0 });
  const [editing, setEditing] = useState<{ value: string } | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const editRef = useRef<HTMLInputElement>(null);
  const dragging = useRef(false);
  const committed = useRef(false);

  const editingOpen = editing !== null;
  useEffect(() => {
    if (editingOpen) {
      committed.current = false;
      editRef.current?.focus();
    }
  }, [editingOpen]);

  useEffect(() => {
    const el = gridRef.current?.querySelector<HTMLElement>(`[data-r="${focus.r}"][data-c="${focus.c}"]`);
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [focus]);

  const get = (r: number, g: GCol): Cell | string | undefined =>
    g.col === -2 ? table.rowTitles?.[r] || undefined : g.col < 0 ? table.x[r] : table.datasets[g.col]?.values[r]?.[g.rep];

  const sel: Range = {
    r0: Math.min(anchor.r, focus.r),
    r1: Math.max(anchor.r, focus.r),
    c0: Math.min(anchor.c, focus.c),
    c1: Math.max(anchor.c, focus.c),
  };

  function move(dr: number, dc: number, extend = false) {
    const next = { r: Math.max(0, Math.min(nRows - 1, focus.r + dr)), c: Math.max(0, Math.min(cols.length - 1, focus.c + dc)) };
    setFocus(next);
    if (!extend) setAnchor(next);
  }

  function commit(value: string, then?: () => void) {
    if (committed.current) return true;
    const g0 = cols[focus.c];
    if (g0.col === -2) {
      committed.current = true;
      if ((table.rowTitles?.[focus.r] ?? '') !== value.trim()) setRowTitles(table.id, [{ row: focus.r, title: value.trim() }]);
      setEditing(null);
      setFlash(null);
      gridRef.current?.focus();
      then?.();
      return true;
    }
    const parsed = parseCell(value);
    if (parsed === 'invalid') {
      setFlash(`“${value}” isn't a number. Use digits, a decimal point and an optional minus sign.`);
      return false;
    }
    const g = cols[focus.c];
    committed.current = true;
    if (get(focus.r, g) !== parsed) setCell(table.id, g.col, focus.r, g.rep, parsed);
    setEditing(null);
    setFlash(null);
    gridRef.current?.focus();
    then?.();
    return true;
  }

  function clearSelection(range: Range = sel) {
    const edits = [];
    const titles = [];
    for (let r = range.r0; r <= range.r1; r++)
      for (let c = range.c0; c <= range.c1; c++) {
        const g = cols[c];
        if (get(r, g) === null || get(r, g) === undefined) continue;
        if (g.col === -2) titles.push({ row: r, title: '' });
        else edits.push({ col: g.col, rep: g.rep, row: r, value: null });
      }
    if (edits.length) setCells(table.id, edits);
    if (titles.length) setRowTitles(table.id, titles);
  }

  function onGridKey(e: KeyboardEvent<HTMLDivElement>) {
    if (editing) return;
    const ext = e.shiftKey;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        return move(1, 0, ext);
      case 'ArrowUp':
        e.preventDefault();
        return move(-1, 0, ext);
      case 'ArrowLeft':
        e.preventDefault();
        return move(0, -1, ext);
      case 'ArrowRight':
        e.preventDefault();
        return move(0, 1, ext);
      case 'Tab':
        e.preventDefault();
        return move(0, e.shiftKey ? -1 : 1);
      case 'Enter':
      case 'F2':
        e.preventDefault();
        {
          const cur = get(focus.r, cols[focus.c]);
          return setEditing({ value: typeof cur === 'string' ? cur : display(cur).replace('−', '-') });
        }
      case 'a':
      case 'A':
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          return selectAll();
        }
        break;
      case 'Delete':
      case 'Backspace':
        e.preventDefault();
        return clearSelection();
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      setAnchor(focus);
      setEditing({ value: e.key });
    }
  }

  function onPaste(e: React.ClipboardEvent) {
    if (editing) return;
    const text = e.clipboardData.getData('text/plain');
    if (!text) return;
    e.preventDefault();
    pasteText(text);
  }

  function pasteText(text: string, range: Range = sel) {
    const lines = text.replace(/\r/g, '').replace(/\n$/, '').split('\n');
    const edits: { col: number; rep: number; row: number; value: Cell }[] = [];
    const titles: { row: number; title: string }[] = [];
    let bad = 0;
    lines.forEach((line, i) => {
      line.split('\t').forEach((cellText, j) => {
        const c = range.c0 + j;
        const r = range.r0 + i;
        let g = cols[c];
        if (!g) {
          // Pasting past the last column adds data sets.
          const extra = c - cols.length;
          const reps = table.replicates;
          g = { col: table.datasets.length + Math.floor(extra / reps), rep: extra % reps };
        }
        if (g.col === -2) {
          titles.push({ row: r, title: cellText.trim() });
          return;
        }
        const v = parseCell(cellText);
        if (v === 'invalid') {
          bad++;
          return;
        }
        edits.push({ col: g.col, rep: g.rep, row: r, value: v });
      });
    });
    if (edits.length) setCells(table.id, edits);
    if (titles.length) setRowTitles(table.id, titles);
    setFlash(bad ? `Pasted ${edits.length} values. Skipped ${bad} ${bad === 1 ? "cell that wasn't a number" : "cells that weren't numbers"}.` : null);
  }

  function selectionText(range: Range = sel) {
    const rows: string[] = [];
    for (let r = range.r0; r <= range.r1; r++) {
      const vals: string[] = [];
      for (let c = range.c0; c <= range.c1; c++) {
        const v = get(r, cols[c]);
        vals.push(v === null || v === undefined ? '' : String(v));
      }
      rows.push(vals.join('\t'));
    }
    return rows.join('\n');
  }

  function onCopy(e: React.ClipboardEvent) {
    if (editing) return;
    e.clipboardData.setData('text/plain', selectionText());
    e.preventDefault();
  }

  function onCut(e: React.ClipboardEvent) {
    if (editing) return;
    onCopy(e);
    clearSelection();
  }

  function selectAll() {
    const last = Math.max(0, usedRows(table) - 1);
    setAnchor({ r: 0, c: 0 });
    setFocus({ r: last, c: cols.length - 1 });
  }

  /** Right-click: keep a selection that contains the cell, else select the given range. */
  function rangeFor(r: number, c: number, whole?: Range): Range {
    if (whole) {
      setAnchor({ r: whole.r0, c: whole.c0 });
      setFocus({ r: whole.r1, c: whole.c1 });
      return whole;
    }
    if (r >= sel.r0 && r <= sel.r1 && c >= sel.c0 && c <= sel.c1) return sel;
    setAnchor({ r, c });
    setFocus({ r, c });
    return { r0: r, r1: r, c0: c, c1: c };
  }

  function cellMenu(range: Range, at?: { r: number; c: number }): MenuSource {
    const single = range.r0 === range.r1 && range.c0 === range.c1;
    const hasValues = (() => {
      for (let r = range.r0; r <= range.r1; r++) for (let c = range.c0; c <= range.c1; c++) if (get(r, cols[c]) != null && get(r, cols[c]) !== '') return true;
      return false;
    })();
    const empty = hasValues ? false : 'These cells are empty';
    return [
      at && single && {
        label: 'Edit cell',
        primary: true,
        shortcut: 'F2',
        run: () => {
          const v = get(at.r, cols[at.c]);
          setEditing({ value: typeof v === 'string' ? v : display(v).replace('−', '-') });
        },
      },
      SEP,
      {
        label: 'Cut',
        shortcut: 'Mod+X',
        disabled: empty,
        run: () => {
          void navigator.clipboard?.writeText(selectionText(range));
          clearSelection(range);
        },
      },
      { label: 'Copy', shortcut: 'Mod+C', disabled: empty, run: () => void navigator.clipboard?.writeText(selectionText(range)) },
      {
        label: 'Paste',
        shortcut: 'Mod+V',
        run: () => {
          const read = navigator.clipboard?.readText?.();
          if (!read) return setFlash('This browser only pastes with the keyboard. Press Ctrl+V.');
          read
            .then((text) => (text ? pasteText(text, range) : setFlash('There is nothing to paste.')))
            .catch(() => setFlash("The browser didn't allow reading the clipboard. Press Ctrl+V to paste instead."));
        },
      },
      { label: 'Clear', shortcut: 'Del', disabled: empty, run: () => clearSelection(range) },
      SEP,
      { label: 'Select all', shortcut: 'Mod+A', run: selectAll },
      SEP,
      analyzeItem(table.id),
    ];
  }

  /** Every used row of one data set's subcolumns. */
  function columnRange(ds: number): Range {
    const c0 = cols.findIndex((g) => g.col === ds);
    return { r0: 0, r1: Math.max(0, usedRows(table) - 1), c0, c1: c0 + table.replicates - 1 };
  }

  function onCellMenu(r: number, c: number, whole?: Range) {
    return menuHandler(`${table.name} data`, () => {
      if (editing) commit(editing.value);
      const range = rangeFor(r, c, whole);
      gridRef.current?.focus();
      return cellMenu(range, whole ? undefined : { r, c });
    });
  }

  const reps = table.replicates;
  const fmtInfo = isSummary(table) ? Y_FORMATS[table.yFormat as Exclude<YFormat, 'replicates'>] : null;
  const subLabel = (g: GCol) => (g.col < 0 ? '' : fmtInfo ? fmtInfo.subs[g.rep] ?? '' : reps > 1 ? `${info.subWord}${g.rep + 1}` : '');
  const hint = fmtInfo ? `Each data set holds the ${fmtInfo.label.replace(/^Mean/, 'mean')}, entered for each ${table.kind === 'column' ? 'group in the first row' : 'row'}.${fmtInfo.hasN ? '' : ' Without n, error bars are drawn as entered and tests that compare means are not available.'}` : HINTS[table.kind];
  const leftCols = cols.filter((g) => g.col < 0);

  return (
    <div className="grid-wrap">
      {hint && <p className="grid-hint">{hint}</p>}
      {flash && (
        <div className="grid-flash" role="status">
          {flash}
          <button onClick={() => setFlash(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}
      <div
        className={`grid ${table.kind}`}
        ref={gridRef}
        tabIndex={0}
        role="grid"
        aria-label={`${table.name} data`}
        onKeyDown={onGridKey}
        onPaste={onPaste}
        onCopy={onCopy}
        onCut={onCut}
        onMouseUp={() => (dragging.current = false)}
        onMouseLeave={() => (dragging.current = false)}
      >
        <table>
          <colgroup>
            <col className="col-rownum" />
            {cols.map((g, i) => (
              <col key={i} className={g.col === -2 ? 'col-title' : g.col < 0 ? 'col-x' : 'col-y'} />
            ))}
            <col className="col-add" />
          </colgroup>
          <thead>
            <tr className="hdr-letters">
              <th className="corner" rowSpan={reps > 1 ? 3 : 2} />
              {leftCols.map((g) => (
                <th key={g.col} className="x-head">
                  {g.col === -1 ? 'X' : 'Row title'}
                </th>
              ))}
              {table.datasets.map((ds, i) => (
                <th key={ds.id} colSpan={reps} className={i % 2 ? 'band-b' : 'band-a'} onContextMenu={onCellMenu(0, 0, columnRange(i))}>
                  {info.setWord} {letter(i)}
                </th>
              ))}
              <th className="add-cell" rowSpan={reps > 1 ? 3 : 2}>
                <button className="add-ds" onClick={() => addDataSet(table.id)} title="Add a data set" aria-label="Add a data set">
                  +
                </button>
              </th>
            </tr>
            <tr className="hdr-titles">
              {leftCols.map((g) => (
                <th key={g.col} className="x-head" rowSpan={reps > 1 ? 2 : 1}>
                  {g.col === -1 || leftCols.length === 1 ? (
                    <input className="title-input" value={table.xTitle} onChange={(e) => setXTitle(table.id, e.target.value)} aria-label="Title of the left column" />
                  ) : null}
                </th>
              ))}
              {table.datasets.map((ds, i) => (
                <th key={ds.id} colSpan={reps} className={i % 2 ? 'band-b' : 'band-a'}>
                  <input
                    className="title-input"
                    value={ds.title}
                    placeholder="Title"
                    onChange={(e) => renameDataSet(table.id, i, e.target.value)}
                    aria-label={`Title of group ${letter(i)}`}
                  />
                </th>
              ))}
            </tr>
            {reps > 1 && (
              <tr className="hdr-subs">
                {cols
                  .filter((g) => g.col >= 0)
                  .map((g, i) => (
                    <th key={i} className={g.col % 2 ? 'band-b' : 'band-a'}>
                      {subLabel(g)}
                    </th>
                  ))}
              </tr>
            )}
          </thead>
          <tbody>
            {Array.from({ length: nRows }, (_, r) => (
              <tr key={r}>
                <th className="rownum" scope="row" onContextMenu={onCellMenu(r, 0, { r0: r, r1: r, c0: 0, c1: cols.length - 1 })}>
                  {r + 1}
                </th>
                {cols.map((g, c) => {
                  const inSel = r >= sel.r0 && r <= sel.r1 && c >= sel.c0 && c <= sel.c1;
                  const isFocus = r === focus.r && c === focus.c;
                  const v = get(r, g);
                  return (
                    <td
                      key={c}
                      data-r={r}
                      data-c={c}
                      className={`${g.col === -2 ? 'tcell' : g.col < 0 ? 'xcell' : ''}${inSel ? ' sel' : ''}${isFocus ? ' focus' : ''}${g.rep === reps - 1 ? ' last-rep' : ''}`}
                      onMouseDown={(e) => {
                        if (e.button === 2) {
                          // Right-click: the menu decides whether to move the selection.
                          e.preventDefault();
                          gridRef.current?.focus();
                          return;
                        }
                        if (editing) commit(editing.value);
                        const p = { r, c };
                        setFocus(p);
                        if (!e.shiftKey) setAnchor(p);
                        dragging.current = true;
                        gridRef.current?.focus();
                        e.preventDefault();
                      }}
                      onMouseEnter={() => dragging.current && setFocus({ r, c })}
                      onContextMenu={onCellMenu(r, c)}
                      data-menu-focus={isFocus ? '' : undefined}
                      onDoubleClick={() => setEditing({ value: typeof v === 'string' ? v : display(v).replace('−', '-') })}
                    >
                      {isFocus && editing ? (
                        <input
                          ref={editRef}
                          className="cell-edit"
                          value={editing.value}
                          inputMode={g.col === -2 ? 'text' : 'decimal'}
                          onChange={(e) => setEditing({ value: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              commit(editing.value, () => move(e.shiftKey ? -1 : 1, 0));
                            } else if (e.key === 'Tab') {
                              e.preventDefault();
                              commit(editing.value, () => move(0, e.shiftKey ? -1 : 1));
                            } else if (e.key === 'Escape') {
                              setEditing(null);
                              setFlash(null);
                              gridRef.current?.focus();
                            } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.shiftKey) {
                              e.preventDefault();
                              commit(editing.value, () => move(e.key === 'ArrowDown' ? 1 : -1, 0));
                            }
                          }}
                          onBlur={() => editing && commit(editing.value)}
                        />
                      ) : (
                        typeof v === 'string' ? v : display(v)
                      )}
                    </td>
                  );
                })}
                <td className="add-cell" />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
