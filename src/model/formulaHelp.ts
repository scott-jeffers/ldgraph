/** What each formula function takes, for the hints shown while typing a formula. */
import { msg } from '../i18n';
import { FUNCTION_NAMES } from './formula';

export const FUNCTION_HELP: Record<string, { args: string; about: string }> = {
  SUM: { args: 'number1, [number2], …', about: msg('Adds the values') },
  AVERAGE: { args: 'number1, [number2], …', about: msg('The mean of the values') },
  MEDIAN: { args: 'number1, [number2], …', about: msg('The middle value') },
  STDEV: { args: 'number1, [number2], …', about: msg('Sample standard deviation (n − 1)') },
  SEM: { args: 'number1, [number2], …', about: msg('Standard error of the mean') },
  COUNT: { args: 'value1, [value2], …', about: msg('How many cells hold a number') },
  MIN: { args: 'number1, [number2], …', about: msg('The smallest value') },
  MAX: { args: 'number1, [number2], …', about: msg('The largest value') },
  LOG: { args: 'number, [base]', about: msg('Logarithm, base 10 unless you give one') },
  LN: { args: 'number', about: msg('Natural logarithm') },
  EXP: { args: 'number', about: msg('e raised to the number') },
  SQRT: { args: 'number', about: msg('Square root') },
  ABS: { args: 'number', about: msg('The value without its sign') },
  ROUND: { args: 'number, [decimals]', about: msg('Rounds to the given decimals (0 if left out)') },
  IF: { args: 'test, value_if_true, [value_if_false]', about: msg('One value when the test is true (not 0), another when false') },
  POWER: { args: 'number, power', about: msg('The number raised to a power') },
  PI: { args: '', about: msg('π, 3.14159…') },
};

/** The function name being typed just before the caret ("=AV|"), if any. */
export function partialName(text: string, caret: number): { start: number; word: string } | null {
  if (!text.trimStart().startsWith('=')) return null;
  const m = /([A-Za-z][A-Za-z0-9]*)$/.exec(text.slice(0, caret));
  if (!m) return null;
  const before = text[caret - m[1].length - 1];
  if (before && /[A-Za-z0-9_$.'!]/.test(before)) return null;
  // A cell reference such as B12 is not a function name.
  if (/^[A-Za-z]{1,3}\d+$/.test(m[1])) return null;
  return { start: caret - m[1].length, word: m[1] };
}

/** Functions that start with what is typed. */
export function suggestFunctions(text: string, caret: number): string[] {
  const p = partialName(text, caret);
  if (!p) return [];
  const w = p.word.toUpperCase();
  return FUNCTION_NAMES.filter((f) => f.startsWith(w) && f !== w);
}

/** Put the chosen function in place of the partial name, with its opening bracket. */
export function completeFunction(text: string, caret: number, name: string): { text: string; caret: number } {
  const p = partialName(text, caret) ?? { start: caret, word: '' };
  const after = text.slice(caret);
  const open = after.startsWith('(') ? '' : '(';
  const out = text.slice(0, p.start) + name + open + after;
  return { text: out, caret: p.start + name.length + 1 };
}

/** The function whose brackets the caret is in, and which argument it is on (from 0). */
export function argumentAt(text: string, caret: number): { name: string; arg: number } | null {
  if (!text.trimStart().startsWith('=')) return null;
  let depth = 0;
  let arg = 0;
  for (let i = caret - 1; i >= 0; i--) {
    const ch = text[i];
    if (ch === ')') depth++;
    else if (ch === '(') {
      if (depth === 0) {
        const m = /([A-Za-z][A-Za-z0-9]*)\s*$/.exec(text.slice(0, i));
        const name = m?.[1].toUpperCase();
        return name && FUNCTION_HELP[name] ? { name, arg } : null;
      }
      depth--;
    } else if (ch === ',' && depth === 0) arg++;
  }
  return null;
}
