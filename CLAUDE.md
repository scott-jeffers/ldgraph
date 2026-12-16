# LDGraph working notes

- Free, open-source (AGPL-3.0-or-later), local-first browser app. Never add accounts, telemetry, servers or paid tiers.
- Bundled examples go through `scripts/clean-examples.mjs` (strips program templates, sticky notes and login names). Keep the trademark notice in README and the About panel.
- First goal is parity with the GraphPad Prism workflow: navigator (Data Tables, Info, Results, Graphs, Layouts), table type first, Analyze button, live-linked results and graphs. Copy workflow conventions only, never Prism's name, icons, artwork or wording-for-wording help text.
- Use the frontend-design skill for every UI change. Design tokens live at the top of `src/index.css` (hematoxylin ink navigator, eosin accent reserved for Analyze, Instrument Sans).
- Product name and domain live in `src/brand.ts`.
- Statistics: pure TypeScript in `src/stats`. Every new statistic needs SciPy or R reference values in `validation/reference.py` and a test in `tests/`. Use the defaults Prism users expect (two-tailed, 95% CI, pooled t test, Tukey-Kramer) and state them on results. Take methods from published papers and public documentation only; never install, run or inspect Prism, and cite the method in code comments, not Prism.
- Graph palettes must pass the dataviz palette validator; every data set also gets a distinct marker shape.
- Commands: `npm run dev`, `npm test`, `npx tsc -b`, `npm run build`.
