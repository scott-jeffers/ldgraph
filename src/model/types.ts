export type Cell = number | null;

/** How Y values are entered: raw replicates, or a summary (see model/summary.ts). */
export type YFormat = 'replicates' | 'sdn' | 'semn' | 'cvn' | 'sd' | 'sem' | 'cv' | 'pm' | 'ul';

export type TableKind = 'xy' | 'column' | 'grouped' | 'contingency' | 'survival' | 'parts' | 'multi' | 'nested';

export interface DataSet {
  id: string;
  title: string;
  /** values[row][replicate] */
  values: Cell[][];
  /**
   * Excluded values, excluded[row][replicate] = true. They stay in the table (drawn
   * italic and struck through) but are left out of every analysis and graph.
   * Absent or short rows mean nothing excluded.
   */
  excluded?: boolean[][];
  /**
   * A category column (Multiple variables tables): the cells hold 1, 2, 3… and these are their
   * labels, so values[r][0] = 2 shows as levels[1]. Older versions see the codes as numbers.
   */
  levels?: string[];
}

export interface DataTable {
  id: string;
  name: string;
  kind: TableKind;
  /** Y replicates per row (side-by-side subcolumns). Column tables always use 1. */
  replicates: number;
  xTitle: string;
  /** X values (XY and Survival tables). */
  x: Cell[];
  /** XY tables: the ± error of each X value, drawn as horizontal error bars. Absent means no X error column. */
  xErr?: Cell[];
  /** XY tables: X values are dates (or dates and times), stored as days since 1 Jan 1970 UTC. */
  xDate?: 'date' | 'datetime';
  /** Row titles (Grouped, Contingency and Parts of whole tables). */
  rowTitles?: string[];
  /**
   * Formulas typed into cells ("=AVERAGE(B1:D1)"), by "<data set id>:<row>:<replicate>" or "x:<row>:0" / "xe:<row>:0".
   * Each cell also keeps the last value its formula gave, in the usual arrays above.
   */
  formulas?: Record<string, string>;
  datasets: DataSet[];
  /** Summary formats keep [mean, error, n] (or similar) in each row's subcolumns; replicates is then the subcolumn count. */
  yFormat?: YFormat;
  /** Where the data came from, when it was opened from the Examples gallery. Kept so credit travels with the data. */
  credit?: TableCredit;
  /** How the data table is shown, as in a spreadsheet. Display only: values, analyses and graphs never change. */
  grid?: GridView;
}

/** Column keys: "t" row titles, "x" X, "xe" X error, or a data set id. */
export interface GridView {
  /** Column widths in pixels, by column key (data set subcolumns as "<id>:<replicate>"). */
  widths?: Record<string, number>;
  /** How numbers are written, by column key. */
  formats?: Record<string, NumberFormat>;
  /** Hidden columns, by column key. */
  hiddenCols?: string[];
  /** Hidden rows, counting from 0. */
  hiddenRows?: number[];
  /** Keep the first column in view when scrolling sideways. */
  freezeFirst?: boolean;
  /** Notes on cells, by "<column key>:<row>:<replicate>". */
  notes?: Record<string, string>;
  /** Row filters by column width key: only rows that pass every filter are drawn. */
  filters?: Record<string, ColumnFilter>;
}

/** Show only rows whose value in the column is one of `values` (as written), or within min to max. */
export interface ColumnFilter {
  values?: string[];
  min?: number | null;
  max?: number | null;
}

export interface NumberFormat {
  kind: 'general' | 'fixed' | 'percent' | 'scientific' | 'thousands';
  /** Digits after the decimal point. */
  decimals?: number;
}

export interface TableCredit {
  example: string;
  author: string;
  license: string;
  /** Bundled license text, relative to the app's base URL. */
  licenseFile: string;
  sourceUrl: string;
}

