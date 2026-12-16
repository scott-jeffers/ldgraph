import { partialEffects } from "../stats/effectSize";
/**
 * Two-way ANOVA on a Grouped table: ordinary or repeated measures, with a choice of
 * which means to compare and which multiple comparisons test to use.
 */
import type { Analysis, AnalysisOptions, DataTable } from "../model/types";
import { fmt, fmtDf, formatP, pStars } from "../stats/format";
import { twoWayAnova } from "../stats/anova2";
import {
  applyGG,
  bothRMAnova,
  mixedAnova,
  withinCellError,
  type MixedResult,
  type BothRMResult,
} from "../stats/anova2rm";
import {
  postHoc,
  POSTHOC_NAMES,
  type PairInput,
  type PostHocMethod,
  type PostHocRow,
} from "../stats/posthoc";
import { mean, ss } from "../stats/descriptive";
import {
  label,
  pEq,
  pIs,
  sig,
  type AnalysisOutput,
  type KVRow,
} from "./output";

export type TwoWayFamily = NonNullable<AnalysisOptions["family2"]>;
export type TwoWayRM = NonNullable<AnalysisOptions["rm2"]>;

export const FAMILY_NAMES: Record<TwoWayFamily, string> = {
  withinRows: "Compare columns within each row",
  withinCols: "Compare rows within each column",
  mainCols: "Compare column means (main column effect)",
  mainRows: "Compare row means (main row effect)",
  allCells: "Compare every cell mean with every other",
};

const num = (v: number | null | undefined): v is number =>
  v !== null && v !== undefined && Number.isFinite(v);

function rowLabel(t: DataTable, r: number): string {
  return t.rowTitles?.[r] || `Row ${r + 1}`;
}

function usedRows(t: DataTable, idx: number[]): number[] {
  const n = Math.max(0, ...idx.map((i) => t.datasets[i].values.length));
  const out: number[] = [];
  for (let r = 0; r < n; r++)
    if (idx.some((i) => t.datasets[i].values[r]?.some(num))) out.push(r);
  return out;
}

/** One planned comparison between two means, before the test is chosen. */
interface Planned {
  name: string;
  /** Comparisons in one block share a family for Tukey and Dunnett (e.g. one row). */
  block: number;
  /** Number of means in the block, for Tukey. */
  k: number;
  input: PairInput;
  /** Is b the control? Used for Dunnett's correlations. */
  nA: number;
  nB: number;
}

function runTests(
  plan: Planned[],
  method: PostHocMethod,
): (PostHocRow & { name: string })[] {
  if (method === "tukey" || method === "dunnett") {
    const out: (PostHocRow & { name: string })[] = [];
    const blocks = [...new Set(plan.map((p) => p.block))];
    for (const b of blocks) {
      const ps = plan.filter((p) => p.block === b);
      const lam = ps.map((p) => Math.sqrt(p.nB / (p.nB + p.nA)));
      postHoc(
        ps.map((p) => p.input),
        method,
        ps[0].k,
        0.95,
        lam,
      ).forEach((r, i) => out.push({ ...r, name: ps[i].name }));
    }
    return out;
  }
  return postHoc(
    plan.map((p) => p.input),
    method,
    2,
  ).map((r, i) => ({ ...r, name: plan[i].name }));
}

function pairsOf(k: number, control: boolean): [number, number][] {
  const out: [number, number][] = [];
  if (control) for (let j = 1; j < k; j++) out.push([0, j]);
  else
    for (let a = 0; a < k; a++)
      for (let b = a + 1; b < k; b++) out.push([a, b]);
  return out;
}

