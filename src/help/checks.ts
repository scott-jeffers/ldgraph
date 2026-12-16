/**
 * Assumption checks shown beside results: for the common tests, LDGraph looks at the data
 * itself (Shapiro-Wilk for normality, the Brown-Forsythe test for equal SDs) and says
 * whether each assumption looks met. Other checks are stated for the person to judge.
 * Pure, so it is unit tested.
 */
import type { Analysis, DataTable } from '../model/types';
import { withoutExcluded } from '../model/edit';
import { isSummary } from '../model/summary';
import { shapiroWilk } from '../stats/normality';
import { oneWayAnova } from '../stats/anova';
import { pIs as formatP } from '../analysis/output';
import { topicForAnalysis } from './topics';

export interface Check {
  label: string;
  /** ok: the data look fine; warn: worth a look; judge: LDGraph can't tell from the data. */
  status: 'ok' | 'warn' | 'judge';
  detail: string;
  /** Another analysis that would check this or cope better. */
  suggest?: string;
}

/** Below this many values a normality test can't tell much either way. */
const MIN_NORMAL_N = 8;

function nums(v: ReadonlyArray<number | null>): number[] {
  return v.filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
}

function chosenColumns(a: Analysis, t: DataTable): { title: string; values: (number | null)[] }[] {
  const sets = t.datasets.filter((d) => a.datasetIds.includes(d.id));
  return sets.map((d) => ({ title: d.title || 'Untitled', values: d.values.flat() }));
}

function normalityCheck(label: string, samples: number[][], what: string): Check {
  const usable = samples.filter((s) => s.length >= 3);
  if (!usable.length || usable.every((s) => s.length < MIN_NORMAL_N)) {
    return {
      label,
      status: 'judge',
      detail: `Too few values to test (a normality test needs about ${MIN_NORMAL_N} or more). Judge from what you know about this kind of measurement.`,
    };
  }
  const tested = usable.filter((s) => s.length >= MIN_NORMAL_N);
  const ps = tested.map((s) => shapiroWilk(s).p);
  const worst = Math.min(...ps);
  return worst < 0.05
    ? { label, status: 'warn', detail: `Shapiro-Wilk on ${what}: ${formatP(worst)}, so they may not be Gaussian. A log transform or a rank test may fit better.`, suggest: 'nonparam' }
    : { label, status: 'ok', detail: `Shapiro-Wilk on ${what}: ${tested.length > 1 ? "smallest " : ""}${formatP(worst)}, no sign of a departure.` };
}

function equalSdCheck(groups: number[][], unequalAllowed: boolean, alt: string): Check {
  const label = 'Similar SDs';
  if (unequalAllowed) return { label, status: 'ok', detail: 'You chose a test that does not assume equal SDs.' };
  if (groups.some((g) => g.length < 2)) return { label, status: 'judge', detail: 'Each group needs two or more values to compare SDs.' };
  const bf = oneWayAnova(groups).brownForsythe;
  return bf.p < 0.05
    ? { label, status: 'warn', detail: `Brown-Forsythe test ${formatP(bf.p)}: the SDs differ more than chance would explain. ${alt}` }
    : { label, status: 'ok', detail: `Brown-Forsythe test ${formatP(bf.p)}, so the SDs look alike.` };
}

/** Checks for one analysis on its table, or [] when there is nothing to say. */
export function assumptionChecks(a: Analysis, table: DataTable | undefined): Check[] {
  if (!table) return [];
  const topic = topicForAnalysis(a.type);
  const generic = (topic?.checks ?? []).map((c): Check => ({ label: c, status: 'judge', detail: '' }));
  if (table.kind !== 'column' || isSummary(table)) return generic;

  const t = withoutExcluded(table);
  const cols = chosenColumns(a, t);
  const groups = cols.map((c) => nums(c.values));
  const independent: Check = { label: 'Independent values', status: 'judge', detail: 'Each value should come from a different subject or experiment. LDGraph can\'t tell this from the numbers.' };

  if (a.type === 'ttest' && groups.length === 2) {
    if (a.options.tKind === 'paired') {
      const rows = Math.min(cols[0].values.length, cols[1].values.length);
      const diffs: number[] = [];
      for (let i = 0; i < rows; i++) {
        const x = cols[0].values[i];
        const y = cols[1].values[i];
        if (typeof x === 'number' && typeof y === 'number') diffs.push(y - x);
      }
      return [
        normalityCheck('Gaussian differences', [diffs], 'the paired differences'),
        { label: 'Pairs on the same row', status: 'judge', detail: 'Each row should hold two values from the same subject or matched set.' },
      ];
    }
    return [
      normalityCheck('Gaussian values', groups, 'each group'),
      equalSdCheck(groups, a.options.tKind === 'welch', "Welch's t test doesn't assume equal SDs: change parameters and pick it."),
      independent,
    ];
  }

  if (a.type === 'anova1' && groups.length >= 2) {
    const residuals = groups.flatMap((g) => {
      const m = g.reduce((s, v) => s + v, 0) / (g.length || 1);
      return g.map((v) => v - m);
    });
    const out: Check[] = [normalityCheck('Gaussian residuals', [residuals], 'the residuals')];
    if (a.options.paired) {
      out.push({ label: 'Matched rows', status: 'judge', detail: 'Each row should be one subject measured in every group. The Geisser-Greenhouse correction allows for unequal variances of the differences unless you assumed sphericity.' });
    } else {
      out.push(equalSdCheck(groups, !!a.options.unequalVar, 'Welch or Brown-Forsythe ANOVA does not assume equal SDs: change parameters and tick it.'), independent);
    }
    return out;
  }

  if (a.type === 'onesample' && groups.length) {
    return [normalityCheck('Gaussian values (for the t test)', groups, 'each data set'), independent];
  }

  if (a.type === 'outliers' && groups.length) {
    return [{ label: 'A reason to remove values', status: 'judge', detail: 'Remove a value only for a reason you can state, and report it.' }, ...generic.slice(1)];
  }

  return generic;
}
