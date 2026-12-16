import { describe, expect, it } from 'vitest';
import { movablePart, mv, setMoved, snapMove, withMove } from '../src/graph/moved';
import { defaultGraphOptions, newTable } from '../src/model/factory';

describe('dragging labels on a graph', () => {
  it('knows which parts move', () => {
    expect(movablePart('title')).toBe('title');
    expect(movablePart('legend')).toBe('legend');
    expect(movablePart('axis-x', true)).toBe('xTitle');
    expect(movablePart('axis-x')).toBeNull();
    expect(movablePart('y-title')).toBe('yTitle');
    expect(movablePart('bracket')).toBe('brackets');
    expect(movablePart('series')).toBeNull();
  });
  it('snaps back near the usual place, brackets only move up and down', () => {
    expect(snapMove('legend', 0.005, -0.3, true)).toEqual([0, -0.3]);
    expect(snapMove('legend', 0.005, -0.3, false)).toEqual([0.005, -0.3]);
    expect(snapMove('brackets', 0.2, -0.05, true)).toEqual([0, -0.05]);
  });
  it('draws offsets as fractions of the graph size', () => {
    const o = { ...defaultGraphOptions(newTable('xy', 'X')), moved: { legend: [0.1, -0.5] as [number, number] } };
    setMoved(o, 200, 100);
    expect(mv('legend')).toBe('translate(20.00,-50.00)');
    expect(mv('title')).toBeUndefined();
    expect(withMove('legend', 'translate(1,2)')).toBe('translate(20.00,-50.00) translate(1,2)');
    expect(withMove('title', 'translate(1,2)')).toBe('translate(1,2)');
  });
});
