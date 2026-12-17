/**
 * The graph types that fit each kind of table. One list for the new-graph dialog, the
 * Format panel and the right-click menus, so all three always offer the same choices.
 */
import { isSummary } from "../model/summary";
import type { DataTable, GraphOptions, TableKind } from "../model/types";
import { conversion, convertTable, viewTable, type ConvertOptions } from "../model/convert";
import { msg } from '../i18n';

/** A graph type offered for a table: a style plus the options that make it distinct. */
export interface GraphTypeChoice {
  id: string;
  name: string;
  note: string;
  /** Picture name for typeIcon. */
  icon: string;
  patch: Partial<GraphOptions>;
}

/** The graph types that fit each kind of table. Each is drawn from the table's own data. */
export function choicesFor(t: DataTable): GraphTypeChoice[] {
  const k = t.kind;
  const summary = isSummary(t);
  if (k === "column" || k === "multi" || k === "nested") {
    const out: GraphTypeChoice[] = [];
    if (!summary)
      out.push({
        id: "dots",
        icon: "scatter",
        name: msg("Every value"),
        note: msg("Each value as a point, with the mean and error bar."),
        patch: { style: "scatter", showPoints: true },
      });
    out.push({
      id: "bars",
        icon: "bar",
      name: msg("Bars"),
      note: msg("Mean as a bar, with an error bar."),
      patch: { style: "bar", showPoints: false },
    });
    out.push({
      id: "hbars",
      icon: "hbar",
      name: msg("Horizontal bars"),
      note: msg("Mean as a bar running across, for long names or many columns."),
      patch: { style: "hbar", showPoints: false },
    });
    out.push({
      id: "forest",
        icon: "forest",
      name: msg("Forest plot"),
      note: msg("Each column's mean and 95% CI on one line, against a line of no effect."),
      patch: { style: "forest", showPoints: false, errorBar: "ci95" },
    });
    if (!summary)
      out.push(
        {
          id: "bars-points",
        icon: "bars-points",
          name: msg("Bars and points"),
          note: msg("Mean as a bar, with every value on top."),
          patch: { style: "bar", showPoints: true },
        },
        {
          id: "box",
        icon: "box",
          name: msg("Box and whiskers"),
          note: msg("Median, quartiles and range."),
          patch: { style: "box", showPoints: false },
        },
        {
          id: "violin",
        icon: "violin",
          name: msg("Violin"),
          note: msg("The shape of each column's distribution, with median and quartiles."),
          patch: { style: "violin", showPoints: false },
        },
        {
          id: "before-after",
        icon: "before-after",
          name: msg("Before-after"),
          note: msg("Each row's values joined by a line, for paired data."),
          patch: { style: "before-after", showPoints: false },
        },
        {
          id: "histogram",
        icon: "histogram",
          name: msg("Histogram"),
          note: msg("How many values fall in each bin."),
          patch: { style: "histogram", showPoints: false, yFromZero: true },
        },
      );
    if (k === "multi")
      out.push(
        {
          id: "bubble",
          icon: "bubble",
          name: msg("Bubble plot"),
          note: msg("Two variables place each row; a third sets the bubble's area."),
          patch: { style: "bubble", showPoints: false },
        },
        {
          id: "volcano",
          icon: "volcano",
          name: msg("Volcano plot"),
          note: msg("Change across, −log10 P up, with the notable changes marked."),
          patch: { style: "volcano", showPoints: false },
        },
        { id: "splom", icon: "splom", name: msg("Scatterplot matrix"), note: msg("Every number variable against every other, to spot which ones move together."), patch: { style: "splom", showPoints: false } },
        { id: "parallel", icon: "parallel", name: msg("Parallel coordinates"), note: msg("One axis per variable; each row is a line across them."), patch: { style: "parallel", showPoints: false } },
        { id: "cellplot", icon: "cellplot", name: msg("Cell plot"), note: msg("The whole table as colored cells, each variable shaded from its lowest to highest value."), patch: { style: "cellplot", showPoints: false } },
        { id: "scatter3d", icon: "scatter3d", name: msg("3D scatter"), note: msg("Three variables in a box you can turn."), patch: { style: "scatter3d", showPoints: false } },
        { id: "contour", icon: "contour", name: msg("Contour plot"), note: msg("Z shaded over X and Y in bands, like a map of heights."), patch: { style: "contour", showPoints: false } },
        { id: "ternary", icon: "ternary", name: msg("Ternary plot"), note: msg("Three parts of a whole, such as a mixture, in a triangle."), patch: { style: "ternary", showPoints: false } },
        { id: "map", icon: "map", name: msg("Map"), note: msg("US states or countries shaded by a value, from a column of place names."), patch: { style: "map", showPoints: false } },
      );
    return out;
  }
  if (k === "grouped") {
    const out: GraphTypeChoice[] = [
      {
        id: "bars",
        icon: "bar",
        name: msg("Clustered bars"),
        note: msg("One cluster per row, one bar per column."),
        patch: { style: "bar", showPoints: false },
      },
    ];
    if (!summary)
      out.push({
        id: "bars-points",
        icon: "bars-points",
        name: msg("Clustered bars and points"),
        note: msg("Bars with every value on top."),
        patch: { style: "bar", showPoints: true },
      });
    out.push({
      id: "stacked",
        icon: "stacked",
      name: msg("Stacked bars"),
      note: msg("One bar per row, with each column's mean stacked on the last."),
      patch: { style: "stacked", showPoints: false },
    });
    out.push({
      id: "heatmap",
      icon: "heatmap",
      name: msg("Heatmap"),
      note: msg("Rows by columns, each cell shaded by its mean."),
      patch: { style: "heatmap", showPoints: false },
    });
    out.push({
      id: "dots",
        icon: "scatter",
      name: msg("Clustered dot plot"),
      note: msg("Means and error bars, without bars."),
      patch: { style: "scatter", showPoints: !summary },
    });
    return out;
  }
  if (k === "contingency")
    return [
      {
        id: "bars",
        icon: "bar",
        name: msg("Clustered bars"),
        note: msg("The count in each cell."),
        patch: { style: "bar" },
      },
      {
        id: "forest",
        icon: "forest",
        name: msg("Forest plot"),
        note: msg("Odds ratio (or relative risk) of the first outcome for each row against the last row, with its 95% CI."),
        patch: { style: "forest", refLine: 1, xTitle: "" },
      },
    ];
  if (k === "parts")
    return [
      {
        id: "donut",
        icon: "donut",
        name: msg("Donut"),
        note: msg("Each part as a slice of a ring."),
        patch: { style: "donut" },
      },
      {
        id: "pie",
        icon: "pie",
        name: msg("Pie"),
        note: msg("Each part as a slice."),
        patch: { style: "pie" },
      },
    ];
  if (k === "survival")
    return [
      {
        id: "km",
        icon: "km",
        name: msg("Survival curve"),
        note: msg("Kaplan-Meier staircase, censored subjects as ticks."),
        patch: { style: "points-line", atRisk: false },
      },
      {
        id: "km-risk",
        icon: "km-risk",
        name: msg("Survival curve and number at risk"),
        note: msg("The same curve, with how many subjects remain at each time below it."),
        patch: { style: "points-line", atRisk: true },
      },
      {
        id: "forest",
        icon: "forest",
        name: msg("Forest plot"),
        note: msg("Hazard ratio of each group against the last group, with its 95% CI."),
        patch: { style: "forest", refLine: 1, xTitle: "" },
      },
    ];
  return [
    {
      id: "connected",
        icon: "points-line",
      name: msg("Points and connecting line"),
      note: msg("Mean of each X, joined in order."),
      patch: { style: "points-line" },
    },
    {
      id: "points",
        icon: "points",
      name: msg("Points only"),
      note: msg("Mean of each X, for a curve fit or a scatter."),
      patch: { style: "points" },
    },
    {
      id: "area",
      icon: "area",
      name: msg("Area"),
      note: msg("Mean of each X joined in order, with the area below it shaded."),
      patch: { style: "area" },
    },
  ];
}

