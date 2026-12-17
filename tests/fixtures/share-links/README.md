# Golden share links

Real share links made by past LDGraph versions. `tests/share-golden.test.ts` opens every one
on every build: each must decode, draw every graph and layout, and run every analysis with
the same numbers as in its `.expect.json`.

Rule (Scott, Dec 2026): every share link ever made must keep working, forever. So:

- Never edit or delete a link file here. Add a new one when a release changes the project format.
- If a test here fails, fix the code (add a migration or a default), not the fixture.
- An `.expect.json` may change only when a statistics fix changes a number on purpose; say so in the PR.

Each link was made by `tests/fixtures/share-links/make-link.test.ts.txt` run against that version
(every sample table, two analyses each, a layout and a folder).