/** The numbers behind a two-way ANOVA: ANOVA rows and every comparison, unformatted. */
export function twoWayCompute(a: Analysis, t: DataTable, idx: number[]) {
  if (idx.length < 2)
    throw new Error("Choose at least two data sets (columns).");
  const rows = usedRows(t, idx);
  if (rows.length < 2)
    throw new Error("Two-way ANOVA needs at least two rows with data.");
  const o = a.options;
  const rm: TwoWayRM = o.rm2 ?? "none";
  const family: TwoWayFamily =
    rm !== "none" && o.family2 === "allCells" && rm !== "both"
      ? "withinRows"
      : (o.family2 ?? "withinRows");
  const control = !!o.vsControl && family !== "allCells";
  const R = rows.length;
  const C = idx.length;
  let method: PostHocMethod =
    o.postHoc ??
    (control
      ? "dunnett"
      : (family === "withinRows" || family === "mainCols"
            ? C
            : family === "allCells"
              ? R * C
              : R) === 2
        ? "sidak"
        : "tukey");
  if (control && method === "tukey") method = "dunnett";
  if (!control && method === "dunnett") method = "tukey";
  const colNames = idx.map((i) => label(t, i));
  const rowNames = rows.map((r) => rowLabel(t, r));
  const cellName = (i: number, j: number) => `${rowNames[i]}:${colNames[j]}`;

  const main: KVRow[] = [{ label: "Table analyzed", value: t.name }];
  let means: number[][];
  let summaryTerms: { name: string; p: number }[];
  /** Standard error and df of the difference between two cell means, and of marginal means. */
  let cellSE: (
    i1: number,
    j1: number,
    i2: number,
    j2: number,
  ) => { se: number; df: number; nA: number; nB: number };
  let marginSE: (
    dim: "row" | "col",
    a: number,
    b: number,
  ) => { se: number; df: number; n: number };

  if (rm === "none") {
    const cells = rows.map((r) =>
      idx.map((i) => (t.datasets[i].values[r] ?? []).filter(num)),
    );
    const res = twoWayAnova(cells);
    means = res.cellMeans;
    main.push({ label: "Two-way ANOVA", value: "Ordinary" });
    if (!res.interactionTested)
      main.push({
        label: "Note",
        value:
          "With one value per cell, the interaction cannot be tested, so the model has no interaction term.",
      });
    main.push(
      {
        label: "Source of Variation",
        section: true,
        values: [
          "% of total variation",
          "P value",
          "P value summary",
          "Significant?",
        ],
      },
      ...res.terms
        .filter((x) => x.name !== "Residual")
        .map((x) => ({
          label: x.name,
          values: [fmt(x.pctTotal), formatP(x.p), pStars(x.p), sig(x.p)],
        })),
      {
        label: "ANOVA table",
        section: true,
        values: ["SS", "DF", "MS", "F (DFn, DFd)", "P value"],
      },
      ...res.terms.map((x) => ({
        label: x.name,
        values: [
          fmt(x.ss),
          String(x.df),
          fmt(x.ms),
          x.name === "Residual"
            ? ""
            : `F (${x.df}, ${res.dfResidual}) = ${fmt(x.F)}`,
          x.name === "Residual" ? "" : pEq(x.p),
        ],
      })),
      {
        label: "Total",
        values: [
          fmt(res.ssTotal),
          String(res.terms.reduce((s, x) => s + x.df, 0)),
          "",
          "",
          "",
        ],
      },
      {
        label: "Effect sizes",
        section: true,
        values: ["Partial eta squared", "Partial omega squared"],
      },
      ...(() => {
        const resid = res.terms.find((x) => x.name === "Residual");
        if (!resid) return [];
        const N = res.terms.reduce((s, x) => s + x.df, 0) + 1;
        return res.terms
          .filter((x) => x.name !== "Residual")
          .map((x) => {
            const e = partialEffects(x.ss, x.df, resid.ss, resid.df, N);
            return { label: x.name, values: [fmt(e.eta2), fmt(e.omega2)] };
          });
      })(),
      { label: "Data summary", section: true },
      { label: "Number of columns (Column Factor)", value: String(C) },
      { label: "Number of rows (Row Factor)", value: String(R) },
      { label: "Number of values", value: String(cells.flat(2).length) },
    );
    summaryTerms = res.terms
      .filter((x) => x.name !== "Residual")
      .map((x) => ({ name: x.name, p: x.p }));
    const n = res.cellN;
    const ms = res.msResidual;
    const df = res.dfResidual;
    cellSE = (i1, j1, i2, j2) => ({
      se: Math.sqrt(ms * (1 / n[i1][j1] + 1 / n[i2][j2])),
      df,
      nA: n[i1][j1],
      nB: n[i2][j2],
    });
    // Unweighted marginal means (the mean of the cell means), as Type III sums of squares test.
    marginSE = (dim, a, b) => {
      const L = dim === "row" ? C : R;
      let s = 0;
      for (let k = 0; k < L; k++)
        s +=
          dim === "row" ? 1 / n[a][k] + 1 / n[b][k] : 1 / n[k][a] + 1 / n[k][b];
      return { se: Math.sqrt((ms * s) / (L * L)), df, n: 1 };
    };
  } else if (rm === "both") {
    // Subject k is subcolumn k, measured in every cell.
    const reps = t.replicates;
    const subjects: number[][][] = [];
    for (let k = 0; k < reps; k++) {
      const m = rows.map((r) =>
        idx.map((i) => t.datasets[i].values[r]?.[k] ?? null),
      );
      if (m.every((row) => row.every(num))) subjects.push(m as number[][]);
    }
    const res = applyGG(bothRMAnova(subjects), !!o.sphericity);
    means = res.means;
    pushRM(main, res, "Both factors", subjects.length, R, C);
    summaryTerms = res.terms
      .filter((x) => x.p !== undefined)
      .map((x) => ({ name: x.name, p: x.p! }));
    // Each comparison uses only the subjects' own differences (paired), with n − 1 df.
    const paired = (d: number[]) => ({
      se: Math.sqrt(ss(d) / (d.length - 1) / d.length),
      df: d.length - 1,
    });
    cellSE = (i1, j1, i2, j2) => ({
      ...paired(res.data.map((s) => s[i1][j1] - s[i2][j2])),
      nA: res.subjects,
      nB: res.subjects,
    });
    marginSE = (dim, a, b) => ({
      ...paired(
        res.data.map((s) =>
          dim === "row"
            ? mean(s[a]) - mean(s[b])
            : mean(s.map((r) => r[a])) - mean(s.map((r) => r[b])),
        ),
      ),
      n: res.subjects,
    });
  } else {
    // Mixed design. rm === 'rows': each subcolumn of a column is one subject measured down the rows.
    // rm === 'cols': each subcolumn of a row is one subject measured across the columns.
    const groups: number[][][] = [];
    const G = rm === "rows" ? C : R;
    const W = rm === "rows" ? R : C;
    for (let g = 0; g < G; g++) {
      const subs: number[][] = [];
      for (let k = 0; k < t.replicates; k++) {
        const v = Array.from(
          { length: W },
          (_, w) =>
            (rm === "rows"
              ? t.datasets[idx[g]].values[rows[w]]?.[k]
              : t.datasets[idx[w]].values[rows[g]]?.[k]) ?? null,
        );
        if (v.every(num)) subs.push(v as number[]);
      }
      groups.push(subs);
    }
    const res = applyGG(mixedAnova(groups), !!o.sphericity);
    // Cell means as [row][col].
    means = Array.from({ length: R }, (_, i) =>
      Array.from({ length: C }, (_, j) =>
        rm === "rows" ? res.means[j][i] : res.means[i][j],
      ),
    );
    pushRM(
      main,
      res,
      rm === "rows"
        ? "Row Factor (matched values stacked in subcolumns)"
        : "Column Factor (matched values spread across a row)",
      groups.reduce((s, g) => s + g.length, 0),
      R,
      C,
      rm,
    );
    summaryTerms = res.terms
      .filter((x) => x.p !== undefined)
      .map((x) => ({ name: rmName(x.name, rm), p: x.p! }));
    const wc = withinCellError(res);
    const ns = res.subjectsPerGroup;
    // Map (row, col) to (group, level).
    const gl = (i: number, j: number) =>
      rm === "rows" ? { g: j, l: i } : { g: i, l: j };
    cellSE = (i1, j1, i2, j2) => {
      const A = gl(i1, j1);
      const B = gl(i2, j2);
      if (A.g === B.g)
        return {
          se: Math.sqrt((2 * res.msError) / ns[A.g]),
          df: res.dfError,
          nA: ns[A.g],
          nB: ns[B.g],
        };
      return {
        se: Math.sqrt(wc.ms * (1 / ns[A.g] + 1 / ns[B.g])),
        df: wc.df,
        nA: ns[A.g],
        nB: ns[B.g],
      };
    };
    marginSE = (dim, a, b) => {
      const isGroupDim = (dim === "col") === (rm === "rows");
      const G2 = res.groups;
      if (isGroupDim)
        return {
          se: Math.sqrt(
            (res.msSubjects / res.levels) * (1 / ns[a] + 1 / ns[b]),
          ),
          df: res.dfSubjects,
          n: 1,
        };
      const s = ns.reduce((acc, n) => acc + 1 / n, 0);
      return {
        se: Math.sqrt((2 * res.msError * s) / (G2 * G2)),
        df: res.dfError,
        n: 1,
      };
    };
  }

  // ----- Multiple comparisons
  const plan: Planned[] = [];
  const add = (
    name: string,
    block: number,
    k: number,
    diff: number,
    e: { se: number; df: number },
    nA: number,
    nB: number,
    aIdx: number,
    bIdx: number,
  ) =>
    plan.push({
      name,
      block,
      k,
      input: { a: aIdx, b: bIdx, diff, se: e.se, df: e.df },
      nA,
      nB,
    });
  if (family === "withinRows")
    rows.forEach((_, i) =>
      pairsOf(C, control).forEach(([p, q]) => {
        const e = cellSE(i, p, i, q);
        add(
          `${rowNames[i]}: ${colNames[p]} vs. ${colNames[q]}`,
          i,
          C,
          means[i][p] - means[i][q],
          e,
          e.nA,
          e.nB,
          p,
          q,
        );
      }),
    );
  else if (family === "withinCols")
    idx.forEach((_, j) =>
      pairsOf(R, control).forEach(([p, q]) => {
        const e = cellSE(p, j, q, j);
        add(
          `${colNames[j]}: ${rowNames[p]} vs. ${rowNames[q]}`,
          j,
          R,
          means[p][j] - means[q][j],
          e,
          e.nA,
          e.nB,
          p,
          q,
        );
      }),
    );
  else if (family === "mainCols") {
    const cm = idx.map((_, j) => mean(means.map((r) => r[j])));
    pairsOf(C, control).forEach(([p, q]) => {
      const e = marginSE("col", p, q);
      add(
        `${colNames[p]} vs. ${colNames[q]}`,
        0,
        C,
        cm[p] - cm[q],
        e,
        e.n,
        e.n,
        p,
        q,
      );
    });
  } else if (family === "mainRows") {
    const rmn = rows.map((_, i) => mean(means[i]));
    pairsOf(R, control).forEach(([p, q]) => {
      const e = marginSE("row", p, q);
      add(
        `${rowNames[p]} vs. ${rowNames[q]}`,
        0,
        R,
        rmn[p] - rmn[q],
        e,
        e.n,
        e.n,
        p,
        q,
      );
    });
  } else {
    const cells: [number, number][] = rows.flatMap((_, i) =>
      idx.map((_, j) => [i, j] as [number, number]),
    );
    pairsOf(cells.length, false).forEach(([p, q]) => {
      const [i1, j1] = cells[p];
      const [i2, j2] = cells[q];
      const e = cellSE(i1, j1, i2, j2);
      add(
        `${cellName(i1, j1)} vs. ${cellName(i2, j2)}`,
        0,
        cells.length,
        means[i1][j1] - means[i2][j2],
        e,
        e.nA,
        e.nB,
        p,
        q,
      );
    });
  }
  const tested = runTests(plan, method);
  return {
    main,
    summaryTerms,
    tested,
    family,
    control,
    method,
    means,
    rows,
    rowNames,
    colNames,
    C,
  };
}