/**
 * The type a graph shows now: the choice whose settings all match, preferring the one
 * that matches the most settings. Falls back to the first choice of the same style.
 */
export function currentChoice(t: DataTable, o: GraphOptions): GraphTypeChoice | undefined {
  const all = choicesFor(t);
  // Survival graphs are survival curves whatever style they were saved with, unless they are forest plots.
  if (t.kind === "survival" && o.style !== "forest") return all.find((c) => c.id === (o.atRisk ? "km-risk" : "km"));
  const same = (c: GraphTypeChoice) =>
    (Object.keys(c.patch) as (keyof GraphOptions)[]).every((k) => {
      if (k === "errorBar" || k === "yFromZero" || k === "refLine" || k === "xTitle") return true; // starting values, not part of the type
      return (o[k] ?? false) === (c.patch[k] ?? false);
    });
  const full = all.filter(same).sort((a, b) => Object.keys(b.patch).length - Object.keys(a.patch).length);
  return full[0] ?? all.find((c) => c.patch.style === o.style);
}

/**
 * The settings that switch a graph to a type. Only the settings that define the type
 * change; error bars and the Y range keep what the person chose, except where the type
 * needs them (a forest plot reads best with 95% CI, a histogram starts at zero).
 */
export function choicePatch(c: GraphTypeChoice): Partial<GraphOptions> {
  const patch: Partial<GraphOptions> = { ...c.patch };
  if (c.patch.style !== "forest") delete patch.errorBar;
  // Only the ratio forest plots start without an X title, so their own (e.g. "Hazard ratio vs Placebo") shows.
  if (c.patch.xTitle !== undefined && c.patch.style !== "forest") delete patch.xTitle;
  if (c.patch.style === "histogram") patch.yFromZero = true;
  return patch;
}

