/// <reference lib="webworker" />
/** Runs analyses off the main thread. Results come back without functions (see hydrate.ts). */
import { runAnalysis } from './run';
import { dehydrate } from './hydrate';
import type { Analysis, DataTable } from '../model/types';

self.onmessage = (e: MessageEvent<{ analysis: Analysis; table: DataTable }>) => {
  const { analysis, table } = e.data;
  let out;
  try {
    out = dehydrate(runAnalysis(analysis, table));
  } catch (err) {
    out = { tabs: [], error: err instanceof Error ? err.message : String(err) };
  }
  (self as unknown as Worker).postMessage({ out });
};
