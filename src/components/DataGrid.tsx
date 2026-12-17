import { address as cellAddress, canPoint, colLetters, cycleRef, formulaAt, formulaProblem, pointRef, shiftFormula } from '../model/formula';
import { autofill, type FillValue } from '../model/autofill';
import { applyWrites, type CellWrite } from '../model/gridWrite';
import { colKey, formatNumber, setGridView, shownDecimals, widthKey } from '../model/gridView';
import { colIndex, formulaIssue } from '../model/formula';
import { FilterPanel, FormulaHint, GoToPanel, NotePanel, SortPanel, SplitPanel, type SortLevel } from './GridTools';
import { completeFunction, suggestFunctions } from '../model/formulaHelp';
import { deleteRows as deleteRowsAt } from '../model/edit';
import type { NumberFormat } from '../model/types';
import { useUI } from '../model/ui';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useStore } from '../model/store';
import type { Cell, DataTable, YFormat } from '../model/types';
import { letter, usedRows } from '../model/factory';
import { KINDS } from '../model/kinds';
import { isSummary, Y_FORMATS } from '../model/summary';
import { menuHandler } from '../menu/menu';
import { SEP, type MenuSource } from '../menu/model';
import { analyzeItem } from '../menu/sheets';
import { formatDate, looksLikeDates, parseDate, type DateKind } from '../model/dates';
import { parseNumber } from '../model/numbers';
import { FindBar } from './FindBar';
import { isTouch, useFormFactor } from '../ui/formFactor';
import { t, useLang } from '../i18n';
import { deleteDataSets, deleteRows, insertDataSet, insertRows, isExcluded, moveDataSet, replicatesLoseData, series, setExcluded, setReplicates, sortRows } from '../model/edit';
import { msg } from '../i18n';
import { isCategory, levelLabel, setLabels, toCategories, toNumbers } from '../model/levels';

/** Data set words from KINDS (kept free of i18n so analyses can run in a worker), listed so every dictionary keeps them. */
const SET_WORDS: Record<string, [string, string]> = {
  Group: [msg('Group'), msg('groups')],
  Outcome: [msg('Outcome'), msg('outcomes')],
  'Data set': [msg('Data set'), msg('data sets')],
  Variable: [msg('Variable'), msg('variables')],
};

/** "group" or "groups" mid-sentence, in the interface language. */
function setNoun(word: string, plural = false): string {
  const pair = SET_WORDS[word];
  const en = plural ? pair?.[1] ?? `${word.toLowerCase()}s` : word.toLowerCase();
  const tr = t(plural ? (pair?.[1] ?? en) : word);
  if (tr === (plural ? en : word)) return en;
  const lang = useLang.getState().lang;
  return lang === 'es' || lang === 'fr' ? tr.charAt(0).toLowerCase() + tr.slice(1) : tr;
}

const HINTS: Partial<Record<DataTable['kind'], string>> = {
  grouped: msg('Rows are one grouping variable and columns the other. Side-by-side subcolumns hold replicates.'),
  contingency: msg('Enter counts: how many subjects in each row group had each outcome.'),
  survival: msg("Each row is one subject. Enter the time in X, then 1 for an event (death) or 0 for censored in that subject's group column."),
  parts: msg("Enter a value for each part. Results show each part's share of the total."),
  multi: msg('Each row is one case or subject, and each column is one variable.'),
  nested: msg('Each subcolumn is one subject or experiment within the group. Rows are replicate measurements of it.'),
};

