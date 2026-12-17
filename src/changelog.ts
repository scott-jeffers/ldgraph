/** What's new, newest first. Shown after an update and from the version link. */
export const RELEASES: { version: string; date: string; notes: string[] }[] = [
  {
    version: '0.113.1',
    date: '2026-12-17',
    notes: ['Phones: a data table\'s header no longer cuts off its table type; Change type… now sits beside it.'],
  },
  {
    version: '0.113.0',
    date: '2026-12-17',
    notes: [
      'Type your own label for a point: right-click it and type in the Label box on the bar above the menu, then press Enter.',
      'Center over the plot: right-click the title, legend, an axis title or the equation to line it up with the middle of the plot (the legend and equation can also be centered up and down).',
    ],
  },
  {
    version: '0.112.0',
    date: '2026-12-17',
    notes: [
      'Error bars per data set: give one data set SD, SEM, 95% CI or none apart from the rest, and draw its bars both ways, above only or below only. Right-click a data set.',
      'Legend: a box round it, up to four columns beside the graph, and its own text size. Right-click the legend, or see Format > Graph.',
    ],
  },
  {
    version: '0.111.0',
    date: '2026-12-17',
    notes: [
      'One point, its own look: right-click any point for its own color, marker shape, and a label (its value or its row title) beside it. Only that graph changes; the data table does not.',
    ],
  },
  {
    version: '0.110.0',
    date: '2026-12-17',
    notes: [
      'Style each kind of graph text on its own: bold, italic and color for the title, axis titles, tick labels and legend, in Format > Graph > Fonts and on the quick bar when you right-click any text.',
      'Axis titles get their own size (Axis title size); by default they stay a point larger than the other text.',
      'Axis looks: choose axis thickness and color, ticks pointing out, in, across or off, gridlines across (and up, on XY graphs), a frame round the plot and a plot background. In Format > Graph and in Axis look on any axis\'s right-click menu.',
      'Each data set can have its own marker size and fill (solid to clear), and its fitted curve its own thickness and pattern, apart from the connecting line. Right-click a data set, or double-click it for the Format dialog.',
    ],
  },
  {
    version: '0.109.0',
    date: '2026-12-17',
    notes: [
      'Formulas: type = (or an operator) and click a cell to put its reference in, drag across cells for a range such as B1:B3, Shift-click to stretch it, or use the arrow keys. Works in the cell and in the formula bar.',
      'Filling a formula down a long column is much quicker, and a running total filled down any number of rows now always adds up.',
      'Locking a Share link with a passphrase no longer blanks the link on every letter: the last link stays, dimmed, while the new one is sealed.',
      'In Analyze, the Machine learning and Text analysis groups, which are not built yet, start folded behind an arrow.',
    ],
  },
  {
    version: '0.108.0',
    date: '2026-12-17',
    notes: [
      'Small graphs keep their text inside: when a graph gets too small for its text (or its title), the text shrinks with it instead of running into the plot. At normal sizes text keeps its point size as before.',
      'Layouts: with nothing chosen, Same size (smallest, largest, width or height only) changes every graph and picture, and Center on page moves everything together. Both are in the side panel and on the page\'s right-click menu. Choose some items first to change only those.',
      'The toolbar\'s Report button is now Print all, and its menu can start your own report (the Reports builder), so the two are easier to tell apart.',
    ],
  },
  {
    version: '0.107.0',
    date: '2026-12-17',
    notes: [
      'For Claude and other connector users: a new advanced_analysis tool runs linear discriminant analysis (with leave-one-out accuracy), exploratory factor analysis (maximum likelihood, varimax, KMO and Bartlett) PLS regression (cross-validated Q² and VIP), time series (ACF, PACF, Ljung-Box, seasonal decomposition and AR forecasts) Crow-AMSAA reliability growth, decision trees (CART) and conjoint analysis (ratings- and choice-based) on named columns. These are not in the Analyze dialog.',
    ],
  },
  {
    version: '0.106.0',
    date: '2026-12-17',
    notes: [
      'Stability and shelf life on XY tables (ICH Q1E): enter storage time as X and one data set per batch, give the acceptance limit, and get the shelf life where the 95% confidence bound of the mean meets it.',
      'Batches are tested for equal slopes and intercepts at the 0.25 level and pooled only when they agree. The shelf-life chart shows every batch, its line, the confidence bound and the crossing. A new sample table, Tablet assay stability, shows it.',
    ],
  },
  {
    version: '0.105.0',
    date: '2026-12-17',
    notes: [
      'Control charts on Column tables: individuals and moving range, mean and range, or mean and SD, with 3-sigma limits and Western Electric or Nelson run rules. Points that signal a special cause are marked, and Make a graph of this chart turns it into a graph for a layout.',
      'Process capability: give specification limits to get Cp, Cpk, Pp, Ppk and Cpm with 95% CIs, and the expected parts per million out of specification.',
      'Gauge R&R (measurement system analysis) on Multiple variables tables: repeatability, reproducibility, % contribution, % study variation, % tolerance and the number of distinct categories, by the ANOVA method. New sample tables: Tablet weight and Gauge study.',
    ],
  },
  {
    version: '0.104.0',
    date: '2026-12-17',
    notes: [
      'Design an experiment: list your factors with their low and high settings and get a table of runs in random order, from a full or fractional factorial, a Plackett-Burman screening design, a central composite (face-centred or rotatable) or a Box-Behnken design. Open it from New table (Multiple variables) or the command search.',
      'Fit a designed experiment: effects with lack of fit against pure error, coefficients in coded units, predicted R squared, and the stationary point of a response surface.',
      'A prediction profiler: drag each factor and watch every response move, with 95% confidence bands. Give each response a goal and Find best settings searches for the settings with the highest overall desirability; Make a contour plot draws the surface over two factors. A new sample table, Granulation design, shows it all.',
    ],
  },
  {
    version: '0.103.0',
    date: '2026-12-17',
    notes: [
      'Cluster analysis on Multiple variables tables: group rows that are alike by hierarchical clustering (Ward, average, complete or single linkage) or k-means, on standardized values.',
      "It suggests how many clusters by the mean silhouette width, shows each cluster's size and means, and lists the cluster of every row.",
      'Clustered heatmaps: tick Cluster rows and columns on a cell plot to reorder rows and variables with their dendrograms drawn alongside.',
    ],
  },
  {
    version: '0.102.0',
    date: '2026-12-17',
    notes: [
      'General linear model (ANCOVA) on Multiple variables tables: mark each variable as a factor (such as site or coating) or a covariate (such as hardness), and test them together with Type III sums of squares, which handle unequal group sizes.',
      'LS means for every factor, adjusted for the covariates, with 95% CIs and Tukey-Kramer comparisons. Add interactions between factors, or between factors and covariates to check that slopes are equal.',
      'Text columns work as factors, also through the Claude connector. A new sample table, Tablet dissolution, shows the idea.',
    ],
  },
  {
    version: '0.101.0',
    date: '2026-12-17',
    notes: [
      'Poisson regression for counts (colonies, cells, events, defects) on Multiple variables tables, with a rate ratio and 95% CI for each predictor.',
      'Choose an exposure column when counts cover different times, areas or volumes, so the model compares rates per unit.',
      'Counts that vary more than Poisson allows are flagged by the dispersion; pick the negative binomial model (with a test for overdispersion) or quasi-Poisson instead. A new sample table, Ames test colonies, shows the difference.',
    ],
  },
  {
    version: '0.100.0',
    date: '2026-12-17',
    notes: [
      'Sample size and power: plan a study before you collect data. Pick the test (t test, paired t test, one-way ANOVA, two proportions, correlation or log-rank survival), then find the sample size you need, the power you have, or the smallest effect you can detect.',
      'Each answer comes as a plain sentence with a power curve, and can be copied or turned into a power curve table and graph. Open it from Sample size on the toolbar.',
      'Results match statsmodels (noncentral t and F) and the Schoenfeld formula for log-rank tests.',
    ],
  },
  {
    version: '0.99.0',
    date: '2026-12-17',
    notes: [
      'Equivalence test (TOST) on Column tables: show that two means match within bounds you set, such as a new batch against a reference, with two one-sided t tests and the 90% CI of the difference.',
      'Fit a distribution: normal, lognormal, gamma, Weibull and exponential fits ranked by AICc, plus the exact normal tolerance interval (say, 99% of the population with 95% confidence) for specification limits.',
      "Cohen's kappa for agreement between two raters or methods, with linear or quadratic weights for ordered categories, and stratified 2×2 tables (Cochran-Mantel-Haenszel) with the common odds ratio and the Breslow-Day test.",
      "One-way ANOVA also reports Levene's test for equal SDs.",
      'The Analyze list now shows machine learning and text analysis methods, greyed out, each with a line on what it does, so you can see what exists even before it is built.',
    ],
  },
  {
    version: '0.98.0',
    date: '2026-12-17',
    notes: [
      'Bubble plots can play through time: pick a time column (such as Year) under Play through in Format > Data, then use the play bar under the graph. Axes and bubble sizes stay fixed so the movement is real, and the year shows faintly behind the bubbles.',
      'Pause, step or drag the slider to any time. Pictures, layouts and share links show the time where you stopped.',
      'Bubbles can be colored by any column, such as a region, with its own legend.',
    ],
  },
  {
    version: '0.97.0',
    date: '2026-12-17',
    notes: [
      'Seven new graphs for Multiple variables tables: scatterplot matrix, parallel coordinates, cell plot, ternary plot, 3D scatter, contour plot and map.',
      'Scatterplot matrix, parallel coordinates and cell plot: tick the variables to show in Format > Data and color the rows by any column, such as a region.',
      'Ternary plots put three parts of a whole in a triangle; 3D scatter has Turn and Tilt sliders; contour plots shade a value over X and Y in bands, filling between scattered points by inverse distance weighting.',
      'Maps shade US states (by name or two-letter code) or countries by a value, from a column of place names. Places listed more than once, such as one row a year, are shaded by their mean, and names the map does not know are listed under it. The outlines are public domain and come with the app, so maps work offline.',
    ],
  },
  {
    version: '0.96.0',
    date: '2026-12-17',
    notes: [
      'The graph builder works on the graph itself: drop columns on its edges (Y on the left, X below, splits above and to the right) or anywhere in the middle and it picks the spot. The preview changes while you hover, before you let go.',
      'Columns sit in the zones as chips: drag one to another zone to move it, or off the graph to take it out. Undo (Ctrl+Z) and Start over are above the graph, and an empty builder offers ready-made starting points from your own columns.',
      'Split the data across and down at once for a grid of small graphs (for example region by year). A number column used as a split, or as a filter, is cut into five groups of about equal size.',
      'Put several columns on Y to draw them together, show every value on top of boxes, bars or lines, choose SD, SEM or 95% CI error bars, stack bars, order categories by their mean, and write N, mean and median in each panel.',
      'Trend lines: a straight line or a smooth LOWESS curve for each color. A number column on Color shades the points from light to dark.',
      'Tick groups in the Look panel to give them a color of your own, or one color together; Make this a graph keeps those colors, error bars and stacking. Show only some groups with the filter, and hover a point to see which row it is.',
    ],
  },
  {
    version: '0.95.0',
    date: '2026-12-17',
    notes: [
      'The ldgraph.com front page is new: a small working table at the top that recalculates its means, graph and t test as you type, clips of formulas and the graph builder, the features added since it was made, and how to use LDGraph from Claude.',
    ],
  },
  {
    version: '0.94.0',
    date: '2026-12-17',
    notes: [
      'Filter rows like a spreadsheet: right-click > Filter rows by a data set, then tick the values to keep or give a From/To range. Filtered tables show a funnel on the column letter and blue row numbers; Show all rows brings everything back. Filtering only hides rows from view.',
      'Sort by several columns at once: right-click > Sort by several columns, then add levels (Sort by, Then by), each ascending or descending.',
      'Cell notes: right-click > Add note. A small corner mark shows which cells have one, and hovering shows it.',
      'Ctrl+G goes to a cell, a range such as B2:D9, a row number or a row title. Ctrl+; types today\'s date and Ctrl+Shift+; the time.',
      'Remove duplicate rows from a selection, and split text into columns by comma, semicolon, tab, space or your own separator, with a preview.',
      'Formulas suggest function names as you type (Tab takes the first one) and show the arguments of the function you are in, with the current one in bold.',
    ],
  },
  {
    version: '0.93.0',
    date: '2026-12-17',
    notes: [
      'Column widths: drag the edge of a column letter, or double-click it to fit the widest value. Selected whole columns change together, and right-click > Column width fits or resets them.',
      'Number formats for each data set: General, 2 decimals, Percent, Scientific (1.23E+04) or a thousands separator, with one more or one fewer decimal. Only the display changes; the stored values, analyses and graphs stay exactly as typed. Shortcuts: Ctrl+Shift+! ! % ^ ~ as in spreadsheets.',
      'Paste special: values only (also Ctrl+Shift+V), or just the number formats and column widths of the copied cells.',
      'Hide data sets and rows from right-click > Hide and show, and keep the first column in view while scrolling sideways. A double line marks where hidden columns or rows sit. Hidden cells still count in formulas, analyses and graphs.',
      'Formulas that cannot give a number show why, as in a spreadsheet: #DIV/0!, #REF!, #NAME?, #NUM! or #VALUE!, in red. The formula bar explains it, and a formula that reads such a cell shows the same error and names the cell it came from.',
    ],
  },
  {
    version: '0.92.0',
    date: '2026-12-17',
    notes: [
      'The data table works more like a spreadsheet. Drag the small square at the corner of a selection to fill: two numbers continue their trend, text such as Day 1 or Mon counts on, and formulas repeat with their references moved. Hold Ctrl to count instead of copy. Double-click the square to fill down as far as the column beside it goes, and drag it back to clear.',
      'Formulas move when copied and pasted, filled or Ctrl+Entered, and a $ keeps a column or row fixed. Press F4 while typing a formula to cycle a reference through $A$1, A$1, $A1 and A1.',
      'Click a column letter, a data set header or a row number to select it whole; drag across them for several, Shift extends and Ctrl adds. Ctrl+click or Ctrl+drag adds separate cells, and the corner selects everything.',
      'Drag across cells to select them, with the view scrolling at the edges. Drag a selection by its border to move it, or hold Ctrl to copy it.',
      'Ctrl+arrow keys jump to the end of the data and Ctrl+Shift+arrows select to it. Shift+Space selects the row and Ctrl+Space the column. Ctrl+Enter puts what you typed in every selected cell, Ctrl+R fills right, and Enter after a run of Tabs goes back to the column you started in.',
      'A status bar under the table shows the Average, Count, Sum, Min and Max of the selected cells.',
      'The selection has one crisp outline with the active cell left white, its column letters and row numbers light up, and fills and moves show a dashed outline of where they will land.',
    ],
  },
  {
    version: '0.91.0',
    date: '2026-12-17',
    notes: [
      'The State test scores example, first on the start screen, is now a whole project to play with: the 408-row table of made-up scores for every state and year, four smaller tables cut from it, six analyses (descriptive statistics, a correlation matrix, multiple regression, one-way and two-way ANOVA, and linear regression), five finished graphs and a four-panel figure. It opens in the graph builder; close it to explore the rest.',
      'Example projects that come with their own analyses, graphs and layouts now open with all of them.',
    ],
  },
  {
    version: '0.90.0',
    date: '2026-12-17',
    notes: [
      'Read data from a graph picture. When all you have is a figure from a paper, a slide or a screenshot, drop or paste the picture, mark two labelled ticks on each axis, and click the points. A magnifier beside the pointer helps you hit each marker. Make table and graph turns them into an XY or Column table with a graph to check against the picture. Log axes and several data sets work too, and the picture never leaves your computer.',
      'Open it from the start screen (Only have a picture of a graph?), from File, with Ctrl+K, or by dropping any picture of a graph on the window.',
      'Values are rounded to what one pixel can tell apart. Tests read graphs drawn by LDGraph back to within half a percent of the axis range from a 1000-pixel picture.',
      'A new help page explains reading numbers off a graph picture, and the LDGraph connector for Claude has a guide for doing it there, with a redraw check against the original.',
    ],
  },
  {
    version: '0.89.0',
    date: '2026-12-17',
    notes: [
      'Split links for big projects. When a project is too long for one link, Share can cut it into several links that each fit a text message or an email. Send them all: whoever opens them, in any order, gets the whole project, and the browser keeps the pieces for a week while the rest arrive. Pasting several links at once works too. Nothing goes through a server.',
      'Links locked with a passphrase. Tick Lock with a passphrase in Share and only someone who types it can open the project. It is sealed in your browser with AES-GCM and never uploaded; tell them the passphrase another way.',
      'Every link made before keeps opening exactly as it did. The new kinds of link have their own names, so old links are never touched.',
      'Project tiles. This browser\'s projects sit as tiles above the navigator tree, with the open one marked, so switching projects is one click. Right-click them to hide them.',
      'Sheet tabs are optional. Right-click a tab and choose Hide sheet tabs to work from the navigator alone; Analyze and Graph stay above the sheet. Both choices are also in Ctrl+K.',
    ],
  },
  {
    version: '0.88.0',
    date: '2026-12-17',
    notes: [
      'Graph builder. Explore a table by dragging its columns into X, Y, Color, Panels and Size, and draw it as points, a line, boxes, bars or a histogram. The preview updates as you go, with colors, point size, shared axes and a straight-line trend beside it. Make this a graph turns the view into ordinary tables and graphs, with a layout of the panels, so every Format tool and analysis works on them.',
      'Open it from New graph (Explore in the graph builder), by right-clicking a table, or with Ctrl+K. It reads Multiple variables, Column, Grouped and XY tables.',
      'Text categories in Multiple variables tables. Right-click a column and choose Hold text categories in this column to type labels such as Region or Treatment. Analyses start with those columns unticked.',
      'New example on the start screen: State test scores (synthetic), 408 rows of made-up scores, spending and class sizes by state and year, for trying the builder. It opens straight into the graph builder.',
    ],
  },
  {
    version: '0.87.0',
    date: '2026-12-17',
    notes: [
      'Learn by doing. A Learn panel holds walkthroughs that wait for you: Make your first graph, Fit a curve to your data, Exclude an outlier, Build a figure page and Share a link. Each step rings the control to use and moves on only when you have done it, in your own project. Setup steps have a button that does them for you, such as starting with sample data.',
      'If you wander off, a banner says what happened and how to get back, with a button that does it, for example reopening the Analyze window you closed.',
      'Walkthroughs with a matching short video have a Watch video button beside them. Open the panel from the start screen, from Help, or with Ctrl+K and "Walkthroughs". The first-run card now offers the walkthroughs, and the one-minute look around is still there.',
    ],
  },
  {
    version: '0.86.0',
    date: '2026-12-17',
    notes: [
      'Reports. A new Reports branch in the navigator makes a printable document from your project, from a template: Whole project, Results and graphs, Figures, Methods and results, or Blank. Add headings, text, data tables, results, graphs and layouts, put them in order, and see the page as it prints beside the list. Every part follows the project, so editing the data updates the report.',
      'Save a report as a PDF (through Print), a Word document or a web page.',
      'Layouts: Make the same size now offers as the first chosen, the smallest, the largest, width only or height only, and a new Center on page button moves the chosen items to the middle of the page, across, down or both.',
      'Graph pictures carry their graph. PNG and SVG files exported from a graph hold a link to it and its data inside the file, invisibly. Drop one back on LDGraph and the graph opens again, ready to edit. Copy graph with its link (right-click a graph) puts the picture, a clickable link under it and the bare link on the clipboard, for email and documents.',
    ],
  },
  {
    version: '0.85.0',
    date: '2026-12-17',
    notes: [
      'Formulas in data tables. Type = in any number cell, or in the new formula bar over the table, for example =AVERAGE(B1:D1), =B2*1000 or =LOG(C3). Columns are lettered under the headings (A, B, C...) and rows are numbered, as in a spreadsheet. Ranges (B1:B10), a $ to keep part of a reference fixed, and other tables by name (=\'Standards\'!B2) all work.',
      'Functions: SUM, AVERAGE, MEDIAN, STDEV (sample SD), SEM, COUNT, MIN, MAX, LOG (base 10, or LOG(x, base)), LN, EXP, SQRT, ABS, ROUND, POWER, PI and IF, with + - * / ^ and the comparisons = <> < > <= >=.',
      'Cells with a formula are tinted, recalculate whenever the data they read changes, and fill down with their references moving row by row (Ctrl+D). A formula column is an ordinary column to graphs and analyses, so it can be a Y data set or an error column. Typing a number over a formula replaces it. A formula with a mistake is refused with the reason.',
      'Each formula cell keeps its last value too, so share links and files with formulas open in older versions of LDGraph with the numbers in place.',
    ],
  },
  {
    version: '0.84.0',
    date: '2026-12-17',
    notes: [
      'The Format panel has three tabs: Data (what is plotted: data sets, error bars, excluded values), Graph (how it looks: type, titles, axes, colors, lines, size) and Analysis (fitted curves and comparison brackets). Picking a part of the graph opens the tab that formats it.',
      'Right-click a data set for a quick bar over the menu: colors, marker shapes, line thickness and marker size apply at once and leave the menu open, so you can try several in a row. Right-click text for its size.',
      'Double-click a data set, an axis or the graph for the full Format dialog. Every change shows on the graph as you make it, and Cancel puts the graph back as it was.',
      'Use a template (Format panel, Graph tab, or right-click the graph): copy the look of another graph or of a template you saved, ticking which parts come along (size, fonts, colors and markers, lines, axis scales, ranges, legend, titles). Before and after pictures show the change, and it can go to every graph of the same table type at once. Saved templates stay in this browser and are offered in every project.',
      'Legend entries can be dragged one at a time: click the legend, click an entry, then drag it (or nudge it with the arrow keys). Right-click a moved entry to put it back in its row.',
    ],
  },
  {
    version: '0.83.0',
    date: '2026-12-17',
    notes: [
      'Lines and error bars have their own thickness and pattern: set them for the whole graph in the Format panel (Lines and error bars), or right-click a data set to set its own line thickness, dashed or dotted lines, error bar thickness and cap width.',
      'Hide a point on one graph without touching the data: right-click it and choose Hide this point. A note at the top of the graph counts hidden points and shows them all again. Excluding a value still leaves it out of the graph and every analysis, and excluded values are now drawn faded on the graph so you can see what was left out (turn this off in the Format panel). Right-click a faded value to include it again.',
      'A fitted curve can be drawn together with the line connecting the data points: tick Also connect the data points under Fitted curve, or on the curve\'s right-click menu.',
      'Send a fitted curve to a data table from the results Graph menu: the curve and its residuals at your data\'s X values, or a smooth curve of 200 points across the data\'s range. The new table graphs and analyses like any other.',
    ],
  },
  {
    version: '0.82.0',
    date: '2026-12-17',
    notes: [
      'Fixed: a layout saved as a PDF page drew each graph tiny in a corner of the page. Graphs now fill their panels in the PDF, as on screen, on grid and free-form layouts alike.',
      '.pzfx files LDGraph saves now follow openly shared files more closely (the format\'s namespace, the standard project info, an advanced X column on XY tables, no entry format on column tables), so other programs should open them without warning that the file may be incomplete. Graphs still aren\'t saved in .pzfx files; only data tables are.',
      'Opening a .prism file now makes one graph for each graph in the file, with its name and only the data sets it showed. The graph\'s look (axes, colors, number formats) is stored in a part LDGraph doesn\'t read, so it takes LDGraph\'s defaults.',
      'Share links now say which version made them. If you open a link made by a newer LDGraph than the one you have, a notice says so and asks you to reload to see everything in it.',
      'Every share link ever made keeps working: links made by earlier versions are now checked on every build, and must open, draw every graph and give the same results.',
    ],
  },
  {
    version: '0.81.0',
    date: '2026-12-17',
    notes: [
      'Every part of a graph can be picked on its own. On a forest plot or a graph of a difference with its 95% CI, the row labels, each row\'s mark and interval, and the column of values are separate: click one to select it, drag the labels or the values sideways, and right-click each for its own menu (hide the values, change the error bars, font and text size, or put them back in place).',
      'More labels can be dragged: the right Y axis title, a fitted curve\'s equation, and the number-at-risk table under a survival curve (up and down). Each has a right-click menu to hide it or put it back.',
      'Pie and donut slices can be clicked and right-clicked, and double-click a slice\'s legend entry to rename its row. Row and column names on heatmaps and data set names on sideways bars rename on double-click, as category labels already did. A histogram\'s X axis title can be dragged.',
    ],
  },
  {
    version: '0.80.0',
    date: '2026-12-16',
    notes: [
      'Every results page has a Graph button with graphs that suit the analysis. For a t test the first is Difference with its 95% CI: a forest plot of the difference between the groups, named by the groups (such as "After − Before"), with a dashed line at zero. Others draw the data with the test\'s bracket or fitted curve, or every best-fit value.',
      'Results laid out as one list, like a t test\'s, can now be graphed row by row too; a value pairs with the 95% confidence interval under it.',
      'Make a presentation table: right-click any results page or data table (or use Export on a results page). A new layout page holds the table, sized to fit and live-linked. Pick a style (Journal, Grid, Banded or Plain), font, text size, decimals, header color and title, and leave out rows you don\'t need. Export the page as PNG, SVG, PDF or TIFF for slides and papers.',
      'Seven fonts for graphs, layout text and tables: Arial, Helvetica, Calibri, Times New Roman, Georgia, Cambria and Courier New, each shown in its own face. PDFs embed a free font with the same letter widths, so they look the same everywhere. Text sizes run from 4 to 72 pt, and the graph title has its own size.',
      'Font and Text size are on the right-click menus of the graph, its title, axes and legend, and of layout text and tables, with Larger and Smaller.',
      'Color and marker shape menus show the color and the shape, on right-click and in the Format panel, where they are now a row of swatches and a row of shape buttons.',
      'Custom axes: right-click an axis › Custom range and ticks…, or Custom Y axis… in the Format panel. Type the range, a tick spacing or the exact ticks you want, label them with any text (such as "100 °F" or "none"), and add minor ticks. On column graphs the X axis labels can be renamed without changing the data table.',
    ],
  },
  {
    version: '0.79.0',
    date: '2026-12-16',
    notes: [
      'Claude can now open a file you give it through the LDGraph connector: CSV or Excel, an .ldgraph project, or a data file from another graphing program, attached to the chat or as a web link. It reads the tables with the app\'s own readers, runs the analyses and graphs you ask for, and hands back a link that opens everything in LDGraph. Files up to 6 MB; nothing is kept.',
    ],
  },
  {
    version: '0.78.0',
    date: '2026-12-16',
    notes: [
      'Share shows how big the link is against what each place takes: a marker for your link on a scale with the limits for a text message (2,000 characters), email and chat apps (30,000) and a browser (2 MB), and a list that says Fits or Too long for each.',
      'Examples has its own card on the start screen, and 17 more data sets, now 28: grouped, contingency, survival and parts-of-whole tables join column and XY, from openly licensed papers and teaching material. The gallery filters by table type and searches by words.',
      'The landing page header is calmer: Install is a plain link with the others, and one button says Open the app, or Continue for people who already use it.',
    ],
  },
  {
    version: '0.77.0',
    date: '2026-12-16',
    notes: [
      'Pick several sheets in the navigator: Ctrl+click (⌘ on a Mac) adds or removes one, Shift+click takes everything in between, Ctrl+A takes them all and Escape clears. A bar at the foot counts them.',
      'Right-click any picked sheet for one menu for all of them: put the graphs in a new layout, export them in one zip, give them one graph\'s look, put the tables in a new folder or export them as CSV, duplicate them, or delete them all after one question. One Ctrl+Z brings everything back.',
      'Sheet tabs work like spreadsheet tabs: Ctrl and Shift+click pick several, dragging a result or graph tab moves it (a caret shows where it lands, and the navigator follows the new order), and Ctrl+drag makes a copy.',
      'Tables, results, graphs and layouts each have a quiet icon color in the navigator and the tabs, so they tell apart at a glance.',
    ],
  },
  {
    version: '0.76.0',
    date: '2026-12-16',
    notes: [
      'Right-click an XY graph and choose Fit a curve. The model that suits the data is marked as suggested, the common ones are listed under it, and More models opens the full curve fit. The curve is drawn at once and its results open one tab over. Right-click a fitted curve to change its model, shade its confidence band or remove it.',
      'The graph menu also gained Colors, Size (Make square, journal widths, starting size) and Add to a new layout. On column graphs without brackets, Add comparison brackets runs an unpaired t test or a one-way ANOVA with Tukey and draws the result.',
      'Dragging a graph\'s corner now changes width and height freely; hold Shift to keep the shape. Side handles are bars, so they read as "drag this side". Tick labels thin out on small graphs instead of running into each other.',
      'Colors is one dropdown with ten palettes: Stain, Okabe–Ito, three new six-color sets (Harbor, Field, Ember), four ordered one-hue sets for doses or times (Blues, Rose, Greens, Greys) and Black and grey. Under it, click any data set to give it your own color; you are told when two colors are hard to tell apart.',
      'Significance is now Comparison brackets (significance), with a line on what brackets and stars mean and a button that runs the usual test when the table has none yet.',
      'Graph types that need the data regrouped now say so plainly: "Also possible: LDGraph regroups the data for you", with a few words under each type, such as "X values become groups".',
      'Make a graph from results: click a row of numbers in any results table (Ctrl+click or Shift+click for several), then Graph this value. Each value is drawn for every data set, with its 95% CI when the results give one, and the graph follows the data as it changes.',
    ],
  },
  {
    version: '0.75.0',
    date: '2026-12-16',
    notes: [
      'Use LDGraph from Claude: add LDGraph as a connector in Claude, describe your data, and get back the results, pictures of the graphs and a link that opens the whole project here, live-linked. Claude can also read a link you send it and hand back a changed one. The app itself still uploads nothing; see Use LDGraph from Claude in the docs for what the connector does with your data.',
    ],
  },
  {
    version: '0.74.1',
    date: '2026-12-16',
    notes: ['A Share link pasted into a tab that already shows the ldgraph.com front page now opens the project in the app.'],
  },
  {
    version: '0.74.0',
    date: '2026-12-16',
    notes: [
      'LDGraph moved to ldgraph.com/app. The site root is now a page that explains LDGraph, with short clips of it at work. Your projects stay where they were, installed copies keep opening the app, and old links, including Share links, go straight to it.',
    ],
  },
  {
    version: '0.73.0',
    date: '2026-12-16',
    notes: [
      'Forest plots for Contingency and Survival tables: odds ratios or relative risks of each row, and hazard ratios of each group, against the last one, with 95% confidence intervals on a log axis and a line at 1. The numbers are the same as on the analysis results.',
      'Box plots, violins and horizontal bars drawn per X value of an XY table now take each data set\'s color and marker, instead of a new color for every box.',
    ],
  },
  {
    version: '0.72.0',
    date: '2026-12-16',
    notes: [
      'Change table type: picked the wrong table at the start? Click Change type… beside the table\'s name, or right-click the table. Pick the new type, answer any question (such as which variable becomes X), and see the new table next to the old one before anything changes.',
      'The window lists every graph and analysis of the table and what happens to it. Graphs keep their type where they can and are redrawn otherwise. Analyses the new type can\'t run are paused, not deleted, and run again if you change back. The original is kept as a copy unless you untick it, and Ctrl+Z undoes the whole change.',
    ],
  },
  {
    version: '0.71.0',
    date: '2026-12-16',
    notes: [
      'Every graph type is now listed for every table, in three groups. Types that fit come first. Types that fit after a step come next, such as bars of the mean at each X of an XY table: the graph reads the table another way, a line under the graph names the step, and the table itself never changes. The rest are folded away at the bottom, each with one line on why it does not fit.',
      'The same groups appear in the Format panel, the Change graph type menu and the New graph window, so an XY table can start straight at bars, box plots per X or a heatmap.',
    ],
  },
  {
    version: '0.70.0',
    date: '2026-12-16',
    notes: [
      'Graph selections now show only what works. The whole graph and its plot area get resize handles; the title, legend, axis titles, brackets and text labels get a move badge and the move cursor; everything else gets a plain outline.',
      'Double-click a category name under the X axis to rename it in place, which renames the data set (or the row, on grouped graphs). Hovering a part says what dragging and double-clicking do.',
      'A click on a text label no longer nudges it, so double-click reliably types in it. Text boxes on free-form layouts fit their text and no longer show a resize handle that did nothing.',
    ],
  },
  {
    version: '0.69.0',
    date: '2026-12-16',
    notes: [
      'Right-click (or long-press) a graph for Fit axes to the data, which clears typed axis ranges and lets point, box and violin graphs start Y near the data, and Fit to the window.',
      'Graph titles sit a little higher above the plot, so they no longer crowd the top Y axis label.',
    ],
  },
  {
    version: '0.68.0',
    date: '2026-12-16',
    notes: [
      'Share a whole project as a link. The project is packed into the link itself, so nothing is uploaded and there is no server to keep it. Whoever opens it sees every table, result, graph and layout, view only, and can save their own copy to edit.',
      'The Share window shows how long the link is and where it will travel: anywhere, email and chat, or only email and a browser. When a project is too big for a link, Send the file shares the .ldgraph file through the share sheet or downloads it to attach.',
    ],
  },
  {
    version: '0.67.0',
    date: '2026-12-16',
    notes: [
      'The graph Format panel, graph selection and resize handles, and both layout editors (grid and free-form) now follow your language.',
      'Error screens, the start screen button and dialog Close buttons are translated too.',
    ],
  },
  {
    version: '0.66.0',
    date: '2026-12-16',
    notes: [
      'The Analyze dialog follows the chosen language: analysis names and descriptions, Help me choose, every option and hint, curve equations and transforms.',
      'Spanish, French, German, Chinese and Japanese each gain 347 more entries.',
    ],
  },
  {
    version: '0.64.0',
    date: '2026-12-16',
    notes: [
      'Right-click menus, the keyboard shortcuts sheet and the Go to box (Ctrl+K) now follow the chosen language.',
      'The data table, the New data table, New graph and Examples dialogs are translated too, including table type descriptions, sample data and example notes.',
      'Graph type names, color and marker names and picture formats show in Spanish, French, German, Chinese and Japanese.',
    ],
  },
  {
    version: '0.63.0',
    date: '2026-12-16',
    notes: [
      'Results are in Spanish, French, German, Simplified Chinese and Japanese too: tab names, every row label, Yes/No answers, CI ranges and the summary sentence. Data set names, numbers and P values stay as they are, and exports use the same language.',
      'The results toolbar, sheet headers, the Analyze and Graph tabs, the save chip and Project info follow the chosen language as well.',
    ],
  },
  {
    version: '0.62.0',
    date: '2026-12-16',
    notes: [
      'The start screen on a phone reads top to bottom: the project you have open, recent projects, a new project, examples, and then storage, backup and language folded into one row at the end.',
    ],
  },
  {
    version: '0.60.0',
    date: '2026-12-16',
    notes: [
      'On a phone, the Format panel for graphs and layouts is a sheet over the canvas. Tap its handle for a peek or the whole panel. Tapping a part of a graph raises it just enough to show that part\'s controls, and the graph never moves underneath.',
      'Pinch a graph or layout with two fingers to zoom it around your fingers, and drag with one finger on the page around it to pan. The rest of the app never zooms.',
      'On a tablet in portrait, the navigator folds into a narrow rail on the left and opens as a drawer, and the Format panel sits beside the graph instead of below it.',
      'The example data credit keeps to one line on a phone.',
    ],
  },
  {
    version: '0.59.0',
    date: '2026-12-16',
    notes: [
      'Help is in Spanish, French, German, Simplified Chinese and Japanese too: every page, the checks LDGraph runs on your data, and search in your language. Method citations stay as published.',
    ],
  },
  {
    version: '0.58.0',
    date: '2026-12-16',
    notes: [
      'Typing data on a phone: tap a cell to select it and tap it again to type. A bar under the table names the cell and has Next row, Next column and Done, so you can fill a column without the keyboard closing.',
      'Long-press a cell, a column title or a sheet in a list for the same menu as right-click. On a phone it slides up from the bottom, and submenus have a Back row.',
      'Analyze on a phone takes two steps: pick the analysis, then check its options. The button that runs it stays at the bottom of the screen.',
      'Results on a phone open with the summary sentence as a card and the results table at full width.',
    ],
  },
  {
    version: '0.57.0',
    date: '2026-12-16',
    notes: [
      'Works on phones. Under 600 px wide the app has its own frame: the project name, save status, Undo and a More menu along the top, and Data, Results, Graphs, Layouts and Info along the bottom. Each section opens as a list over the sheet, and Analyze sits beside the sheet name.',
      'On a phone, menus and dialogs slide up from the bottom, and the table, its results and graphs show as chips under the sheet name.',
      'On tablets the toolbar shows icons with Analyze always on screen, and every button, tab and menu row is finger-sized on a touch screen.',
      'The page never zooms or scrolls sideways on a phone or tablet. On a touch screen without a Save-to-file option, Save offers the share sheet, so a copy can go to Files, Drive or mail.',
    ],
  },
  {
    version: '0.56.1',
    date: '2026-12-16',
    notes: ['The Look and Language menus at the bottom of the navigator are drawn by the app, so they read clearly in every browser instead of showing pale text on white in some.'],
  },
  {
    version: '0.56.0',
    date: '2026-12-16',
    notes: [
      'The interface speaks Spanish, French, German, Simplified Chinese and Japanese. Pick a language under Language on the start screen or at the bottom of the navigator; a first visit follows your browser.',
      'Translated so far: the toolbar and its menus, the navigator, the start screen, find and replace, the storage note and the tour. Results, help pages and graph text stay in English for now.',
    ],
  },
  {
    version: '0.55.0',
    date: '2026-12-16',
    notes: [
      "Big or slow analyses, such as curve fits of thousands of points, now run in the background. The results sheet shows that it's running, how long it has taken and a Cancel button, and the rest of the app stays usable.",
      "Results are computed once and shared by the results sheet, graphs, layouts and reports, so switching between them is faster.",
    ],
  },
  {
    version: '0.53.0',
    date: '2026-12-16',
    notes: [
      "Curve fits can find and remove outliers automatically (the ROUT method, with a false discovery rate Q of 1% by default), list the points removed and fit the rest.",
      "Curve fits can also be robust, giving stray points less weight instead of removing them.",
    ],
  },
  {
    version: '0.52.0',
    date: '2026-12-16',
    notes: [
      'Documentation site at ldgraph.com/docs: a quick start, every graph type, every keyboard shortcut, files and backups, and a page for every analysis with what to check first, the defaults and the published method. It is built from the same pages as Help, with search.',
      'Each Help page links to its page on the documentation site, so you can share or bookmark it.',
    ],
  },
  {
    version: '0.50.0',
    date: '2026-12-16',
    notes: [
      'X error bars: tick X error column above an XY table to add a ± X column next to X. Each value is drawn as a horizontal error bar on that row\'s points, and Format graph can hide them. The column moves with its rows when you sort, insert or delete, and it is included when you export the table or put it on a layout.',
    ],
  },
  {
    version: '0.49.0',
    date: '2026-12-16',
    notes: [
      "Curve fits can use your own equation: choose User-defined equation, type something like Y = Y0*exp(K*X) + C, and give rough starting values. Any name other than X becomes a parameter.",
      "Any curve-fit parameter can be held at a constant value, such as Bottom = 0.",
      "Curve fits can weight points by 1/Y² or 1/Y when the scatter grows with Y.",
    ],
  },
  {
    version: '0.48.0',
    date: '2026-12-16',
    notes: [
      'Tables on figure layouts: in a free-form layout, Add to the page, Table puts any results sheet or data table on the page as a clean journal-style table. It stays linked, so it updates when the data or analysis changes. Right-click the page to place one exactly where you want it.',
      'New page sizes for layouts: A4 and US Letter sheets (with 15 mm margins) alongside the journal column widths.',
      'Every layout as one PDF: Picture, or the button under Page in a layout, saves all of a project\'s figures as a single PDF with one page each, text kept as text.',
      'A table added to a full layout goes under what is already there, and the page grows to make room, instead of landing on top.',
    ],
  },
  {
    version: '0.47.0',
    date: '2026-12-16',
    notes: [
      "New analysis: Correct a list of P values. Enter P values from separate tests and get Bonferroni, Holm, Šídák, Holm-Šídák and false discovery rate (Benjamini-Hochberg and two-stage) adjusted values side by side.",
      "Descriptive statistics add the 95% CI of the median (with its exact confidence level), geometric mean with its SD factor and CI, harmonic mean, skewness and kurtosis.",
      "Correlation offers Kendall's tau-b, with an exact P value for small samples without ties.",
      "Survival analysis can report the percent surviving at times you choose, with standard errors and 95% confidence intervals.",
      "Analyses that use one data set start with just the first one ticked.",
    ],
  },
  {
    version: '0.46.0',
    date: '2026-12-16',
    notes: [
      'Five new graph types, in New graph and in Format graph under Graph type:',
      'Horizontal bars for Column tables, with room for long names; error bars and every value work as on upright bars.',
      'Heatmaps for Grouped tables: rows by columns, each cell shaded by its mean on a light-to-dark scale with a key, and the value written inside when there is room.',
      'Bubble plots for Multiple variables tables: pick the variables for X, Y and bubble size. Area, not width, stands for size, and a key shows three round sizes.',
      'Volcano plots for Multiple variables tables: change (log2 fold change) across and −log10 P up. Rows past both cut-offs are marked up or down with color and shape, the cut-offs are dashed lines you can change, and the legend counts each group.',
      'Area graphs for XY tables: the line with the area below it shaded.',
    ],
  },
  {
    version: '0.44.0',
    date: '2026-12-16',
    notes: [
      'New to LDGraph? The first time you open a project, a short four-step tour offers to show you the table, Analyze, graphs and the navigator. Say Not now and it stays away; replay it any time from Help, How LDGraph is organized.',
      'Every graph now carries a text description for screen readers: its type, axes, data sets and how many values each holds.',
      'Accessibility checks now run over every look (Notebook, Fluorescence, Bench classic) and the layout screen, and the backup reminder on the start screen is easier to read on light looks.',
    ],
  },
  {
    version: '0.43.0',
    date: '2026-12-16',
    notes: [
      'Free-form layouts snap to even spacing: drag an item between two others, or one usual space away from a neighbour, and the equal spaces show with their size in mm.',
      'Millimetre rulers along the top and left of a free-form page, with the chosen items shaded on them. Turn them off under Rulers and spacing.',
      'Resize only the plot area: click empty space inside the axes and drag a handle, or type the plot area’s width and height under Size. The labels keep their size and the graph grows around the plot, so plots line up across figures.',
      'Bold, italic, superscript and subscript in graph titles, axis titles, text labels and text on layouts: select the words and use the B, I, x² and x₂ buttons beside the field, or Ctrl+B, Ctrl+I, Ctrl+. and Ctrl+, (also while typing on the graph). IC₅₀, 10³ cells and E. coli come out right in every export.',
      'PDF exports embed italic and bold italic too, so styled words keep the graph’s typeface.',
    ],
  },
  {
    version: '0.42.0',
    date: '2026-12-16',
    notes: [
      "t tests now report Cohen's d and Hedges' g with 95% confidence intervals (dz for paired data, an average-variance d for Welch).",
      'One-way ANOVA adds omega squared and Cohen\'s f; repeated-measures ANOVA adds partial and generalized eta squared; two-way ANOVA adds partial eta and omega squared for each effect.',
      'Mann-Whitney and Wilcoxon results add the rank-biserial correlation.',
    ],
  },
  {
    version: '0.41.0',
    date: '2026-12-16',
    notes: [
      'Find and replace in a data table: press Ctrl+F (or Ctrl+H to replace), or right-click the table. Numbers match by value, so 1.50 finds 1.5, and Replace all is one step to undo.',
      'Decimal commas: where your browser\'s language writes two and a half as 2,5, typing or pasting 2,5 stores 2.5, and 1.234,5 is read as one thousand two hundred thirty-four and a half.',
      'Back up and restore: the start screen shows when you last backed up every project and how much room this browser gives LDGraph, and turns amber after two weeks without a backup. Restore from a backup (or open the backup .zip) adds its projects alongside yours without replacing anything.',
      'File, Export data tables as an Excel workbook: every table on its own sheet, ready for R, Python or a spreadsheet.',
      'Import data takes several files at once, one table (or more) from each.',
      'Examples open with tables named after the example instead of "Data 1".',
    ],
  },
  {
    version: '0.39.0',
    date: '2026-12-16',
    notes: [
      'Help is built in: press F1, or the ? button above the navigator, for short pages on every analysis, the table types, graphs and the ideas behind the tests (P values, confidence intervals, SD or SEM, multiple comparisons). Search finds pages by test name or by words like EC50. It works offline.',
      'About this test, on every results sheet, opens the page for that analysis with checks on your own data: for t tests, one-way ANOVA and one-sample tests, LDGraph tests whether the values look Gaussian (Shapiro-Wilk) and whether the SDs look alike (Brown-Forsythe), and suggests another test when they don\'t.',
      'Each help page states the defaults LDGraph uses and cites the published method.',
      'Go to (Ctrl+K) finds help pages too.',
    ],
  },
  {
    version: '0.38.0',
    date: '2026-12-16',
    notes: [
      'The toolbar always fits: when the window is too narrow for every button, Export and Install app move into a More menu instead of running off the edge.',
      'If a screen ever fails to draw, you now see a calm message with Reload LDGraph instead of a blank page. Your project is already saved in this browser, so reloading brings it back.',
      'Updates download less: LDGraph\'s own code is now separate from the libraries it uses, so after an update your browser fetches only what changed.',
      'Clearer for screen readers: the data table is announced as a grid, and the selected choice in Format graph has stronger contrast.',
      'Behind the scenes, every change is now tested in a real browser before it ships: every example and sample table is opened, every analysis is run, every graph style is drawn and exported, and the main screens pass an accessibility audit.',
    ],
  },
  {
    version: '0.37.0',
    date: '2026-12-16',
    notes: [
      'Curve fits now report profile-likelihood confidence intervals beside the symmetrical ones. They follow the shape of the fit, so they can be lopsided, and show infinity when the data do not bound a parameter.',
      'Half-life, tau and doubling-time intervals show a dash instead of a reversed range when the rate constant\'s interval includes zero.',
    ],
  },
  {
    version: '0.36.0',
    date: '2026-12-16',
    notes: [
      'Touch screens: a tap near a small part (a point, a thin line) picks it, resize handles are fingertip-sized, and dragging a title, legend or layout item no longer scrolls the page.',
      'On a free-form layout a finger on the empty page scrolls it; drag-box choosing is for a mouse or pen.',
      'Tab and Shift+Tab step through the items of a free-form layout, one stop per group.',
      'Screen readers hear what is chosen on a free-form layout, with its place and size, once a drag settles.',
    ],
  },
  {
    version: '0.35.0',
    date: '2026-12-16',
    notes: [
      'Free-form layouts: drag on the empty page to choose everything inside a box, or press Ctrl+A for every item.',
      'Group items with Ctrl+G (Ctrl+Shift+G ungroups) so they move and get chosen together, and lock an item so it can’t be moved or removed by accident.',
      'Hold Alt while dragging to drag copies and leave the originals in place. A small readout shows the position while moving and the size while resizing.',
      'Double-click a text item to type in it on the page, or double-click a graph to open it.',
      'Grid layouts: drag a panel onto another to swap them, and double-click a panel to open its graph.',
    ],
  },
  {
    version: '0.34.0',
    date: '2026-12-16',
    notes: [
      'Repeated-measures one-way ANOVA with missing values now fits a mixed-effects model (REML) instead of leaving out subjects with a blank, and its multiple comparisons use the model.',
    ],
  },
  {
    version: '0.33.0',
    date: '2026-12-16',
    notes: [
      'Drag the title, the legend, either axis title or the comparison brackets to move them on the graph. They snap back when you bring them near their usual place (hold Alt to place them freely), and stay in the same spot relative to the graph when you resize it.',
      'Type in place: double-click the title, an axis title, a legend entry or a text label (or select it and press F2). Enter keeps the text and Esc puts it back. Renaming a legend entry renames the data set.',
      'Arrow keys move a selected title, legend, axis title or text label a little; hold Shift to move it further.',
      'Put a moved label back from its right-click menu, or put them all back from Titles in Format graph.',
    ],
  },
  {
    version: '0.32.0',
    date: '2026-12-16',
    notes: [
      'Cox proportional hazards regression (Multiple variables tables): hazard ratios with CIs for several predictors at once, and the likelihood ratio test.',
      'Three-way ANOVA (Grouped tables): rows, columns and blocks of columns as the three factors, with Type III sums of squares for unequal cell sizes.',
    ],
  },
  {
    version: '0.31.0',
    date: '2026-12-16',
    notes: [
      'Resize a graph like a picture: click an empty part of it to show eight handles, then drag a corner or a side. A dashed outline and a readout show the new size in millimetres while you drag, and the change is one undo step.',
      'Corners keep the shape by default (hold Shift to switch for one drag), and widths snap to 85, 114 and 175 mm, the usual journal column widths. Hold Alt to drag freely.',
      'Text stays at its point size when you resize, so figures stay journal-ready. Choose Text: Scales under Size to have it grow and shrink with the graph instead.',
      'Size in Format graph has one-click journal widths, and the size under the graph names the column width it matches.',
    ],
  },
  {
    version: '0.30.0',
    date: '2026-12-16',
    notes: [
      'Multiple linear regression (Multiple variables tables): coefficients with CIs and P values, R squared, adjusted R squared and VIF.',
      'Simple and multiple logistic regression: odds ratios with CIs, the likelihood ratio test, and McFadden and Tjur R squared.',
      'Principal component analysis: eigenvalues, variance explained, loadings, eigenvectors and scores.',
      'Deming regression (XY tables) for comparing two methods when both are measured with error, with jackknife CIs.',
      'Fixed: Identify outliers listed outlier values with too few digits.',
    ],
  },
  {
    version: '0.29.0',
    date: '2026-12-16',
    notes: [
      'Click any part of a graph to select it: a data set, an axis, the title, the legend, a bracket, a fitted curve or a text box. Format graph jumps to its settings and says what is selected at the top. Hover shows each part’s name first.',
      'Click a selected data set again to pick one point. A small card shows its value and row, and Show in table takes you to that cell.',
      'With a part selected, Tab and Shift+Tab move to the next part, Enter or a double-click edits it, Esc steps back, and Delete hides it on this graph without touching your data.',
      'Change graph type from the right-click menu on a graph or on its name in the navigator, or from Graph type in Format graph, which now shows every type that fits the table with a small picture of each.',
    ],
  },
  {
    version: '0.28.0',
    date: '2026-12-16',
    notes: [
      'Linear regression has a Residuals tab with every residual and the runs test for deviation from a straight line; nonlinear fits report the runs test too.',
      'Row statistics (Grouped and XY tables): mean, SD, SEM and n of each row, per data set or across them.',
      'Survival curves with three or more groups add the log-rank test for trend.',
      'Two-way repeated-measures ANOVA reports the Geisser-Greenhouse epsilon and, unless you assume sphericity, corrects the P values.',
    ],
  },
  {
    version: '0.27.0',
    date: '2026-12-16',
    notes: [
      'Curve fits can show their 95% confidence band on the graph, like straight lines already could: tick Shade the 95% confidence band in Format graph.',
      'Tabs stay still: every sheet now has the same header, so switching between data, results and graphs no longer shifts the tabs. The data tab is labelled with the table name, and icons tell the tabs apart.',
      'The start screen and the app share one frame, so going Home and back no longer makes the logo, name or side panel jump.',
    ],
  },
  {
    version: '0.26.0',
    date: '2026-12-16',
    notes: [
      'Go to: press Ctrl+K (Cmd+K on a Mac), or the magnifier above the navigator, and type a few letters of any table, result, graph or layout to open it. Commands work too: try "save", "png" or "analyze". Letters can be skipped, so "ow an" finds One-way ANOVA.',
      'Help me choose, in the Analyze window: pick what you want to know in plain words, such as "Are the two groups different?", and the right analysis opens with the one thing to check before you run it.',
    ],
  },
  {
    version: '0.25.0',
    date: '2026-12-16',
    notes: [
      'Dates as X values: type or paste dates (2024-03-15, 3/15/2024 or 15 Mar 2024, with a time if you like) into an XY table, or pick Dates under X values above the table. Graphs get a calendar axis with ticks on whole days, weeks, months or years.',
      'CSV and Excel files with a first column of dates open as XY tables with dates, spreadsheet date numbers included.',
      'Analyses read dates as days, so a fitted slope is per day.',
    ],
  },
  {
    version: '0.24.0',
    date: '2026-12-16',
    notes: [
      'Big tables are quick: a table with 60,000 rows opens in a fraction of a second instead of about ten, and typing in it no longer pauses.',
      'Move around big tables from the keyboard: Ctrl+Down and Ctrl+Up jump to the end or start of the values in a column, Page Down and Page Up move a screenful, and Ctrl+End goes to the last value.',
      'Free-form layouts: choose Free-form under Arrangement to place graphs anywhere on the page and resize them, add text and pictures (PNG or JPEG), and align or space items evenly. Items snap to the page, to each other and to whole millimetres, and panel letters follow reading order. Your grid stays as it was if you switch back.',
    ],
  },
  {
    version: '0.23.0',
    date: '2026-12-16',
    notes: [
      'Run an analysis on other tables: right-click it and choose Run on other tables, then pick one table or every table of the same kind. Each copy keeps the same settings and shows up under its own table.',
      'Turn results into data: right-click a results table and choose Make a data table, to graph or analyze the numbers further. The new table is a copy and doesn\'t change when the results do.',
      'Export every graph at once: Picture, Every graph in one zip, in PNG, SVG, PDF or TIFF.',
    ],
  },
  {
    version: '0.22.0',
    date: '2026-12-16',
    notes: [
      'Open Excel workbooks (.xlsx): each sheet with numbers becomes a data table, named after the sheet. A first column titled like Time, Dose or Concentration makes an XY table; otherwise each column is a group. Open makes a new project, and File, Import data adds the sheets to the open one. The file never leaves your computer.',
    ],
  },
  {
    version: '0.21.0',
    date: '2026-12-16',
    notes: [
      'XY graphs can draw any data set against a second Y axis on the right: tick Right axis next to it under Data sets.',
      'Break the Y axis to leave out an empty stretch of values, so one tall column doesn\'t flatten the rest.',
      'Forest plots for Column tables: each column\'s mean and 95% CI on its own line, with the numbers alongside and a line of no effect.',
      'Put your own text on a graph, with an arrow if you like. Drag text or an arrow\'s tip to move it, or right-click the graph and choose Add text here.',
      'Bars can be hatched, cross-hatched or dotted, so they still tell apart in black and white.',
      'Reuse a look: Match the look of another graph at the top of Format graph, or Copy format and Paste format from the right-click menu.',
      'The Examples window keeps one size as you move between examples, and its previews are titled with the example\'s name.',
      'Home: the new Home button, or the logo, shows the start screen while your project stays open. Continue (or Esc) takes you straight back. File, New project now opens the start screen too, with every table type and the examples.',
    ],
  },
  {
    version: '0.20.0',
    date: '2026-12-16',
    notes: [
      'New graph types: violin plots and before-after (paired) plots for Column tables, and stacked bars for Grouped tables. Find them under Style in Format graph, in New graph, or by right-clicking a graph.',
      'Survival graphs can show the number at risk under the X axis.',
      'A fitted line can show its equation and R² on the graph, and a linear regression line can shade its 95% confidence band.',
      'Axis numbers can be written with thousands separators (12,500) or in scientific notation (1.25×10⁴).',
      'Export a graph or layout as a vector PDF (text stays text) or a 600 dpi TIFF, as well as SVG and PNG, from the Picture button or the right-click menu.',
    ],
  },
  {
    version: '0.19.0',
    date: '2026-12-16',
    notes: [
      "Contingency tables: McNemar's test for paired data, the chi-square test for trend across ordered rows, sensitivity, specificity and predictive values with exact CIs, and each row's proportion with its Clopper-Pearson CI.",
      'Chi-square goodness of fit: compare observed counts with equal or entered expected counts or percents.',
      'Multiple t tests can now run a Mann-Whitney test in each row instead.',
    ],
  },
  {
    version: '0.18.2',
    date: '2026-12-16',
    notes: [
      'Navigator sections (Data Tables, Info, Results, Graphs, Layouts) fold away: click a heading to collapse or expand it. The navigator remembers your choice.',
    ],
  },
  {
    version: '0.18.1',
    date: '2026-12-16',
    notes: [
      'Keyboard shortcuts: press Ctrl+/ (⌘/ on a Mac) or ? for every shortcut in one sheet, with a search box. It is also in About and what\'s new, and in the navigator\'s section menus.',
      'On a phone or tablet, graphs and layouts open zoomed to fit and keep a usable height, and long right-click menus scroll instead of running off the screen.',
    ],
  },
  {
    version: '0.18.0',
    date: '2026-12-16',
    notes: [
      'Histogram graph: pick Histogram in New graph or in the graph style, with an automatic or chosen bin width.',
      'Identify outliers: the Grubbs test, repeated until no outlier is left, with the steps and a cleaned copy of the data.',
      'ROC curve: area under the curve with its CI and P value, and sensitivity, specificity (exact CIs) and likelihood ratio at every cutoff.',
      'Bland-Altman method comparison: bias, its CI and the 95% limits of agreement, with the difference and average of every pair.',
    ],
  },
  {
    version: '0.17.0',
    date: '2026-12-16',
    notes: [
      'Right-click any part of a graph: a data set or point (color, marker shape, open markers, hide, exclude this value), an axis (log scale, start at zero, tick spacing, range, title), the legend (move it above the graph), a significance bracket (hide this pair, P values or stars), a fitted curve or the title.',
      'Format graph has a Data sets section to pick each one\'s color and marker shape, and new Y tick spacing, log Y and X range options.',
      'Zoom stays inside the app. Ctrl+scroll, a trackpad pinch, or Ctrl and plus, minus or 0 zoom a graph or layout around the pointer, with a zoom control and Fit in the corner. Hold Space or the middle button to drag it around. Anywhere else they make the whole interface bigger or smaller.',
      'Graph parts can be reached with the keyboard: click the graph, use the arrow keys, then Shift+F10 for that part\'s menu.',
      'Right-click menus have a lighter, cleaner look.',
    ],
  },
  {
    version: '0.16.0',
    date: '2026-12-16',
    notes: [
      'Compare curve fits: a nonlinear fit can now test whether data sets share a parameter (such as one logEC50 for all) or one curve fits them all, with an extra sum-of-squares F test and AICc.',
      'Linear regression with two or more data sets now tests whether the slopes differ and, if not, whether the intercepts do, on a new Compare lines tab.',
      'Survival: the log-rank hazard ratio now has its 95% confidence interval.',
      'Report (in the Export group): print or save as PDF every data table with its graphs and results in one document, save it as a web page, or put every result in one Excel workbook.',
    ],
  },
  {
    version: '0.15.1',
    date: '2026-12-16',
    notes: [
      'Fixed styles that were not applied: the New graph dialog previews, excluded values in the data table, and the results export buttons look right again.',
    ],
  },
  {
    version: '0.15.0',
    date: '2026-12-16',
    notes: [
      'One sample t test and Wilcoxon signed-rank test: compare each data set with a hypothetical value, such as 100%.',
      "One-way ANOVA without assuming equal SDs: Welch's and the Brown-Forsythe ANOVA, with Games-Howell or Dunnett's T3 comparisons.",
      'Frequency distribution: counts, percents or fractions in each bin, optionally cumulative, with an automatic or chosen bin width.',
      'Transform and Normalize (under Data processing in Analyze) make a new data table: log, square root, reciprocal and more, or each data set rescaled from 0% to 100%.',
    ],
  },
  {
    version: '0.14.0',
    date: '2026-12-16',
    notes: [
      'Duplicate any sheet from its right-click menu. On a data table, "Duplicate with results and graphs" copies the whole family, linked to the copy, and "Same analyses on new data" does the same with an empty table, ready for the next experiment.',
      'Move sheets up and down from the right-click menu, export a data table as CSV, and export or print results from their right-click menu.',
    ],
  },
  {
    version: '0.13.1',
    date: '2026-12-16',
    notes: [
      'Export results: the Export button on a results sheet saves an Excel workbook (one sheet per results tab) or a CSV file, or prints a clean page you can save as PDF. Ctrl+P on a results sheet prints just the results.',
    ],
  },
  {
    version: '0.13.0',
    date: '2026-12-16',
    notes: [
      'Exclude values: right-click a value, a column or a selection and choose Exclude. Excluded values stay in the table in grey italics, struck through, and are left out of every analysis and graph. Results say how many were excluded, and .pzfx files keep exclusions both ways.',
      'Insert and delete rows, insert, move and delete data sets, and sort rows by any column, from the right-click menu on a cell, a column letter or a row number.',
      'Fill down (Ctrl+D), fill a series by a step (1, 2, 3…) or a factor (0.1, 1, 10…), paste transposed, and change the number of replicates on an existing table.',
    ],
  },
  {
    version: '0.12.0',
    date: '2026-12-16',
    notes: [
      "The navigator can group each data table's results and graphs under it. Collapse a table to hide them, or switch back to separate lists with the buttons next to the project name.",
      'Folders for data tables: make one with the folder button by Data Tables, then drag tables into it or right-click a table and choose Move to folder.',
      'Drag the right edge of the navigator to make it wider, so long names fit. Double-click the edge to reset it.',
    ],
  },
  {
    version: '0.11.1',
    date: '2026-12-16',
    notes: [
      'New graph opens a dialog: pick the data table, then a graph type, each previewed with your own data. Change the style later in Format graph.',
    ],
  },
  {
    version: '0.11.0',
    date: '2026-12-16',
    notes: [
      "Right-click menus everywhere: sheets in the navigator, data cells, results, graphs and layout panels. Press Shift+F10 or the Menu key to open one from the keyboard, or touch and hold on a tablet. Text boxes keep your browser's menu for spelling and paste, and Shift+right-click always shows it.",
      'Copy a graph or a whole layout as a picture (Ctrl+Shift+C) and paste it straight into slides or a document.',
      'Copy a results table so it pastes cell by cell into a spreadsheet, or copy a single value.',
      'Layouts can be deleted, and panels can be swapped. Rename a sheet with F2 and delete it with Del in the navigator. Ctrl+X cuts and Ctrl+A selects all in a data table.',
    ],
  },
  {
    version: '0.10.1',
    date: '2026-12-16',
    notes: [
      'With "Start the Y axis at zero" on, error bars that dip below zero no longer pull the axis negative; they stop at the axis.',
      'Crowded category labels stand upright, and shrink if they still touch.',
    ],
  },
  {
    version: '0.10.0',
    date: '2026-12-16',
    notes: [
      'Repeated-measures two-way ANOVA: subjects measured in every row, in every column, or in every cell. Subjects with a blank cell are left out.',
      "Two-way ANOVA lets you choose what to compare (columns within each row, rows within each column, main column or row means, or every cell) and the test: Tukey, Dunnett against a control, Bonferroni, Šídák, Holm-Šídák or Fisher's LSD.",
      'The Analyze dialog keeps one size as you switch analyses, the selected analysis keeps its color on hover, and a leftover duplicate options section under one-way ANOVA is gone.',
    ],
  },
  {
    version: '0.9.0',
    date: '2026-12-16',
    notes: [
      'Layouts: arrange several graphs on one page in a grid, with panel letters, at a journal column width. They stay linked to the data and export as one SVG or PNG.',
      'More graph formatting: set the Y axis range, text size and marker size, and turn the legend off.',
    ],
  },
  {
    version: '0.8.0',
    date: '2026-12-16',
    notes: [
      "One-way ANOVA lets you choose the multiple comparisons: Tukey, Bonferroni, Šídák, Holm-Šídák or Fisher's LSD for every pair, or Dunnett and the others against a control column.",
      'Repeated-measures one-way ANOVA, with the Geisser-Greenhouse correction unless you assume sphericity.',
      'Eight more curve-fit equations: five-parameter asymmetric dose-response, specific binding with Hill slope, total binding, two phase decay and association, Boltzmann sigmoid, power series and cubic.',
    ],
  },
  {
    version: '0.7.0',
    date: '2026-12-16',
    notes: [
      'Enter XY, Column and Grouped tables as summary data: mean with SD, SEM or %CV (with or without n), or mean with error values or limits. Choose this when you create the table.',
      't tests, one-way and two-way ANOVA, multiple t tests and curve fits work from mean, SD and n, and give the same results as the raw values would.',
    ],
  },
  {
    version: '0.6.0',
    date: '2026-12-16',
    notes: [
      'Importing data tables now brings in every table type, including Multiple variables and Nested tables.',
      'Tables entered as mean with SD, SEM or CV are listed as not imported yet, so nothing is left out silently.',
    ],
  },
  {
    version: '0.5.0',
    date: '2026-12-16',
    notes: [
      'Every table type is here: Grouped, Contingency, Survival, Parts of whole, Multiple variables and Nested, each with sample data.',
      'Two-way ANOVA with Šídák or Tukey comparisons, and multiple t tests with Holm-Šídák or false discovery rate.',
      'Kaplan-Meier survival curves with log-rank and Gehan-Breslow-Wilcoxon tests and hazard ratios.',
      "Chi-square and Fisher's exact tests with relative risk and odds ratio; fraction of total with pie and donut charts.",
      'Nested t test and nested one-way ANOVA (mixed model), and correlation matrices.',
    ],
  },
  {
    version: '0.4.0',
    date: '2026-12-16',
    notes: [
      'Nonlinear regression: dose-response (EC50 and IC50), exponential decay and growth, Michaelis-Menten, Gaussian and more, drawn on the graph.',
      'Interpolate unknowns from a standard curve.',
      'Rank tests: Mann-Whitney, Wilcoxon, Kruskal-Wallis and Friedman, with Dunn multiple comparisons.',
      'Normality and lognormality tests, correlation (Pearson and Spearman), and area under the curve.',
    ],
  },
  {
    version: '0.3.0',
    date: '2026-12-16',
    notes: [
      'Examples: open real, openly licensed data from published research to try LDGraph. Find them in the toolbar or when you start a new table.',
      'Each example keeps credit to its authors, with its license and a link to the original file.',
      'XY graphs can use a logarithmic X axis. It turns on by itself for data like dose-response series.',
    ],
  },
  {
    version: '0.2.0',
    date: '2026-12-16',
    notes: [
      'Install LDGraph as an app. It works offline and opens .ldgraph and .pzfx files from your computer.',
      'Updates install themselves at a quiet moment, and your project and undo history come back as they were.',
      'Four looks to choose from under Look, including a dark mode.',
      'Long group names on graphs wrap onto two lines instead of rotating.',
    ],
  },
  {
    version: '0.1.0',
    date: '2026-12-16',
    notes: [
      'Column and XY data tables, t tests, one-way ANOVA with Tukey, linear regression, and publication graphs.',
      'Export and import data tables as .pzfx.',
    ],
  },
];