export type AnalysisType =
  | 'descriptive'
  | 'ttest'
  | 'anova1'
  | 'linreg'
  | 'normality'
  | 'nonparam'
  | 'correlation'
  | 'auc'
  | 'nonlin'
  | 'interpolate'
  | 'anova2'
  | 'multit'
  | 'survival'
  | 'contingency'
  | 'fraction'
  | 'nested'
  | 'onesample'
  | 'frequency'
  /** Data processing: these make a new data table instead of a results sheet. */
  | 'transform'
  | 'normalize'
  | 'outliers'
  | 'roc'
  | 'blandaltman'
  | 'gof'
  | 'padjust'
  | 'rowstats'
  | 'multireg'
  | 'logistic'
  | 'poisson'
  | 'glm'
  | 'cluster'
  | 'doe' | 'spc' | 'gaugerr' | 'stability'
  | 'pca'
  | 'deming'
  | 'cox'
  | 'anova3'
  | 'equivalence'
  | 'distfit'
  | 'kappa'
  | 'cmh';

export interface AnalysisOptions {
  /** Equivalence test (TOST): the bounds on the difference (B minus A). */
  eqLow?: number;
  eqHigh?: number;
  /** Distribution fits: the proportion of the population the tolerance interval covers (0.95 = 95%). */
  tolCoverage?: number;
  /** Cohen's kappa for ordered categories: linear or quadratic weights. */
  kappaWeights?: 'none' | 'linear' | 'quadratic';
  tKind?: 'unpaired' | 'welch' | 'paired';
  /** Multiple comparisons per row: Mann-Whitney tests instead of t tests. */
  multiNonparam?: boolean;
  /** Row statistics: each data set's replicates, or all chosen data sets together. */
  rowScope?: 'each' | 'all';
  /** Regression on a Multiple variables table: the outcome variable's data set id. */
  yVar?: string;
  /** Count regression: Poisson, quasi-Poisson (SEs scaled by dispersion) or negative binomial. */
  countModel?: 'poisson' | 'quasi' | 'negbin';
  /** Designed experiments: data set ids of the factors (default: columns with five or fewer values), the model, and the profiler's goals and settings. */
  doeFactors?: string[];
  doeModel?: 'auto' | 'linear' | 'interactions' | 'quadratic';
  doeGoals?: Record<string, { goal: 'maximize' | 'minimize' | 'target' | 'none'; low: number; high: number; target?: number; weight?: number }>;
  /** Profiler settings in coded units, one per factor. */
  doeAt?: number[];
  /** Control charts: values per subgroup (1 = individuals), chart, run rules, and specification limits for capability. */
  spcSubgroup?: number;
  spcChart?: 'auto' | 'imr' | 'xbarr' | 'xbars';
  spcRules?: 'limits' | 'we' | 'nelson';
  specLSL?: number;
  specUSL?: number;
  specTarget?: number;
  /** Gauge R&R: the part and operator columns (ids), and the tolerance (USL − LSL) for % of tolerance. yVar is the measurement. */
  grrPart?: string;
  grrOperator?: string;
  grrTolerance?: number;
  /** Stability: the acceptance criteria (one or both). */
  stabLower?: number;
  stabUpper?: number;
  /** Cluster analysis: hierarchical (default) or k-means, the linkage, the number of clusters (default: best silhouette) and z-scoring. */
  clusterMethod?: 'hierarchical' | 'kmeans';
  linkage?: 'ward' | 'average' | 'complete' | 'single';
  clusterK?: number;
  clusterStandardize?: boolean;
  /** General linear model: data set ids treated as factors (default: the text columns). */
  glmFactors?: string[];
  /** General linear model: which two-way interactions to include. */
  glmInteractions?: 'none' | 'factors' | 'all';
  /** Count regression: data set id of the exposure (time, area, volume) each count was taken over. */
  exposureVar?: string;
  /** Deming regression: ratio of the Y to the X error variance. */
  demingRatio?: number;
  /** Survival: comma-separated times at which to report the survival fraction. */
  survTimes?: string;
  /** Cox regression: data set ids of the time and the event (1/0) variables. */
  timeVar?: string;
  /** Three-way ANOVA: levels of the third factor (blocks of data sets). */
  levels3?: number;
  eventVar?: string;
  /** Rank tests: matched rows (Wilcoxon, Friedman) instead of independent groups (Mann-Whitney, Kruskal-Wallis). */
  paired?: boolean;
  /** Normality tests on log-transformed values (lognormality). */
  logValues?: boolean;
  corrKind?: 'pearson' | 'spearman' | 'kendall';
  /** Area under curve baseline. */
  baseline?: number;
  /** Nonlinear regression and interpolation model. */
  model?: import('../stats/nonlinear').ModelId;
  /** Take log10 of X before fitting (X entered as concentrations). */
  logX?: boolean;
  /** Multiple t tests: how to correct for multiple comparisons. */
  correction?: 'holm-sidak' | 'fdr';
  /** 2×2 contingency tables: Fisher's exact test (default) or chi-square. */
  contTest?: 'fisher' | 'chisq' | 'mcnemar';
  /** 2×2 tables: also report sensitivity, specificity and predictive values. */
  diagnostic?: boolean;
  yates?: boolean;
  /** One-way ANOVA: multiple comparisons test, which pairs, and the control data set (index among those analyzed). */
  postHoc?: import('../stats/posthoc').PostHocMethod;
  family?: import('../stats/posthoc').CompareFamily;
  control?: number;
  /** Repeated measures: assume sphericity instead of the Geisser-Greenhouse correction. */
  sphericity?: boolean;
  /** Two-way ANOVA: repeated measures layout, which means to compare, and whether to compare with a control. */
  rm2?: 'none' | 'rows' | 'cols' | 'both';
  family2?: 'withinRows' | 'withinCols' | 'mainCols' | 'mainRows' | 'allCells';
  vsControl?: boolean;
  /** One-way ANOVA: don't assume equal SDs (Welch and Brown-Forsythe tests). */
  unequalVar?: boolean;
  /** One-sample tests: the hypothetical value, and which tests to run. */
  mu?: number;
  oneTest?: 't' | 'wilcoxon' | 'both';
  /** Frequency distribution: bin width (absent for automatic), first bin start, what to tabulate. */
  binWidth?: number;
  binStart?: number;
  freqAs?: 'count' | 'percent' | 'fraction';
  cumulative?: boolean;
  /** Nonlinear regression: compare data sets. 'oneCurve' asks whether one curve fits all; a parameter name asks whether it differs. */
  compareFit?: string;
  /** Curve fits: least squares, robust (Lorentzian) or least squares after ROUT outlier removal. */
  fitMethod?: 'ls' | 'robust' | 'rout';
  /** ROUT false discovery rate Q, in percent (default 1). */
  routQ?: number;
  /** Curve fits: weighting by 1/|Y| or 1/Y². */
  fitWeight?: 'none' | 'y' | 'y2';
  /** Curve fits: parameters held at a constant value, by name. */
  fixedParams?: Record<string, number>;
  /** Curve fits: the user-defined equation (model 'custom'). */
  customEq?: string;
  /** Curve fits: initial values for the user-defined equation's parameters, by name. */
  customInit?: Record<string, number>;
  /** Grubbs outlier test: significance level and whether to repeat after removing one. */
  outlierAlpha?: number;
  outlierIterate?: boolean;
}

