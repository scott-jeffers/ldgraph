import { useEffect, useMemo, useState } from 'react';
import type { Analysis, DataTable } from '../model/types';
import type { AnalysisOutput } from './output';
import { cachedOutput, keyOf, looksHeavy, runCached, runInBackground } from './cache';

export interface OutputState {
  out: AnalysisOutput | null;
  running: boolean;
  canceled: boolean;
  /** When the background run started (ms since epoch), for an elapsed-time display. */
  startedAt: number;
  cancel: () => void;
  retry: () => void;
}

/** An analysis's output: from the cache, computed now, or computed in the background. */
export function useAnalysisOutput(a: Analysis | undefined, t: DataTable | undefined): OutputState {
  const [attempt, setAttempt] = useState(0);
  const key = a ? keyOf(a) : '';
  const background = !!a && !!t && !cachedOutput(a, t) && looksHeavy(a, t);
  const syncOut = useMemo(() => (a && !background ? runCached(a, t) : null), [a, t, background]);
  const [bg, setBg] = useState<{ key: string; table?: DataTable; out: AnalysisOutput | null; canceled: boolean; startedAt: number; cancel: () => void }>({
    key: '',
    out: null,
    canceled: false,
    startedAt: 0,
    cancel: () => {},
  });

  useEffect(() => {
    if (!background || !a || !t) return;
    const job = runInBackground(a, t);
    let live = true;
    setBg({ key, table: t, out: null, canceled: false, startedAt: Date.now(), cancel: job.cancel });
    job.promise.then((out) => {
      if (!live) return;
      setBg((s) => ({ ...s, out, canceled: out === null }));
    });
    return () => {
      live = false;
      job.release();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [background, key, t, attempt]);

  if (!a) return { out: null, running: false, canceled: false, startedAt: 0, cancel: () => {}, retry: () => {} };
  if (!background) return { out: syncOut, running: false, canceled: false, startedAt: 0, cancel: () => {}, retry: () => {} };
  const mine = bg.key === key && bg.table === t;
  const out = mine ? bg.out : null;
  return {
    out,
    running: !out && !(mine && bg.canceled),
    canceled: mine && bg.canceled,
    startedAt: mine ? bg.startedAt : 0,
    cancel: () => bg.cancel(),
    retry: () => setAttempt((n) => n + 1),
  };
}
