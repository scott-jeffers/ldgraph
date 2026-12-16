import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// A missing brace silently swallows every rule after it, so keep the stylesheet balanced.
describe('index.css', () => {
  it('has balanced braces at every rule boundary', () => {
    const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    let depth = 0;
    let atDepth: number[] = [];
    const bad: string[] = [];
    for (const line of css.split('\n')) {
      const t = line.trim();
      if (t.endsWith('{')) {
        // A plain rule may only open at the top level or directly inside an at-rule.
        if (!t.startsWith('@') && depth > 0 && atDepth[atDepth.length - 1] !== depth - 1 && !/^(\d+%|from|to)\b/.test(t)) bad.push(t);
        if (t.startsWith('@')) atDepth.push(depth);
        depth++;
      }
      if (t.startsWith('}')) {
        depth--;
        if (atDepth[atDepth.length - 1] === depth) atDepth.pop();
      }
    }
    expect(bad).toEqual([]);
    expect(depth).toBe(0);
  });
});