export interface Analysis {
  id: string;
  name: string;
  type: AnalysisType;
  tableId: string;
  datasetIds: string[];
  options: AnalysisOptions;
}

export type ColumnGraphStyle =
  | 'scatter'
  | 'bar'
  | 'hbar'
  | 'box'
  | 'histogram'
  | 'violin'
  | 'before-after'
  | 'stacked'
  | 'forest'
  | 'heatmap'
  | 'bubble'
  | 'volcano'
  | 'splom'
  | 'parallel'
  | 'cellplot'
  | 'ternary'
  | 'scatter3d'
  | 'contour'
  | 'map';

/** Which variables of a Multiple variables table a many-variable graph uses, by data set index. */
export interface MultiPick {
  /** Scatterplot matrix, parallel coordinates and cell plot: the variables shown (default: every number variable). */
  vars?: number[];
  /** Color rows by this variable's values (a text category column, or numbers with few values). */
  group?: number | null;
  /** Ternary (three parts), 3D scatter (X, Y, Z) and contour (X, Y and the Z that is shaded). */
  x?: number;
  y?: number;
  z?: number;
  /** 3D scatter: turn about the vertical axis and tilt, in degrees. */
  yaw?: number;
  pitch?: number;
  /** Cell plot: reorder rows and columns by hierarchical clustering (Ward, z-scores) and draw the dendrograms. */
  cluster?: boolean;
  /** Contour: how many shaded bands. Default 8. */
  bands?: number;
  /** Contour: mark each data row with a dot (default true; off for a grid of predictions). */
  points?: boolean;
  /** Maps: the column of place names and the value that shades each place. */
  region?: number;
  value?: number;
  map?: 'us' | 'world';
}
export type XYGraphStyle = 'points' | 'points-line' | 'area';
export type PartsGraphStyle = 'pie' | 'donut';
export type ErrorBarKind = 'sd' | 'sem' | 'ci95' | 'none';
export type PaletteName = 'stain' | 'mono' | 'contrast' | 'harbor' | 'field' | 'ember' | 'blues' | 'rose' | 'greens' | 'greys';

