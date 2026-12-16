import { describe as suite, expect, it } from "vitest";
import ref from "./fixtures/reference.json";
import { newTable } from "../src/model/factory";
import type { Analysis, AnalysisOptions, DataTable } from "../src/model/types";
import { twoWay, twoWayCompute } from "../src/analysis/twoway";
import {
  bothRMAnova,
  mixedAnova,
  withinCellError,
} from "../src/stats/anova2rm";

function close(actual: number, expected: number, rel = 1e-8, abs = 1e-12) {
  const ok =
    Math.abs(actual - expected) <= Math.max(abs, rel * Math.abs(expected));
  if (!ok)
    throw new Error(
      `expected ${expected}, got ${actual} (diff ${actual - expected})`,
    );
}

/** A grouped table from cells[row][col] = values, one subcolumn per value. */
function grouped(cells: (number | null)[][][], reps: number): DataTable {
  const t = newTable("grouped", "T", {
    datasets: cells[0].length,
    replicates: reps,
    rows: cells.length,
  });
  cells.forEach((row, r) =>
    row.forEach((cell, c) => {
      t.datasets[c].values[r] = Array.from(
        { length: reps },
        (_, k) => cell[k] ?? null,
      );
    }),
  );
  return t;
}

function analysis(t: DataTable, options: AnalysisOptions): Analysis {
  return {
    id: "a",
    name: "a",
    type: "anova2",
    tableId: t.id,
    datasetIds: t.datasets.map((d) => d.id),
    options,
  };
}
const all = (t: DataTable) => t.datasets.map((_, i) => i);

suite("two-way ANOVA multiple comparisons vs statsmodels and SciPy", () => {
  const R = ref.twoway;
  const t = grouped(R.cells, 5);
  it("compares columns within each row with Tukey, Bonferroni, Šídák and Holm-Šídák", () => {
    for (const [method, key] of [
      ["tukey", "tukey"],
      ["bonferroni", "bonferroni"],
      ["sidak", "sidak"],
      ["holm-sidak", "holm_sidak"],
      ["lsd", "raw"],
    ] as const) {
      const { tested } = twoWayCompute(
        analysis(t, { family2: "withinRows", postHoc: method }),
        t,
        all(t),
      );
      expect(tested.length).toBe(9);
      tested.forEach((c, i) => {
        close(c.diff, R.withinRows.diff[i]);
        close(c.se, R.withinRows.se[i]);
        close(c.p, R.withinRows[key][i], 1e-6);
      });
    }
  });
  it("compares each column with the first within each row (Dunnett)", () => {
    const { tested, method } = twoWayCompute(
      analysis(t, { family2: "withinRows", vsControl: true }),
      t,
      all(t),
    );
    expect(method).toBe("dunnett");
    tested.forEach((c, i) => close(c.p, R.dunnettRows[i], 1e-6, 1e-9));
  });
  it("compares main column effects with unweighted marginal means", () => {
    const { tested } = twoWayCompute(
      analysis(t, { family2: "mainCols", postHoc: "bonferroni" }),
      t,
      all(t),
    );
    tested.forEach((c, i) => {
      close(c.diff, R.mainCols.diff[i]);
      close(c.se, R.mainCols.se[i]);
      close(c.p, R.mainCols.bonferroni[i], 1e-6);
    });
  });
  it("formats every family and test without error", () => {
    for (const family2 of [
      "withinRows",
      "withinCols",
      "mainCols",
      "mainRows",
      "allCells",
    ] as const)
      for (const vsControl of [false, true]) {
        const out = twoWay(analysis(t, { family2, vsControl }), t, all(t));
        expect(out.tabs.map((x) => x.name)).toEqual([
          "ANOVA results",
          "Multiple comparisons",
        ]);
        expect(out.summary).toMatch(/comparisons are significant/);
      }
  });
});

