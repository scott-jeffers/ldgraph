/**
 * The graph types that fit each kind of table. One list for the new-graph dialog, the
 * Format panel and the right-click menus, so all three always offer the same choices.
 */
import { isSummary } from "../model/summary";
import type { DataTable, GraphOptions } from "../model/types";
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
        patch: { atRisk: false },
      },
      {
        id: "km-risk",
        icon: "km-risk",
        name: msg("Survival curve and number at risk"),
        note: msg("The same curve, with how many subjects remain at each time below it."),
        patch: { atRisk: true },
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
  const same = (c: GraphTypeChoice) =>
    (Object.keys(c.patch) as (keyof GraphOptions)[]).every((k) => {
      if (k === "errorBar" || k === "yFromZero") return true; // starting values, not part of the type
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
  if (c.patch.style === "histogram") patch.yFromZero = true;
  return patch;
}
