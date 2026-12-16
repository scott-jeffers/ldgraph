import { test } from '@playwright/test';
import { EXAMPLES, exerciseTable, openExample, watchErrors } from './helpers';

// Every bundled example opens, previews every graph style, and runs every analysis
// offered for it without an uncaught error.
for (const ex of EXAMPLES) {
  test(`example: ${ex.title}`, async ({ page }) => {
    const errors = watchErrors(page);
    await openExample(page, ex.title);
    await exerciseTable(page, errors);
  });
}
