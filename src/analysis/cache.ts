/**
 * Results cache and background running. Results are kept per data table object (tables are
 * replaced, never mutated, when edited), so the results sheet, graphs, layouts and reports share
 * one computation. Analyses that are slow, or look heavy, run in a Web Worker so the app stays
 * responsive and the run can be canceled.
 */
import type { Analysis, DataTable } from '../model/types';
import { runAnalysis } from './run';
import type { AnalysisOutput } from './output';
import { hydrate } from './hydrate';

const cache = new WeakMap<DataTable, Map<string, AnalysisOutput>>();
const noTable = new Map<string, AnalysisOutput>();
/** Analyses whose last run on the main thread took long enough to be worth a worker. */
const slow = new Set<string>();
const SLOW_MS = 150;

export const keyOf = (a: Analysis) => JSON.stringify([a.type, a.options, a.datasetIds]);
const bucket = (t: DataTable | undefined) => {
  if (!t) return noTable;
  let m = cache.get(t);
  if (!m) cache.set(t, (m = new Map()));
  return m;
};

export function cachedOutput(a: Analysis, t: DataTable | undefined): AnalysisOutput | undefined {
  return bucket(t).get(keyOf(a));
}

export function remember(a: Analysis, t: DataTable | undefined, out: AnalysisOutput) {
  const b = bucket(t);
  if (b.size > 40) b.clear();
  b.set(keyOf(a), out);
}

/** Run on this thread, or reuse the cached result. */
export function runCached(a: Analysis, t: DataTable | undefined): AnalysisOutput {
  const hit = cachedOutput(a, t);
  if (hit) return hit;
  const t0 = performance.now();
  const out = runAnalysis(a, t);
  if (performance.now() - t0 > SLOW_MS) slow.add(keyOf(a));
  remember(a, t, out);
  return out;
}

const HEAVY_FITS = new Set(['nonlin', 'interpolate']);

/** Whether this analysis should run in the background. */
export function looksHeavy(a: Analysis, t: DataTable | undefined): boolean {
  if (!t || typeof Worker === 'undefined') return false;
  if (slow.has(keyOf(a))) return true;
  const sets = t.datasets.filter((d) => a.datasetIds.includes(d.id));
  let values = 0;
  for (const d of sets) for (const row of d.values) for (const v of row) if (v !== null && v !== undefined) values++;
  if (HEAVY_FITS.has(a.type)) return values > (a.options.fitMethod && a.options.fitMethod !== 'ls' ? 150 : 400);
  return values > 20000;
}

// ---------- The worker ----------

interface Job {
  worker: Worker;
  promise: Promise<AnalysisOutput | null>;
  resolve: (o: AnalysisOutput | null) => void;
  users: number;
}
/** Runs in progress, shared by every view that asks for the same analysis of the same table. */
const inflight = new WeakMap<DataTable, Map<string, Job>>();

function stop(t: DataTable, key: string, job: Job) {
  job.worker.terminate();
  job.resolve(null);
  inflight.get(t)?.delete(key);
}

/**
 * Run in a worker of its own, so a run can be stopped without touching others. Resolves with
 * null when canceled. `release` is for a view that no longer needs the result; `cancel` stops the
 * run for everyone (the Cancel button).
 */
export function runInBackground(a: Analysis, t: DataTable): { promise: Promise<AnalysisOutput | null>; release: () => void; cancel: () => void } {
  const key = keyOf(a);
  let jobs = inflight.get(t);
  if (!jobs) inflight.set(t, (jobs = new Map()));
  let job = jobs.get(key);
  if (!job) {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    let resolve!: (o: AnalysisOutput | null) => void;
    const promise = new Promise<AnalysisOutput | null>((r) => (resolve = r));
    const j: Job = { worker, promise, resolve, users: 0 };
    worker.onmessage = (e: MessageEvent<{ out: AnalysisOutput }>) => {
      const out = hydrate(e.data.out);
      remember(a, t, out);
      jobs!.delete(key);
      worker.terminate();
      resolve(out);
    };
    worker.onerror = (e) => {
      e.preventDefault();
      jobs!.delete(key);
      worker.terminate();
      resolve({ tabs: [], error: 'The analysis stopped unexpectedly. Try again, or use fewer data points.' });
    };
    worker.postMessage({ analysis: a, table: t });
    jobs.set(key, (job = j));
  }
  const mine = job;
  mine.users++;
  let released = false;
  return {
    promise: mine.promise,
    release: () => {
      if (released) return;
      released = true;
      if (--mine.users <= 0 && jobs!.get(key) === mine) stop(t, key, mine);
    },
    cancel: () => {
      if (jobs!.get(key) === mine) stop(t, key, mine);
    },
  };
}
