import { describe as suite, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import {
  resultsToCSV,
  resultsToXlsx,
  resultsHtml,
  sheetNames,
  tabGrid,
} from "../src/io/exportResults";
import type { AnalysisOutput } from "../src/analysis/output";

const OUT: AnalysisOutput = {
  summary: 'The means differ, "a lot", P=0.0004.',
  tabs: [
    {
      name: "ANOVA results",
      rows: [
        { label: "Table analyzed", value: "Plant growth, dried" },
        {
          label: "ANOVA table",
          section: true,
          values: ["SS", "DF", "MS", "F (DFn, DFd)", "P value"],
        },
        {
          label: "Treatment",
          values: ["3.766", "2", "1.883", "F (2, 27) = 4.846", "P=0.0159"],
        },
        { label: "Residual", values: ["10.49", "27", "0.3886", "", ""] },
      ],
      columns: ["", "", "", "", ""],
    },
    {
      name: "Multiple comparisons",
      rows: [
        {
          label: "ctrl vs. trt1",
          values: ["0.371", "−0.32 to 1.06", "No", "ns", "<0.0001"],
        },
      ],
    },
  ],
};

suite("results export", () => {
  it("lays out a tab as a grid without ragged empty columns", () => {
    const g = tabGrid(OUT.tabs[0], "One-way ANOVA");
    expect(g.rows[1].cells).toEqual([
      "ANOVA table",
      "SS",
      "DF",
      "MS",
      "F (DFn, DFd)",
      "P value",
    ]);
    expect(g.rows[3].cells).toEqual(["Residual", "10.49", "27", "0.3886"]);
  });
  it("writes RFC 4180 CSV with quoting", () => {
    const csv = resultsToCSV(OUT, "One-way ANOVA of Plant growth");
    expect(csv).toContain('"The means differ, ""a lot"", P=0.0004."');
    expect(csv).toContain(
      'Treatment,3.766,2,1.883,"F (2, 27) = 4.846",P=0.0159\r\n',
    );
    expect(csv).toContain('Table analyzed,"Plant growth, dried"');
  });
  it("makes valid, unique sheet names", () => {
    expect(
      sheetNames([
        "A/B: [x]?",
        "Multiple comparisons of a very long analysis name",
        "Multiple comparisons of a very long analysis name",
      ]),
    ).toEqual([
      "A B   x",
      "Multiple comparisons of a very ",
      "Multiple comparisons of a ver 2",
    ]);
  });
  it("builds an .xlsx package with a sheet per tab, numbers as numbers", () => {
    const files = unzipSync(
      resultsToXlsx([{ title: "One-way ANOVA", out: OUT }]),
    );
    expect(Object.keys(files).sort()).toEqual(
      [
        "[Content_Types].xml",
        "_rels/.rels",
        "xl/_rels/workbook.xml.rels",
        "xl/styles.xml",
        "xl/workbook.xml",
        "xl/worksheets/sheet1.xml",
        "xl/worksheets/sheet2.xml",
      ].sort(),
    );
    const s1 = strFromU8(files["xl/worksheets/sheet1.xml"]);
    expect(s1).toContain("<v>3.766</v>");
    expect(s1).toContain('<t xml:space="preserve">P=0.0159</t>');
    const s2 = strFromU8(files["xl/worksheets/sheet2.xml"]);
    expect(s2).toContain("&lt;0.0001");
    expect(strFromU8(files["xl/workbook.xml"])).toContain(
      'name="Multiple comparisons"',
    );
  });
  it("escapes text in the print view", () => {
    const html = resultsHtml([{ title: "A <b> & c", out: OUT }], "x");
    expect(html).toContain("A &lt;b&gt; &amp; c");
    expect(html).toContain("<h2>Multiple comparisons</h2>");
  });
});

import { tablesToXlsx } from '../src/io/exportResults';
import { tablesFromXlsx } from '../src/io/xlsx';
import { newTable as makeTable } from '../src/model/factory';

suite('data tables to Excel', () => {
  it('round-trips through the Excel reader, one sheet per table', () => {
    const a = makeTable('xy', 'Growth', { datasets: 2, rows: 3 });
    a.xTitle = 'Time';
    a.x = [0, 1, 2];
    a.datasets[0].title = 'Control';
    a.datasets[1].title = 'Drug';
    [[1, 2, 4], [1, 1.5, 2.25]].forEach((c, i) => c.forEach((v, r) => (a.datasets[i].values[r][0] = v)));
    const b = makeTable('column', 'Weights', { datasets: 1, rows: 2 });
    b.datasets[0].title = 'Mice';
    b.datasets[0].values[0][0] = 21.5;
    b.datasets[0].values[1][0] = 23;
    const back = tablesFromXlsx(tablesToXlsx([a, b])).tables;
    expect(back.map((t) => t.name)).toEqual(['Growth', 'Weights']);
    expect(back[0].kind).toBe('xy');
    expect(back[0].x).toEqual([0, 1, 2]);
    expect(back[0].datasets[1].values.map((r) => r[0])).toEqual([1, 1.5, 2.25]);
    expect(back[1].datasets[0].values.map((r) => r[0])).toEqual([21.5, 23]);
  });
});
