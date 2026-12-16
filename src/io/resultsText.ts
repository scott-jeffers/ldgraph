import type { ResultTab } from '../analysis/output';

/**
 * One results tab as tab-separated text, which pastes into a spreadsheet or a
 * word-processor table cell by cell. `corner` heads the label column.
 */
export function resultTabTSV(tab: ResultTab, corner = ''): string {
  const clean = (v: string) => v.replace(/[\t\r\n]+/g, ' ').trim();
  const line = (cells: string[]) => cells.map(clean).join('\t').replace(/\t+$/, '');
  const out: string[] = [];
  if (tab.columns?.some((c) => c)) out.push(line([corner, ...tab.columns]));
  for (const r of tab.rows) {
    if (r.values) out.push(line([r.label, ...r.values]));
    else if (r.section) out.push(line([r.label]));
    else out.push(line([r.label, r.value ?? '']));
  }
  return out.join('\n');
}
