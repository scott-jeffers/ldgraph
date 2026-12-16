import { useEffect, useState } from 'react';
import { useFormFactor } from '../../ui/formFactor';

export type SheetHeight = 'min' | 'peek' | 'full';

/**
 * A Format panel as a sheet over the canvas on phones: just its handle, a peek with the
 * controls for what's selected, or the whole panel. The canvas never moves under it.
 * `raise` is anything that changes when a part is chosen; a truthy change lifts the
 * sheet to a peek.
 */
export function useFormatSheet(raise?: unknown) {
  const phone = useFormFactor() === 'phone';
  const [sheet, setSheet] = useState<SheetHeight>('min');
  useEffect(() => {
    if (phone && raise) setSheet((v) => (v === 'min' ? 'peek' : v));
  }, [phone, raise]);
  const grab = phone ? (
    <button
      type="button"
      className="fmt-grab"
      aria-expanded={sheet !== 'min'}
      aria-label={sheet === 'full' ? 'Hide the Format panel' : 'Show the Format panel'}
      onClick={() => setSheet(sheet === 'min' ? 'peek' : sheet === 'peek' ? 'full' : 'min')}
    />
  ) : null;
  return { phone, sheet, setSheet, grab, attrs: { 'data-sheet': phone ? sheet : undefined } };
}
