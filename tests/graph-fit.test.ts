import { describe, expect, it } from 'vitest';
import { fitAxesPatch, fitItems } from '../src/menu/graphMenus';
import { tidy, type MenuAction } from '../src/menu/model';
import type { GraphOptions } from '../src/model/types';

const items = (o: Partial<GraphOptions>, set = (_: Partial<GraphOptions>) => {}, fit = () => {}) =>
  tidy(fitItems(o as GraphOptions, set, fit)) as MenuAction[];

describe('graph right-click fit commands', () => {
  it('offers both fits on the graph menu', () => {
    expect(items({}).map((i) => i.label)).toEqual(['Fit axes to the data', 'Fit to the window']);
  });

  it('fits the axes back to the data by clearing typed ranges', () => {
    const o = { style: 'bar', yFromZero: true, yMin: 0, yMax: 50, xMin: 1 } as Partial<GraphOptions>;
    let patch: Partial<GraphOptions> = {};
    const [axes] = items(o, (p) => (patch = p));
    expect(axes.disabled).toBeFalsy();
    axes.run();
    expect(patch).toEqual({ yMin: null, yMax: null, xMin: null, xMax: null });
  });

  it('says why when the axes already follow the data', () => {
    const [axes] = items({ style: 'scatter', yFromZero: false, yMin: null, yMax: null });
    expect(axes.disabled).toBe('The axes already fit the data');
    // Bars keep their zero baseline: a bar's length is its value.
    expect(fitAxesPatch({ style: 'bar', yFromZero: true } as GraphOptions)).toBeNull();
  });

  it('lets Y start near the data on point graphs held at zero', () => {
    expect(fitAxesPatch({ style: 'scatter', yFromZero: true } as GraphOptions)).toEqual({ yFromZero: false });
    expect(fitAxesPatch({ style: 'points', yFromZero: true, yLog: true } as GraphOptions)).toBeNull();
  });

  it('fits the graph to the window with Mod+0', () => {
    let fitted = false;
    const win = items({}, undefined, () => (fitted = true))[1];
    expect(win.shortcut).toBe('Mod+0');
    win.run();
    expect(fitted).toBe(true);
  });
});

describe('graph background menu', () => {
  it('keeps the fit commands on right-click and long-press', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('src/components/GraphView.tsx', 'utf8');
    expect(src).toMatch(/\.\.\.fitItems\(o, \(p\) => set\(p\), canvas\.fit\)/);
  });
});

describe('graph title spacing', () => {
  it('leaves a clear gap between the title and the top Y tick label', async () => {
    const { titleBand, PT } = await import('../src/graph/GraphSVG');
    const baseline = 9 * PT * 1.1; // default 9 pt title
    const tickHalf = (8 * PT) / 2; // default 8 pt tick label, centred on the plot's top
    expect(titleBand() - tickHalf - baseline).toBeGreaterThanOrEqual(6);
  });
});
