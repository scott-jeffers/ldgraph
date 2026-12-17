import { address as cellAddress, colLetters, formulaAt, formulaProblem, shiftFormula, FUNCTION_NAMES } from '../model/formula';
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
  const cols: GCol[] = useMemo(() => {
    const out: GCol[] = [];
    if (KINDS[table.kind].hasRowTitles) out.push({ col: -2, rep: 0 });
    if (KINDS[table.kind].hasX) out.push({ col: -1, rep: 0 });
    if (table.kind === 'xy' && table.xErr) out.push({ col: -3, rep: 0 });
    table.datasets.forEach((_, i) => {
      for (let k = 0; k < table.replicates; k++) out.push({ col: i, rep: k });
    });
    return out;
  }, [table.kind, table.datasets, table.replicates, table.xErr]);

  const nRows = Math.max(40, usedRows(table) + 25);
  const [anchor, setAnchor] = useState<Pos>({ r: 0, c: 0 });
  const [focus, setFocus] = useState<Pos>({ r: 0, c: 0 });
  const [editing, setEditing] = useState<{ value: string } | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const phone = useFormFactor() === 'phone';
  const gridRef = useRef<HTMLDivElement>(null);
  const editRef = useRef<HTMLInputElement>(null);
  const dragging = useRef(false);
  const committed = useRef(false);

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
  const virtual = nRows > VIRTUAL_FROM;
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
  const last = virtual ? Math.min(nRows, Math.ceil((view.top + view.height) / rowH) + OVERSCAN) : nRows;

  useEffect(() => {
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
      g.scrollTop = Math.max(0, focus.r * rowH - g.clientHeight / 2);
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
  /** A cell as text: dates written out on a date X column. */
  const cellText = (r: number, g: GCol): string => {
    const v = get(r, g);
    if (g.col === -1 && xDate && typeof v === 'number') return formatDate(v, xDate);
    return typeof v === 'string' ? v : display(v);
  };
  /** Cell text for editing or copying: plain minus signs. */
  const rawText = (r: number, g: GCol) => (g.col !== -2 && formulaAt(table, g.col, r, g.rep)) || cellText(r, g).replace('−', '-');
  /** Formulas go in number cells, not row titles or a date X column. */
  const takesFormula = (g: GCol) => g.col !== -2 && !(g.col === -1 && xDate) && !catCol(g);

  const sel: Range = {
    r0: Math.min(anchor.r, focus.r),
    r1: Math.max(anchor.r, focus.r),
    c0: Math.min(anchor.c, focus.c),
    c1: Math.max(anchor.c, focus.c),
  };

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

  function move(dr: number, dc: number, extend = false) {
    const next = { r: Math.max(0, Math.min(nRows - 1, focus.r + dr)), c: Math.max(0, Math.min(cols.length - 1, focus.c + dc)) };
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
        if (e.ctrlKey || e.metaKey) return jumpTo({ r: edgeRow(e.key === 'ArrowDown' ? 1 : -1), c: focus.c }, ext);
        return move(e.key === 'ArrowDown' ? 1 : -1, 0, ext);
      case 'ArrowLeft':
      case 'ArrowRight':
        e.preventDefault();
        if (e.ctrlKey || e.metaKey) return jumpTo({ r: focus.r, c: e.key === 'ArrowRight' ? cols.length - 1 : 0 }, ext);
        return move(0, e.key === 'ArrowRight' ? 1 : -1, ext);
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
          g = { col: table.datasets.length + Math.floor(extra / reps), rep: extra % reps };
        }
        if (g.col === -2) {
          titles.push({ row: r, title: cellText.trim() });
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
        edits.push({ col: g.col, rep: g.rep, row: r, value: v });
      });
    });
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
          void navigator.clipboard?.writeText(selectionText(range));
          clearSelection(range);
        },
      },
      { label: msg('Copy'), shortcut: 'Mod+C', disabled: empty, run: () => void navigator.clipboard?.writeText(selectionText(range)) },
      { label: msg('Paste'), shortcut: 'Mod+V', run: () => readClipboard((text) => pasteText(text, range)) },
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
      { label: msg('Select all'), shortcut: 'Mod+A', run: selectAll },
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
        onCommit={(v) => {
          committed.current = false;
          commit(v, () => move(1, 0));
        }}
        onCancel={() => {
          setEditing(null);
          setFlash(null);
          gridRef.current?.focus();
        }}
      />
      <div
        className={`grid ${table.kind}`}
        ref={gridRef}
        tabIndex={0}
        role="region"
        aria-label={t('{name} data', { name: table.name })}
        onKeyDown={onGridKey}
        onPaste={onPaste}
        onCopy={onCopy}
        onCut={onCut}
        onScroll={virtual ? (e) => setView({ top: e.currentTarget.scrollTop, height: e.currentTarget.clientHeight }) : undefined}
        onMouseUp={() => (dragging.current = false)}
        onMouseLeave={() => (dragging.current = false)}
      >
        <table role="grid" aria-label={t('{name} data', { name: table.name })}>
          <colgroup>
            <col className="col-rownum" />
            {cols.map((g, i) => (
              <col key={i} className={g.col === -2 ? 'col-title' : g.col === -3 ? 'col-x' : g.col < 0 ? (xDate ? 'col-x date' : 'col-x') : 'col-y'} />
            ))}
            <col className="col-add" />
          </colgroup>
          <thead>
            <tr className="hdr-letters">
              <th className="corner" rowSpan={reps > 1 ? 4 : 3} />
              {leftCols.map((g) => (
                <th key={g.col} className="x-head">
                  {g.col === -1 ? 'X' : g.col === -3 ? '± X' : t('Row title')}
                </th>
              ))}
              {table.datasets.map((ds, i) => (
                <th key={ds.id} colSpan={reps} className={i % 2 ? 'band-b' : 'band-a'} onContextMenu={onCellMenu(0, 0, columnRange(i), i)}>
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
              {leftCols.map((g) => (
                <th key={g.col} className="x-head" rowSpan={reps > 1 ? 2 : 1}>
                  {g.col === -3 ? (
                    <span className="x-err-title">{t('Error')}</span>
                  ) : g.col === -1 || leftCols.length === 1 ? (
                    <input className="title-input" value={table.xTitle} onChange={(e) => setXTitle(table.id, e.target.value)} aria-label={t('Title of the left column')} />
                  ) : null}
                </th>
              ))}
              {table.datasets.map((ds, i) => (
                <th key={ds.id} colSpan={reps} className={i % 2 ? 'band-b' : 'band-a'}>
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
                    <th key={i} className={g.col % 2 ? 'band-b' : 'band-a'}>
                      {subLabel(g)}
                    </th>
                  ))}
              </tr>
            )}
            {/* Column letters, for formulas: A is the first column that holds numbers. */}
            <tr className={reps > 1 ? 'hdr-cols with-subs' : 'hdr-cols'} aria-hidden>
              {(() => {
                let k = 0;
                return cols.map((g, c) => (
                  <th key={c} className={c === focus.c ? 'on' : undefined}>
                    {g.col === -2 ? '' : colLetters(k++)}
                  </th>
                ));
              })()}
            </tr>
          </thead>
          <tbody>
            {first > 0 && (
              <tr className="spacer" aria-hidden style={{ height: first * rowH }}>
                <td colSpan={cols.length + 2} />
              </tr>
            )}
            {Array.from({ length: last - first }, (_, i) => first + i).map((r) => (
              <tr key={r} data-row={r}>
                <th className="rownum" scope="row" onContextMenu={onCellMenu(r, 0, { r0: r, r1: r, c0: 0, c1: cols.length - 1 })}>
                  {r + 1}
                </th>
                {cols.map((g, c) => {
                  const inSel = r >= sel.r0 && r <= sel.r1 && c >= sel.c0 && c <= sel.c1;
                  const isFocus = r === focus.r && c === focus.c;
                  const v = get(r, g);
                  const ex = g.col >= 0 && v != null && isExcluded(table.datasets[g.col], r, g.rep);
                  const fx = g.col !== -2 && table.formulas ? formulaAt(table, g.col, r, g.rep) : undefined;
                  return (
                    <td
                      key={c}
                      data-r={r}
                      data-c={c}
                      className={`${g.col === -2 ? 'tcell' : g.col < 0 ? 'xcell' : ''}${inSel ? ' sel' : ''}${isFocus ? ' focus' : ''}${g.rep === reps - 1 ? ' last-rep' : ''}${ex ? ' excluded' : ''}${fx ? ' fx' : ''}${catCol(g) ? ' cat' : ''}`}
                      title={ex ? t('Excluded: left out of analyses and graphs') : fx ? `${fx}${v == null ? ` (${t('no value')})` : ''}` : undefined}
                      onMouseDown={(e) => {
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
                      onDoubleClick={() => setEditing({ value: rawText(r, g) })}
                    >
                      {isFocus && editing ? (
                        <input
                          ref={editRef}
                          className="cell-edit"
                          value={editing.value}
                          inputMode={g.col === -2 || catCol(g) ? 'text' : 'decimal'}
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
                        cellText(r, g)
                      )}
                    </td>
                  );
                })}
                <td className="add-cell" />
              </tr>
            ))}
            {last < nRows && (
              <tr className="spacer" aria-hidden style={{ height: (nRows - last) * rowH }}>
                <td colSpan={cols.length + 2} />
              </tr>
            )}
          </tbody>
        </table>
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
function FormulaBar({ where, name, row, text, isFormula, enabled, onCommit, onCancel }: { where: string; name: string; row: number; text: string; isFormula: boolean; enabled: boolean; onCommit: (v: string) => void; onCancel: () => void }) {
  const [local, setLocal] = useState<string | null>(null);
  const shown = local ?? text;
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
        list="fx-functions"
        spellCheck={false}
        onFocus={() => setLocal(text)}
        onChange={(e) => setLocal(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            const v = local ?? text;
            setLocal(null);
            onCommit(v);
          } else if (e.key === 'Escape') {
            setLocal(null);
            onCancel();
          }
        }}
        onBlur={() => setLocal(null)}
      />
      <datalist id="fx-functions">
        {FUNCTION_NAMES.map((f) => (
          <option key={f} value={`=${f}(`} />
        ))}
      </datalist>
    </div>
  );
}