/** One row of a results table, picked to be graphed: kept by its English tab, section and row names. */
export interface ResultsPick {
  analysisId: string;
  tab: string;
  section: string;
  row: string;
}

export interface GraphOptions {
  style: ColumnGraphStyle | XYGraphStyle | PartsGraphStyle;
  errorBar: ErrorBarKind;
  showPoints: boolean;
  title: string;
  xTitle: string;
  yTitle: string;
  palette: PaletteName;
  /** Analysis whose pairwise comparisons are drawn as brackets. */
  comparisonsFrom: string | null;
  showNs: boolean;
  /** Fit line from a linear regression analysis (XY graphs). */
  fitFrom: string | null;
  widthMm: number;
  heightMm: number;
  yFromZero: boolean;
  /** Logarithmic (base 10) X axis, for dose-response and other data spanning decades. XY graphs only. */
  xLog?: boolean;
  /** Y axis range typed by the person; null or absent means automatic. */
  yMin?: number | null;
  yMax?: number | null;
  /** Tick label size in points (axis titles are one point larger). Default 8. */
  fontPt?: number;
  /** Graph title size in points; absent means a little larger than the axis titles. */
  titlePt?: number;
  /** Typeface for every word on the graph (see graph/fonts.ts). Absent means Arial. */
  fontFamily?: import('../graph/fonts').FontId;
  /** Marker size relative to the automatic size. Default 1. */
  markerScale?: number;
  /** Show the legend when there are several data sets. Default true. */
  legend?: boolean;
  /** Where the legend sits: right of the plot (default) or in a row above it. */
  legendPos?: 'right' | 'top';
  /** Histogram bin width; automatic when unset. */
  binWidth?: number;
  /** Per-data-set overrides, keyed by data set id. */
  series?: Record<string, SeriesStyle>;
  /** Line thickness for connecting lines and fitted curves, in points. Absent: 1.1 pt. */
  lineWidth?: number;
  /** Line pattern for connecting lines and fitted curves. Absent: solid. */
  lineDash?: LineDash;
  /** Error bar thickness, in points. Absent: 0.8 pt. */
  errorWidth?: number;
  /** Error bar cap width, in points (0 = no caps). Absent: sized to the graph. */
  capWidth?: number;
  /** XY graphs: draw the connecting line as well as a fitted curve (by default a fit replaces it). */
  lineWithFit?: boolean;
  /** Pattern of the connecting line when it is drawn with a fitted curve. Absent: dashed. */
  lineWithFitDash?: LineDash;
  /**
   * Single values hidden on this graph only (still analyzed), as "dataSetId:row:replicate".
   * Different from excluding a value, which leaves it out of analyses too.
   */
  hiddenPoints?: string[];
  /** Excluded values are drawn faded with a dashed ring (default). False leaves them off the graph. */
  showExcluded?: boolean;
  /** Logarithmic (base 10) Y axis. Falls back to linear if any value is zero or below. */
  yLog?: boolean;
  /** Distance between Y ticks; null or absent means automatic. */
  yStep?: number | null;
  /** X axis range and tick distance for XY graphs; null or absent means automatic. */
  xMin?: number | null;
  xMax?: number | null;
  xStep?: number | null;
  /** Ticks typed by the person: exact positions, optional labels (any text) and minor ticks between them. */
  yTicks?: number[] | null;
  yTickLabels?: string[] | null;
  yMinor?: number;
  xTicks?: number[] | null;
  xTickLabels?: string[] | null;
  xMinor?: number;
  /** Category axes (column graphs): labels shown under each group instead of the data set titles, by data set id. */
  xLabels?: Record<string, string>;
  /** Comparison brackets the person hid, as "a-b" data set index pairs. */
  hiddenPairs?: string[];
  /** Label brackets with stars (default) or the P value. */
  pLabel?: 'stars' | 'p';
  /** How axis tick numbers are written: automatic, with thousands separators, or in scientific notation. */
  numFormat?: 'auto' | 'thousands' | 'sci';
  /** Survival graphs: a table of how many subjects are still at risk under the X axis. */
  atRisk?: boolean;
  /** XY graphs with a fit: shade the 95% confidence band of the fitted line. */
  fitBand?: boolean;
  /** A dashed line across the plot at Y = 0 (estimation plots of a difference). */
  zeroLine?: boolean;
  /** A graph of results: it draws this row of an analysis's results instead of its table's data. */
  fromResults?: ResultsPick;
  /** XY graphs with a fit: write the equation and R² on the graph. */
  fitEquation?: boolean;
  /** Title of the right-hand Y axis, used when a data set is drawn against it (XY graphs). */
  y2Title?: string;
  /** A break in the Y axis: values between `from` and `to` are left out, and the lower part gets `lowerShare` of the height. */
  yBreak?: { from: number; to: number; lowerShare?: number } | null;
  /** Bubble plots (Multiple variables tables): which variables give X, Y and bubble area, by data set index. */
  bubble?: {
    x: number;
    y: number;
    size: number;
    /** A time variable: the plot shows one time at a time and can play through them. */
    time?: number | null;
    /** The time shown (exported pictures show this one). Absent: the first. */
    at?: number | null;
    /** Color bubbles by this variable's values. */
    color?: number | null;
  };
  /** Scatterplot matrix, parallel coordinates, cell plot, ternary, 3D scatter, contour and maps. */
  multi?: MultiPick;
  /** Axis title size in points. Default: a point larger than the text size. */
  labelPt?: number;
  /** Bold, italic and color for each kind of text: the title, each axis title, tick labels and the legend. */
  textLook?: Partial<Record<TextPart, TextLook>>;
  /** Axis lines, ticks, gridlines, a frame round the plot and its background color. */
  axisLook?: AxisLook;
  /** Legend text size (points), columns beside the plot (1 to 4) and a box round it. */
  legendLook?: { pt?: number; columns?: number; frame?: boolean };
  /** Single points with their own color, shape or label, keyed like hiddenPoints ("dataSetId:row:replicate", or "dataSetId:row" for a mean). */
  pointLook?: Record<string, PointLook>;
  /** Volcano plots (Multiple variables tables): the effect and P value variables by data set index, and the cut-offs that mark a change as notable. */
  volcano?: { fc: number; p: number; fcCut: number; pCut: number };
  /** XY graphs of tables with an X error column: draw the horizontal error bars. Default true. */
  xErrorBars?: boolean;
  /** Heatmaps: write each cell's value inside it. */
  cellValues?: boolean;
  /** Forest plots: write each row's estimate and interval at the right. Default true. */
  forestValues?: boolean;
  /** Forest plots: where the vertical reference line sits (0 for differences, 1 for ratios). */
  refLine?: number | null;
  /** Forest plots of Contingency tables: odds ratios (default) or relative risks. */
  ratio?: 'or' | 'rr';
  /** Labels dragged from their usual place, as [dx, dy] fractions of the graph's width and height. */
  moved?: Partial<Record<MovablePart, [number, number]>>;
  /** Legend entries dragged on their own inside the legend, by entry ("i0" data set, "r0" row), as graph fractions. */
  legendMoved?: Record<string, [number, number]>;
  /** Free text placed on the graph, optionally with an arrow. Positions are fractions of the graph's width and height. */
  notes?: GraphNote[];
  /**
   * A step between the table and the graph: the graph reads its table as this table type
   * (see model/convert.ts), e.g. an XY table drawn as bars of the mean at each X. The table
   * itself is not changed. Absent or null means the graph reads the table as it is.
   */
  view?: { kind: TableKind; opts?: import('./convert').ConvertOptions } | null;
}