export function twoWay(
  a: Analysis,
  t: DataTable,
  idx: number[],
): AnalysisOutput {
  const {
    main,
    summaryTerms,
    tested,
    family,
    control,
    method,
    means,
    rows,
    rowNames,
    colNames,
    C,
  } = twoWayCompute(a, t, idx);
  const hasCi = method !== "holm-sidak";
  const mc: KVRow[] = [
    {
      label: "Compare",
      value:
        FAMILY_NAMES[family] +
        (control
          ? `, against the first ${family === "withinCols" || family === "mainRows" ? "row" : "column"} as control`
          : ""),
    },
    {
      label: `${POSTHOC_NAMES[method]} multiple comparisons test`,
      section: true,
      values: hasCi
        ? [
            "Mean Diff.",
            "95.00% CI of diff.",
            "Below threshold?",
            "Summary",
            "Adjusted P Value",
          ]
        : ["Mean Diff.", "Below threshold?", "Summary", "Adjusted P Value", ""],
    },
    ...tested.map((c) => ({
      label: c.name,
      values: hasCi
        ? [
            fmt(c.diff),
            `${fmt(c.ciLow!)} to ${fmt(c.ciHigh!)}`,
            sig(c.p),
            pStars(c.p),
            formatP(c.p),
          ]
        : [fmt(c.diff), sig(c.p), pStars(c.p), formatP(c.p), ""],
    })),
    {
      label: "Test details",
      section: true,
      values: [
        "Mean Diff.",
        "SE of diff.",
        `${tested[0]?.statName ?? "t"}`,
        "DF",
        "",
      ],
    },
    ...tested.map((c) => ({
      label: c.name,
      values: [fmt(c.diff), fmt(c.se), fmt(c.stat), fmtDf(c.df), ""],
    })),
    {
      label: "Cell means",
      section: true,
      values: colNames.concat(Array(Math.max(0, 5 - C)).fill("")),
    },
    ...rows.map((_, k) => ({
      label: rowNames[k],
      values: means[k]
        .map((m) => fmt(m))
        .concat(Array(Math.max(0, 5 - C)).fill("")),
    })),
  ];
  if (method === "lsd")
    mc.splice(1, 0, {
      label: "Note",
      value: "Fisher's LSD does not correct P values for multiple comparisons.",
    });
  const nSig = tested.filter((c) => c.p < 0.05).length;
  return {
    tabs: [
      { name: "ANOVA results", rows: main, columns: ["", "", "", "", ""] },
      { name: "Multiple comparisons", rows: mc, columns: ["", "", "", "", ""] },
    ],
    summary: `${summaryTerms.map((x) => `${x.name} ${pIs(x.p)}`).join(". ")}. ${nSig} of ${tested.length} comparisons are significant by ${POSTHOC_NAMES[method]} test.`,
  };
}

