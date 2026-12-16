# LDGraph working notes

- Free, open-source (AGPL-3.0-or-later), local-first browser app. Never add accounts, telemetry, servers or paid tiers.
- Bundled examples go through `scripts/clean-examples.mjs` (strips program templates, sticky notes and login names). Never name the commercial program that makes .pzfx and .prism files, or its company, anywhere in the app, site, docs or code comments, and don't advertise opening those files.
- First goal is parity with the workflow scientists know from commercial graphing tools: navigator (Data Tables, Info, Results, Graphs, Layouts), table type first, Analyze button, live-linked results and graphs. Copy workflow conventions only, never another product's name, icons, artwork or help text.
- Use the frontend-design skill for every UI change. Design tokens live at the top of `src/index.css` (hematoxylin ink navigator, eosin accent reserved for Analyze, Instrument Sans).
- Product name and domain live in `src/brand.ts`.
- Statistics: pure TypeScript in `src/stats`. Every new statistic needs SciPy or R reference values in `validation/reference.py` and a test in `tests/`. Use the defaults bench scientists expect (two-tailed, 95% CI, pooled t test, Tukey-Kramer) and state them on results. Take methods from published papers and public documentation only; never install, run or inspect commercial graphing software, and cite the method in code comments.
- Graph palettes must pass the dataviz palette validator; every data set also gets a distinct marker shape.
- Site layout: landing page at `/` (`index.html`, `src/landing/`), app at `/app/` (`app/index.html`), docs at `/docs/`. One service worker at `/sw.js` with scope `/`; the manifest `id` stays `/` so installs made before the move keep updating. Landing clips are recorded from each build by `npm run demos` (deploy workflow); keep its selectors working when the UI changes.
- Commands: `npm run dev`, `npm test`, `npx tsc -b`, `npm run build`, `npm run demos` (after a build; needs ffmpeg).