/** Parts of a graph that can be dragged to a new place. */
export type MovablePart = 'title' | 'legend' | 'xTitle' | 'yTitle' | 'brackets' | 'y2Title' | 'equation' | 'atRisk' | 'rowLabels' | 'values';

/** A text label placed on a graph by the person. */
export interface GraphNote {
  id: string;
  text: string;
  x: number;
  y: number;
  /** Where the arrow points, as fractions of the graph's width and height; no arrow when absent. */
  arrow?: { x: number; y: number };
  bold?: boolean;
}

/** How one data set is drawn, when it differs from the palette's defaults. */
/** How one kind of text on a graph looks, beyond its size. Absent fields keep the usual look. */
/** How the axes and plot area look. Absent fields keep the defaults (thin black axes, ticks out, no grid, no frame). */
/** One point's own look, on one graph. */
export interface PointLook {
  /** #rrggbb. */
  color?: string;
  shape?: 'circle' | 'square' | 'triangle' | 'diamond' | 'triangle-down' | 'hexagon';
  /** A short label drawn beside the point. */
  label?: string;
}

export interface AxisLook {
  /** Axis line and tick thickness in points (default 0.8). */
  width?: number;
  /** Axis line, tick and frame color, #rrggbb. */
  color?: string;
  /** Tick marks point out of the plot (default), into it, across the axis, or are left off. */
  ticks?: 'out' | 'in' | 'cross' | 'none';
  /** Light lines across the plot at each Y tick. */
  grid?: boolean;
  /** Light lines up the plot at each X tick (graphs with a number X axis). */
  xGrid?: boolean;
  /** A box round the whole plot area. */
  frame?: boolean;
  /** Plot area fill, #rrggbb. */
  background?: string;
}