function rmName(name: string, rm: TwoWayRM): string {
  if (name === "Within-subjects factor")
    return rm === "rows" ? "Row Factor" : "Column Factor";
  if (name === "Between-subjects factor")
    return rm === "rows" ? "Column Factor" : "Row Factor";
  return name;
}

function pushRM(
  main: KVRow[],
  res: MixedResult | BothRMResult,
  which: string,
  subjects: number,
  R: number,
  C: number,
  rm?: TwoWayRM,
) {
  const named = res.terms.map((x) => ({
    ...x,
    name: res.kind === "mixed" ? rmName(x.name, rm!) : x.name,
  }));
  main.push(
    { label: "Two-way ANOVA", value: "Repeated measures" },
    { label: "Repeated measures by", value: which },
    {
      label: "Assume sphericity?",
      value: res.sphericity ? "Yes" : "No. Geisser-Greenhouse correction",
    },
    ...named
      .filter((x) => x.epsilon !== undefined)
      .map((x) => ({ label: `Geisser-Greenhouse epsilon, ${x.name}`, value: fmt(x.epsilon!) })),
    {
      label: "Source of Variation",
      section: true,
      values: [
        "% of total variation",
        "P value",
        "P value summary",
        "Significant?",
      ],
    },
    ...named
      .filter((x) => x.p !== undefined)
      .map((x) => ({
        label: x.name,
        values: [
          fmt((100 * x.ss) / res.ssTotal),
          formatP(x.p!),
          pStars(x.p!),
          sig(x.p!),
        ],
      })),
    {
      label: "ANOVA table",
      section: true,
      values: ["SS", "DF", "MS", "F (DFn, DFd)", "P value"],
    },
    ...named.map((x) => ({
      label: x.name,
      values: [
        fmt(x.ss),
        String(x.df),
        fmt(x.ms),
        x.F !== undefined
          ? x.epsilon !== undefined && !res.sphericity
            ? `F (${fmt(x.df * x.epsilon)}, ${fmt(x.dfError! * x.epsilon)}) = ${fmt(x.F)}`
            : `F (${x.df}, ${x.dfError}) = ${fmt(x.F)}`
          : "",
        x.p !== undefined ? pEq(x.p) : "",
      ],
    })),
    {
      label: "Total",
      values: [
        fmt(res.ssTotal),
        String(res.terms.reduce((s, x) => s + x.df, 0)),
        "",
        "",
        "",
      ],
    },
    { label: "Data summary", section: true },
    { label: "Number of columns (Column Factor)", value: String(C) },
    { label: "Number of rows (Row Factor)", value: String(R) },
    { label: "Number of subjects", value: String(subjects) },
    { label: "Subjects with a blank cell", value: "Left out" },
  );
}