/** One visible grid column: row titles (col = -2), the X column (col = -1) or a Y subcolumn. */
interface GCol {
  col: number;
  rep: number;
  /** Formula letter index (A = 0); row titles have none (-1). Hidden columns keep theirs. */
  letter: number;
  /** Key for this column's width. */
  wkey: string;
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

/** What a mouse drag that started in the grid is doing. */
type Drag =
  | { kind: 'cells' }
  | { kind: 'cols'; from: number }
  | { kind: 'rows'; from: number }
  | { kind: 'fill'; src: Range; to: Range | null }
  | { kind: 'move'; src: Range; start: Pos; to: Range | null }
  | { kind: 'point' };

/** Where pointing at cells writes a reference: the cell editor or the formula bar. */
type PointInput = { input: HTMLInputElement; set: (value: string, caret: number) => void };

const inRange = (R: Range, r: number, c: number) => r >= R.r0 && r <= R.r1 && c >= R.c0 && c <= R.c1;
const sameRange = (a: Range, b: Range) => a.r0 === b.r0 && a.r1 === b.r1 && a.c0 === b.c0 && a.c1 === b.c1;

/**
 * The last cells copied in this window, with their formulas, so pasting them moves each
 * formula's references as a spreadsheet does ($ parts stay). Text from elsewhere pastes as values.
 */
let clip: { text: string; r0: number; l0: number; fs: (string | undefined)[][]; cut: boolean; fmts: (NumberFormat | undefined)[]; widths: (number | undefined)[] } | null = null;
const normClip = (s: string) => s.replace(/\r/g, '').replace(/\n$/, '');

function parseCell(s: string): Cell | 'invalid' {
  const n = parseNumber(s);
  return n === null ? null : Number.isFinite(n) ? n : 'invalid';
}

function display(v: Cell | undefined) {
  if (v === null || v === undefined) return '';
  return String(v).replace('-', '−');
}


/** Tables longer than this draw only the rows in view. */
const VIRTUAL_FROM = 400;
/** Rows drawn above and below the view, so fast scrolling rarely shows blank space. */
const OVERSCAN = 30;
export function DataGrid({ table }: { table: DataTable }) {
  const { setCell, setCells, renameDataSet, setXTitle, setXDate, addDataSet, setRowTitles, editTable } = useStore();
  /** Find (false) or find and replace (true) is open. */
  const [finding, setFinding] = useState<null | boolean>(null);
  const xDate: DateKind | undefined = table.kind === 'xy' ? table.xDate : undefined;
  const info = KINDS[table.kind];
  const hiddenCols = table.grid?.hiddenCols;
  const cols: GCol[] = useMemo(() => {
    const out: GCol[] = [];
    let k = 0;
    const hide = new Set(hiddenCols ?? []);
    const push = (col: number, rep: number) => {
      const letter = col === -2 ? -1 : k++;
      if (col >= 0 && hide.has(table.datasets[col].id)) return;
      out.push({ col, rep, letter, wkey: widthKey(table, col, rep) });
    };
    if (KINDS[table.kind].hasRowTitles) push(-2, 0);
    if (KINDS[table.kind].hasX) push(-1, 0);
    if (table.kind === 'xy' && table.xErr) push(-3, 0);
    table.datasets.forEach((_, i) => {
      for (let r = 0; r < table.replicates; r++) push(i, r);
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table.kind, table.datasets, table.replicates, table.xErr, hiddenCols]);
  const hiddenSet = useMemo(() => new Set(hiddenCols ?? []), [hiddenCols]);
  const shownSet = (i: number) => !hiddenSet.has(table.datasets[i].id);

  const nRows = Math.max(40, usedRows(table) + 25);
  // Hidden rows are left out of the drawing; `shown` lists the rows drawn, in order.
  const hiddenRows = table.grid?.hiddenRows;
  const filters = table.grid?.filters;
  const { shown, shownAt } = useMemo(() => {
    const hide = new Set(hiddenRows ?? []);
    // Filters hide the used rows whose value doesn't pass; empty rows below stay for typing.
    const tests = Object.entries(filters ?? {})
      .map(([key, f]) => ({ g: cols.find((g) => g.wkey === key), f, keep: f.values ? new Set(f.values) : null }))
      .filter((x) => x.g);
    const used = tests.length ? usedRows(table) : 0;
    const textAt = (g: GCol, r: number): string => {
      if (g.col === -2) return table.rowTitles?.[r] ?? '';
      const v = g.col === -1 ? table.x[r] : g.col === -3 ? table.xErr?.[r] : table.datasets[g.col]?.values[r]?.[g.rep];
      const ds = g.col >= 0 ? table.datasets[g.col] : undefined;
      if (ds?.levels) return levelLabel(ds, v) ?? '';
      return v == null ? '' : String(v);
    };
    const list: number[] = [];
    const at = new Map<number, number>();
    for (let r = 0; r < nRows; r++)
      if (!hide.has(r) && (r >= used || tests.every(({ g, f, keep }) => {
        const s = textAt(g!, r);
        if (keep && !keep.has(s)) return false;
        const n = Number(s);
        if (f.min != null && !(s !== '' && n >= f.min)) return false;
        if (f.max != null && !(s !== '' && n <= f.max)) return false;
        return true;
      }))) {
        at.set(r, list.length);
        list.push(r);
      }
    return { shown: list, shownAt: at };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hiddenRows, nRows, filters, filters && table, cols]);
  const filtered = !!filters && Object.keys(filters).length > 0;
  /** A floating panel over the table: filter, sort, note, go to or split. */
  const [pop, setPop] = useState<null | { kind: 'filter'; c: number } | { kind: 'sort' } | { kind: 'note'; r: number; c: number } | { kind: 'goto' } | { kind: 'split'; range: Range }>(null);
  /** Caret in the cell editor, for the formula hint. */
  const [caret, setCaret] = useState(0);
  const isHiddenRow = (r: number) => !shownAt.has(r);
  const [anchor, setAnchor] = useState<Pos>({ r: 0, c: 0 });
  const [focus, setFocus] = useState<Pos>({ r: 0, c: 0 });
  const [editing, setEditing] = useState<{ value: string } | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const phone = useFormFactor() === 'phone';
  const gridRef = useRef<HTMLDivElement>(null);
  const editRef = useRef<HTMLInputElement>(null);
  const committed = useRef(false);
  /** Extra ranges picked with Ctrl+click or Ctrl+drag, besides the main one. */
  const [more, setMore] = useState<Range[]>([]);
  /** Dashed outline of where a fill or move will land while the mouse is down. */
  const [preview, setPreview] = useState<{ kind: 'fill' | 'move'; range: Range; src: Range } | null>(null);
  const drag = useRef<Drag | null>(null);
  /**
   * Pointing at cells while a formula is typed, as in a spreadsheet: type "=" (or an operator)
   * and click, drag or use the arrow keys to write the reference. `start`-`end` is the
   * reference's place in the text; clicking again replaces it, Shift extends it to a range.
   */
  const point = useRef<(PointInput & { start: number; end: number; anchor: Pos; cur: Pos }) | null>(null);
  const [pointRange, setPointRange] = useState<Range | null>(null);
  /** The formula bar's input, filled in by the bar so pointing can write there too. */
  const barPoint = useRef<PointInput | null>(null);
  /** Set by Ctrl+Shift+V so the paste that follows takes values only. */
  const pasteValues = useRef(false);
  /** Column where a run of Tabs began, so Enter goes back to it on the next row. */
  const tabStart = useRef<number | null>(null);
  /** Set when selecting whole columns or rows, so the view doesn't jump to the corner cell. */
  const noScroll = useRef(false);

  const editingOpen = editing !== null;
  /** Set while the entry bar moves to the next cell, so the phone's keyboard stays up. */
  const keepKeyboard = useRef(false);
  useLayoutEffect(() => {
    if (editingOpen) {
      committed.current = false;
      editRef.current?.focus();
    }
  }, [editingOpen, focus.r, focus.c]);

  // Long tables draw only the rows in view (plus a margin), with spacer rows standing in
  // for the rest, so a 60,000-row table opens and edits as quickly as a short one.
  const [view, setView] = useState({ top: 0, height: 900 });
  const [rowH, setRowH] = useState(25);
  const virtual = shown.length > VIRTUAL_FROM;
  useLayoutEffect(() => {
    const g = gridRef.current;
    if (!g) return;
    const sync = () => setView({ top: g.scrollTop, height: g.clientHeight });
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(g);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    const tr = gridRef.current?.querySelector<HTMLElement>('tbody tr[data-row]');
    if (tr && Math.abs(tr.offsetHeight - rowH) > 0.5) setRowH(tr.offsetHeight);
  }, [table.id, table.kind, rowH]);
  const first = virtual ? Math.max(0, Math.floor(view.top / rowH) - OVERSCAN) : 0;
  const last = virtual ? Math.min(shown.length, Math.ceil((view.top + view.height) / rowH) + OVERSCAN) : shown.length;

  useEffect(() => {
    if (noScroll.current) {
      noScroll.current = false;
      return;
    }
    const g = gridRef.current;
    const el = g?.querySelector<HTMLElement>(`[data-r="${focus.r}"][data-c="${focus.c}"]`);
    if (el) {
      const head = g!.querySelector('thead')?.offsetHeight ?? 0;
      const top = el.offsetTop - head;
      if (top < g!.scrollTop) g!.scrollTop = top;
      else if (el.offsetTop + el.offsetHeight > g!.scrollTop + g!.clientHeight) g!.scrollTop = el.offsetTop + el.offsetHeight - g!.clientHeight;
      if (el.offsetLeft < g!.scrollLeft || el.offsetLeft + el.offsetWidth > g!.scrollLeft + g!.clientWidth) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else if (g) {
      // Not drawn yet: scroll its row into the middle, and the next render draws it.
      g.scrollTop = Math.max(0, (shownAt.get(focus.r) ?? focus.r) * rowH - g.clientHeight / 2);
    }
  }, [focus, rowH]);

  // "Show in table" from a graph point: select that cell once the grid shows this table.
  const gotoCell = useUI((u) => u.gotoCell);
  useEffect(() => {
    if (!gotoCell || gotoCell.tableId !== table.id) return;
    const c = cols.findIndex((g) => g.col === gotoCell.ds && g.rep === gotoCell.rep);
    if (c >= 0) jumpTo({ r: gotoCell.row, c });
    useUI.getState().setGotoCell(null);
    requestAnimationFrame(() => gridRef.current?.focus({ preventScroll: true }));
  }, [gotoCell, table.id, cols]);

  const get = (r: number, g: GCol): Cell | string | undefined => {
    if (g.col === -2) return table.rowTitles?.[r] || undefined;
    if (g.col === -3) return table.xErr?.[r];
    if (g.col < 0) return table.x[r];
    const ds = table.datasets[g.col];
    const v = ds?.values[r]?.[g.rep];
    // Category columns show their labels.
    return ds?.levels ? levelLabel(ds, v) : v;
  };
  const catCol = (g: GCol) => g.col >= 0 && isCategory(table.datasets[g.col]);
  const fmtOf = (g: GCol): NumberFormat | undefined => (g.col === -2 ? undefined : table.grid?.formats?.[colKey(table, g.col)]);
  /** A cell as text: dates written out on a date X column, numbers in their column's format. */
  const cellText = (r: number, g: GCol, formatted = true): string => {
    const v = get(r, g);
    if (g.col === -1 && xDate && typeof v === 'number') return formatDate(v, xDate);
    if (formatted && typeof v === 'number' && !catCol(g)) {
      const f = fmtOf(g);
      if (f && f.kind !== 'general') return formatNumber(v, f);
    }
    return typeof v === 'string' ? v : display(v);
  };
  /** Cell text for editing or copying: plain minus signs, the number as stored. */
  const rawText = (r: number, g: GCol) => (g.col !== -2 && formulaAt(table, g.col, r, g.rep)) || cellText(r, g, false).replace('−', '-');
  /** Formulas go in number cells, not row titles or a date X column. */
  const takesFormula = (g: GCol) => g.col !== -2 && !(g.col === -1 && xDate) && !catCol(g);

  const sel: Range = {
    r0: Math.min(anchor.r, focus.r),
    r1: Math.max(anchor.r, focus.r),
    c0: Math.min(anchor.c, focus.c),
    c1: Math.max(anchor.c, focus.c),
  };

  /** Every selected range: Ctrl-added ones first, the main one last. */
  const ranges = more.length ? [...more, sel] : [sel];
  /** Ranges that are whole rows, picked by their row numbers (shown filled in the row numbers). */
  const wholeRows = ranges.filter((R) => R.c0 === 0 && R.c1 === cols.length - 1 && (R !== sel || (anchor.c === cols.length - 1 && focus.c === 0 && cols.length > 1)));
  /** Formula letter of a grid column (row titles have none): A is the first lettered column. */
  const letterOf = (c: number) => cols[c]?.letter ?? (cols[cols.length - 1]?.letter ?? -1) + (c - cols.length + 1);
  const fAt = (r: number, g: GCol) => (g.col === -2 ? undefined : formulaAt(table, g.col, r, g.rep));
  const valueAt = (r: number, g: GCol): FillValue => {
    const v = get(r, g);
    return v === undefined || v === '' ? null : (v as FillValue);
  };
  const clearOf = (r: number, g: GCol): CellWrite => ({ col: g.col, rep: g.rep, row: r, value: null, formula: null });
  /** Many cell changes as one undo step. */
  const write = (ws: CellWrite[]) => {
    if (ws.length) editTable(table.id, (t) => applyWrites(t, ws));
  };
  const hasAt = (r: number, c: number) => r >= 0 && r < nRows && c >= 0 && c < cols.length && get(r, cols[c]) != null && get(r, cols[c]) !== '';

  function jumpTo(next: Pos, extend = false) {
    setFocus(next);
    if (!extend) setAnchor(next);
  }

  /** Ctrl+Up/Down, as in spreadsheets: to the end of this run of values, or the start of the next. */
  function edgeRow(dir: 1 | -1): number {
    const g = cols[focus.c];
    const has = (r: number) => r >= 0 && r < nRows && get(r, g) != null && get(r, g) !== '';
    let r = focus.r;
    if (has(r) && has(r + dir)) {
      while (has(r + dir)) r += dir;
      return r;
    }
    r += dir;
    while (r > 0 && r < nRows - 1 && !has(r)) r += dir;
    return Math.max(0, Math.min(nRows - 1, r));
  }

  /** Ctrl+Left/Right: to the end of this run of values in the row, or the start of the next. */
  function edgeCol(dir: 1 | -1): number {
    const has = (c: number) => hasAt(focus.r, c);
    let c = focus.c;
    if (has(c) && has(c + dir)) {
      while (has(c + dir)) c += dir;
      return c;
    }
    c += dir;
    while (c > 0 && c < cols.length - 1 && !has(c)) c += dir;
    return Math.max(0, Math.min(cols.length - 1, c));
  }

  /** Whole columns c0..c1 (or rows), keeping the view where it is. */
  function selectCols(c0: number, c1: number, add = false) {
    if (add) setMore((m) => [...m, sel]);
    noScroll.current = true;
    setAnchor({ r: nRows - 1, c: c0 });
    setFocus({ r: 0, c: c1 });
  }
  function selectRows(r0: number, r1: number, add = false) {
    if (add) setMore((m) => [...m, sel]);
    noScroll.current = true;
    setAnchor({ r: r0, c: cols.length - 1 });
    setFocus({ r: r1, c: 0 });
  }

  /**
   * The fill handle: continue the cells in `src` into the rest of `to` (a trend, a count or a
   * copy, see autofill), with formulas repeated and their references moved. A smaller `to`
   * clears the cells left out, as dragging the handle back does in a spreadsheet.
   */
  function applyFill(src: Range, to: Range, alt = false) {
    const ws: CellWrite[] = [];
    const vertical = to.c0 === src.c0 && to.c1 === src.c1;
    if (vertical && to.r0 === src.r0 && to.r1 < src.r1) {
      for (let r = to.r1 + 1; r <= src.r1; r++) for (let c = src.c0; c <= src.c1; c++) ws.push(clearOf(r, cols[c]));
      return write(ws);
    }
    if (!vertical && to.r0 === src.r0 && to.r1 === src.r1 && to.c0 === src.c0 && to.c1 < src.c1) {
      for (let c = to.c1 + 1; c <= src.c1; c++) for (let r = src.r0; r <= src.r1; r++) ws.push(clearOf(r, cols[c]));
      return write(ws);
    }
    if (vertical) {
      const down = to.r1 > src.r1;
      const n = down ? to.r1 - src.r1 : src.r0 - to.r0;
      if (n <= 0) return;
      for (let c = src.c0; c <= src.c1; c++) {
        const g = cols[c];
        const rowsIn = Array.from({ length: src.r1 - src.r0 + 1 }, (_, i) => src.r0 + i);
        const order = down ? rowsIn : rowsIn.reverse();
        const vals = autofill(order.map((r) => valueAt(r, g)), n, alt);
        for (let i = 0; i < n; i++) {
          const r = down ? src.r1 + 1 + i : src.r0 - 1 - i;
          const from = order[i % order.length];
          const f = fAt(from, g);
          if (f && takesFormula(g)) ws.push({ col: g.col, rep: g.rep, row: r, value: null, formula: shiftFormula(f, r - from, 0) });
          else ws.push({ col: g.col, rep: g.rep, row: r, value: vals[i], formula: null });
        }
      }
    } else {
      const right = to.c1 > src.c1;
      const n = right ? to.c1 - src.c1 : src.c0 - to.c0;
      if (n <= 0) return;
      for (let r = src.r0; r <= src.r1; r++) {
        const colsIn = Array.from({ length: src.c1 - src.c0 + 1 }, (_, i) => src.c0 + i);
        const order = right ? colsIn : colsIn.reverse();
        const vals = autofill(order.map((c) => valueAt(r, cols[c])), n, alt);
        for (let i = 0; i < n; i++) {
          const c = right ? src.c1 + 1 + i : src.c0 - 1 - i;
          const g = cols[c];
          if (!g) continue;
          const from = order[i % order.length];
          const f = fAt(r, cols[from]);
          if (f && takesFormula(g)) ws.push({ col: g.col, rep: g.rep, row: r, value: null, formula: shiftFormula(f, 0, letterOf(c) - letterOf(from)) });
          else ws.push({ col: g.col, rep: g.rep, row: r, value: vals[i], formula: null });
        }
      }
    }
    write(ws);
  }

  /** Double-click the fill handle: fill down as far as the column beside it has values. */
  function fillToEnd() {
    const src = sel;
    const side = [src.c0 - 1, src.c1 + 1].find((c) => hasAt(src.r1, c) && hasAt(src.r1 + 1, c));
    let end = src.r1;
    if (side !== undefined) while (end + 1 < nRows && hasAt(end + 1, side)) end++;
    else end = Math.max(src.r1, usedRows(table) - 1);
    if (end <= src.r1) return;
    applyFill(src, { ...src, r1: end });
    noScroll.current = true;
    setAnchor({ r: end, c: src.c1 });
    setFocus({ r: src.r0, c: src.c0 });
  }

  /** Drag a selection by its border: move it (or copy it, with Ctrl) by dr rows and dc columns. */
  function applyMove(src: Range, dr: number, dc: number, copy: boolean) {
    const cells: { r: number; c: number; v: FillValue; f?: string }[] = [];
    for (let r = src.r0; r <= src.r1; r++) for (let c = src.c0; c <= src.c1; c++) cells.push({ r, c, v: valueAt(r, cols[c]), f: fAt(r, cols[c]) });
    const ws: CellWrite[] = copy ? [] : cells.map(({ r, c }) => clearOf(r, cols[c]));
    for (const { r, c, v, f } of cells) {
      const g = cols[c + dc];
      if (!g || r + dr < 0) continue;
      // A moved formula keeps its references; a copied one moves them, as in a spreadsheet.
      if (f && takesFormula(g)) ws.push({ col: g.col, rep: g.rep, row: r + dr, value: null, formula: copy ? shiftFormula(f, dr, letterOf(c + dc) - letterOf(c)) : f });
      else ws.push({ col: g.col, rep: g.rep, row: r + dr, value: v, formula: null });
    }
    write(ws);
    setAnchor({ r: src.r0 + dr, c: src.c0 + dc });
    setFocus({ r: src.r1 + dr, c: Math.min(cols.length - 1, src.c1 + dc) });
  }

  /** Ctrl+R: copy the left column of the selection across it. */
  function fillRight(range: Range = sel) {
    if (range.c1 <= range.c0) return setFlash(t('Select the cell to copy and the cells to its right, then fill right.'));
    const ws: CellWrite[] = [];
    for (let r = range.r0; r <= range.r1; r++) {
      const g0 = cols[range.c0];
      const f = fAt(r, g0);
      for (let c = range.c0 + 1; c <= range.c1; c++) {
        const g = cols[c];
        if (f && takesFormula(g)) ws.push({ col: g.col, rep: g.rep, row: r, value: null, formula: shiftFormula(f, 0, letterOf(c) - letterOf(range.c0)) });
        else ws.push({ col: g.col, rep: g.rep, row: r, value: valueAt(r, g0), formula: null });
      }
    }
    write(ws);
  }

  /** Ctrl+Enter: put what was typed in every selected cell (formulas move with each cell). */
  function commitAll(value: string) {
    const v = value.trim();
    const isF = v.startsWith('=');
    if (isF) {
      const problem = formulaProblem(v);
      if (problem) return setFlash(t('That formula has a problem: {why}', { why: problem }));
    }
    const ws: CellWrite[] = [];
    for (const R of ranges)
      for (let r = R.r0; r <= R.r1; r++)
        for (let c = R.c0; c <= R.c1; c++) {
          const g = cols[c];
          if (isF) {
            if (takesFormula(g)) ws.push({ col: g.col, rep: g.rep, row: r, value: null, formula: shiftFormula(v, r - focus.r, letterOf(c) - letterOf(focus.c)) });
          } else if (g.col === -1 && xDate) {
            const d = v ? parseDate(v) : null;
            if (!v || d) ws.push({ col: -1, rep: 0, row: r, value: d?.days ?? null, formula: null });
          } else ws.push({ col: g.col, rep: g.rep, row: r, value: value, formula: null });
        }
    committed.current = true;
    write(ws);
    setEditing(null);
    setFlash(null);
    gridRef.current?.focus();
  }

  /** F4 in a formula: cycle the reference at the caret through $A$1, A$1, $A1 and A1. */
  function cycleIn(input: HTMLInputElement, set: (v: string) => void) {
    if (!input.value.trim().startsWith('=')) return false;
    const next = cycleRef(input.value, input.selectionStart ?? input.value.length);
    if (!next) return false;
    pendingCaret.current = { input, at: next.caret };
    set(next.text);
    return true;
  }
  /** Stop pointing: typing or leaving the formula ends it. */
  function endPoint() {
    point.current = null;
    setPointRange(null);
  }
  /** The formula input that has the keyboard, if any. */
  function pointInput(): PointInput | null {
    const a = document.activeElement;
    const ed = editRef.current;
    if (editing && ed && a === ed)
      return {
        input: ed,
        set: (value, at) => {
          pendingCaret.current = { input: ed, at };
          setCaret(at);
          setEditing({ value });
        },
      };
    const b = barPoint.current;
    return b && a === b.input ? b : null;
  }
  /** The reference for a range of the grid, or null where it can't be named (row titles). */
  function refFor(R: Range): string | null {
    const a = cols[R.c0];
    const b = cols[R.c1];
    if (!a || !b || a.col === -2 || b.col === -2) return null;
    const s0 = cellAddress(table, a.col, a.rep, R.r0);
    const s1 = cellAddress(table, b.col, b.rep, R.r1);
    return s0 && s1 ? pointRef(s0, s1) : null;
  }
  /**
   * Point at cell p: write its reference into the formula being typed. 'click' starts a new
   * reference (or replaces the one just pointed at), 'extend' and 'drag' stretch the last
   * one into a range. False when the formula has no place for a reference at the caret.
   */
  function pointAt(p: Pos, how: 'click' | 'extend' | 'drag'): boolean {
    const pt = point.current;
    const target = how === 'drag' && pt ? pt : pointInput();
    if (!target) return false;
    const text = target.input.value;
    const s0 = target.input.selectionStart ?? text.length;
    const s1 = target.input.selectionEnd ?? s0;
    const going = !!pt && pt.input === target.input && (how === 'drag' || (s0 === pt.end && s1 === pt.end));
    let start: number;
    let end: number;
    let anchor = p;
    if (going) {
      start = pt.start;
      end = pt.end;
      if (how !== 'click') anchor = pt.anchor;
    } else if (canPoint(text, s0)) {
      start = s0;
      end = s1;
    } else return false;
    const R = { r0: Math.min(anchor.r, p.r), r1: Math.max(anchor.r, p.r), c0: Math.min(anchor.c, p.c), c1: Math.max(anchor.c, p.c) };
    const ref = refFor(R);
    if (!ref) return how === 'drag';
    point.current = { input: target.input, set: target.set, start, end: start + ref.length, anchor, cur: p };
    target.set(text.slice(0, start) + ref + text.slice(end), start + ref.length);
    setPointRange(R);
    return true;
  }
  /** Arrow keys while a formula waits for a reference point at the cell beside the last one. */
  function pointArrow(key: string, extend: boolean): boolean {
    const d = key === 'ArrowUp' ? [-1, 0] : key === 'ArrowDown' ? [1, 0] : key === 'ArrowLeft' ? [0, -1] : key === 'ArrowRight' ? [0, 1] : null;
    if (!d) return false;
    const pt = point.current;
    const input = pointInput()?.input;
    const going = !!pt && !!input && pt.input === input && input.selectionStart === pt.end && input.selectionEnd === pt.end;
    const from = going ? pt.cur : focus;
    const r = from.r + d[0];
    const c = from.c + d[1];
    if (r < 0 || r >= nRows || c < 0 || c >= cols.length) return going;
    return pointAt({ r, c }, extend && going ? 'extend' : 'click');
  }
  useEffect(() => {
    if (!editingOpen) endPoint();
  }, [editingOpen]);

  /** Where the caret goes once a cycled reference is drawn. */
  const pendingCaret = useRef<{ input: HTMLInputElement; at: number } | null>(null);
  useLayoutEffect(() => {
    const p = pendingCaret.current;
    if (!p) return;
    pendingCaret.current = null;
    p.input.setSelectionRange(p.at, p.at);
  });

  /** The nearest drawn row from r, going in direction dir (hidden rows are skipped). */
  function drawnRow(r: number, dir: number): number {
    r = Math.max(0, Math.min(nRows - 1, r));
    const step = dir < 0 ? -1 : 1;
    let k = r;
    while (k >= 0 && k < nRows && isHiddenRow(k)) k += step;
    if (k < 0 || k >= nRows) {
      k = r;
      while (k >= 0 && k < nRows && isHiddenRow(k)) k -= step;
    }
    return Math.max(0, Math.min(nRows - 1, k));
  }

  function move(dr: number, dc: number, extend = false) {
    // Moving by rows counts drawn rows, so hidden rows are stepped over.
    const at = shownAt.get(focus.r);
    const r = dr && at !== undefined ? shown[Math.max(0, Math.min(shown.length - 1, at + dr))] : drawnRow(focus.r + dr, dr);
    const next = { r, c: Math.max(0, Math.min(cols.length - 1, focus.c + dc)) };
    setFocus(next);
    if (!extend) setAnchor(next);
  }

  /** The phone's entry bar: save this cell and keep typing in the next one. */
  function editNext(dr: number, dc: number) {
    keepKeyboard.current = false;
    const next = { r: Math.max(0, Math.min(nRows - 1, focus.r + dr)), c: Math.max(0, Math.min(cols.length - 1, focus.c + dc)) };
    setFocus(next);
    setAnchor(next);
    setEditing({ value: rawText(next.r, cols[next.c]) });
  }

  function commit(value: string, then?: () => void) {
    if (committed.current) return true;
    const finish = () => {
      committed.current = true;
      setEditing(null);
      setFlash(null);
      if (!keepKeyboard.current) gridRef.current?.focus();
      then?.();
      return true;
    };
    const g0 = cols[focus.c];
    if (g0.col === -2) {
      committed.current = true;
      if ((table.rowTitles?.[focus.r] ?? '') !== value.trim()) setRowTitles(table.id, [{ row: focus.r, title: value.trim() }]);
      setEditing(null);
      setFlash(null);
      if (!keepKeyboard.current) gridRef.current?.focus();
      then?.();
      return true;
    }
    if (catCol(g0)) {
      committed.current = true;
      if ((get(focus.r, g0) ?? '') !== value.trim()) editTable(table.id, (t) => setLabels(t, g0.col, [{ row: focus.r, rep: g0.rep, text: value }]));
      return finish();
    }
    if (value.trim().startsWith('=') && takesFormula(g0)) {
      const problem = formulaProblem(value);
      if (problem) {
        setFlash(t('That formula has a problem: {why}', { why: problem }));
        return false;
      }
      committed.current = true;
      if (formulaAt(table, g0.col, focus.r, g0.rep) !== value.trim()) setCells(table.id, [{ col: g0.col, row: focus.r, rep: g0.rep, value: null, formula: value.trim() }]);
      return finish();
    }
    if (g0.col === -1 && table.kind === 'xy') {
      const d = value.trim() ? parseDate(value) : null;
      if (xDate) {
        if (value.trim() && !d) {
          setFlash(t("“{value}” isn't a date. Type it like 2024-03-15, or 2024-03-15 14:30 with a time.", { value }));
          return false;
        }
        if (d?.time && xDate === 'date' && d.days % 1) setXDate(table.id, 'datetime', [{ row: focus.r, value: d.days }]);
        else if (get(focus.r, g0) !== (d?.days ?? null)) setCell(table.id, -1, focus.r, 0, d?.days ?? null);
        return finish();
      }
      if (d && parseCell(value) === 'invalid') {
        if (table.x.some((v) => v != null && !(v === get(focus.r, g0)))) {
          setFlash(t('“{value}” is a date, but this X column holds numbers. Choose Dates under X values above to switch it.', { value }));
          return false;
        }
        setXDate(table.id, d.time && d.days % 1 ? 'datetime' : 'date', [{ row: focus.r, value: d.days }]);
        return finish();
      }
    }
    const parsed = parseCell(value);
    if (parsed === 'invalid') {
      setFlash(t("“{value}” isn't a number. Use digits, a decimal point and an optional minus sign.", { value }));
      return false;
    }
    const g = cols[focus.c];
    committed.current = true;
    if (get(focus.r, g) !== parsed) setCell(table.id, g.col, focus.r, g.rep, parsed);
    setEditing(null);
    setFlash(null);
    if (!keepKeyboard.current) gridRef.current?.focus();
    then?.();
    return true;
  }

  /** Delete: empty the cells (values and formulas) of the given ranges, as one undo step. */
  function clearSelection(list: Range | Range[] = ranges) {
    const ws: CellWrite[] = [];
    const last = usedRows(table) - 1;
    for (const range of Array.isArray(list) ? list : [list])
      for (let r = range.r0; r <= Math.min(range.r1, last); r++)
        for (let c = range.c0; c <= range.c1; c++) {
          const g = cols[c];
          if ((get(r, g) === null || get(r, g) === undefined || get(r, g) === '') && !fAt(r, g)) continue;
          ws.push(clearOf(r, g));
        }
    write(ws);
  }

  function onGridKey(e: KeyboardEvent<HTMLDivElement>) {
    if (editing) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'g' || e.key === 'G')) {
      e.preventDefault();
      return setPop({ kind: 'goto' });
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === ';' || e.key === ':')) {
      e.preventDefault();
      return stampToday(e.key === ':' || e.shiftKey);
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'f' || e.key === 'h')) {
      e.preventDefault();
      setFinding(e.key === 'h');
      return;
    }
    const ext = e.shiftKey;
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        e.preventDefault();
        setMore([]);
        tabStart.current = null;
        if (e.ctrlKey || e.metaKey) return jumpTo({ r: edgeRow(e.key === 'ArrowDown' ? 1 : -1), c: focus.c }, ext);
        return move(e.key === 'ArrowDown' ? 1 : -1, 0, ext);
      case 'ArrowLeft':
      case 'ArrowRight':
        e.preventDefault();
        setMore([]);
        tabStart.current = null;
        if (e.ctrlKey || e.metaKey) return jumpTo({ r: focus.r, c: edgeCol(e.key === 'ArrowRight' ? 1 : -1) }, ext);
        return move(0, e.key === 'ArrowRight' ? 1 : -1, ext);
      case ' ':
        if (e.shiftKey && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          return selectRows(sel.r0, sel.r1);
        }
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey) {
          e.preventDefault();
          return selectCols(sel.c0, sel.c1);
        }
        break;
      case 'PageDown':
      case 'PageUp': {
        e.preventDefault();
        const page = Math.max(1, Math.floor((gridRef.current?.clientHeight ?? 600) / rowH) - 3);
        return move(e.key === 'PageDown' ? page : -page, 0, ext);
      }
      case 'Home':
      case 'End':
        e.preventDefault();
        if (e.ctrlKey || e.metaKey) return jumpTo({ r: e.key === 'End' ? Math.max(0, usedRows(table) - 1) : 0, c: e.key === 'End' ? cols.length - 1 : 0 }, ext);
        return jumpTo({ r: focus.r, c: e.key === 'End' ? cols.length - 1 : 0 }, ext);
      case 'Tab':
        e.preventDefault();
        if (tabStart.current === null) tabStart.current = focus.c;
        setMore([]);
        return move(0, e.shiftKey ? -1 : 1);
      case 'Enter':
      case 'F2':
        e.preventDefault();
        {
          return setEditing({ value: rawText(focus.r, cols[focus.c]) });
        }
      case 'd':
      case 'D':
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          return fillDown();
        }
        break;
      case '~':
      case '!':
      case '%':
      case '^':
        if ((e.ctrlKey || e.metaKey) && e.shiftKey) {
          e.preventDefault();
          const kind = ({ '~': null, '!': 'fixed', '%': 'percent', '^': 'scientific' } as const)[e.key];
          return setFormat(sel, kind ? { kind } : null);
        }
        break;
      case 'v':
      case 'V':
        // Ctrl+Shift+V pastes values only: the paste that follows ignores copied formulas.
        if ((e.ctrlKey || e.metaKey) && e.shiftKey) pasteValues.current = true;
        break;
      case 'r':
      case 'R':
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey) {
          e.preventDefault();
          return fillRight();
        }
        break;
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
      // The selection stays, so Ctrl+Enter can put what is typed in every selected cell.
      e.preventDefault();
      setEditing({ value: e.key });
    }
  }

  function onPaste(e: React.ClipboardEvent) {
    if (editing) return;
    const text = e.clipboardData.getData('text/plain');
    if (!text) return;
    e.preventDefault();
    const values = pasteValues.current;
    pasteValues.current = false;
    pasteText(text, sel, !values && clip && clip.text === normClip(text) ? clip : null);
  }

  function pasteText(text: string, range: Range = sel, from: typeof clip = null) {
    let grid = normClip(text).split('\n').map((l) => l.split('\t'));
    let fs = from?.fs;
    const h = grid.length;
    const w = Math.max(...grid.map((l) => l.length));
    const H = range.r1 - range.r0 + 1;
    const W = range.c1 - range.c0 + 1;
    // A copy pasted over a bigger selection that it divides evenly repeats to fill it, as in a
    // spreadsheet; whole columns or rows just take one copy at the top or left.
    const whole = (range.r0 === 0 && range.r1 === nRows - 1) || (range.c0 === 0 && range.c1 === cols.length - 1 && H === 1 && W > w);
    if (!whole && (H > h || W > w) && H % h === 0 && W % w === 0) {
      const g0 = grid;
      const f0 = fs;
      grid = Array.from({ length: H }, (_, i) => Array.from({ length: W }, (_, j) => g0[i % h][j % w] ?? ''));
      if (f0) fs = Array.from({ length: H }, (_, i) => Array.from({ length: W }, (_, j) => f0[i % h]?.[j % w]));
    }
    const lines = grid.map((l) => l.join('\t'));
    const edits: { col: number; rep: number; row: number; value: Cell; formula?: string | null }[] = [];
    const titles: { row: number; title: string }[] = [];
    let bad = 0;
    const catEdits: Record<number, { row: number; rep: number; text: string }[]> = {};
    // Dates pasted into an empty X column switch it to dates.
    let pasteDate: DateKind | undefined = xDate;
    const xAt = cols.findIndex((g) => g.col === -1);
    if (!pasteDate && table.kind === 'xy' && xAt >= range.c0 && table.x.every((v) => v == null))
      pasteDate = looksLikeDates(lines.map((l) => l.split('\t')[xAt - range.c0] ?? '')) ?? undefined;
    const xEdits: { row: number; value: Cell }[] = [];
    lines.forEach((line, i) => {
      line.split('\t').forEach((cellText, j) => {
        const c = range.c0 + j;
        const r = range.r0 + i;
        let g = cols[c];
        if (!g) {
          // Pasting past the last column adds data sets.
          const extra = c - cols.length;
          const reps = table.replicates;
          g = { col: table.datasets.length + Math.floor(extra / reps), rep: extra % reps, letter: letterOf(c), wkey: '' };
        }
        if (g.col === -2) {
          titles.push({ row: r, title: cellText.trim() });
          return;
        }
        // A formula copied in this window lands with its references moved (not when cut).
        const f = fs?.[i]?.[j];
        if (f && from && takesFormula(g)) {
          edits.push({ col: g.col, rep: g.rep, row: r, value: null, formula: from.cut ? f : shiftFormula(f, r - (from.r0 + (i % h)), letterOf(c) - (from.l0 + (j % w))) });
          return;
        }
        if (g.col === -1 && pasteDate) {
          const d = cellText.trim() ? parseDate(cellText) : null;
          if (cellText.trim() && !d) bad++;
          else {
            xEdits.push({ row: r, value: d?.days ?? null });
            if (d?.time && d.days % 1) pasteDate = 'datetime';
          }
          return;
        }
        if (catCol(g)) {
          (catEdits[g.col] ??= []).push({ row: r, rep: g.rep, text: cellText });
          return;
        }
        const v = parseCell(cellText);
        if (v === 'invalid') {
          bad++;
          return;
        }
        edits.push({ col: g.col, rep: g.rep, row: r, value: v, formula: fAt(r, g) ? null : undefined });
      });
    });
    if (grid.length * Math.max(...grid.map((l) => l.length)) > 1) {
      // Select what was pasted.
      setAnchor({ r: range.r0, c: range.c0 });
      setFocus({ r: range.r0 + grid.length - 1, c: Math.min(cols.length - 1, range.c0 + Math.max(...grid.map((l) => l.length)) - 1) });
    }
    if (xEdits.length || pasteDate !== xDate) setXDate(table.id, pasteDate, xEdits);
    for (const [col, list] of Object.entries(catEdits)) editTable(table.id, (t) => setLabels(t, Number(col), list));
    if (edits.length) setCells(table.id, edits);
    if (titles.length) setRowTitles(table.id, titles);
    setFlash(bad ? (bad === 1 ? t("Pasted {n} values. Skipped 1 cell that wasn't a number.", { n: edits.length }) : t("Pasted {n} values. Skipped {bad} cells that weren't numbers.", { n: edits.length, bad })) : null);
  }

  function selectionText(range: Range = sel) {
    const rows: string[] = [];
    for (let r = range.r0; r <= range.r1; r++) {
      const vals: string[] = [];
      for (let c = range.c0; c <= range.c1; c++) {
        const v = get(r, cols[c]);
        vals.push(v === null || v === undefined ? '' : cols[c].col === -1 && xDate ? cellText(r, cols[c]) : String(v));
      }
      rows.push(vals.join('\t'));
    }
    // Whole columns copy down to their last value, not the blank rows below.
    while (rows.length > 1 && !rows[rows.length - 1].replace(/\t/g, '')) rows.pop();
    return rows.join('\n');
  }

  /** Copy a range: its text for any program, and its formulas for pasting back in here. */
  function copyRange(range: Range, cut = false): string {
    const text = selectionText(range);
    const n = text.split('\n').length;
    const fs = Array.from({ length: n }, (_, i) => Array.from({ length: range.c1 - range.c0 + 1 }, (_, j) => fAt(range.r0 + i, cols[range.c0 + j])));
    const span = Array.from({ length: range.c1 - range.c0 + 1 }, (_, j) => cols[range.c0 + j]);
    clip = { text: normClip(text), r0: range.r0, l0: letterOf(range.c0), fs, cut, fmts: span.map((g) => fmtOf(g)), widths: span.map((g) => table.grid?.widths?.[g.wkey]) };
    return text;
  }

  function onCopy(e: React.ClipboardEvent) {
    if (editing) return;
    e.clipboardData.setData('text/plain', copyRange(sel));
    e.preventDefault();
  }

  function onCut(e: React.ClipboardEvent) {
    if (editing) return;
    e.clipboardData.setData('text/plain', copyRange(sel, true));
    e.preventDefault();
    clearSelection(sel);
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

  /** Y cells in a range that hold a value: [data set, row, rep]. */
  function yCells(range: Range): [number, number, number][] {
    const out: [number, number, number][] = [];
    for (let r = range.r0; r <= range.r1; r++)
      for (let c = range.c0; c <= range.c1; c++) {
        const g = cols[c];
        if (g.col >= 0 && get(r, g) != null) out.push([g.col, r, g.rep]);
      }
    return out;
  }

  function setsIn(range: Range): number[] {
    const out = new Set<number>();
    for (let c = range.c0; c <= range.c1; c++) if (cols[c].col >= 0) out.add(cols[c].col);
    return [...out].sort((a, b) => a - b);
  }

  /** Copy the top row of the range down through the rest of it. */
  function fillDown(range: Range = sel) {
    if (range.r1 <= range.r0) return setFlash(t('Select the cell to copy and the cells below it, then fill down.'));
    const edits: { col: number; row: number; rep: number; value: Cell; formula?: string }[] = [];
    const titles: { row: number; title: string }[] = [];
    for (let c = range.c0; c <= range.c1; c++) {
      const g = cols[c];
      // Category columns copy the code, not the label shown.
      const top = catCol(g) ? table.datasets[g.col].values[range.r0]?.[g.rep] : get(range.r0, g);
      for (let r = range.r0 + 1; r <= range.r1; r++) {
        const f = g.col !== -2 ? formulaAt(table, g.col, range.r0, g.rep) : undefined;
        if (g.col === -2) titles.push({ row: r, title: (top as string | undefined) ?? '' });
        // A formula fills down with its references moved row by row, as in a spreadsheet.
        else if (f) edits.push({ col: g.col, rep: g.rep, row: r, value: null, formula: shiftFormula(f, r - range.r0, 0) });
        else edits.push({ col: g.col, rep: g.rep, row: r, value: (top as Cell | undefined) ?? null });
      }
    }
    if (edits.length) setCells(table.id, edits);
    if (titles.length) setRowTitles(table.id, titles);
  }

  /** Continue a series from the first one or two numbers in each selected column. */
  function fillSeries(range: Range, kind: 'add' | 'multiply') {
    const edits: { col: number; row: number; rep: number; value: Cell }[] = [];
    let skipped = 0;
    for (let c = range.c0; c <= range.c1; c++) {
      const g = cols[c];
      if (g.col === -2) continue;
      const a = get(range.r0, g);
      const b = range.r1 > range.r0 ? get(range.r0 + 1, g) : null;
      if (typeof a !== 'number') {
        skipped++;
        continue;
      }
      const len = range.r1 - range.r0 + 1;
      series(a, typeof b === 'number' ? b : null, len, kind).forEach((v, i) => edits.push({ col: g.col, rep: g.rep, row: range.r0 + i, value: v }));
    }
    if (edits.length) setCells(table.id, edits);
    setFlash(skipped ? t('Columns without a number in the first selected cell were left alone.') : null);
  }

  function rowWord(range: Range) {
    const n = range.r1 - range.r0 + 1;
    return n === 1 ? t('row {n}', { n: range.r0 + 1 }) : t('rows {a}–{b}', { a: range.r0 + 1, b: range.r1 + 1 });
  }

  function setName(i: number) {
    return `${setNoun(info.setWord)} ${letter(i)}`;
  }

  function cellMenu(range: Range, at?: { r: number; c: number }, focusSet?: number): MenuSource {
    const single = range.r0 === range.r1 && range.c0 === range.c1;
    const hasValues = (() => {
      for (let r = range.r0; r <= range.r1; r++) for (let c = range.c0; c <= range.c1; c++) if (get(r, cols[c]) != null && get(r, cols[c]) !== '') return true;
      return false;
    })();
    const empty = hasValues ? false : msg('These cells are empty');
    const ys = yCells(range);
    const allExcluded = ys.length > 0 && ys.every(([c, r, k]) => isExcluded(table.datasets[c], r, k));
    const sets = setsIn(range);
    const nRowsSel = range.r1 - range.r0 + 1;
    const lastSet = sets.length ? sets[sets.length - 1] : -1;
    const keyCol = cols[at?.c ?? range.c0];
    const canReps = info.allowReps && !isSummary(table);
    const setsLabel = sets.length === 1 ? setName(sets[0]) : `${sets.length} ${setNoun(info.setWord, true)}`;
    const readClipboard = (then: (text: string) => void) => {
      const read = navigator.clipboard?.readText?.();
      if (!read) return setFlash(t('This browser only pastes with the keyboard. Press Ctrl+V.'));
      read
        .then((text) => (text ? then(text) : setFlash(t('There is nothing to paste.'))))
        .catch(() => setFlash(t("The browser didn't allow reading the clipboard. Press Ctrl+V to paste instead.")));
    };
    return [
      at && single && {
        label: msg('Edit cell'),
        primary: true,
        shortcut: 'F2',
        run: () => {
          const v = get(at.r, cols[at.c]);
          setEditing({ value: typeof v === 'string' ? v : display(v).replace('−', '-') });
        },
      },
      focusSet !== undefined && {
        label: t('Rename {name}', { name: setName(focusSet) }),
        primary: true,
        run: () => gridRef.current?.closest('.grid-wrap')?.querySelectorAll<HTMLInputElement>('.hdr-titles .title-input')[focusSet + (leftCols.length ? 1 : 0)]?.select(),
      },
      SEP,
      {
        label: msg('Cut'),
        shortcut: 'Mod+X',
        disabled: empty,
        run: () => {
          void navigator.clipboard?.writeText(copyRange(range, true));
          clearSelection(range);
        },
      },
      { label: msg('Copy'), shortcut: 'Mod+C', disabled: empty, run: () => void navigator.clipboard?.writeText(copyRange(range)) },
      { label: msg('Paste'), shortcut: 'Mod+V', run: () => readClipboard((text) => pasteText(text, range, clip && clip.text === normClip(text) ? clip : null)) },
      {
        label: msg('Paste transposed'),
        run: () =>
          readClipboard((text) => {
            const grid = text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map((l) => l.split('\t'));
            const w = Math.max(...grid.map((r) => r.length));
            const flipped = Array.from({ length: w }, (_, j) => grid.map((r) => r[j] ?? '').join('\t')).join('\n');
            pasteText(flipped, range);
          }),
      },
      {
        kind: 'sub',
        label: msg('Paste special'),
        items: [
          { label: msg('Values only'), shortcut: 'Mod+Shift+V', run: () => readClipboard((text) => pasteText(text, range, null)) },
          {
            label: msg('Number formats and column widths only'),
            disabled: clip ? false : msg('Copy cells in this table or another one first'),
            run: () => pasteFormats(range),
          },
        ],
      },
      { label: msg('Clear'), shortcut: 'Del', disabled: empty, run: () => clearSelection(range) },
      SEP,
      ys.length > 0 && {
        label: allExcluded ? (ys.length === 1 ? t('Include this value') : t('Include {n} values', { n: ys.length })) : ys.length === 1 ? t('Exclude this value') : t('Exclude {n} values', { n: ys.length }),
        run: () => editTable(table.id, (t) => setExcluded(t, ys, !allExcluded)),
      },
      SEP,
      {
        kind: 'sub',
        label: msg('Insert'),
        items: [
          { label: nRowsSel === 1 ? t('Row above') : t('{n} rows above', { n: nRowsSel }), run: () => editTable(table.id, (t) => insertRows(t, range.r0, nRowsSel)) },
          { label: nRowsSel === 1 ? t('Row below') : t('{n} rows below', { n: nRowsSel }), run: () => editTable(table.id, (t) => insertRows(t, range.r1 + 1, nRowsSel)) },
          SEP,
          { label: t('{set} to the left', { set: t(info.setWord) }), run: () => editTable(table.id, (t) => insertDataSet(t, sets.length ? sets[0] : 0)) },
          { label: t('{set} to the right', { set: t(info.setWord) }), run: () => editTable(table.id, (t) => insertDataSet(t, lastSet + 1)) },
        ],
      },
      {
        kind: 'sub',
        label: msg('Delete'),
        items: [
          { label: t('Delete {what}', { what: rowWord(range) }), run: () => editTable(table.id, (t) => deleteRows(t, Array.from({ length: nRowsSel }, (_, i) => range.r0 + i))) },
          sets.length > 0 && {
            label: t('Delete {what}', { what: setsLabel }),
            disabled: sets.length >= table.datasets.length ? t('A table needs at least one {set}', { set: setNoun(info.setWord) }) : false,
            run: () => {
              const named = sets.map((i) => table.datasets[i].title || setName(i)).join(', ');
              if (confirm(t('Delete {name} and its values? You can undo this with Ctrl+Z.', { name: named }))) editTable(table.id, (t) => deleteDataSets(t, sets));
            },
          },
        ],
      },
      table.kind === 'multi' && sets.length === 1 && {
        label: isCategory(table.datasets[sets[0]]) ? msg('Hold numbers in this column') : msg('Hold text categories in this column'),
        run: () => editTable(table.id, (t) => (isCategory(t.datasets[sets[0]]) ? toNumbers(t, sets[0]) : toCategories(t, sets[0]))),
      },
      sets.length === 1 && {
        kind: 'sub',
        label: t('Move {name}', { name: setName(sets[0]) }),
        items: [
          { label: msg('Left'), disabled: sets[0] === 0 ? msg('Already first') : false, run: () => editTable(table.id, (t) => moveDataSet(t, sets[0], sets[0] - 1)) },
          { label: msg('Right'), disabled: sets[0] === table.datasets.length - 1 ? msg('Already last') : false, run: () => editTable(table.id, (t) => moveDataSet(t, sets[0], sets[0] + 1)) },
          { label: msg('To the start'), disabled: sets[0] === 0 ? msg('Already first') : false, run: () => editTable(table.id, (t) => moveDataSet(t, sets[0], 0)) },
          { label: msg('To the end'), disabled: sets[0] === table.datasets.length - 1 ? msg('Already last') : false, run: () => editTable(table.id, (t) => moveDataSet(t, sets[0], t.datasets.length - 1)) },
        ],
      },
      SEP,
      {
        kind: 'sub',
        label: msg('Fill'),
        disabled: nRowsSel < 2 ? msg('Select the cells to fill, from a starting cell down') : false,
        items: [
          { label: msg('Down, copying the top cell'), shortcut: 'Mod+D', run: () => fillDown(range) },
          { label: msg('Series, adding the same step (1, 2, 3…)'), run: () => fillSeries(range, 'add') },
          { label: msg('Series, multiplying by the same factor (0.1, 1, 10…)'), run: () => fillSeries(range, 'multiply') },
        ],
      },
      keyCol && {
        kind: 'sub',
        label: keyCol.col === -2 ? t('Sort rows by row title') : t('Sort rows by {name}', { name: keyCol.col === -1 ? 'X' : table.datasets[keyCol.col]?.title || setName(keyCol.col) }),
        items: [
          { label: keyCol.col === -2 ? msg('A to Z') : msg('Smallest first'), run: () => editTable(table.id, (t) => sortRows(t, keyCol, 1)) },
          { label: keyCol.col === -2 ? msg('Z to A') : msg('Largest first'), run: () => editTable(table.id, (t) => sortRows(t, keyCol, -1)) },
        ],
      },
      {
        label: msg('Sort by several columns…'),
        run: () => setPop({ kind: 'sort' }),
      },
      keyCol && {
        label: filters?.[keyCol.wkey] ? t('Change the filter on {name}…', { name: colLabel(keyCol) }) : t('Filter rows by {name}…', { name: colLabel(keyCol) }),
        run: () => setPop({ kind: 'filter', c: at?.c ?? range.c0 }),
      },
      filtered && { label: msg('Show all rows (clear every filter)'), run: () => patchGrid({ filters: undefined }) },
      {
        label: msg('Remove duplicate rows'),
        disabled: usedRows(table) > 1 ? false : msg('The table has fewer than two rows'),
        run: () => removeDuplicates(range),
      },
      range.c0 === range.c1 && keyCol && (keyCol.col === -2 || catCol(keyCol)) && {
        label: msg('Split text into columns…'),
        run: () => setPop({ kind: 'split', range }),
      },
      canReps && {
        kind: 'sub',
        label: table.kind === 'nested' ? msg('Subcolumns per group') : msg('Replicates per row'),
        items: [1, 2, 3, 4, 5, 6, 8, 10].map((n) => ({
          label: String(n),
          role: 'radio' as const,
          checked: table.replicates === n,
          run: () => {
            if (replicatesLoseData(table, n) && !confirm(t('Values in subcolumns past {n} will be removed. You can undo this with Ctrl+Z. Continue?', { n }))) return;
            editTable(table.id, (t) => setReplicates(t, n));
          },
        })),
      },
      SEP,
      {
        kind: 'sub',
        label: msg('Number format'),
        disabled: formatKeys(range).length ? false : msg('Row titles are text'),
        items: [
          ...(
            [
              ['general', msg('General'), 'Mod+Shift+~'],
              ['fixed', msg('Number, 2 decimals'), 'Mod+Shift+!'],
              ['percent', msg('Percent'), 'Mod+Shift+%'],
              ['scientific', msg('Scientific (1.23E+04)'), 'Mod+Shift+^'],
              ['thousands', msg('Thousands separator (12,345)'), undefined],
            ] as const
          ).map(([kind, label, shortcut]) => ({
            label,
            shortcut,
            role: 'radio' as const,
            checked: (fmtOf(cols[range.c0]?.col === -2 ? cols[range.c0 + 1] ?? cols[range.c0] : cols[range.c0])?.kind ?? 'general') === kind,
            run: () => setFormat(range, kind === 'general' ? null : { kind }),
          })),
          SEP,
          { label: msg('Show one more decimal'), run: () => stepDecimals(range, 1) },
          { label: msg('Show one fewer decimal'), run: () => stepDecimals(range, -1) },
        ],
      },
      {
        kind: 'sub',
        label: msg('Hide and show'),
        items: [
          sets.length > 0 && { label: sets.length === 1 ? t('Hide {name}', { name: setName(sets[0]) }) : t('Hide {n} {sets}', { n: sets.length, sets: setNoun(info.setWord, true) }), run: () => hideSets(range) },
          { label: t('Hide {what}', { what: rowWord(range) }), run: () => hideRows(range) },
          SEP,
          { label: msg('Show hidden columns'), disabled: table.grid?.hiddenCols?.length ? false : msg('No columns are hidden'), run: () => patchGrid({ hiddenCols: undefined }) },
          { label: msg('Show hidden rows'), disabled: table.grid?.hiddenRows?.length ? false : msg('No rows are hidden'), run: () => unhideRows(range) },
          SEP,
          { label: msg('Keep the first column in view'), role: 'checkbox' as const, checked: freeze, run: () => patchGrid({ freezeFirst: !freeze }) },
        ],
      },
      {
        kind: 'sub',
        label: msg('Column width'),
        items: [
          { label: msg('Fit to the widest value'), run: () => autofit(range.c0, Array.from({ length: range.c1 - range.c0 + 1 }, (_, i) => range.c0 + i)) },
          {
            label: msg('Standard width'),
            run: () => {
              const widths = { ...table.grid?.widths };
              for (let c = range.c0; c <= range.c1; c++) delete widths[cols[c].wkey];
              patchGrid({ widths });
            },
          },
        ],
      },
      SEP,
      at && {
        label: table.grid?.notes?.[noteKey(at.r, cols[at.c])] ? msg('Edit note…') : msg('Add note…'),
        run: () => setPop({ kind: 'note', r: at.r, c: at.c }),
      },
      at && table.grid?.notes?.[noteKey(at.r, cols[at.c])] && { label: msg('Delete note'), run: () => saveNote(at.r, at.c, null) },
      SEP,
      { label: msg('Select all'), shortcut: 'Mod+A', run: selectAll },
      { label: msg('Go to…'), shortcut: 'Mod+G', run: () => setPop({ kind: 'goto' }) },
      { label: msg('Find…'), shortcut: 'Mod+F', run: () => setFinding(false) },
      { label: msg('Find and replace…'), shortcut: 'Mod+H', run: () => setFinding(true) },
      SEP,
      analyzeItem(table.id),
    ];
  }

  /** Every used row of one data set's subcolumns. */
  function columnRange(ds: number): Range {
    const c0 = cols.findIndex((g) => g.col === ds);
    return { r0: 0, r1: Math.max(0, usedRows(table) - 1), c0, c1: c0 + table.replicates - 1 };
  }

  // ---------- Mouse: drag to select, header clicks, the fill handle and dragging a selection ----------

  /** The cell, column letter or row number under a point, held inside the grid while dragging. */
  function cellAt(x: number, y: number): { r: number; c: number } | null {
    const g = gridRef.current;
    if (!g) return null;
    const b = g.getBoundingClientRect();
    const el = document.elementFromPoint(Math.min(Math.max(x, b.left + 1), b.right - 2), Math.min(Math.max(y, b.top + 1), b.bottom - 2)) as HTMLElement | null;
    const td = el?.closest<HTMLElement>('td[data-r]');
    if (td) return { r: Number(td.dataset.r), c: Number(td.dataset.c) };
    const hc = el?.closest<HTMLElement>('[data-hc]');
    if (hc) return { r: -1, c: Number(hc.dataset.hc) };
    const hr = el?.closest<HTMLElement>('[data-hr]');
    if (hr) return { r: Number(hr.dataset.hr), c: -1 };
    return null;
  }

  /** True when the pointer is on the outer edge of the selection, where it can be dragged. */
  function onSelEdge(e: React.MouseEvent, r: number, c: number): boolean {
    if (!inRange(sel, r, c) || more.length || editing || isTouch()) return false;
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const k = 4;
    return (r === sel.r0 && e.clientY - b.top < k) || (r === sel.r1 && b.bottom - e.clientY < k) || (c === sel.c0 && e.clientX - b.left < k) || (c === sel.c1 && b.right - e.clientX < k);
  }

  function startDrag(d: Drag) {
    drag.current = d;
    if (gridRef.current) gridRef.current.dataset.drag = d.kind;
  }

  const dragMove = useRef<(x: number, y: number, ctrl: boolean) => void>(() => {});
  const dragEnd = useRef<(ctrl: boolean) => void>(() => {});
  dragMove.current = (x, y) => {
    const d = drag.current;
    const p = d && cellAt(x, y);
    if (!d || !p) return;
    if (d.kind === 'point') {
      const q = { r: Math.max(0, p.r), c: Math.max(0, p.c) };
      const cur = point.current?.cur;
      if (!cur || cur.r !== q.r || cur.c !== q.c) pointAt(q, 'drag');
      return;
    }
    // Most mouse moves stay in the same cell: only a new cell redraws the grid.
    if (d.kind === 'cells') {
      const r = Math.max(0, p.r);
      const c = Math.max(0, p.c);
      return r === focus.r && c === focus.c ? undefined : setFocus({ r, c });
    }
    if (d.kind === 'cols') {
      noScroll.current = true;
      return setFocus({ r: 0, c: p.c >= 0 ? p.c : d.from });
    }
    if (d.kind === 'rows') {
      noScroll.current = true;
      return setFocus({ r: p.r >= 0 ? p.r : d.from, c: 0 });
    }
    const r = Math.max(0, p.r);
    const c = Math.max(0, p.c);
    if (d.kind === 'fill') {
      const s0 = d.src;
      const below = r - s0.r1;
      const above = s0.r0 - r;
      const right = c - s0.c1;
      const left = s0.c0 - c;
      const vert = Math.max(below, above, 0);
      const horiz = Math.max(right, left, 0);
      let to: Range;
      if (!vert && !horiz) to = r < s0.r1 ? { ...s0, r1: r } : c < s0.c1 ? { ...s0, c1: c } : s0;
      else if (vert >= horiz) to = below > 0 ? { ...s0, r1: Math.min(nRows - 1, r) } : { ...s0, r0: r };
      else to = right > 0 ? { ...s0, c1: Math.min(cols.length - 1, c) } : { ...s0, c0: c };
      if (d.to && sameRange(d.to, to)) return;
      d.to = to;
      return setPreview(sameRange(to, s0) ? null : { kind: 'fill', range: to, src: s0 });
    }
    // Moving: the same shape, shifted with the pointer and kept on the grid.
    const h = d.src.r1 - d.src.r0;
    const w = d.src.c1 - d.src.c0;
    const r0 = Math.max(0, Math.min(nRows - 1 - h, d.src.r0 + r - d.start.r));
    const c0 = Math.max(0, Math.min(cols.length - 1 - w, d.src.c0 + c - d.start.c));
    const to = { r0, r1: r0 + h, c0, c1: c0 + w };
    if (d.to && sameRange(d.to, to)) return;
    d.to = to;
    setPreview(sameRange(to, d.src) ? null : { kind: 'move', range: to, src: d.src });
  };
  dragEnd.current = (ctrl) => {
    const d = drag.current;
    drag.current = null;
    if (gridRef.current) delete gridRef.current.dataset.drag;
    setPreview(null);
    if (!d) return;
    if (d.kind === 'fill' && d.to && !sameRange(d.to, d.src)) {
      applyFill(d.src, d.to, ctrl);
      setAnchor({ r: d.to.r0, c: d.to.c0 });
      setFocus({ r: d.to.r1, c: d.to.c1 });
    } else if (d.kind === 'move') {
      if (d.to && !sameRange(d.to, d.src)) applyMove(d.src, d.to.r0 - d.src.r0, d.to.c0 - d.src.c0, ctrl);
      else {
        // A click on the edge that didn't move picks that cell, like any click.
        setAnchor(d.start);
        setFocus(d.start);
      }
    }
  };
  // Mouse moves and releases anywhere in the window, and scrolling while dragging near an edge.
  useEffect(() => {
    let last: { x: number; y: number; ctrl: boolean } | null = null;
    const mm = (e: MouseEvent) => {
      if (!drag.current) return;
      last = { x: e.clientX, y: e.clientY, ctrl: e.ctrlKey || e.metaKey };
      dragMove.current(last.x, last.y, last.ctrl);
    };
    const mu = (e: MouseEvent) => {
      if (drag.current) dragEnd.current(e.ctrlKey || e.metaKey);
      last = null;
    };
    const timer = window.setInterval(() => {
      const g = gridRef.current;
      const d = drag.current;
      if (!d || !last || !g) return;
      const b = g.getBoundingClientRect();
      const headBottom = g.querySelector('thead')?.getBoundingClientRect().bottom ?? b.top;
      const dy = last.y > b.bottom - 14 ? 24 : last.y < headBottom + 2 && d.kind !== 'cols' ? -24 : 0;
      const dx = last.x > b.right - 14 ? 48 : last.x < b.left + 48 && d.kind !== 'rows' ? -48 : 0;
      if (!dx && !dy) return;
      g.scrollBy(dx, dy);
      dragMove.current(last.x, last.y, last.ctrl);
    }, 50);
    window.addEventListener('mousemove', mm);
    window.addEventListener('mouseup', mu);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('mousemove', mm);
      window.removeEventListener('mouseup', mu);
    };
  }, []);

  /** Mouse down on a column letter, a data set's header or a row number. */
  function headDown(e: React.MouseEvent, kind: 'cols' | 'rows', i: number, j = i) {
    if (e.button !== 0) return;
    if (editing) commit(editing.value);
    e.preventDefault();
    gridRef.current?.focus({ preventScroll: true });
    tabStart.current = null;
    const add = e.ctrlKey || e.metaKey;
    if (!add) setMore([]);
    if (kind === 'cols') {
      if (e.shiftKey && !add) {
        noScroll.current = true;
        setAnchor((a) => ({ r: nRows - 1, c: a.c }));
        setFocus({ r: 0, c: j });
      } else selectCols(i, j, add);
    } else if (e.shiftKey && !add) {
      noScroll.current = true;
      setAnchor((a) => ({ r: a.r, c: cols.length - 1 }));
      setFocus({ r: i, c: 0 });
    } else selectRows(i, j, add);
    startDrag({ kind, from: i });
  }

  function cellDown(e: React.MouseEvent, r: number, c: number) {
    if (editing) commit(editing.value);
    tabStart.current = null;
    const p = { r, c };
    const add = e.ctrlKey || e.metaKey;
    if (!add && !e.shiftKey && onSelEdge(e, r, c)) startDrag({ kind: 'move', src: sel, start: p, to: null });
    else {
      if (add) setMore((m) => [...m, sel]);
      else setMore([]);
      setFocus(p);
      if (!e.shiftKey || add) setAnchor(p);
      startDrag({ kind: 'cells' });
    }
    gridRef.current?.focus({ preventScroll: true });
    e.preventDefault();
  }

  // Sum, average, count, smallest and largest of the selected cells, as a spreadsheet's status bar shows.
  const status = (() => {
    const cells = ranges.reduce((n, R) => n + (R.r1 - R.r0 + 1) * (R.c1 - R.c0 + 1), 0);
    if (cells < 2) return null;
    let count = 0;
    let nums = 0;
    let sum = 0;
    let min = Infinity;
    let max = -Infinity;
    const used = usedRows(table) - 1;
    const seen = more.length ? new Set<number>() : null;
    for (const R of ranges)
      for (let r = R.r0; r <= Math.min(R.r1, used); r++)
        for (let c = R.c0; c <= R.c1; c++) {
          if (seen) {
            const k = r * 4096 + c;
            if (seen.has(k)) continue;
            seen.add(k);
          }
          const g = cols[c];
          const v = get(r, g);
          if (v == null || v === '') continue;
          count++;
          if (typeof v === 'number' && !catCol(g) && !(g.col === -1 && xDate)) {
            nums++;
            sum += v;
            if (v < min) min = v;
            if (v > max) max = v;
          }
        }
    return count ? { count, nums, sum, mean: nums ? sum / nums : 0, min, max } : null;
  })();
  const fmtStat = (v: number) => display(Number(v.toPrecision(10)));

  // ---------- How the table is shown: widths, number formats, hidden columns and rows, freezing ----------

  const freeze = !!table.grid?.freezeFirst;
  const patchGrid = (patch: Parameters<typeof setGridView>[1]) => editTable(table.id, (tb) => setGridView(tb, patch));
  /** Width while a column edge is being dragged, before it is saved. */
  const [liveWidth, setLiveWidth] = useState<{ key: string; w: number } | null>(null);

  /** Drag a column letter's right edge to set its width; the selected whole columns follow. */
  function resizeDown(e: React.MouseEvent, c: number) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const th = (e.currentTarget as HTMLElement).parentElement!;
    const x0 = e.clientX;
    const w0 = th.getBoundingClientRect().width;
    const key = cols[c].wkey;
    let w = w0;
    const mm = (ev: MouseEvent) => {
      w = Math.round(Math.max(28, Math.min(600, w0 + ev.clientX - x0)));
      setLiveWidth({ key, w });
    };
    const mu = () => {
      window.removeEventListener('mousemove', mm);
      window.removeEventListener('mouseup', mu);
      setLiveWidth(null);
      if (Math.abs(w - w0) < 1) return;
      const keys = wholeColsWith(c).map((k) => cols[k].wkey);
      patchGrid({ widths: { ...table.grid?.widths, ...Object.fromEntries(keys.map((k) => [k, w])) } });
    };
    window.addEventListener('mousemove', mm);
    window.addEventListener('mouseup', mu);
  }

  /** Column c, or every column of a whole-column selection that includes it. */
  function wholeColsWith(c: number): number[] {
    const R = ranges.find((x) => c >= x.c0 && c <= x.c1 && x.r0 === 0 && x.r1 === nRows - 1);
    return R ? Array.from({ length: R.c1 - R.c0 + 1 }, (_, i) => R.c0 + i) : [c];
  }

  /** Double-click a column edge: fit the widest value (and its title). */
  function autofit(c: number, list = wholeColsWith(c)) {
    const td = gridRef.current?.querySelector<HTMLElement>('tbody td[data-c]');
    const font = td ? getComputedStyle(td).font : '13px sans-serif';
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return;
    ctx.font = font;
    const used = usedRows(table);
    const widths: Record<string, number> = { ...table.grid?.widths };
    for (const k of list) {
      const g = cols[k];
      let most = ctx.measureText(g.col >= 0 ? table.datasets[g.col]?.title ?? '' : g.col === -1 ? table.xTitle : '').width + 6;
      for (let r = 0; r < used; r++) most = Math.max(most, ctx.measureText(cellText(r, g)).width);
      widths[g.wkey] = Math.round(Math.max(36, Math.min(600, most + 22)));
    }
    patchGrid({ widths });
  }

  /** Columns (by key, one per data set) touched by a range. */
  function formatKeys(range: Range): string[] {
    const keys = new Set<string>();
    for (let c = range.c0; c <= range.c1; c++) if (cols[c] && cols[c].col !== -2) keys.add(colKey(table, cols[c].col));
    return [...keys];
  }

  function setFormat(range: Range, f: NumberFormat | null | ((old: NumberFormat | undefined, sample: number[]) => NumberFormat)) {
    const formats = { ...table.grid?.formats };
    for (const k of formatKeys(range)) {
      if (!f) delete formats[k];
      else if (typeof f === 'function') {
        const c = cols.findIndex((g) => g.col !== -2 && colKey(table, g.col) === k);
        const sample: number[] = [];
        for (let r = 0; r < Math.min(usedRows(table), 200); r++) {
          const v = get(r, cols[c]);
          if (typeof v === 'number') sample.push(v);
        }
        formats[k] = f(formats[k], sample);
      } else formats[k] = f;
    }
    patchGrid({ formats });
  }

  /** One more or one fewer decimal shown, as the toolbar buttons in a spreadsheet do. */
  const stepDecimals = (range: Range, by: 1 | -1) =>
    setFormat(range, (old, sample) => {
      const d = Math.max(0, Math.min(15, shownDecimals(old, sample) + by));
      return old && old.kind !== 'general' ? { ...old, decimals: d } : { kind: 'fixed', decimals: d };
    });

  /** Paste special, formats: the copied columns' number formats and widths onto the selected ones. */
  function pasteFormats(range: Range) {
    if (!clip) return;
    const formats = { ...table.grid?.formats };
    const widths = { ...table.grid?.widths };
    const n = clip.fmts.length;
    const w = Math.max(range.c1 - range.c0 + 1, n);
    for (let j = 0; j < w; j++) {
      const g = cols[range.c0 + j];
      if (!g) break;
      const f = clip.fmts[j % n];
      if (g.col !== -2) {
        const k = colKey(table, g.col);
        if (f) formats[k] = f;
        else delete formats[k];
      }
      const wd = clip.widths[j % n];
      if (wd) widths[g.wkey] = wd;
      else delete widths[g.wkey];
    }
    patchGrid({ formats, widths });
  }

  /** Hide the data sets in a range (their columns stay in formulas, analyses and graphs). */
  function hideSets(range: Range) {
    const ids = new Set(table.grid?.hiddenCols ?? []);
    for (let c = range.c0; c <= range.c1; c++) if (cols[c]?.col >= 0) ids.add(table.datasets[cols[c].col].id);
    if (table.datasets.every((d) => ids.has(d.id))) return setFlash(t('At least one data set has to stay in view.'));
    patchGrid({ hiddenCols: [...ids] });
    setMore([]);
    const c = cols.findIndex((g) => g.col < 0 || !ids.has(table.datasets[g.col].id));
    jumpTo({ r: focus.r, c: Math.max(0, c) });
  }
  function hideRows(range: Range) {
    const rows = new Set(table.grid?.hiddenRows ?? []);
    for (let r = range.r0; r <= Math.min(range.r1, nRows - 1); r++) rows.add(r);
    patchGrid({ hiddenRows: [...rows].sort((a, b) => a - b) });
    setMore([]);
    jumpTo({ r: drawnRow(range.r1 + 1, 1), c: focus.c });
  }
  /** Rows hidden inside a range, or next to it, which Unhide brings back (all of them when there are none). */
  function unhideRows(range: Range) {
    const hidden = table.grid?.hiddenRows ?? [];
    const near = hidden.filter((r) => r >= range.r0 - 1 && r <= range.r1 + 1);
    let lo = range.r0 - 1;
    while (hidden.includes(lo)) lo--;
    let hi = range.r1 + 1;
    while (hidden.includes(hi)) hi++;
    const bring = near.length ? new Set(hidden.filter((r) => r > lo && r < hi)) : new Set(hidden);
    patchGrid({ hiddenRows: hidden.filter((r) => !bring.has(r)) });
  }

  const issueCache = new Map<string, ReturnType<typeof formulaIssue>>();
  function issueOf(src: string) {
    if (!issueCache.has(src)) issueCache.set(src, formulaIssue(useStore.getState().project, table, src));
    return issueCache.get(src)!;
  }
  const issueText = (i: NonNullable<ReturnType<typeof formulaIssue>>) => (i.from ? t('{code} from {cell}: {why}', { code: i.code, cell: i.from, why: t(i.why) }) : `${i.code}: ${t(i.why)}`);

  // ---------- Filter, sort, notes, go to, today's date, duplicates, text to columns ----------

  const noteKey = (r: number, g: GCol) => `${colKey(table, g.col)}:${r}:${g.rep}`;
  const colLabel = (g: GCol) => (g.col === -2 ? t('Row title') : g.col === -1 ? table.xTitle || 'X' : g.col === -3 ? t('X error') : `${table.datasets[g.col]?.title || setName(g.col)}${reps > 1 ? ` ${subLabel(g)}` : ''}`);

  /** Today's date (or the time) as typed text: 2026-12-17 or 14:30. */
  function nowText(time: boolean): string {
    const d = new Date();
    const p2 = (n: number) => String(n).padStart(2, '0');
    return time ? `${p2(d.getHours())}:${p2(d.getMinutes())}` : `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  }

  /** Ctrl+; puts today's date in the cell (Ctrl+Shift+; the time), where the cell holds dates or text. */
  function stampToday(time: boolean) {
    const g = cols[focus.c];
    if (!g) return;
    const text = nowText(time);
    if (g.col === -2 || catCol(g)) return write([{ col: g.col, rep: g.rep, row: focus.r, value: text }]);
    if (g.col === -1 && table.kind === 'xy') {
      const now = new Date();
      const days = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000 + (time ? (now.getHours() * 60 + now.getMinutes()) / 1440 : 0);
      if (!xDate) setXDate(table.id, time ? 'datetime' : 'date', [{ row: focus.r, value: days }]);
      else if (time && xDate === 'date') setXDate(table.id, 'datetime', [{ row: focus.r, value: days }]);
      else setCell(table.id, -1, focus.r, 0, days);
      return;
    }
    setFlash(t('Dates go in the X column of an XY table, in row titles or in text columns.'));
  }

  function saveNote(r: number, c: number, text: string | null) {
    const notes = { ...table.grid?.notes };
    const k = noteKey(r, cols[c]);
    if (text) notes[k] = text;
    else delete notes[k];
    patchGrid({ notes });
    setPop(null);
    gridRef.current?.focus({ preventScroll: true });
  }

  /** Ctrl+G: go to B12, select B2:D10, go to row 12, or select the column with that title. */
  function goTo(text: string): string | null {
    const q = text.trim().replace(/\$/g, '');
    if (!q) return t('Type a cell such as B12, a range such as B2:D10, a row number or a title.');
    const cellOfRef = (ref: string): Pos | null => {
      const m = /^([A-Za-z]{1,3})(\d+)$/.exec(ref);
      if (!m) return null;
      const c = cols.findIndex((g) => g.letter === colIndex(m[1]));
      const r = Number(m[2]) - 1;
      return c >= 0 && r >= 0 && r < nRows ? { r, c } : null;
    };
    const parts = q.split(':');
    if (parts.length <= 2 && parts.every((x) => /^[A-Za-z]{1,3}\d+$/.test(x))) {
      const a = cellOfRef(parts[0]);
      const b = parts[1] ? cellOfRef(parts[1]) : a;
      if (!a || !b) return t('{ref} is outside this table.', { ref: q.toUpperCase() });
      if (isHiddenRow(a.r)) unhideRows({ r0: a.r, r1: a.r, c0: 0, c1: 0 });
      setMore([]);
      setAnchor(a);
      setFocus(b);
    } else if (/^\d+$/.test(q)) {
      const r = Number(q) - 1;
      if (r < 0 || r >= nRows) return t('Row {n} is outside this table.', { n: q });
      selectRows(r, r);
      noScroll.current = false;
    } else {
      const c = cols.findIndex((g) => colLabel(g).toLowerCase() === q.toLowerCase() || (g.col >= 0 && (table.datasets[g.col]?.title ?? '').toLowerCase() === q.toLowerCase()));
      if (c < 0) return t('Nothing in this table is called “{q}”.', { q });
      selectCols(c, c);
      noScroll.current = false;
    }
    setPop(null);
    gridRef.current?.focus({ preventScroll: true });
    return null;
  }

  /** Remove rows that repeat an earlier row, comparing the selected columns (the whole row if one cell is selected). */
  function removeDuplicates(range: Range) {
    const one = range.c0 === range.c1 && range.r0 === range.r1;
    const c0 = one ? 0 : range.c0;
    const c1 = one ? cols.length - 1 : range.c1;
    const used = usedRows(table);
    const seen = new Set<string>();
    const gone: number[] = [];
    for (let r = 0; r < used; r++) {
      const vals: string[] = [];
      for (let c = c0; c <= c1; c++) vals.push(rawText(r, cols[c]));
      if (vals.every((v) => v === '')) continue;
      const k = vals.join('\u0001');
      if (seen.has(k)) gone.push(r);
      else seen.add(k);
    }
    if (!gone.length) return setFlash(t('No duplicate rows: every row is different.'));
    editTable(table.id, (tb) => deleteRowsAt(tb, gone));
    setFlash(t('Removed {n} duplicate rows. {k} different rows remain. Press Ctrl+Z to bring them back.', { n: gone.length, k: seen.size }));
  }

  /** Text to columns: split each selected text cell at the separator into the cells to its right. */
  function splitText(range: Range, sep: string) {
    const ws: CellWrite[] = [];
    for (let r = range.r0; r <= Math.min(range.r1, usedRows(table) - 1); r++) {
      const text = cellText(r, cols[range.c0], false);
      if (!text.includes(sep)) continue;
      text.split(sep).forEach((part, k) => {
        const g = cols[range.c0 + k];
        if (g) ws.push({ col: g.col, rep: g.rep, row: r, value: part.trim(), formula: null });
      });
    }
    write(ws);
    setPop(null);
  }

  /** Sort by several columns: the last level first, so each earlier level wins (the sort keeps ties in order). */
  function sortBy(levels: SortLevel[]) {
    editTable(table.id, (tb) => {
      let out = tb;
      for (const l of [...levels].reverse()) {
        const g = cols.find((x) => x.wkey === l.key);
        if (g) out = sortRows(out, g, l.dir);
      }
      return out;
    });
    setPop(null);
  }

  /** Distinct values of a column, as written, with how often each appears. */
  function valuesIn(c: number) {
    const g = cols[c];
    const counts = new Map<string, number>();
    for (let r = 0; r < usedRows(table); r++) {
      const s0 = g.col === -2 || catCol(g) || (g.col === -1 && xDate) ? cellText(r, g, false) : rawNumberText(r, g);
      counts.set(s0, (counts.get(s0) ?? 0) + 1);
    }
    const list = [...counts].map(([text, n]) => ({ text, n }));
    list.sort((a, b) => (a.text === '' ? 1 : b.text === '' ? -1 : a.text.localeCompare(b.text, undefined, { numeric: true })));
    return list;
  }
  const rawNumberText = (r: number, g: GCol) => {
    const v = get(r, g);
    return v == null ? '' : String(v);
  };

  function renderPop() {
    if (!pop) return null;
    const close = () => {
      setPop(null);
      requestAnimationFrame(() => gridRef.current?.focus({ preventScroll: true }));
    };
    if (pop.kind === 'filter') {
      const g = cols[pop.c];
      if (!g) return null;
      return (
        <FilterPanel
          key={g.wkey}
          name={colLabel(g)}
          values={valuesIn(pop.c)}
          numeric={g.col !== -2 && !catCol(g)}
          current={filters?.[g.wkey]}
          onClose={close}
          onApply={(f) => {
            const next = { ...filters };
            if (f) next[g.wkey] = f;
            else delete next[g.wkey];
            patchGrid({ filters: next });
            close();
          }}
        />
      );
    }
    if (pop.kind === 'sort') return <SortPanel columns={cols.map((g) => ({ key: g.wkey, label: colLabel(g) }))} first={cols[focus.c]?.wkey} onApply={sortBy} onClose={close} />;
    if (pop.kind === 'note') {
      const g = cols[pop.c];
      return <NotePanel key={`${pop.r}:${pop.c}`} where={`${colLabel(g)}, ${t('row {n}', { n: pop.r + 1 })}`} text={table.grid?.notes?.[noteKey(pop.r, g)] ?? ''} onSave={(v) => saveNote(pop.r, pop.c, v)} onClose={close} />;
    }
    if (pop.kind === 'goto') return <GoToPanel onGo={goTo} onClose={close} />;
    const R = pop.range;
    const sample: string[] = [];
    for (let r = R.r0; r <= Math.min(R.r1, usedRows(table) - 1) && sample.length < 6; r++) {
      const s0 = cellText(r, cols[R.c0], false);
      if (s0) sample.push(s0);
    }
    return <SplitPanel sample={sample} onApply={(sep) => splitText(R, sep)} onClose={close} />;
  }

  function onCellMenu(r: number, c: number, whole?: Range, focusSet?: number) {
    return menuHandler(t('{name} data', { name: table.name }), () => {
      if (editing) commit(editing.value);
      const range = rangeFor(r, c, whole);
      gridRef.current?.focus();
      return cellMenu(range, whole ? undefined : { r, c }, focusSet);
    });
  }

  const reps = table.replicates;
  const fmtInfo = isSummary(table) ? Y_FORMATS[table.yFormat as Exclude<YFormat, 'replicates'>] : null;
  const subLabel = (g: GCol) => (g.col < 0 ? '' : fmtInfo ? fmtInfo.subs[g.rep] ?? '' : reps > 1 ? `${info.subWord}${g.rep + 1}` : '');
  const hint = fmtInfo
    ? [
        table.kind === 'column'
          ? t('Each data set holds the {format}, entered for each group in the first row.', { format: t(fmtInfo.label.replace(/^Mean/, 'mean')) })
          : t('Each data set holds the {format}, entered for each row.', { format: t(fmtInfo.label.replace(/^Mean/, 'mean')) }),
        fmtInfo.hasN ? '' : t('Without n, error bars are drawn as entered and tests that compare means are not available.'),
      ]
        .filter(Boolean)
        .join(' ')
    : HINTS[table.kind] && t(HINTS[table.kind]!);
  const leftCols = cols.filter((g) => g.col < 0);

  const cellName = (g: GCol | undefined) =>
    !g ? '' : g.col === -2 ? t('Row title') : g.col === -1 ? table.xTitle || 'X' : `${table.datasets[g.col]?.title || letter(g.col)}${reps > 1 ? ` ${subLabel(g)}` : ''}`;

  return (
    <div className="grid-wrap">
      {finding !== null && (
        <FindBar
          table={table}
          replace={finding}
          onGo={(h) => {
            const c = cols.findIndex((g) => g.col === h.col && (h.col < 0 || g.rep === h.rep));
            if (c >= 0) jumpTo({ r: h.r, c });
          }}
          onClose={() => {
            setFinding(null);
            requestAnimationFrame(() => gridRef.current?.focus({ preventScroll: true }));
          }}
        />
      )}
      {pop && renderPop()}
      {(hint || table.kind === 'xy') && (
        <p className="grid-hint">
          {hint}
          {table.kind === 'xy' && (
            <label className="x-kind">
              {t('X values')}
              <select
                value={xDate ?? 'number'}
                onChange={(e) => {
                  const k = e.target.value === 'number' ? undefined : (e.target.value as DateKind);
                  setXDate(table.id, k);
                  if (k && table.x.some((v) => v != null && v < 3650))
                    setFlash(t('These X values are now read as dates, counting days from 1 January 1970. Type or paste dates over them.'));
                }}
              >
                <option value="number">{t('Numbers')}</option>
                <option value="date">{t('Dates')}</option>
                <option value="datetime">{t('Dates and times')}</option>
              </select>
            </label>
          )}
          {table.kind === 'xy' && !xDate && (
            <label className="x-kind">
              <input
                type="checkbox"
                checked={!!table.xErr}
                onChange={(e) => {
                  const on = e.target.checked;
                  const had = table.xErr?.some((v) => v != null);
                  editTable(table.id, (t) => (on ? { ...t, xErr: t.x.map(() => null) } : { ...t, xErr: undefined }));
                  if (!on && had) setFlash(t('Removed the X error column. Press Ctrl+Z to bring it back with its values.'));
                }}
              />
              {t('X error column')}
            </label>
          )}
        </p>
      )}
      {flash && (
        <div className="grid-flash" role="status">
          {flash}
          <button onClick={() => setFlash(null)} aria-label={t('Dismiss')}>
            ×
          </button>
        </div>
      )}
      <FormulaBar
        where={cols[focus.c] && cols[focus.c].col !== -2 ? (cellAddress(table, cols[focus.c].col, cols[focus.c].rep, focus.r) ?? '') : ''}
        name={cellName(cols[focus.c])}
        row={focus.r}
        text={editing ? editing.value : rawText(focus.r, cols[focus.c] ?? cols[0])}
        isFormula={!!(cols[focus.c] && takesFormula(cols[focus.c]) && formulaAt(table, cols[focus.c].col, focus.r, cols[focus.c].rep))}
        enabled={!!cols[focus.c] && cols[focus.c].col !== -2}
        hint={editing ? { caret, pick: (name: string) => {
          const done = completeFunction(editing.value, caret, name);
          if (editRef.current) pendingCaret.current = { input: editRef.current, at: done.caret };
          setCaret(done.caret);
          setEditing({ value: done.text });
          editRef.current?.focus();
        } } : undefined}
        problem={(() => {
          const g = cols[focus.c];
          const f = g && !editing && g.col !== -2 ? formulaAt(table, g.col, focus.r, g.rep) : undefined;
          const i = f && get(focus.r, g) == null ? issueOf(f) : null;
          return i ? issueText(i) : undefined;
        })()}
        onCommit={(v) => {
          committed.current = false;
          commit(v, () => move(1, 0));
        }}
        onCancel={() => {
          setEditing(null);
          setFlash(null);
          gridRef.current?.focus();
        }}
        pointTo={barPoint}
        onPointEnd={endPoint}
      />
      <div
        className={`grid ${table.kind}${filtered ? ' filtered' : ''}`}
        ref={gridRef}
        tabIndex={0}
        role="region"
        aria-label={t('{name} data', { name: table.name })}
        onKeyDown={onGridKey}
        onPaste={onPaste}
        onCopy={onCopy}
        onCut={onCut}
        onScroll={virtual ? (e) => setView({ top: e.currentTarget.scrollTop, height: e.currentTarget.clientHeight }) : undefined}
        onMouseLeave={(e) => delete e.currentTarget.dataset.edge}
      >
        <table role="grid" aria-label={t('{name} data', { name: table.name })}>
          <colgroup>
            <col className="col-rownum" />
            {cols.map((g, i) => {
              const w = liveWidth?.key === g.wkey ? liveWidth.w : table.grid?.widths?.[g.wkey];
              return <col key={i} className={g.col === -2 ? 'col-title' : g.col === -3 ? 'col-x' : g.col < 0 ? (xDate ? 'col-x date' : 'col-x') : 'col-y'} style={w ? { width: w } : undefined} />;
            })}
            <col className="col-add" />
          </colgroup>
          <thead>
            <tr className="hdr-letters">
              <th
                className="corner"
                rowSpan={reps > 1 ? 4 : 3}
                title={t('Select all')}
                onMouseDown={(e) => {
                  if (e.button !== 0) return;
                  e.preventDefault();
                  setMore([]);
                  noScroll.current = true;
                  setAnchor({ r: nRows - 1, c: cols.length - 1 });
                  setFocus({ r: 0, c: 0 });
                  gridRef.current?.focus({ preventScroll: true });
                }}
              />
              {leftCols.map((g, i) => (
                <th key={g.col} className={`x-head${freeze && i === 0 ? ' frozen' : ''}`}>
                  {g.col === -1 ? 'X' : g.col === -3 ? '± X' : t('Row title')}
                </th>
              ))}
              {table.datasets.map((ds, i) => shownSet(i) && (
                <th
                  key={ds.id}
                  colSpan={reps}
                  className={`${i % 2 ? 'band-b' : 'band-a'}${freeze && !leftCols.length && cols[0]?.col === i ? ' frozen' : ''}`}
                  onContextMenu={onCellMenu(0, 0, columnRange(i), i)}
                  onMouseDown={(e) => {
                    const c0 = cols.findIndex((g) => g.col === i);
                    headDown(e, 'cols', c0, c0 + reps - 1);
                  }}
                >
                  {t(info.setWord)} {letter(i)}
                </th>
              ))}
              <th className="add-cell" rowSpan={reps > 1 ? 4 : 3}>
                <button className="add-ds" onClick={() => addDataSet(table.id)} title={t('Add a data set')} aria-label={t('Add a data set')}>
                  +
                </button>
              </th>
            </tr>
            <tr className="hdr-titles">
              {leftCols.map((g, i) => (
                <th key={g.col} className={`x-head${freeze && i === 0 ? ' frozen' : ''}`} rowSpan={reps > 1 ? 2 : 1}>
                  {g.col === -3 ? (
                    <span className="x-err-title">{t('Error')}</span>
                  ) : g.col === -1 || leftCols.length === 1 ? (
                    <input className="title-input" value={table.xTitle} onChange={(e) => setXTitle(table.id, e.target.value)} aria-label={t('Title of the left column')} />
                  ) : null}
                </th>
              ))}
              {table.datasets.map((ds, i) => shownSet(i) && (
                <th key={ds.id} colSpan={reps} className={`${i % 2 ? 'band-b' : 'band-a'}${freeze && !leftCols.length && cols[0]?.col === i ? ' frozen' : ''}`}>
                  <input
                    className="title-input"
                    value={ds.title}
                    placeholder={t('Title')}
                    onChange={(e) => renameDataSet(table.id, i, e.target.value)}
                    aria-label={t('Title of group {letter}', { letter: letter(i) })}
                  />
                </th>
              ))}
            </tr>
            {reps > 1 && (
              <tr className="hdr-subs">
                {cols
                  .filter((g) => g.col >= 0)
                  .map((g, i) => (
                    <th key={i} className={`${g.col % 2 ? 'band-b' : 'band-a'}${freeze && !leftCols.length && i === 0 ? ' frozen' : ''}`}>
                      {subLabel(g)}
                    </th>
                  ))}
              </tr>
            )}
            {/* Column letters, for formulas: A is the first column that holds numbers. */}
            <tr className={reps > 1 ? 'hdr-cols with-subs' : 'hdr-cols'} aria-hidden>
              {cols.map((g, c) => {
                const hit = ranges.filter((R) => c >= R.c0 && c <= R.c1);
                const full = hit.some((R) => R.r0 === 0 && R.r1 === nRows - 1);
                // A double line where hidden columns sit.
                const gapBefore = c > 0 && g.letter - cols[c - 1].letter > 1 && g.letter >= 0 && cols[c - 1].letter >= 0;
                return (
                  <th
                    key={c}
                    data-hc={c}
                    className={`${c === focus.c ? 'on' : ''}${hit.length ? ' in' : ''}${full ? ' full' : ''}${gapBefore ? ' gap-before' : ''}${freeze && c === 0 ? ' frozen' : ''}`}
                    title={gapBefore ? t('Hidden columns are here. Right-click to show them.') : undefined}
                    onMouseDown={(e) => headDown(e, 'cols', c)}
                  >
                    {g.col === -2 ? '' : colLetters(g.letter)}
                    {filters?.[g.wkey] && (
                      <button
                        className="filt-on"
                        title={t('Filtered. Click to change the filter.')}
                        aria-label={t('Change the filter')}
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={() => setPop({ kind: 'filter', c })}
                      >
                        <svg viewBox="0 0 10 10" width="9" height="9" aria-hidden>
                          <path d="M1 1.5h8L6 5.2V9L4 8V5.2z" fill="currentColor" />
                        </svg>
                      </button>
                    )}
                    <span className="col-resize" onMouseDown={(e) => resizeDown(e, c)} onDoubleClick={(e) => (e.stopPropagation(), autofit(c))} />
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {first > 0 && (
              <tr className="spacer" aria-hidden style={{ height: first * rowH }}>
                <td colSpan={cols.length + 2} />
              </tr>
            )}
            {shown.slice(first, last).map((r) => (
              <tr key={r} data-row={r}>
                <th
                  title={r > 0 && isHiddenRow(r - 1) ? t('Hidden rows are above. Right-click to show them.') : undefined}
                  className={`rownum${r > 0 && isHiddenRow(r - 1) ? ' gap-before' : ''}${ranges.some((R) => r >= R.r0 && r <= R.r1) ? ' in' : ''}${(wholeRows.includes(sel) ? [sel] : []).concat(more.filter((R) => wholeRows.includes(R))).some((R) => r >= R.r0 && r <= R.r1) ? ' full' : ''}`}
                  scope="row"
                  data-hr={r}
                  onMouseDown={(e) => headDown(e, 'rows', r)}
                  onContextMenu={onCellMenu(r, 0, { r0: r, r1: r, c0: 0, c1: cols.length - 1 })}
                >
                  {r + 1}
                </th>
                {cols.map((g, c) => {
                  const R = ranges.find((x) => inRange(x, r, c));
                  const inSel = !!R;
                  const isFocus = r === focus.r && c === focus.c;
                  // Edges of the range this cell is in draw the selection's outline.
                  const edges = R ? `${r === drawnRow(R.r0, 1) ? ' sel-t' : ''}${r === drawnRow(R.r1, -1) ? ' sel-b' : ''}${c === R.c0 ? ' sel-l' : ''}${c === R.c1 ? ' sel-r' : ''}` : '';
                  const P = preview && inRange(preview.range, r, c) ? preview.range : null;
                  const pv = P ? ` pv${r === P.r0 ? ' pv-t' : ''}${r === P.r1 ? ' pv-b' : ''}${c === P.c0 ? ' pv-l' : ''}${c === P.c1 ? ' pv-r' : ''}` : '';
                  const Q = pointRange && inRange(pointRange, r, c) ? pointRange : null;
                  const pt = Q ? ` pt${r === Q.r0 ? ' pt-t' : ''}${r === Q.r1 ? ' pt-b' : ''}${c === Q.c0 ? ' pt-l' : ''}${c === Q.c1 ? ' pt-r' : ''}` : '';
                  const clearing = preview?.kind === 'fill' && inRange(preview.src, r, c) && !P ? ' clearing' : '';
                  const handle = !editing && !more.length && !preview && r === sel.r1 && c === sel.c1;
                  const v = get(r, g);
                  const ex = g.col >= 0 && v != null && isExcluded(table.datasets[g.col], r, g.rep);
                  const fx = g.col !== -2 && table.formulas ? formulaAt(table, g.col, r, g.rep) : undefined;
                  // A formula with no value shows its error code, and says why and where it came from.
                  const issue = fx && v == null ? issueOf(fx) : null;
                  const note = table.grid?.notes?.[noteKey(r, g)];
                  return (
                    <td
                      key={c}
                      data-r={r}
                      data-c={c}
                      className={`${g.col === -2 ? 'tcell' : g.col < 0 ? 'xcell' : ''}${inSel ? ' sel' : ''}${edges}${pv}${pt}${clearing}${handle ? ' has-handle' : ''}${isFocus ? ' focus' : ''}${g.rep === reps - 1 ? ' last-rep' : ''}${ex ? ' excluded' : ''}${fx ? ' fx' : ''}${issue ? ' err' : ''}${catCol(g) ? ' cat' : ''}${freeze && c === 0 ? ' frozen' : ''}${note ? ' has-note' : ''}`}
                      title={note ? `${t('Note')}: ${note}` : ex ? t('Excluded: left out of analyses and graphs') : issue ? issueText(issue) : fx ? `${fx}${v == null ? ` (${t('no value')})` : ''}` : undefined}
                      onMouseDown={(e) => {
                        // Typing a formula: a click writes this cell's reference instead of leaving the formula.
                        if (e.button === 0 && !(editing && isFocus) && pointAt({ r, c }, e.shiftKey ? 'extend' : 'click')) {
                          e.preventDefault();
                          startDrag({ kind: 'point' });
                          return;
                        }
                        if (e.button === 2) {
                          // Right-click: the menu decides whether to move the selection.
                          e.preventDefault();
                          gridRef.current?.focus();
                          return;
                        }
                        // A finger taps a cell to select it and taps it again to type in it.
                        if (!editing && isFocus && !e.shiftKey && isTouch()) {
                          e.preventDefault();
                          setAnchor({ r, c });
                          return setEditing({ value: rawText(r, g) });
                        }
                        if (e.button !== 0) return;
                        cellDown(e, r, c);
                      }}
                      onMouseMove={(e) => {
                        const grid = gridRef.current;
                        if (!grid || drag.current) return;
                        const on = onSelEdge(e, r, c);
                        if (on !== (grid.dataset.edge === '1')) {
                          if (on) grid.dataset.edge = '1';
                          else delete grid.dataset.edge;
                        }
                      }}
                      onContextMenu={onCellMenu(r, c)}
                      data-menu-focus={isFocus ? '' : undefined}
                      onDoubleClick={() => setEditing({ value: rawText(r, g) })}
                    >
                      {isFocus && editing ? (
                        <input
                          ref={editRef}
                          className="cell-edit"
                          value={editing.value}
                          inputMode={g.col === -2 || catCol(g) ? 'text' : 'decimal'}
                          onChange={(e) => (setEditing({ value: e.target.value }), setCaret(e.target.selectionStart ?? e.target.value.length), setPointRange(null))}
                          onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
                          onKeyDown={(e) => {
                            const sug = e.key === 'Tab' && !e.shiftKey ? suggestFunctions(editing.value, e.currentTarget.selectionStart ?? editing.value.length) : [];
                            if (sug.length) {
                              // Tab takes the first function the hint offers.
                              e.preventDefault();
                              const done = completeFunction(editing.value, e.currentTarget.selectionStart ?? editing.value.length, sug[0]);
                              pendingCaret.current = { input: e.currentTarget, at: done.caret };
                              setCaret(done.caret);
                              setEditing({ value: done.text });
                            } else if (e.key.startsWith('Arrow') && !e.ctrlKey && !e.metaKey && !e.altKey && pointArrow(e.key, e.shiftKey)) {
                              e.preventDefault();
                            } else if ((e.ctrlKey || e.metaKey) && (e.key === ';' || e.key === ':')) {
                              e.preventDefault();
                              const input = e.currentTarget;
                              const at = input.selectionStart ?? editing.value.length;
                              const stamp = nowText(e.key === ':' || e.shiftKey);
                              pendingCaret.current = { input, at: at + stamp.length };
                              setEditing({ value: editing.value.slice(0, at) + stamp + editing.value.slice(input.selectionEnd ?? at) });
                            } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                              e.preventDefault();
                              commitAll(editing.value);
                            } else if (e.key === 'Enter') {
                              e.preventDefault();
                              // After a run of Tabs, Enter goes to the next row of the column the run began in.
                              const back = tabStart.current;
                              tabStart.current = null;
                              commit(editing.value, () => {
                                setMore([]);
                                if (back !== null && !e.shiftKey) jumpTo({ r: Math.min(nRows - 1, focus.r + 1), c: back });
                                else move(e.shiftKey ? -1 : 1, 0);
                              });
                            } else if (e.key === 'F4') {
                              if (cycleIn(e.currentTarget, (v) => setEditing({ value: v }))) e.preventDefault();
                            } else if (e.key === 'Tab') {
                              e.preventDefault();
                              if (tabStart.current === null) tabStart.current = focus.c;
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
                      ) : issue ? (
                        issue.code
                      ) : (
                        cellText(r, g)
                      )}
                      {handle && (
                        <span
                          className="fill-handle"
                          aria-hidden
                          title={t('Drag to fill. Double-click to fill down to the end of the data.')}
                          onMouseDown={(e) => {
                            if (e.button !== 0) return;
                            e.stopPropagation();
                            e.preventDefault();
                            gridRef.current?.focus({ preventScroll: true });
                            startDrag({ kind: 'fill', src: sel, to: null });
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            fillToEnd();
                          }}
                        />
                      )}
                    </td>
                  );
                })}
                <td className="add-cell" />
              </tr>
            ))}
            {last < shown.length && (
              <tr className="spacer" aria-hidden style={{ height: (shown.length - last) * rowH }}>
                <td colSpan={cols.length + 2} />
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="grid-status" aria-live="polite">
        {status && (
          <>
            {status.nums > 0 && (
              <span>
                {t('Average')} <b>{fmtStat(status.mean)}</b>
              </span>
            )}
            <span>
              {t('Count')} <b>{status.count}</b>
            </span>
            {status.nums > 0 && (
              <>
                <span>
                  {t('Sum')} <b>{fmtStat(status.sum)}</b>
                </span>
                <span>
                  {t('Min')} <b>{fmtStat(status.min)}</b>
                </span>
                <span>
                  {t('Max')} <b>{fmtStat(status.max)}</b>
                </span>
              </>
            )}
          </>
        )}
      </div>
      {phone && (
        <div className="entry-bar" role="group" aria-label={t('Cell entry')}>
          <span className="entry-where">
            <b>{cellName(cols[focus.c])}</b>
            {t('row {n}', { n: focus.r + 1 })}
          </span>
          {/* Buttons keep the keyboard up: pressing them must not take focus from the cell. */}
          {editing ? (
            <>
              <button className="entry-key" aria-label={t('Next row')} onPointerDown={(e) => e.preventDefault()} onClick={() => ((keepKeyboard.current = true), commit(editing.value, () => editNext(1, 0)) || (keepKeyboard.current = false))}>
                ↓
              </button>
              <button className="entry-key" aria-label={t('Next column')} onPointerDown={(e) => e.preventDefault()} onClick={() => ((keepKeyboard.current = true), commit(editing.value, () => editNext(0, 1)) || (keepKeyboard.current = false))}>
                →
              </button>
              <button className="entry-key done" onPointerDown={(e) => e.preventDefault()} onClick={() => commit(editing.value, () => gridRef.current?.blur())}>
                {t('Done')}
              </button>
            </>
          ) : (
            <>
              <button className="entry-key" aria-label={t('Next row')} onClick={() => move(1, 0)}>
                ↓
              </button>
              <button className="entry-key" aria-label={t('Next column')} onClick={() => move(0, 1)}>
                →
              </button>
              <button className="entry-key done" onClick={() => setEditing({ value: rawText(focus.r, cols[focus.c]) })}>
                {t('Edit')}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * The formula bar over the grid: the picked cell's address (A is the first lettered column)
 * and its formula or value. Type "=" in a cell or here to start a formula.
 */
function FormulaBar({ where, name, row, text, isFormula, enabled, problem, hint, onCommit, onCancel, pointTo, onPointEnd }: { where: string; name: string; row: number; text: string; isFormula: boolean; enabled: boolean; problem?: string; hint?: { caret: number; pick: (name: string) => void }; onCommit: (v: string) => void; onCancel: () => void; pointTo: { current: PointInput | null }; onPointEnd: () => void }) {
  const [local, setLocal] = useState<string | null>(null);
  const shown = local ?? text;
  const caret = useRef<{ input: HTMLInputElement; at: number } | null>(null);
  const [at, setAt] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const pickHere = (name: string) => {
    const done = completeFunction(local ?? text, at, name);
    if (inputRef.current) caret.current = { input: inputRef.current, at: done.caret };
    setAt(done.caret);
    setLocal(done.text);
  };
  useLayoutEffect(() => {
    const p = caret.current;
    if (!p) return;
    caret.current = null;
    p.input.setSelectionRange(p.at, p.at);
  });
  // Clicking cells while a formula is typed here writes their references here.
  useLayoutEffect(() => {
    const input = inputRef.current;
    pointTo.current = input
      ? {
          input,
          set: (v, c) => {
            caret.current = { input, at: c };
            setLocal(v);
            setAt(c);
          },
        }
      : null;
  }, [pointTo]);
  return (
    <div className="formula-bar">
      <span className="fx-where" title={t('{name}, row {n}', { name, n: row + 1 })}>
        {where || '—'}
      </span>
      <span className="fx-sign" aria-hidden>
        <i>f</i>x
      </span>
      <input
        className={isFormula || shown.trim().startsWith('=') ? 'fx-input is-formula' : 'fx-input'}
        aria-label={t('Formula or value of the picked cell')}
        placeholder={enabled ? t('Type a value, or a formula such as =AVERAGE(B1:D1)') : ''}
        disabled={!enabled}
        value={shown}
        ref={inputRef}
        spellCheck={false}
        onFocus={() => setLocal(text)}
        onChange={(e) => (setLocal(e.target.value), setAt(e.target.selectionStart ?? e.target.value.length), onPointEnd())}
        onSelect={(e) => setAt(e.currentTarget.selectionStart ?? 0)}
        onKeyDown={(e) => {
          const sug = e.key === 'Tab' && !e.shiftKey && local !== null ? suggestFunctions(local, e.currentTarget.selectionStart ?? local.length) : [];
          if (sug.length) {
            e.preventDefault();
            pickHere(sug[0]);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            const v = local ?? text;
            setLocal(null);
            onCommit(v);
          } else if (e.key === 'Escape') {
            setLocal(null);
            onCancel();
          } else if (e.key === 'F4' && e.currentTarget.value.trim().startsWith('=')) {
            const input = e.currentTarget;
            const next = cycleRef(input.value, input.selectionStart ?? input.value.length);
            if (next) {
              e.preventDefault();
              caret.current = { input, at: next.caret };
              setLocal(next.text);
            }
          }
        }}
        onBlur={() => (setLocal(null), onPointEnd())}
      />
      {problem && (
        <span className="fx-problem" role="status" title={problem}>
          {problem}
        </span>
      )}
      {local !== null ? <FormulaHint text={local} caret={at} onPick={pickHere} /> : hint ? <FormulaHint text={text} caret={hint.caret} onPick={hint.pick} /> : null}
    </div>
  );
}