/* ------------------------------------------------------------------------------------ */
/* Every graph type for every table                                                     */
/* ------------------------------------------------------------------------------------ */

/**
 * Every graph type, in the order the Format panel, the right-click menu and the new-graph
 * dialog list them. A type a table can't draw directly is still listed: either it fits
 * after a step (the graph reads the table through a conversion, see model/convert.ts, and
 * the table is not changed) or it is greyed with a one-line reason.
 */
export const ALL_TYPES: { id: string; icon: string; name: string }[] = [
  { id: "connected", icon: "points-line", name: msg("Points and connecting line") },
  { id: "points", icon: "points", name: msg("Points only") },
  { id: "area", icon: "area", name: msg("Area") },
  { id: "dots", icon: "scatter", name: msg("Every value") },
  { id: "box", icon: "box", name: msg("Box and whiskers") },
  { id: "violin", icon: "violin", name: msg("Violin") },
  { id: "histogram", icon: "histogram", name: msg("Histogram") },
  { id: "before-after", icon: "before-after", name: msg("Before-after") },
  { id: "bars", icon: "bar", name: msg("Bars") },
  { id: "hbars", icon: "hbar", name: msg("Horizontal bars") },
  { id: "bars-points", icon: "bars-points", name: msg("Bars and points") },
  { id: "stacked", icon: "stacked", name: msg("Stacked bars") },
  { id: "heatmap", icon: "heatmap", name: msg("Heatmap") },
  { id: "forest", icon: "forest", name: msg("Forest plot") },
  { id: "pie", icon: "pie", name: msg("Pie") },
  { id: "donut", icon: "donut", name: msg("Donut") },
  { id: "km", icon: "km", name: msg("Survival curve") },
  { id: "km-risk", icon: "km-risk", name: msg("Survival curve and number at risk") },
  { id: "bubble", icon: "bubble", name: msg("Bubble plot") },
  { id: "volcano", icon: "volcano", name: msg("Volcano plot") },
  { id: "splom", icon: "splom", name: msg("Scatterplot matrix") },
  { id: "parallel", icon: "parallel", name: msg("Parallel coordinates") },
  { id: "cellplot", icon: "cellplot", name: msg("Cell plot") },
  { id: "scatter3d", icon: "scatter3d", name: msg("3D scatter") },
  { id: "contour", icon: "contour", name: msg("Contour plot") },
  { id: "ternary", icon: "ternary", name: msg("Ternary plot") },
  { id: "map", icon: "map", name: msg("Map") },
];

interface StepDef {
  to: TableKind;
  opts?: ConvertOptions;
  note: string;
}

const POOL_X = msg("Pools every value of each data set into one group, leaving X out.");
const PER_X = msg("One per X value of each data set, drawn from its replicates.");
const ROWS_AS_X = msg("Rows become X positions (their titles, if they are numbers), one line per data set.");
const PER_CELL = msg("Each row of each data set becomes its own group.");
const COUNTS_GRID = msg("Drawn from the counts, rows by columns.");
const FIRST_AS_X = msg("The first variable becomes X and the others Y. Pick another X below.");

