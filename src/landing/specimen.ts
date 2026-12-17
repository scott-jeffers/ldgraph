// The landing page's working table: two groups typed like a spreadsheet, a bar graph
// drawn from them, and an unpaired t test, all redrawn on every change. It shows the
// one idea of the app (results and graphs follow the data) without opening it.
// The test is the app's own (src/stats/ttest.ts): pooled two-sample t test, two-tailed,
// 95% CI, as in Student (1908) and any statistics text.

import { tTest } from '../stats/ttest';
import { formatP, pStars } from '../stats/format';

interface Group {
  name: string;
  color: string;
  values: (number | null)[];
  excluded: boolean[];
}

const groups: Group[] = [
  { name: 'Vehicle', color: '#3B4BA8', values: [412, 388, 455, 501, 397, 430], excluded: [] },
  { name: 'Drug', color: '#D23F74', values: [290, 305, 262, 318, 274, 301], excluded: [] },
];
const ROWS = 6;
const LETTERS = ['A', 'B'];
const SVG = 'http://www.w3.org/2000/svg';

const kept = (g: Group) => g.values.filter((v, i): v is number => v != null && !g.excluded[i]);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const sd = (xs: number[]) => {
  if (xs.length < 2) return NaN;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
};
const show = (x: number, d = 1) => (Number.isFinite(x) ? x.toFixed(d).replace('-', '−') : '—');

