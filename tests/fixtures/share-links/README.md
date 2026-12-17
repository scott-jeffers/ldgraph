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

Locked and split links (v0.89.0 on) live beside them, made from the v0.88.0 sample link by
`tests/share-more.test.ts` the first time it runs: `v0.89.0-locked.link` (passphrase
`correct horse battery staple`) and `v0.89.0-split.links` (one link per line, in shuffled
order). They must keep opening to the very same project, forever, like the rest.

`v0.97.0-samples.txt` is the State test scores example plus one graph of each many-variable type
added in v0.97.0 (scatterplot matrix, parallel coordinates, cell plot, ternary, 3D scatter, contour,
map), with their `multi` options set, so those options must keep reading the same.

`v0.98.0-samples.txt` adds a bubble plot over time (`bubble.time`, `bubble.at`, `bubble.color`).

`v0.110.0-samples.txt` gives its first graph an axis title size (`labelPt`) and a look per kind of
text (`textLook`: bold, italic and color for the title, axis titles, tick labels and legend).

`v0.110.0-axes.txt` gives its first two graphs axis looks (`axisLook`: width, color, tick
direction, gridlines both ways, frame and plot background).

`v0.110.0-series.txt` gives the first data set of its first four graphs its own marker size,
fill (`markerScale`, `fillOpacity`) and fitted curve thickness and pattern (`fitWidth`, `fitDash`).

`v0.111.0-points.txt` gives single points of its first four graphs their own color, shape and label
(`pointLook`, keyed like `hiddenPoints`).

`v0.112.0-errors-legend.txt` gives the first data set of its first six graphs its own error bars
and direction (`errorBar: 'sem'`, `errorDir: 'up'`) and each of those graphs a legend look
(`legendLook`: frame, two columns, 7 pt).