/** The step each table type takes to reach a graph type it can't draw directly. */
const STEPS: Partial<Record<TableKind, Record<string, StepDef>>> = {
  xy: {
    dots: { to: "grouped", note: msg("Mean and error bar at each X. X values become categories.") },
    bars: { to: "grouped", note: msg("Bar of the mean at each X. X values become categories.") },
    "bars-points": { to: "grouped", note: msg("Bar of the mean at each X, with every replicate on top.") },
    stacked: { to: "grouped", note: msg("Each data set’s mean stacked on the last at each X.") },
    heatmap: { to: "grouped", note: msg("X values as rows and data sets as columns, each cell shaded by its mean.") },
    box: { to: "column", opts: { columns: "perX" }, note: PER_X },
    violin: { to: "column", opts: { columns: "perX" }, note: PER_X },
    hbars: { to: "column", opts: { columns: "perX" }, note: msg("One bar per X value of each data set, running across.") },
    histogram: { to: "column", opts: { columns: "perSet" }, note: POOL_X },
    bubble: { to: "multi", note: msg("X across, the first data set up, the second sets each bubble’s area.") },
  },
  column: {
    connected: { to: "xy", note: msg("Columns become X positions (their titles, if they are numbers), joined in order.") },
    area: { to: "xy", note: msg("Columns become X positions (their titles, if they are numbers), shaded below.") },
  },
  grouped: {
    connected: { to: "xy", note: ROWS_AS_X },
    area: { to: "xy", note: ROWS_AS_X },
    box: { to: "column", opts: { columns: "perCell" }, note: PER_CELL },
    violin: { to: "column", opts: { columns: "perCell" }, note: PER_CELL },
    hbars: { to: "column", opts: { columns: "perCell" }, note: PER_CELL },
    forest: { to: "column", opts: { columns: "perCell" }, note: PER_CELL },
    histogram: { to: "column", opts: { columns: "perSet" }, note: msg("Pools every value of each data set across rows.") },
    pie: { to: "parts", note: msg("Each row becomes a slice, sized by the first data set’s mean.") },
    donut: { to: "parts", note: msg("Each row becomes a slice, sized by the first data set’s mean.") },
  },
  contingency: {
    stacked: { to: "grouped", note: COUNTS_GRID },
    heatmap: { to: "grouped", note: COUNTS_GRID },
    pie: { to: "parts", note: msg("Each row becomes a slice of the first column’s counts.") },
    donut: { to: "parts", note: msg("Each row becomes a slice of the first column’s counts.") },
  },
  parts: {
    bars: { to: "grouped", note: msg("One bar per part.") },
  },
  multi: {
    connected: { to: "xy", note: FIRST_AS_X },
    points: { to: "xy", note: FIRST_AS_X },
    area: { to: "xy", note: FIRST_AS_X },
    heatmap: { to: "grouped", note: msg("Rows by variables, each cell shaded by its value.") },
    km: { to: "survival", note: msg("The first variable is the time; the others hold 1 (event) or 0 (censored).") },
    "km-risk": { to: "survival", note: msg("The first variable is the time; the others hold 1 (event) or 0 (censored).") },
  },
};

const NO_SPREAD = msg("Each cell here is a single number, so there is no spread of values to show.");
const NO_LINE = msg("A line needs X values or rows in a set order, which this table doesn’t have.");
const NO_SURV = msg("Survival times include censored subjects, which this graph would count as finished. Survival curve fits.");
const NO_SUMMARY = msg("This table is entered as means and errors, so the individual values aren’t there to draw.");

/** Why a graph type doesn't fit, when it has no step either. */
function reasonFor(t: DataTable, id: string): string {
  const k = t.kind;
  if (k === "survival" && id !== "km" && id !== "km-risk") return NO_SURV;
  if (isSummary(t) && ["dots", "box", "violin", "histogram", "before-after", "bars-points"].includes(id)) return NO_SUMMARY;
  switch (id) {
    case "connected":
    case "area":
      return NO_LINE;
    case "points":
      return msg("A scatter needs a number on X for each value. Every value shows each value by group.");
    case "dots":
    case "box":
    case "violin":
    case "histogram":
    case "bars-points":
      return NO_SPREAD;
    case "before-after":
      return msg("Needs paired values: one row per subject, one column per condition, as in a Column table.");
    case "bars":
    case "hbars":
      return msg("Bars need groups to compare. Change the table type to draw these values as bars.");
    case "stacked":
      return msg("Stacking adds values into one total, which only means something for groups that share a whole.");
    case "heatmap":
      return msg("A heatmap needs a grid of rows by columns, as in a Grouped table.");
    case "forest":
      return msg("A forest plot compares estimates with their confidence intervals, which this table doesn’t hold.");
    case "pie":
    case "donut":
      return msg("Slices are shares of one whole, and these values are measurements, not shares.");
    case "km":
    case "km-risk":
      return msg("Survival curves need each subject’s time and whether the event happened (1) or not (0).");
    case "bubble":
      return msg("Needs three numbers for each row: X, Y and size, as in a Multiple variables table.");
    case "volcano":
      return msg("Needs an effect, such as log2 fold change, and a P value for each row.");
    case "splom":
    case "parallel":
    case "cellplot":
      return msg("Needs several number variables for each row, as in a Multiple variables table.");
    case "scatter3d":
    case "contour":
      return msg("Needs three numbers for each row: X, Y and Z, as in a Multiple variables table.");
    case "ternary":
      return msg("Needs three parts of a whole for each row, as in a Multiple variables table.");
    case "map":
      return msg("Needs a column of place names (US states or countries) and a value for each, as in a Multiple variables table.");
  }
  return msg("This graph type doesn’t fit this table.");
}

