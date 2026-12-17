import { lazy, Suspense } from 'react';
import { useDigitize } from './state';

const Digitizer = lazy(() => import('./Digitizer').then((m) => ({ default: m.Digitizer })));

/** Loads the digitiser only when someone opens it. */
export function DigitizeHost() {
  const open = useDigitize((d) => d.open);
  return open ? (
    <Suspense fallback={null}>
      <Digitizer />
    </Suspense>
  ) : null;
}