export interface TextLook {
  bold?: boolean;
  italic?: boolean;
  /** A #rrggbb color; black when absent. */
  color?: string;
}
/** The kinds of text a graph styles on their own. */
export type TextPart = 'title' | 'xTitle' | 'yTitle' | 'ticks' | 'legend';

export interface SeriesStyle {
  /** A color from one of the validated palettes. */
  color?: string;
  /** Marker shape; every data set keeps a distinct one. */
  shape?: 'circle' | 'square' | 'triangle' | 'diamond' | 'triangle-down' | 'hexagon';
  /** Open (outlined) markers instead of filled. */
  open?: boolean;
  /** Left off the graph (still analyzed). */
  hidden?: boolean;
  /** XY graphs: drawn against the right-hand Y axis. */
  rightAxis?: boolean;
  /** Bar fill: hatching for black-and-white printing. */
  pattern?: 'hatch' | 'crosshatch' | 'dots';
  /** Connecting line and fitted curve thickness, in points. Default: the graph's. */
  lineWidth?: number;
  /** Connecting line and fitted curve pattern. Default: the graph's. */
  dash?: LineDash;
  /** Error bar thickness, in points. Default: the graph's. */
  errorWidth?: number;
  /** Error bar cap width, in points (0 = no caps). Default: the graph's. */
  capWidth?: number;
  /** This data set's own error bars (SD, SEM, 95% CI or none). Default: the graph's. */
  errorBar?: ErrorBarKind;
  /** Error bars both ways (default), above the mean only, or below only. */
  errorDir?: 'both' | 'up' | 'down';
  /** Marker size for this data set, as a multiple of the graph's (0.5 to 2.5). */
  markerScale?: number;
  /** How solid markers and bars are filled, 0 (clear) to 1 (solid). Default: the drawing's own. */
  fillOpacity?: number;
  /** Fitted curve thickness in points, apart from the connecting line. Default: the line's. */
  fitWidth?: number;
  /** Fitted curve pattern, apart from the connecting line. Default: the line's. */
  fitDash?: LineDash;
}