export interface TypeState {
  id: string;
  icon: string;
  /** The name to show: the table's own name for the type when it fits (e.g. "Clustered bars"). */
  name: string;
  state: "fit" | "step" | "no";
  /** What the type shows (fit), what the step does (step) or why not (no). */
  note: string;
  /** The settings that switch a graph to this type, including the step. Absent for "no". */
  patch?: Partial<GraphOptions>;
  /** For a step: the table type the graph reads the table as. */
  view?: { kind: TableKind; opts?: ConvertOptions };
  /** For a step: the regrouping in a few words, shown under the type's name. */
  how?: string;
}

/** A step's regrouping in a few words, for the line under a type's name. */
export function stepHow(from: TableKind, to: TableKind, opts?: ConvertOptions): string {
  if (to === "parts") return msg("Rows become slices");
  if (from === "xy") return to === "grouped" ? msg("X values become groups") : to === "multi" ? msg("Data sets become variables") : opts?.columns === "perSet" ? msg("Each data set pooled") : msg("Each X becomes a group");
  if (from === "column") return msg("Columns become X positions");
  if (from === "grouped") return to === "xy" ? msg("Rows become X positions") : opts?.columns === "perSet" ? msg("Each data set pooled") : msg("Each cell becomes a group");
  if (from === "contingency") return msg("Counts as a grid");
  if (from === "parts") return msg("Parts become bars");
  if (from === "multi") return to === "survival" ? msg("First variable is the time") : to === "grouped" ? msg("Variables become columns") : msg("First variable becomes X");
  return msg("Regrouped for this graph");
}

/** Styles whose bars start at zero, so a step into them turns that on. */
const ZERO_STYLES = new Set(["bar", "hbar", "stacked", "histogram"]);

/** Every graph type with how it fits this table. Fitting types come first, then steps, then the rest. */
export function typeStates(t: DataTable): TypeState[] {
  const own = choicesFor(t);
  const steps = STEPS[t.kind] ?? {};
  const out = ALL_TYPES.map((ty): TypeState => {
    const c = own.find((x) => x.id === ty.id);
    if (c) return { id: ty.id, icon: c.icon, name: c.name, state: "fit", note: c.note, patch: { ...choicePatch(c), view: null } };
    const st = steps[ty.id];
    if (st && conversion(t, st.to).state !== "no") {
      const conv = convertTable(t, st.to, st.opts).table;
      const cc = choicesFor(conv).find((x) => x.id === ty.id);
      if (cc) {
        const p = choicePatch(cc);
        const patch: Partial<GraphOptions> = { ...p, view: { kind: st.to, ...(st.opts ? { opts: st.opts } : {}) }, comparisonsFrom: null, fitFrom: null };
        if (p.style && ZERO_STYLES.has(p.style)) patch.yFromZero = true;
        if (st.to !== "xy") patch.xLog = false;
        return { id: ty.id, icon: ty.icon, name: ty.name, state: "step", note: st.note, patch, view: patch.view!, how: stepHow(t.kind, st.to, st.opts) };
      }
    }
    return { id: ty.id, icon: ty.icon, name: ty.name, state: "no", note: reasonFor(t, ty.id) };
  });
  const rank = { fit: 0, step: 1, no: 2 };
  return out.sort((a, b) => rank[a.state] - rank[b.state]);
}

/** The type a graph shows now, with its step if it has one. */
export function currentType(t: DataTable, o: GraphOptions): string | undefined {
  if (o.view && o.view.kind !== t.kind) return currentChoice(viewTable(t, o.view), o)?.id;
  return currentChoice(t, o)?.id;
}

/** What a graph's step does, for the line under the graph; null when the graph reads its table as it is. */
export function stepNote(t: DataTable, o: GraphOptions): string | null {
  if (!o.view || o.view.kind === t.kind) return null;
  const id = currentType(t, o);
  return typeStates(t).find((x) => x.id === id && x.state === "step")?.note ?? null;
}