/** Numbers as people type them: a comma decimal works too, blank means no value. */
function parse(text: string): number | null | undefined {
  const t = text.trim().replace(',', '.').replace('−', '-');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

export function mountSpecimen(): void {
  const grid = document.getElementById('sp-grid') as HTMLTableElement | null;
  const svg = document.getElementById('sp-graph') as SVGSVGElement | null;
  const where = document.getElementById('sp-where')!;
  const formula = document.getElementById('sp-formula')!;
  const result = document.getElementById('sp-result')!;
  if (!grid || !svg) return;

  // ---- The table -------------------------------------------------------------------
  const head =
    `<thead><tr class="sp-letters"><th></th>${LETTERS.map((l) => `<th>${l}</th>`).join('')}</tr>` +
    `<tr class="sp-titles"><th></th>${groups.map((g) => `<th scope="col"><i style="background:${g.color}"></i>${g.name}</th>`).join('')}</tr></thead>`;
  let body = '<tbody>';
  for (let r = 0; r < ROWS; r++) {
    body += `<tr><th scope="row">${r + 1}</th>`;
    groups.forEach((g, c) => {
      body += `<td><input inputmode="decimal" autocomplete="off" spellcheck="false" data-r="${r}" data-c="${c}" aria-label="${g.name}, row ${r + 1}" value="${g.values[r] ?? ''}"></td>`;
    });
    body += '</tr>';
  }
  body += '</tbody><tfoot>';
  for (const [k, label] of [['mean', 'Mean'], ['sd', 'SD']] as const) {
    body += `<tr><th scope="row">${label}</th>`;
    groups.forEach((_, c) => (body += `<td class="fx" tabindex="0" data-f="${k}" data-c="${c}"></td>`));
    body += '</tr>';
  }
  grid.innerHTML = head + body + '</tfoot>';

  const inputs = [...grid.querySelectorAll<HTMLInputElement>('input')];
  const fxCells = [...grid.querySelectorAll<HTMLTableCellElement>('td.fx')];
  let picked: HTMLElement = inputs[0];

  function pick(el: HTMLElement) {
    picked.closest('td')?.classList.remove('sel');
    picked = el;
    (el.tagName === 'TD' ? el : el.closest('td'))?.classList.add('sel');
    const c = Number(el.dataset.c);
    const col = LETTERS[c];
    if (el.dataset.f) {
      const fn = el.dataset.f === 'mean' ? 'AVERAGE' : 'STDEV';
      where.textContent = el.dataset.f === 'mean' ? 'Mean' : 'SD';
      formula.textContent = `=${fn}(${col}1:${col}${ROWS})`;
    } else {
      const r = Number(el.dataset.r);
      where.textContent = `${col}${r + 1}`;
      formula.textContent = (el as HTMLInputElement).value;
    }
  }

  for (const inp of inputs) {
    inp.addEventListener('focus', () => {
      pick(inp);
      inp.select();
    });
    inp.addEventListener('input', () => {
      const g = groups[Number(inp.dataset.c)];
      const r = Number(inp.dataset.r);
      const v = parse(inp.value);
      inp.closest('td')!.classList.toggle('bad', v === undefined);
      formula.textContent = inp.value;
      if (v === undefined) return;
      g.values[r] = v;
      update();
    });
    // Enter moves down a row, as in a spreadsheet.
    inp.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const next = inputs.find((x) => x.dataset.c === inp.dataset.c && Number(x.dataset.r) === Number(inp.dataset.r) + (e.shiftKey ? -1 : 1));
      next?.focus();
    });
  }
  for (const td of fxCells) {
    td.addEventListener('focus', () => pick(td));
    td.addEventListener('click', () => td.focus());
  }

  // ---- The graph ---------------------------------------------------------------------
  const W = 280;
  const H = 260;
  const L = 50;
  const R = 12;
  const T = 34;
  const B = 34;
  const el = (tag: string, attrs: Record<string, string | number>, text?: string) => {
    const e = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    if (text != null) e.textContent = text;
    return e;
  };

  /** A tidy tick step (1, 2, 2.5 or 5 times a power of ten) giving about four ticks up to x. */
  function niceStep(x: number) {
    if (!(x > 0)) return 1;
    const raw = x / 4;
    const p = 10 ** Math.floor(Math.log10(raw));
    for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= raw) return m * p;
    return 10 * p;
  }

  function draw(p: number | null) {
    svg!.replaceChildren();
    const stats = groups.map((g) => {
      const k = kept(g);
      return { m: k.length ? mean(k) : NaN, s: sd(k) };
    });
    const all = groups.flatMap((g) => g.values.filter((v): v is number => v != null));
    const hi = Math.max(0, ...all, ...stats.map((s) => (Number.isFinite(s.m + s.s) ? s.m + s.s : 0)));
    const step = niceStep(hi);
    const top = Math.ceil(hi / step) * step;
    const lo = Math.min(0, Math.floor(Math.min(0, ...all) / step) * step);
    const y = (v: number) => T + ((top - v) / (top - lo || 1)) * (H - T - B);
    const plotW = W - L - R;
    const xc = (c: number) => L + plotW * (c + 0.5) / groups.length;
    const bw = plotW / groups.length * 0.56;

    // Axes and ticks.
    const ax = el('g', { class: 'ax' });
    ax.append(el('line', { x1: L, x2: L, y1: T - 4, y2: y(lo) }), el('line', { x1: L, x2: W - R, y1: y(lo), y2: y(lo) }));
    for (let v = lo; v <= top + 1e-9; v += step) {
      ax.append(el('line', { x1: L - 4, x2: L, y1: y(v), y2: y(v) }), el('text', { x: L - 7, y: y(v) + 3.5, 'text-anchor': 'end' }, String(Math.round(v))));
    }
    ax.append(el('text', { class: 'ytitle', transform: `translate(13 ${(T + H - B) / 2}) rotate(-90)`, 'text-anchor': 'middle' }, 'Volume (mm³)'));
    svg!.append(ax);

    groups.forEach((g, c) => {
      const s = stats[c];
      const gEl = el('g', {});
      if (Number.isFinite(s.m)) {
        gEl.append(el('rect', { x: xc(c) - bw / 2, y: Math.min(y(s.m), y(0)), width: bw, height: Math.abs(y(0) - y(s.m)), fill: g.color, 'fill-opacity': 0.14, stroke: g.color, 'stroke-width': 1.4 }));
        if (Number.isFinite(s.s)) {
          const t1 = y(s.m + s.s);
          gEl.append(el('path', { d: `M${xc(c)} ${y(s.m)}V${t1}M${xc(c) - 7} ${t1}H${xc(c) + 7}`, stroke: g.color, 'stroke-width': 1.4, fill: 'none' }));
        }
      }
      // Every value, spread a little so equal values stay visible. Circle for one group,
      // square for the other: the shapes still tell them apart in grey.
      g.values.forEach((v, r) => {
        if (v == null) return;
        const x = xc(c) + (r - (ROWS - 1) / 2) * (bw / ROWS) * 0.9;
        const ex = !!g.excluded[r];
        const label = `${g.name}, row ${r + 1}: ${v}${ex ? ', excluded' : ''}. Select to ${ex ? 'include' : 'exclude'} it.`;
        const mark =
          c === 0
            ? el('circle', { cx: x, cy: y(v), r: 4.2 })
            : el('rect', { x: x - 3.8, y: y(v) - 3.8, width: 7.6, height: 7.6 });
        mark.setAttribute('class', `pt${ex ? ' ex' : ''}`);
        mark.setAttribute('fill', ex ? '#fff' : g.color);
        mark.setAttribute('stroke', g.color);
        mark.setAttribute('tabindex', '0');
        mark.setAttribute('role', 'button');
        mark.setAttribute('aria-pressed', String(ex));
        mark.setAttribute('aria-label', label);
        mark.append(el('title', {}, label));
        const toggle = () => {
          g.excluded[r] = !ex;
          update();
          (svg!.querySelector(`[data-k="${c}-${r}"]`) as SVGElement | null)?.focus();
        };
        mark.dataset.k = `${c}-${r}`;
        mark.addEventListener('click', toggle);
        mark.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggle();
          }
        });
        gEl.append(mark);
      });
      gEl.append(el('text', { class: 'xlab', x: xc(c), y: H - B + 18, 'text-anchor': 'middle' }, g.name));
      svg!.append(gEl);
    });

    // The bracket and stars over the two bars.
    if (p != null) {
      const yb = T - 14;
      svg!.append(
        el('path', { class: 'bracket', d: `M${xc(0)} ${yb + 7}V${yb}H${xc(1)}V${yb + 7}` }),
        el('text', { class: 'stars', x: (xc(0) + xc(1)) / 2, y: yb - 5, 'text-anchor': 'middle' }, pStars(p)),
      );
    }
  }

  // ---- Everything follows ------------------------------------------------------------
  function update() {
    fxCells.forEach((td) => {
      const k = kept(groups[Number(td.dataset.c)]);
      td.textContent = show(td.dataset.f === 'mean' ? (k.length ? mean(k) : NaN) : sd(k));
    });
    inputs.forEach((inp) => {
      const g = groups[Number(inp.dataset.c)];
      inp.closest('td')!.classList.toggle('ex', !!g.excluded[Number(inp.dataset.r)]);
    });
    let p: number | null = null;
    try {
      const t = tTest(kept(groups[0]), kept(groups[1]));
      p = t.p;
      const nEx = groups.reduce((n, g) => n + g.excluded.filter(Boolean).length, 0);
      const pText = formatP(t.p).startsWith('<') ? `P < ${formatP(t.p).slice(1)}` : `P = ${formatP(t.p)}`;
      result.innerHTML =
        `<b>Unpaired t test</b><span>${pText} (${pStars(t.p)}), two-tailed</span>` +
        `<span>Drug minus vehicle: ${show(t.diff)} mm³, 95% CI ${show(t.ciLow)} to ${show(t.ciHigh)}</span>` +
        (nEx ? `<span class="sp-ex">${nEx} value${nEx > 1 ? 's' : ''} excluded</span>` : '');
    } catch {
      result.innerHTML = '<b>Unpaired t test</b><span>Each group needs at least two values.</span>';
    }
    draw(p);
  }

  update();
  pick(fxCells[0]);
}