export type LineDash = 'solid' | 'dash' | 'dot' | 'dashdot' | 'long';

export interface Graph {
  id: string;
  name: string;
  tableId: string;
  options: GraphOptions;
}

/** A page that arranges several graphs into one figure. */
export interface Layout {
  id: string;
  name: string;
  widthMm: number;
  heightMm: number;
  rows: number;
  cols: number;
  /** Graph shown in each cell, row by row; null for an empty cell. */
  panels: (string | null)[];
  /** Panel letters (A, B, C…) at the top left of each graph. */
  letters: 'upper' | 'lower' | 'none';
  gapMm: number;
  /** Grid (rows × columns) or free-form, where items sit anywhere on the page. Default grid. */
  mode?: 'grid' | 'free';
  /** Free-form items, back to front. Kept when switching to the grid and back. */
  items?: LayoutItem[];
}

/** One thing on a free-form layout page. Positions and sizes are in mm from the top left. */
export interface LayoutItem {
  id: string;
  kind: 'graph' | 'text' | 'picture' | 'table';
  x: number;
  y: number;
  w: number;
  h: number;
  graphId?: string;
  text?: string;
  /** Text size in points. */
  fontSize?: number;
  bold?: boolean;
  /** Picture as a data: URL (PNG or JPEG), so the project stays one self-contained file. */
  src?: string;
  /** Can't be moved, resized or nudged until unlocked (it can still be chosen). */
  locked?: boolean;
  /** Items with the same group id are chosen and moved together. */
  group?: string;
  /** Description of the picture, for screen readers and exports. */
  alt?: string;
  /** Table items: the results sheet shown (with `tab`, which of its tabs), or a data table. */
  analysisId?: string;
  tab?: number;
  tableId?: string;
  /** Text and table items: typeface (graph/fonts.ts); Arial when absent. */
  fontFamily?: import('../graph/fonts').FontId;
  /** Table items: how the table is ruled (journal three-line rules by default). */
  tableStyle?: 'journal' | 'grid' | 'banded' | 'plain';
  /** Table items: round numbers to this many decimals; absent keeps them as written. */
  decimals?: number | null;
  /** Table items: header background; absent means none. */
  headerColor?: string;
  /** Table items: rows left out, by their label (kept by label so they stay out when the data changes). */
  hiddenRows?: string[];
  /** Table items: title shown above the table; absent uses the sheet's name, empty hides it. */
  title?: string;
}

export interface ProjectInfo {
  title: string;
  experimenter: string;
  notes: string;
}

export interface Project {
  format: 'ldgraph-project';
  version: 1;
  info: ProjectInfo;
  tables: DataTable[];
  analyses: Analysis[];
  graphs: Graph[];
  layouts?: Layout[];
  /** Folders for organizing data tables in the navigator. A table is in at most one. */
  folders?: Folder[];
  /** Reports: documents put together from the project's tables, results, graphs and layouts. */
  reports?: Report[];
  /**
   * The LDGraph version that wrote this share link (only links carry it). An older copy of the
   * app compares it with its own to say "made with a newer LDGraph, reload to see everything".
   */
  savedBy?: string;
}

/** One part of a report, in reading order. */
export interface ReportBlock {
  id: string;
  kind: 'heading' | 'text' | 'info' | 'table' | 'results' | 'graph' | 'layout' | 'pagebreak';
  /** The table, analysis, graph or layout it shows. */
  ref?: string;
  /** Heading or paragraph text. */
  text?: string;
}

export interface Report {
  id: string;
  name: string;
  blocks: ReportBlock[];
}

export interface Folder {
  id: string;
  name: string;
  tableIds: string[];
}

export type SheetRef =
  | { kind: 'info' }
  | { kind: 'table'; id: string }
  | { kind: 'analysis'; id: string }
  | { kind: 'graph'; id: string }
  | { kind: 'layouts' }
  | { kind: 'layout'; id: string }
  | { kind: 'report'; id: string };
