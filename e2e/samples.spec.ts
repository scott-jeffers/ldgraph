import { test } from '@playwright/test';
import { SAMPLES } from '../src/model/samples';
import { KINDS } from '../src/model/kinds';
import { exerciseTable, openSample, watchErrors } from './helpers';

// The built-in sample tables cover every table type, including those no example has.
for (const s of SAMPLES) {
  test(`sample: ${KINDS[s.kind].name}, ${s.name}`, async ({ page }) => {
    const errors = watchErrors(page);
    await openSample(page, KINDS[s.kind].name, s.name);
    await exerciseTable(page, errors);
  });
}