suite("repeated-measures two-way ANOVA vs statsmodels", () => {
  it("mixed design (one factor repeated) matches sequential OLS sums of squares", () => {
    const M = ref.mixed;
    const r = mixedAnova(M.data);
    const term = (n: string) => r.terms.find((x) => x.name === n)!;
    close(term("Between-subjects factor").ss, M.ssB);
    close(term("Subjects").ss, M.ssS);
    close(term("Within-subjects factor").ss, M.ssW);
    close(term("Interaction").ss, M.ssBW);
    close(term("Residual").ss, M.ssE);
    close(term("Between-subjects factor").F!, M.FB);
    close(term("Between-subjects factor").p!, M.pB, 1e-6);
    close(term("Within-subjects factor").p!, M.pW, 1e-6, 1e-20);
    close(term("Interaction").p!, M.pBW, 1e-6, 1e-20);
    close(withinCellError(r).ms, M.withinCellMS);
  });
  it("mixed design from a table: rows repeated, matched values stacked in subcolumns", () => {
    const M = ref.mixed;
    // Columns are groups, rows are the repeated levels, subcolumn k is subject k.
    const cells = [0, 1, 2].map((l) =>
      M.data.map((grp) => grp.map((s) => s[l])),
    );
    const t = grouped(cells, 5);
    const { tested, summaryTerms } = twoWayCompute(
      analysis(t, { rm2: "rows", family2: "withinCols", postHoc: "tukey" }),
      t,
      all(t),
    );
    close(summaryTerms.find((x) => x.name === "Column Factor")!.p, M.pB, 1e-6);
    tested.forEach((c, i) => {
      close(c.diff, M.withinGroups.diff[i]);
      close(c.p, M.withinGroups.tukey[i], 1e-6, 1e-10); // ptukey is accurate to about 1e-11 absolute
    });
    // The same subjects entered across a row give the same ANOVA.
    const t2 = grouped(
      M.data.map((grp) => [0, 1, 2].map((l) => grp.map((s) => s[l]))),
      5,
    );
    const b = twoWayCompute(analysis(t2, { rm2: "cols" }), t2, all(t2));
    close(b.summaryTerms.find((x) => x.name === "Row Factor")!.p, M.pB, 1e-6);
  });
  it("both factors repeated matches AnovaRM, and comparisons are paired", () => {
    const B = ref.bothrm;
    const r = bothRMAnova(B.data);
    const term = (n: string) => r.terms.find((x) => x.name === n)!;
    close(term("Row Factor").F!, B.A.F);
    close(term("Row Factor").p!, B.A.p, 1e-6);
    close(term("Column Factor").F!, B.B.F);
    close(term("Column Factor").p!, B.B.p, 1e-6);
    close(term("Interaction").F!, B.AB.F);
    close(term("Interaction").p!, B.AB.p, 1e-6);
    expect(term("Interaction").dfError).toBe(B.AB.dfd);
    const cells = [0, 1].map((i) =>
      [0, 1, 2].map((j) => B.data.map((s) => s[i][j])),
    );
    const t = grouped(cells, 5);
    const { tested } = twoWayCompute(
      analysis(t, { rm2: "both", postHoc: "bonferroni" }),
      t,
      all(t),
    );
    tested.forEach((c, i) => {
      close(c.diff, B.withinRows.diff[i]);
      close(c.p, B.withinRows.bonferroni[i], 1e-6);
    });
  });
  it("leaves out subjects with a blank cell", () => {
    const B = ref.bothrm;
    const cells: (number | null)[][][] = [0, 1].map((i) =>
      [0, 1, 2].map((j) => [
        ...B.data.map((s) => s[i][j]),
        j === 1 && i === 0 ? 3 : null,
      ]),
    );
    const t = grouped(cells, 6);
    const r = twoWayCompute(analysis(t, { rm2: "both", sphericity: true }), t, all(t));
    close(
      r.summaryTerms.find((x) => x.name === "Interaction")!.p,
      B.AB.p,
      1e-6,
    );
  });
});
