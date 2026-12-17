import { doeRoles } from "../analysis/doe";
import { gaugeRoles } from "../analysis/spc";
import { useUI } from "../model/ui";
import { goalsFor, type Goal } from "../analysis/guide";
import { Fragment, useState } from "react";
import { Modal } from "./Modal";
import { useFormFactor } from "../ui/formFactor";
import { useStore } from "../model/store";
import { ANALYSES, PLANNED, analysisDef } from "../analysis/registry";
import { isSummary } from "../model/summary";
import type { CompareFamily, PostHocMethod } from "../stats/posthoc";
import { FAMILY_NAMES, type TwoWayFamily } from "../analysis/twoway";
import {
  X_TRANSFORMS,
  Y_TRANSFORMS,
  normalizeTable,
  transformTable,
  type XTransform,
  type YTransform,
} from "../model/transform";
import { MODELS, model as getModel, type ModelId } from "../stats/nonlinear";
import { compileEquation } from "../stats/expr";
import type {
  Analysis,
  AnalysisOptions,
  AnalysisType,
  DataTable,
} from "../model/types";
import { letter } from "../model/factory";
import { msg, t } from "../i18n";

/**
 * Words that come from modules the analysis worker also loads (which must not load the
 * i18n store), listed here so the dictionaries carry them.
 */
const WORKER_WORDS = new Set<string>([
  msg("Dose-response, inhibition"), msg("Dose-response, stimulation"), msg("Enzyme kinetics and binding"), msg("Exponential"), msg("Other"),
  msg("Asymmetric sigmoidal, five parameters (log X)"), msg("Boltzmann sigmoid"), msg("Exponential growth"), msg("Gaussian"), msg("Michaelis-Menten"),
  msg("One phase association"), msg("One phase decay"), msg("One site, total binding"), msg("Power series"), msg("Second order polynomial (quadratic)"),
  msg("Specific binding with Hill slope"), msg("Straight line"), msg("Third order polynomial (cubic)"), msg("Two phase association"), msg("Two phase decay"),
  msg("log(agonist) vs. response (three parameters, Hill slope 1)"), msg("log(agonist) vs. response, variable slope (four parameters)"),
  msg("log(inhibitor) vs. response (three parameters, Hill slope −1)"), msg("log(inhibitor) vs. response, variable slope (four parameters)"),
  msg("Y = ln(Y / (1 − Y)), for fractions"), msg("Y = arcsin(√Y), for fractions"), msg("Leave X as it is"),
  msg("Compare columns within each row"), msg("Compare rows within each column"), msg("Compare column means (main column effect)"),
  msg("Compare row means (main row effect)"), msg("Compare every cell mean with every other"),
  // Test names without " (recommended)", for the two-way list.
  msg("Tukey"), msg("Dunnett"),
]);
const word = (s: string) => (WORKER_WORDS.has(s) ? t(s) : s);

interface Props {
  table: DataTable;
  existing?: Analysis;
  /** Open with this analysis already picked, at its settings. */
  start?: AnalysisType;
  onClose: () => void;
}

const T_KINDS = [
  {
    v: "unpaired",
    name: msg("Unpaired t test"),
    note: msg("Different subjects in each group, and you assume both groups have the same SD."),
  },
  {
    v: "welch",
    name: msg("Unpaired t test with Welch's correction"),
    note: msg("Different subjects, and you don't assume equal SDs."),
  },
  {
    v: "paired",
    name: msg("Paired t test"),
    note: msg("Each row is one subject measured twice, or matched pairs."),
  },
] as const;

const RM2_CHOICES: {
  v: NonNullable<AnalysisOptions["rm2"]>;
  name: string;
  note: string;
}[] = [
  {
    v: "none",
    name: msg("No matching"),
    note: msg("Every value comes from a different subject."),
  },
  {
    v: "rows",
    name: msg("Each subcolumn is one subject, measured in every row"),
    note: msg("Matched values are stacked down a subcolumn. The rows are repeated."),
  },
  {
    v: "cols",
    name: msg("Each subcolumn is one subject, measured in every column"),
    note: msg("Matched values are spread across a row. The columns are repeated."),
  },
  {
    v: "both",
    name: msg("Both factors repeated"),
    note: msg("Subcolumn 1 is the same subject in every row and column."),
  },
];

const ALL_TESTS: [PostHocMethod, string][] = [
  ["tukey", msg("Tukey (recommended)")],
  ["bonferroni", msg("Bonferroni")],
  ["sidak", msg("Šídák")],
  ["holm-sidak", msg("Holm-Šídák (more power, no confidence intervals)")],
  ["lsd", msg("Fisher's LSD (no correction for multiple comparisons)")],
];
const CONTROL_TESTS: [PostHocMethod, string][] = [
  ["dunnett", msg("Dunnett (recommended)")],
  ["bonferroni", msg("Bonferroni")],
  ["sidak", msg("Šídák")],
  ["holm-sidak", msg("Holm-Šídák (more power, no confidence intervals)")],
  ["lsd", msg("Fisher's LSD (no correction for multiple comparisons)")],
];

/** A number typed in a field, or undefined when it is empty or not a number. */
const optNum = (s: string) => (s.trim() === "" || !Number.isFinite(Number(s.replace(",", "."))) ? undefined : Number(s.replace(",", ".")));

export function AnalyzeDialog({ table, existing, start, onClose }: Props) {
  const { addAnalysis, updateAnalysis, addTable } = useStore();
  // Tables entered as mean and error can't run analyses that need every value.
  const available = ANALYSES.filter(
    (a) =>
      a.tables.includes(table.kind) &&
      !(a.rawOnly && isSummary(table)) &&
      !(a.makesTable && existing),
  );
  const defaultType: AnalysisType = {
    xy: "linreg",
    column: table.datasets.length === 2 ? "ttest" : "anova1",
    grouped: "anova2",
    contingency: "contingency",
    survival: "survival",
    parts: "fraction",
    multi: "correlation",
    nested: "nested",
  }[table.kind] as AnalysisType;
  const [type, setType] = useState<AnalysisType>(existing?.type ?? (start && available.some((a) => a.type === start) ? start : defaultType));
  // Help me choose: plain-language questions, each leading to the analysis that answers it.
  const goals = goalsFor(table, available.map((a) => a.type));
  const [guiding, setGuiding] = useState(false);
  /** Not-built-yet groups the person has unfolded; all start folded. */
  const [openLater, setOpenLater] = useState<string[]>([]);
  const [goal, setGoal] = useState<Goal | null>(null);
  const def = analysisDef(type, table.kind);
  // Single-data-set analyses start with just the first data set ticked; switching back to
  // an analysis that needs more ticks them all again.
  // On a phone the dialog is two steps: pick the analysis, then its options.
  const phone = useFormFactor() === "phone";
  const [step, setStep] = useState<"pick" | "set">(existing || start ? "set" : "pick");
  const pickType = (next: AnalysisType) => {
    setType(next);
    setStep("set");
    if (existing) return;
    const d = analysisDef(next, table.kind);
    // The general linear model uses text columns as factors; the other analyses want numbers.
    if (next === "glm") return setChosen(table.datasets.map((x) => x.id));
    if (next === "gaugerr") return setChosen(table.datasets.map((x) => x.id));
    if (next === "doe") return setChosen(table.datasets.filter((x) => !x.levels).map((x) => x.id));
    if ((type === "glm" || type === "gaugerr") && table.datasets.some((x) => !x.levels)) return setChosen(chosen.filter((id) => !table.datasets.find((x) => x.id === id)?.levels));
    if (d.maxSets === 1 && chosen.length > 1) setChosen(chosen.slice(0, 1));
    else if (chosen.length < d.minSets) setChosen(table.datasets.map((x) => x.id));
  };
  const o0 = existing?.options ?? {};
  const xsPos = table.x.filter((v): v is number => v !== null);
  const spans =
    xsPos.length > 2 &&
    xsPos.every((v) => v > 0) &&
    Math.max(...xsPos) / Math.min(...xsPos) >= 1000;
  const [paired, setPaired] = useState(!!o0.paired);
  const [logValues, setLogValues] = useState(!!o0.logValues);
  const [corrKind, setCorrKind] = useState<"pearson" | "spearman" | "kendall">(
    o0.corrKind ?? "pearson",
  );
  const [baseline, setBaseline] = useState(String(o0.baseline ?? 0));
  const [compareFit, setCompareFit] = useState<string>(
    o0.compareFit ?? "none",
  );
  const [modelId, setModelId] = useState<ModelId>(
    o0.model ?? (spans ? "agonist4" : "decay1"),
  );
  const [logX, setLogX] = useState(o0.logX ?? spans);
  const [customEq, setCustomEq] = useState(o0.customEq ?? "Y = Bottom + (Top - Bottom) / (1 + exp(-K*X))");
  const [customInit, setCustomInit] = useState<Record<string, string>>(
    Object.fromEntries(Object.entries(o0.customInit ?? {}).map(([k, v]) => [k, String(v)])),
  );
  const [fixedOn, setFixedOn] = useState<Record<string, boolean>>(
    Object.fromEntries(Object.keys(o0.fixedParams ?? {}).map((k) => [k, true])),
  );
  const [fixedVal, setFixedVal] = useState<Record<string, string>>(
    Object.fromEntries(Object.entries(o0.fixedParams ?? {}).map(([k, v]) => [k, String(v)])),
  );
  const [fitWeight, setFitWeight] = useState<"none" | "y" | "y2">(o0.fitWeight ?? "none");
  const [fitMethod, setFitMethod] = useState<"ls" | "robust" | "rout">(o0.fitMethod ?? "ls");
  const [routQ, setRoutQ] = useState(String(o0.routQ ?? 1));
  // The equation being set up: a built-in model, or the user's own (null while it doesn't parse).
  let eqError = "";
  let curModel: { params: string[]; logX?: boolean; equation: string } | null = null;
  if (modelId === "custom") {
    try {
      const c = compileEquation(customEq);
      curModel = { params: c.params, equation: `Y = ${c.text}` };
    } catch (e) {
      eqError = e instanceof Error ? e.message : String(e);
    }
  } else curModel = getModel(modelId);
  const curParams = curModel?.params ?? [];
  const badEq = (type === "nonlin" || type === "interpolate") && modelId === "custom" && !!eqError;
  const [correction, setCorrection] = useState<"holm-sidak" | "fdr">(
    o0.correction ?? "holm-sidak",
  );
  const [welch, setWelch] = useState(o0.tKind === "welch");
  const [multiMW, setMultiMW] = useState(!!o0.multiNonparam);
  const [demRatio, setDemRatio] = useState(String(o0.demingRatio ?? 1));
  const [survTimes, setSurvTimes] = useState(o0.survTimes ?? "");
  const [levels3, setLevels3] = useState(String(o0.levels3 ?? 2));
  const [timeVar, setTimeVar] = useState<string>(o0.timeVar ?? "");
  const [eventVar, setEventVar] = useState<string>(o0.eventVar ?? "");
  const [yVar, setYVar] = useState<string>(o0.yVar ?? "");
  const [clMethod, setClMethod] = useState<"hierarchical" | "kmeans">(o0.clusterMethod ?? "hierarchical");
  const [clLink, setClLink] = useState<"ward" | "average" | "complete" | "single">(o0.linkage ?? "ward");
  const [clK, setClK] = useState(o0.clusterK ? String(o0.clusterK) : "");
  const [clStd, setClStd] = useState(o0.clusterStandardize ?? true);
  const [glmFactors, setGlmFactors] = useState<string[] | undefined>(o0.glmFactors);
  const [spcN, setSpcN] = useState(String(o0.spcSubgroup ?? 1));
  const [spcChart, setSpcChart] = useState<"auto" | "imr" | "xbarr" | "xbars">(o0.spcChart ?? "auto");
  const [spcRules, setSpcRules] = useState<"limits" | "we" | "nelson">(o0.spcRules ?? "we");
  const [specL, setSpecL] = useState(o0.specLSL != null ? String(o0.specLSL) : "");
  const [specU, setSpecU] = useState(o0.specUSL != null ? String(o0.specUSL) : "");
  const [specT, setSpecT] = useState(o0.specTarget != null ? String(o0.specTarget) : "");
  const [grrRoles, setGrrRoles] = useState<{ part?: string; operator?: string; y?: string }>({ part: o0.grrPart, operator: o0.grrOperator, y: o0.yVar });
  const [stabLo, setStabLo] = useState(o0.stabLower != null ? String(o0.stabLower) : "");
  const [stabHi, setStabHi] = useState(o0.stabUpper != null ? String(o0.stabUpper) : "");
  const [grrTol, setGrrTol] = useState(o0.grrTolerance != null ? String(o0.grrTolerance) : "");
  const [doeFactors, setDoeFactors] = useState<string[] | undefined>(o0.doeFactors);
  const [doeModel, setDoeModel] = useState<"auto" | "linear" | "interactions" | "quadratic">(o0.doeModel ?? "auto");
  const [glmInter, setGlmInter] = useState<"none" | "factors" | "all">(o0.glmInteractions ?? "factors");
  const [countModel, setCountModel] = useState<"poisson" | "quasi" | "negbin">(o0.countModel ?? "poisson");
  const [exposureVar, setExposureVar] = useState<string>(o0.exposureVar ?? "");
  const [rowScope, setRowScope] = useState<"each" | "all">(o0.rowScope ?? "each");
  const [diag, setDiag] = useState(!!o0.diagnostic);
  const [contTest, setContTest] = useState<"fisher" | "chisq" | "mcnemar">(
    o0.contTest ?? "fisher",
  );
  const [yates, setYates] = useState(!!o0.yates);
  const [family, setFamily] = useState<CompareFamily>(o0.family ?? "all");
  const [postHocAll, setPostHocAll] = useState<PostHocMethod>(
    o0.family !== "control" && o0.postHoc ? o0.postHoc : "tukey",
  );
  const [postHocCtl, setPostHocCtl] = useState<PostHocMethod>(
    o0.family === "control" && o0.postHoc ? o0.postHoc : "dunnett",
  );
  const [controlId, setControlId] = useState<string>(
    existing?.datasetIds[o0.control ?? 0] ?? table.datasets[0]?.id ?? "",
  );
  const [sphericity, setSphericity] = useState(!!o0.sphericity);
  const [unequalVar, setUnequalVar] = useState(!!o0.unequalVar);
  const [mu, setMu] = useState(String(o0.mu ?? 0));
  const [oneTest, setOneTest] = useState<"t" | "wilcoxon" | "both">(
    o0.oneTest ?? "t",
  );
  const [binAuto, setBinAuto] = useState(o0.binWidth === undefined);
  const [binWidth, setBinWidth] = useState(String(o0.binWidth ?? ""));
  const [binStart, setBinStart] = useState(String(o0.binStart ?? ""));
  const [freqAs, setFreqAs] = useState<"count" | "percent" | "fraction">(
    o0.freqAs ?? "count",
  );
  const [cumulative, setCumulative] = useState(!!o0.cumulative);
  const [yOp, setYOp] = useState<YTransform>("log10");
  const [yK, setYK] = useState("1");
  const [xOp, setXOp] = useState<XTransform>("none");
  const [xK, setXK] = useState("1");
  const [normZero, setNormZero] = useState<"min" | "zero" | "value">("min");
  const [normZeroVal, setNormZeroVal] = useState("0");
  const [normTop, setNormTop] = useState<"max" | "value">("max");
  const [normTopVal, setNormTopVal] = useState("100");
  const [normAs, setNormAs] = useState<"percent" | "fraction">("percent");
  const [rm2, setRm2] = useState<NonNullable<AnalysisOptions["rm2"]>>(
    o0.rm2 ?? "none",
  );
  const [family2, setFamily2] = useState<TwoWayFamily>(
    o0.family2 ?? "withinRows",
  );
  const [vsControl, setVsControl] = useState(!!o0.vsControl);
  const [outAlpha, setOutAlpha] = useState(String(o0.outlierAlpha ?? 0.05));
  const [outIterate, setOutIterate] = useState(o0.outlierIterate ?? true);
  const [postHoc2, setPostHoc2] = useState<PostHocMethod | "">(
    o0.postHoc ?? "",
  );
  const [chosen, setChosen] = useState<string[]>(
    // Category (text) columns start unticked: the tests here want numbers.
    existing?.datasetIds ?? (table.datasets.some((d) => !d.levels) ? table.datasets.filter((d) => !d.levels) : table.datasets).map((d) => d.id),
  );
  const [tKind, setTKind] = useState<"unpaired" | "welch" | "paired">(
    existing?.options.tKind ?? "unpaired",
  );
  // Equivalence bounds start at ±20% of the first data set's mean, a common margin, until edited.
  const eqGuess = (() => {
    const vals = (table.datasets.find((d) => chosen.includes(d.id))?.values ?? []).flat().filter((v): v is number => typeof v === "number");
    const m = vals.length ? Math.abs(vals.reduce((x, y) => x + y, 0) / vals.length) : 1;
    return Number((0.2 * (m || 1)).toPrecision(2));
  })();
  const [eqLow, setEqLow] = useState(o0.eqLow !== undefined ? String(o0.eqLow) : "");
  const [eqHigh, setEqHigh] = useState(o0.eqHigh !== undefined ? String(o0.eqHigh) : "");
  const eqLowN = eqLow.trim() === "" ? -eqGuess : Number(eqLow);
  const eqHighN = eqHigh.trim() === "" ? eqGuess : Number(eqHigh);
  const [tolCov, setTolCov] = useState(String(o0.tolCoverage ?? 0.95));
  const [kappaW, setKappaW] = useState<"none" | "linear" | "quadratic">(o0.kappaWeights ?? "none");

  const picked = table.datasets
    .filter((d) => chosen.includes(d.id))
    .map((d) => d.id);
  /** Factor data sets for the general linear model: the user's choice, else the text columns. */
  const glmFactorList = (y: string) =>
    picked.filter((id) => id !== y && (glmFactors ? glmFactors.includes(id) || !!table.datasets.find((d) => d.id === id)?.levels : !!table.datasets.find((d) => d.id === id)?.levels));
  const grr = (() => {
    const g = gaugeRoles(table, picked);
    const ok = (id?: string) => (id && picked.includes(id) ? id : undefined);
    return { part: ok(grrRoles.part) ?? g.part, operator: ok(grrRoles.operator) ?? g.operator, y: ok(grrRoles.y) ?? g.y };
  })();
  const tooFew = picked.length < def.minSets;
  const tooMany = def.maxSets !== undefined && picked.length > def.maxSets;

  // Two-way ANOVA: a mixed design can't compare every cell with every other, and
  // comparing every cell has no single control.
  const rmOn = rm2 !== "none" && !isSummary(table);
  const fam2: TwoWayFamily =
    family2 === "allCells" && rmOn && rm2 !== "both" ? "withinRows" : family2;
  const ctl2 = vsControl && fam2 !== "allCells";
  const tests2 = ctl2 ? CONTROL_TESTS : ALL_TESTS;
  const post2: PostHocMethod | "" =
    postHoc2 && tests2.some(([v]) => v === postHoc2) ? postHoc2 : "";
  const ctlWhat =
    fam2 === "withinCols" || fam2 === "mainRows" ? "row" : "column";

  // One-way ANOVA without equal SDs: Welch's test, compared by Games-Howell or Dunnett's T3.
  const uneq = unequalVar && !paired && !isSummary(table);
  const uneqTests: [PostHocMethod, string][] =
    family === "control"
      ? [["dunnett-t3", msg("Dunnett's T3 (recommended)")]]
      : [
          [
            "games-howell",
            msg("Games-Howell (recommended with 50 or more values per column)"),
          ],
          ["dunnett-t3", msg("Dunnett's T3 (recommended with fewer values)")],
        ];
  const [uneqPick, setUneqPick] = useState<PostHocMethod>(
    o0.unequalVar && o0.postHoc ? o0.postHoc : "games-howell",
  );
  const uneqTest: PostHocMethod = uneqTests.some(([v]) => v === uneqPick)
    ? uneqPick
    : uneqTests[0][0];

  function run() {
    if (tooFew || tooMany || badEq) return;
    if (def.makesTable) {
      const made =
        type === "transform"
          ? transformTable(
              table,
              picked,
              yOp,
              Number(yK) || 0,
              xOp,
              Number(xK) || 1,
            )
          : normalizeTable(table, picked, {
              zero: normZero === "value" ? Number(normZeroVal) || 0 : normZero,
              hundred: normTop === "value" ? Number(normTopVal) || 0 : "max",
              as: normAs,
            });
      addTable(made.kind, made.name, made);
      onClose();
      return;
    }
    const options: AnalysisOptions =
      type === "equivalence"
        ? { tKind, eqLow: eqLowN, eqHigh: eqHighN }
        : type === "distfit"
        ? { tolCoverage: Number(tolCov) }
        : type === "spc"
        ? {
            spcSubgroup: Math.max(1, Math.min(25, Math.round(Number(spcN)) || 1)),
            spcChart: spcChart,
            spcRules: spcRules,
            specLSL: optNum(specL),
            specUSL: optNum(specU),
            specTarget: optNum(specT),
          }
        : type === "stability"
        ? { stabLower: optNum(stabLo), stabUpper: optNum(stabHi) }
        : type === "gaugerr"
        ? { grrPart: grr.part, grrOperator: grr.operator, yVar: grr.y, grrTolerance: optNum(grrTol) }
        : type === "kappa"
        ? { kappaWeights: kappaW }
        : type === "cmh"
        ? { yates }
        : type === "ttest"
        ? { tKind }
        : type === "nonparam"
          ? { paired }
          : type === "normality"
            ? { logValues }
            : type === "correlation"
              ? { corrKind }
              : type === "auc"
                ? { baseline: Number(baseline) || 0 }
                : type === "nonlin" || type === "interpolate"
                  ? {
                      model: modelId,
                      logX: logX && !!curModel?.logX,
                      fitWeight: fitWeight === "none" ? undefined : fitWeight,
                      ...(fitMethod !== "ls" ? { fitMethod } : {}),
                      ...(fitMethod === "rout" ? { routQ: Number(routQ) > 0 ? Number(routQ) : 1 } : {}),
                      ...(() => {
                        const fx: Record<string, number> = {};
                        for (const p of curParams) if (fixedOn[p] && Number.isFinite(Number(fixedVal[p])) && (fixedVal[p] ?? "").trim() !== "") fx[p] = Number(fixedVal[p]);
                        return Object.keys(fx).length ? { fixedParams: fx } : {};
                      })(),
                      ...(modelId === "custom"
                        ? {
                            customEq,
                            customInit: Object.fromEntries(
                              curParams.map((p) => [p, Number.isFinite(Number(customInit[p])) && (customInit[p] ?? "").trim() !== "" ? Number(customInit[p]) : 1]),
                            ),
                          }
                        : {}),
                      ...(type === "nonlin" && compareFit !== "none"
                        ? {
                            compareFit:
                              compareFit === "oneCurve" ||
                              curParams.includes(compareFit)
                                ? compareFit
                                : curParams[0],
                          }
                        : {}),
                    }
                  : type === "multit"
                    ? { correction, tKind: welch ? "welch" : "unpaired", multiNonparam: multiMW }
                    : type === "contingency"
                      ? { contTest, yates, diagnostic: diag }
                      : type === "anova1"
                        ? {
                            paired: paired && !isSummary(table),
                            sphericity,
                            family,
                            postHoc:
                              family === "control" ? postHocCtl : postHocAll,
                            control: Math.max(0, picked.indexOf(controlId)),
                            unequalVar: uneq,
                            ...(uneq ? { postHoc: uneqTest } : {}),
                          }
                        : type === "rowstats"
                          ? { rowScope }
                        : type === "anova3"
                          ? { levels3: Math.max(2, Math.round(Number(levels3) || 2)) }
                        : type === "cox"
                          ? {
                              timeVar: picked.includes(timeVar) ? timeVar : picked[0],
                              eventVar: picked.includes(eventVar) && eventVar !== (picked.includes(timeVar) ? timeVar : picked[0]) ? eventVar : picked.find((p) => p !== (picked.includes(timeVar) ? timeVar : picked[0])),
                            }
                        : type === "survival"
                          ? { survTimes: survTimes.trim() || undefined }
                        : type === "deming"
                          ? { demingRatio: Number(demRatio) > 0 ? Number(demRatio) : 1 }
                        : type === "multireg" || type === "logistic"
                          ? { yVar: picked.includes(yVar) ? yVar : picked[0] }
                        : type === "cluster"
                          ? {
                              clusterMethod: clMethod,
                              linkage: clLink,
                              clusterK: Number(clK) >= 2 ? Math.round(Number(clK)) : undefined,
                              clusterStandardize: clStd,
                            }
                        : type === "doe"
                          ? { doeFactors: doeRoles(table, picked, doeFactors).factors, doeModel }
                        : type === "glm"
                          ? (() => {
                              const y = picked.includes(yVar) ? yVar : picked[0];
                              return { yVar: y, glmFactors: glmFactorList(y), glmInteractions: glmInter };
                            })()
                        : type === "poisson"
                          ? {
                              yVar: picked.includes(yVar) ? yVar : picked[0],
                              countModel,
                              exposureVar: picked.includes(exposureVar) && exposureVar !== (picked.includes(yVar) ? yVar : picked[0]) ? exposureVar : undefined,
                            }
                        : type === "outliers"
                          ? { outlierAlpha: Number(outAlpha), outlierIterate: outIterate }
                        : type === "onesample"
                          ? { mu: Number(mu) || 0, oneTest }
                          : type === "frequency"
                            ? {
                                binWidth:
                                  !binAuto && Number(binWidth) > 0
                                    ? Number(binWidth)
                                    : undefined,
                                binStart:
                                  !binAuto &&
                                  binStart.trim() !== "" &&
                                  Number.isFinite(Number(binStart))
                                    ? Number(binStart)
                                    : undefined,
                                freqAs,
                                cumulative,
                              }
                            : type === "anova2"
                              ? {
                                  rm2: isSummary(table) ? "none" : rm2,
                                  sphericity,
                                  family2: fam2,
                                  vsControl: ctl2,
                                  postHoc: post2 || undefined,
                                }
                              : {};
    if (existing) {
      updateAnalysis(existing.id, { type, datasetIds: picked, options });
    } else {
      const base = def.name.replace(/ \(.*\)$/, "");
      const nm =
        type === "ttest"
          ? T_KINDS.find((k) => k.v === tKind)!.name
          : type === "nonparam"
            ? picked.length === 2
              ? paired
                ? "Wilcoxon test"
                : "Mann-Whitney test"
              : paired
                ? "Friedman test"
                : "Kruskal-Wallis test"
            : type === "normality"
              ? logValues
                ? "Lognormality tests"
                : "Normality tests"
              : type === "nonlin"
                ? "Nonlinear fit"
                : type === "interpolate"
                  ? "Interpolation"
                  : type === "nested"
                    ? picked.length === 2
                      ? "Nested t test"
                      : "Nested one-way ANOVA"
                    : type === "survival"
                      ? "Survival analysis"
                      : type === "contingency"
                        ? "Contingency analysis"
                        : type === "anova1" && paired && !isSummary(table)
                          ? "RM one-way ANOVA"
                          : type === "anova1" && uneq
                            ? "Welch's ANOVA"
                            : type === "onesample"
                              ? oneTest === "wilcoxon"
                                ? "Wilcoxon signed-rank test"
                                : oneTest === "both"
                                  ? "One sample t and Wilcoxon tests"
                                  : "One sample t test"
                              : type === "anova2" &&
                                  rm2 !== "none" &&
                                  !isSummary(table)
                                ? "RM two-way ANOVA"
                                : base;
      addAnalysis({
        type,
        tableId: table.id,
        datasetIds: picked,
        options,
        name: `${nm} of ${table.name}`,
      });
    }
    onClose();
  }

  const groups = [
    ...new Set([
      ...available.map((a) => a.group),
      ...PLANNED.map((p) => p.group),
    ]),
  ];

  return (
    <Modal
      wide
      title={existing ? t("Change analysis parameters") : t("Analyze {name}", { name: table.name })}
      onClose={onClose}
      footer={
        <>
          <span className="foot-msg" role="status">
            {tooFew
              ? def.minSets > 1 ? t("Choose at least {n} data sets.", { n: def.minSets }) : t("Choose at least 1 data set.")
              : tooMany
                ? t("Choose exactly {n} data sets.", { n: def.maxSets ?? 0 })
                : badEq
                  ? t("Fix the equation first.")
                  : ""}
          </span>
          {phone && step === "set" && !existing ? (
            <button className="btn ghost" onClick={() => setStep("pick")}>
              {t("Back")}
            </button>
          ) : (
            <button className="btn ghost" onClick={onClose}>
              {t("Cancel")}
            </button>
          )}
          {phone && step === "pick" ? (
            <button className="btn primary" onClick={() => setStep("set")}>
              {t("Next: options")}
            </button>
          ) : (
          <button
            className={`btn primary${phone ? " analyze-run" : ""}`}
            data-learn="run-analysis"
            disabled={tooFew || tooMany || badEq}
            onClick={run}
          >
            {existing
              ? t("Update results")
              : def.makesTable
                ? t("Make the new table")
                : t("Run analysis")}
          </button>
          )}
        </>
      }
    >
      <div className="an" data-step={phone ? step : undefined}>
        <div className="an-list">
          {!existing && goals.length > 0 && (
            <button className={`an-guide-btn${guiding ? " on" : ""}`} aria-expanded={guiding} onClick={() => setGuiding(!guiding)}>
              <svg viewBox="0 0 16 16" aria-hidden>
                <circle cx="8" cy="8" r="6.2" />
                <path d="M6.3 6.2a1.8 1.8 0 1 1 2.4 1.7c-.5.2-.7.6-.7 1.1v.4M8 11.4v.1" />
              </svg>
              {guiding ? t("Show every analysis") : t("Help me choose")}
            </button>
          )}
          {guiding && (
            <div className="an-guide" role="list" aria-label={t("What do you want to know?")}>
              <p className="an-guide-q">{t("What do you want to know?")}</p>
              {goals.map((g) => (
                <button
                  key={g.question}
                  role="listitem"
                  className={`an-goal${goal?.question === g.question ? " on" : ""}`}
                  onClick={() => {
                    setGoal(g);
                    pickType(g.type);
                  }}
                >
                  <span>{t(g.question)}</span>
                  <small>{t(available.find((a) => a.type === g.type)?.name ?? "")}</small>
                </button>
              ))}
            </div>
          )}
          {!guiding && groups.map((g) => {
            const ready = available.filter((a) => a.group === g);
            const later = PLANNED.find((p) => p.group === g)?.items ?? [];
            if (!ready.length && !later.length) return null;
            // Groups with nothing built yet start folded so they don't crowd the usable list.
            const foldable = !ready.length;
            const open = !foldable || openLater.includes(g);
            return (
              <div key={g} className={`an-group${foldable ? " an-later" : ""}`}>
                {foldable ? (
                  <h4>
                    <button
                      className="an-fold"
                      aria-expanded={open}
                      onClick={() => setOpenLater(open ? openLater.filter((x) => x !== g) : [...openLater, g])}
                    >
                      <svg viewBox="0 0 12 12" aria-hidden>
                        <path d="M4 2.5 7.5 6 4 9.5" />
                      </svg>
                      {t(g)}
                      <span className="an-fold-n">{later.length}</span>
                    </button>
                  </h4>
                ) : (
                  <h4>{t(g)}</h4>
                )}
                {ready.map((a) => (
                  <button
                    key={a.type + a.group}
                    className={`an-item${type === a.type ? " on" : ""}`}
                    data-type={a.type}
                    onClick={() => pickType(a.type)}
                    aria-pressed={type === a.type}
                  >
                    {t(a.name)}
                  </button>
                ))}
                {open && later.map((n) => (
                  <div key={n.name} className="an-item later" aria-disabled title={t(n.what)}>
                    {t(n.name)}
                    <small>{t(n.what)}</small>
                  </div>
                ))}
              </div>
            );
          })}
        </div>

        <div className="an-detail">
          <h3>{t(def.name)}</h3>
          <p className="muted">{t(def.blurb)}</p>
          {goal && goal.type === type && (
            <p className="an-tip">
              <strong>{t("Before you run it:")}</strong> {t(goal.tip)}
            </p>
          )}

          <fieldset>
            <legend>{t("Data sets to analyze")}</legend>
            <div className="ds-list">
              {table.datasets.map((d, i) => (
                <label key={d.id} className="check">
                  <input
                    type="checkbox"
                    checked={chosen.includes(d.id)}
                    onChange={(e) =>
                      setChosen(
                        e.target.checked
                          ? [...chosen, d.id]
                          : chosen.filter((x) => x !== d.id),
                      )
                    }
                  />
                  <span className="ds-letter">{letter(i)}</span>{" "}
                  {d.title || t("Data set {letter}", { letter: letter(i) })}
                </label>
              ))}
            </div>
          </fieldset>

          {type === "ttest" && (
            <fieldset>
              <legend>{t("Experimental design")}</legend>
              {T_KINDS.filter(
                (k) => !(k.v === "paired" && isSummary(table)),
              ).map((k) => (
                <label key={k.v} className="radio">
                  <input
                    type="radio"
                    name="tkind"
                    checked={tKind === k.v}
                    onChange={() => setTKind(k.v)}
                  />
                  <span>
                    {t(k.name)}
                    <small>{t(k.note)}</small>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {type === "equivalence" && (
            <>
              <fieldset>
                <legend>{t("Equivalence bounds")}</legend>
                <label className="field inline">
                  <span>{t("Lower bound")}</span>
                  <input type="number" step="any" value={eqLow} placeholder={String(-eqGuess)} onChange={(e) => setEqLow(e.target.value)} />
                </label>
                <label className="field inline">
                  <span>{t("Upper bound")}</span>
                  <input type="number" step="any" value={eqHigh} placeholder={String(eqGuess)} onChange={(e) => setEqHigh(e.target.value)} />
                </label>
                <p className="hint">{t("Bounds on the difference (second minus first): the smallest differences that would matter. Until you enter them, ±20% of the first data set's mean is used.")}</p>
              </fieldset>
              <fieldset>
                <legend>{t("Experimental design")}</legend>
                {T_KINDS.map((k) => (
                  <label key={k.v} className="radio">
                    <input type="radio" name="eqkind" checked={tKind === k.v} onChange={() => setTKind(k.v)} />
                    <span>
                      {t(k.name)}
                      <small>{t(k.note)}</small>
                    </span>
                  </label>
                ))}
              </fieldset>
            </>
          )}
          {type === "spc" && (
            <>
              <fieldset>
                <legend>{t("Chart")}</legend>
                <label className="field inline">
                  <span>{t("Values per subgroup")}</span>
                  <input inputMode="numeric" value={spcN} onChange={(e) => setSpcN(e.target.value)} style={{ width: 64 }} />
                </label>
                <p className="hint">{t("Values are read down each column in the order measured. 1 plots each value; 2 or more groups consecutive values, such as five tablets sampled each hour.")}</p>
                <label className="field inline">
                  <span>{t("Chart type")}</span>
                  <select value={spcChart} onChange={(e) => setSpcChart(e.target.value as typeof spcChart)}>
                    <option value="auto">{t("Automatic (by subgroup size)")}</option>
                    <option value="imr">{t("Individuals and moving range")}</option>
                    <option value="xbarr">{t("Mean and range")}</option>
                    <option value="xbars">{t("Mean and SD")}</option>
                  </select>
                </label>
                <label className="field inline">
                  <span>{t("Run rules")}</span>
                  <select value={spcRules} onChange={(e) => setSpcRules(e.target.value as typeof spcRules)}>
                    <option value="we">{t("Western Electric rules")}</option>
                    <option value="nelson">{t("All eight Nelson rules")}</option>
                    <option value="limits">{t("Points beyond the limits only")}</option>
                  </select>
                </label>
              </fieldset>
              <fieldset>
                <legend>{t("Specification limits (for capability)")}</legend>
                <div className="spec-row">
                  <label className="field inline">
                    <span>{t("Lower (LSL)")}</span>
                    <input inputMode="decimal" value={specL} onChange={(e) => setSpecL(e.target.value)} />
                  </label>
                  <label className="field inline">
                    <span>{t("Target")}</span>
                    <input inputMode="decimal" value={specT} onChange={(e) => setSpecT(e.target.value)} />
                  </label>
                  <label className="field inline">
                    <span>{t("Upper (USL)")}</span>
                    <input inputMode="decimal" value={specU} onChange={(e) => setSpecU(e.target.value)} />
                  </label>
                </div>
                <p className="hint">{t("Leave empty for the control chart alone. With one or both limits you also get Cp, Cpk, Pp and Ppk.")}</p>
              </fieldset>
            </>
          )}
          {type === "stability" && (
            <fieldset>
              <legend>{t("Acceptance criterion")}</legend>
              <div className="spec-row">
                <label className="field inline">
                  <span>{t("Lower limit")}</span>
                  <input inputMode="decimal" value={stabLo} onChange={(e) => setStabLo(e.target.value)} />
                </label>
                <label className="field inline">
                  <span>{t("Upper limit")}</span>
                  <input inputMode="decimal" value={stabHi} onChange={(e) => setStabHi(e.target.value)} />
                </label>
              </div>
              <p className="hint">{t("Enter the specification the product must meet until it expires, such as 95 for an assay of at least 95% of label claim. X is the storage time and each data set is one batch. With one limit the bound is one-sided 95%; with both, each side is 97.5%.")}</p>
            </fieldset>
          )}
          {type === "gaugerr" && (
            <fieldset>
              <legend>{t("Columns")}</legend>
              {(
                [
                  ["part", msg("Part")],
                  ["operator", msg("Operator")],
                  ["y", msg("Measurement")],
                ] as const
              ).map(([k, name]) => (
                <label className="field inline" key={k}>
                  <span>{t(name)}</span>
                  <select value={grr[k] ?? ""} onChange={(e) => setGrrRoles({ ...grr, [k]: e.target.value })}>
                    {picked.map((id) => (
                      <option key={id} value={id}>
                        {table.datasets.find((d) => d.id === id)?.title || id}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              <label className="field inline">
                <span>{t("Tolerance (USL − LSL), optional")}</span>
                <input inputMode="decimal" value={grrTol} onChange={(e) => setGrrTol(e.target.value)} style={{ width: 90 }} />
              </label>
              <p className="hint">{t("One row per measurement. Every operator measures every part the same number of times, at least twice.")}</p>
            </fieldset>
          )}
          {type === "distfit" && (
            <fieldset>
              <legend>{t("Tolerance interval")}</legend>
              <label className="field inline">
                <span>{t("Proportion of the population to cover")}</span>
                <select value={tolCov} onChange={(e) => setTolCov(e.target.value)}>
                  <option value="0.9">90%</option>
                  <option value="0.95">95%</option>
                  <option value="0.99">99%</option>
                  <option value="0.999">99.9%</option>
                </select>
              </label>
              <p className="hint">{t("With 95% confidence. The interval assumes a Gaussian population; check the fits first.")}</p>
            </fieldset>
          )}
          {type === "kappa" && (
            <fieldset>
              <legend>{t("Weights")}</legend>
              {(
                [
                  ["none", msg("Unweighted"), msg("Every disagreement counts the same. Right for categories with no order.")],
                  ["linear", msg("Linear weights"), msg("Ordered categories: near misses count as partial agreement.")],
                  ["quadratic", msg("Quadratic weights"), msg("Ordered categories: near misses count more, far misses less.")],
                ] as const
              ).map(([v, n, note]) => (
                <label key={v} className="radio">
                  <input type="radio" name="kw" checked={kappaW === v} onChange={() => setKappaW(v)} />
                  <span>
                    {t(n)}
                    <small>{t(note)}</small>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {type === "cluster" && (
            <fieldset>
              <legend>{t("Method")}</legend>
              <label className="radio">
                <input type="radio" name="clmethod" checked={clMethod === "hierarchical"} onChange={() => setClMethod("hierarchical")} />
                <span>{t("Hierarchical")}<small>{t("Joins the closest rows and groups step by step into a tree (dendrogram), then cuts it into clusters.")}</small></span>
              </label>
              {clMethod === "hierarchical" && (
                <label className="field inline">
                  <span>{t("Linkage")}</span>
                  <select value={clLink} onChange={(e) => setClLink(e.target.value as typeof clLink)}>
                    <option value="ward">{t("Ward (compact clusters)")}</option>
                    <option value="average">{t("Average")}</option>
                    <option value="complete">{t("Complete")}</option>
                    <option value="single">{t("Single")}</option>
                  </select>
                </label>
              )}
              <label className="radio">
                <input type="radio" name="clmethod" checked={clMethod === "kmeans"} onChange={() => setClMethod("kmeans")} />
                <span>{t("k-means")}<small>{t("Splits the rows into k groups around k centers. Good for many rows.")}</small></span>
              </label>
              <label className="field inline">
                <span>{t("Number of clusters")}</span>
                <input type="number" min="2" max="10" step="1" placeholder={t("Best")} value={clK} onChange={(e) => setClK(e.target.value)} />
              </label>
              <p className="hint">{t("Leave empty to pick the number of clusters (2 to 10) with the best mean silhouette width.")}</p>
              <label className="check">
                <input type="checkbox" checked={clStd} onChange={(e) => setClStd(e.target.checked)} />
                {t("Standardize each variable first (recommended when units differ)")}
              </label>
            </fieldset>
          )}
          {type === "cmh" && (
            <fieldset>
              <legend>{t("Strata")}</legend>
              <p className="hint">{t("Enter each stratum as two rows: rows 1 and 2 are the first stratum, rows 3 and 4 the second, and so on. The columns are the two outcomes.")}</p>
              <label className="check">
                <input type="checkbox" checked={yates} onChange={(e) => setYates(e.target.checked)} />
                {t("Apply a continuity correction")}
              </label>
            </fieldset>
          )}
          {type === "anova1" && (
            <>
              <fieldset>
                <legend>{t("Experimental design")}</legend>
                <label className="radio">
                  <input
                    type="radio"
                    name="a1"
                    checked={!paired || isSummary(table)}
                    onChange={() => setPaired(false)}
                  />
                  <span>
                    {t("No matching")}
                    <small>{t("Each column holds different subjects.")}</small>
                  </span>
                </label>
                {!paired && !isSummary(table) && (
                  <label className="check sub">
                    <input
                      type="checkbox"
                      checked={!unequalVar}
                      onChange={(e) => setUnequalVar(!e.target.checked)}
                    />
                    {t("Assume equal SDs (ordinary ANOVA)")}
                  </label>
                )}
                {uneq && (
                  <p className="hint">
                    {t("Welch's and the Brown-Forsythe ANOVA test the means without assuming equal SDs.")}
                  </p>
                )}
                {!isSummary(table) && (
                  <label className="radio">
                    <input
                      type="radio"
                      name="a1"
                      checked={paired}
                      onChange={() => setPaired(true)}
                    />
                    <span>
                      {t("Repeated measures: each row is one subject")}
                      <small>{t("Rows with a blank cell are left out.")}</small>
                    </span>
                  </label>
                )}
                {paired && !isSummary(table) && (
                  <label className="check sub">
                    <input
                      type="checkbox"
                      checked={sphericity}
                      onChange={(e) => setSphericity(e.target.checked)}
                    />
                    {t("Assume sphericity (equal variability of differences)")}
                  </label>
                )}
                {paired && !isSummary(table) && !sphericity && (
                  <p className="hint">
                    {t("The Geisser-Greenhouse correction is applied, and each comparison uses only its own two columns.")}
                  </p>
                )}
              </fieldset>
              <fieldset>
                <legend>{t("Multiple comparisons")}</legend>
                <label className="radio">
                  <input
                    type="radio"
                    name="fam"
                    checked={family === "all"}
                    onChange={() => setFamily("all")}
                  />
                  <span>
                    {t("Compare the mean of each column with every other mean")}
                  </span>
                </label>
                <label className="radio">
                  <input
                    type="radio"
                    name="fam"
                    checked={family === "control"}
                    onChange={() => setFamily("control")}
                  />
                  <span>
                    {t("Compare the mean of each column with a control column")}
                  </span>
                </label>
                {family === "control" && (
                  <label className="field inline">
                    <span>{t("Control")}</span>
                    <select
                      value={picked.includes(controlId) ? controlId : picked[0]}
                      onChange={(e) => setControlId(e.target.value)}
                    >
                      {table.datasets
                        .filter((d) => picked.includes(d.id))
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.title}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                <label className="field inline">
                  <span>{t("Test")}</span>
                  <select
                    value={
                      uneq
                        ? uneqTest
                        : family === "control"
                          ? postHocCtl
                          : postHocAll
                    }
                    onChange={(e) =>
                      (uneq
                        ? setUneqPick
                        : family === "control"
                          ? setPostHocCtl
                          : setPostHocAll)(e.target.value as PostHocMethod)
                    }
                  >
                    {(uneq
                      ? uneqTests
                      : family === "control"
                        ? CONTROL_TESTS
                        : ALL_TESTS
                    ).map(([v, label]) => (
                      <option key={v} value={v}>
                        {t(label)}
                      </option>
                    ))}
                  </select>
                </label>
              </fieldset>
            </>
          )}
          {type === "nonparam" && (
            <fieldset>
              <legend>{t("Experimental design")}</legend>
              <label className="radio">
                <input
                  type="radio"
                  name="np"
                  checked={!paired}
                  onChange={() => setPaired(false)}
                />
                <span>
                  {t("Independent groups")}
                  <small>
                    {t("Mann-Whitney for two columns, Kruskal-Wallis with Dunn for more.")}
                  </small>
                </span>
              </label>
              <label className="radio">
                <input
                  type="radio"
                  name="np"
                  checked={paired}
                  onChange={() => setPaired(true)}
                />
                <span>
                  {t("Matched rows: each row is one subject")}
                  <small>
                    {t("Wilcoxon matched-pairs signed rank for two columns, Friedman with Dunn for more.")}
                  </small>
                </span>
              </label>
            </fieldset>
          )}
          {type === "normality" && (
            <fieldset>
              <legend>{t("Which distribution?")}</legend>
              <label className="radio">
                <input
                  type="radio"
                  name="nd"
                  checked={!logValues}
                  onChange={() => setLogValues(false)}
                />
                <span>{t("Normal (Gaussian)")}</span>
              </label>
              <label className="radio">
                <input
                  type="radio"
                  name="nd"
                  checked={logValues}
                  onChange={() => setLogValues(true)}
                />
                <span>
                  {t("Lognormal")}
                  <small>
                    {t("Tests the logarithms of the values. Every value must be above zero.")}
                  </small>
                </span>
              </label>
            </fieldset>
          )}
          {type === "correlation" && (
            <fieldset>
              <legend>{t("Correlation coefficient")}</legend>
              <label className="radio">
                <input
                  type="radio"
                  name="ck"
                  checked={corrKind === "pearson"}
                  onChange={() => setCorrKind("pearson")}
                />
                <span>
                  {t("Pearson")}
                  <small>
                    {t("Assumes both variables are sampled from Gaussian distributions.")}
                  </small>
                </span>
              </label>
              <label className="radio">
                <input
                  type="radio"
                  name="ck"
                  checked={corrKind === "spearman"}
                  onChange={() => setCorrKind("spearman")}
                />
                <span>
                  {t("Spearman (nonparametric)")}
                  <small>
                    {t("Correlates ranks, so it makes no assumption about the distributions.")}
                  </small>
                </span>
              </label>
              <label className="radio">
                <input
                  type="radio"
                  name="ck"
                  checked={corrKind === "kendall"}
                  onChange={() => setCorrKind("kendall")}
                />
                <span>
                  Kendall&apos;s tau (nonparametric)
                  <small>
                    {t("Counts pairs that agree or disagree in order. Handles ties and small samples well.")}
                  </small>
                </span>
              </label>
            </fieldset>
          )}
          {type === "transform" && (
            <>
              <fieldset>
                <legend>{t("Transform Y values")}</legend>
                <label className="field">
                  <select
                    value={yOp}
                    onChange={(e) => setYOp(e.target.value as YTransform)}
                  >
                    {Y_TRANSFORMS.map((o) => (
                      <option key={o.v} value={o.v}>
                        {word(o.name)}
                      </option>
                    ))}
                  </select>
                </label>
                {Y_TRANSFORMS.find((o) => o.v === yOp)?.needsK && (
                  <label className="field inline">
                    <span>K =</span>
                    <input
                      type="number"
                      value={yK}
                      onChange={(e) => setYK(e.target.value)}
                    />
                  </label>
                )}
              </fieldset>
              {table.kind === "xy" && (
                <fieldset>
                  <legend>{t("Transform X values")}</legend>
                  <label className="field">
                    <select
                      value={xOp}
                      onChange={(e) => setXOp(e.target.value as XTransform)}
                    >
                      {X_TRANSFORMS.map((o) => (
                        <option key={o.v} value={o.v}>
                          {word(o.name)}
                        </option>
                      ))}
                    </select>
                  </label>
                  {X_TRANSFORMS.find((o) => o.v === xOp)?.needsK && (
                    <label className="field inline">
                      <span>K =</span>
                      <input
                        type="number"
                        value={xK}
                        onChange={(e) => setXK(e.target.value)}
                      />
                    </label>
                  )}
                </fieldset>
              )}
              <p className="hint">
                {t("Makes a new data table. Values a function can't take, such as the log of zero, are left blank. The new table doesn't change when you edit {name}.", { name: table.name })}
              </p>
            </>
          )}
          {type === "normalize" && (
            <>
              <fieldset>
                <legend>{t("0% is")}</legend>
                {(
                  [
                    ["min", msg("The smallest value in each data set")],
                    ["zero", msg("Zero")],
                    ["value", msg("A value you type")],
                  ] as const
                ).map(([v, name]) => (
                  <label className="radio" key={v}>
                    <input
                      type="radio"
                      name="nzero"
                      checked={normZero === v}
                      onChange={() => setNormZero(v)}
                    />
                    <span>{t(name)}</span>
                  </label>
                ))}
                {normZero === "value" && (
                  <label className="field inline">
                    <span>Y =</span>
                    <input
                      type="number"
                      value={normZeroVal}
                      onChange={(e) => setNormZeroVal(e.target.value)}
                    />
                  </label>
                )}
              </fieldset>
              <fieldset>
                <legend>{t("100% is")}</legend>
                {(
                  [
                    ["max", msg("The largest value in each data set")],
                    ["value", msg("A value you type")],
                  ] as const
                ).map(([v, name]) => (
                  <label className="radio" key={v}>
                    <input
                      type="radio"
                      name="ntop"
                      checked={normTop === v}
                      onChange={() => setNormTop(v)}
                    />
                    <span>{t(name)}</span>
                  </label>
                ))}
                {normTop === "value" && (
                  <label className="field inline">
                    <span>Y =</span>
                    <input
                      type="number"
                      value={normTopVal}
                      onChange={(e) => setNormTopVal(e.target.value)}
                    />
                  </label>
                )}
              </fieldset>
              <fieldset>
                <legend>{t("Present results as")}</legend>
                {(
                  [
                    ["percent", msg("Percent (0 to 100)")],
                    ["fraction", msg("Fraction (0 to 1)")],
                  ] as const
                ).map(([v, name]) => (
                  <label className="radio" key={v}>
                    <input
                      type="radio"
                      name="nas"
                      checked={normAs === v}
                      onChange={() => setNormAs(v)}
                    />
                    <span>{t(name)}</span>
                  </label>
                ))}
              </fieldset>
              <p className="hint">
                {t("With replicates, the smallest and largest are of the row means. Makes a new data table that doesn't change when you edit {name}.", { name: table.name })}
              </p>
            </>
          )}
          {type === "anova3" && (
            <fieldset>
              <legend>{t("Third factor")}</legend>
              <label className="field inline">
                <span>{t("Blocks of data sets")}</span>
                <input type="number" min="2" step="1" value={levels3} onChange={(e) => setLevels3(e.target.value)} />
              </label>
              <p className="hint">
                {t("The chosen data sets are split into this many equal blocks, in order. With 2, the first half is one level of the third factor and the second half the other.")}
              </p>
            </fieldset>
          )}
          {type === "cox" && picked.length > 0 && (() => {
            const tv = picked.includes(timeVar) ? timeVar : picked[0];
            const ev = picked.includes(eventVar) && eventVar !== tv ? eventVar : picked.find((p) => p !== tv) ?? "";
            const opts = picked.map((id) => (
              <option key={id} value={id}>
                {table.datasets.find((x) => x.id === id)?.title || id}
              </option>
            ));
            return (
              <fieldset>
                <legend>{t("Survival variables")}</legend>
                <label className="field inline">
                  <span>{t("Time")}</span>
                  <select value={tv} onChange={(e) => setTimeVar(e.target.value)}>{opts}</select>
                </label>
                <label className="field inline">
                  <span>{t("Event (1) or censored (0)")}</span>
                  <select value={ev} onChange={(e) => setEventVar(e.target.value)}>{opts}</select>
                </label>
                <p className="hint">{t("Every other chosen variable is a predictor.")}</p>
              </fieldset>
            );
          })()}
          {type === "survival" && (
            <fieldset>
              <legend>{t("Survival at chosen times")}</legend>
              <label className="field inline">
                <span>{t("Times, separated by commas")}</span>
                <input type="text" inputMode="decimal" placeholder={t("e.g. 12, 24, 60")} value={survTimes} onChange={(e) => setSurvTimes(e.target.value)} />
              </label>
              <p className="hint">{t("Adds a table of the percent surviving at each time, with its standard error and 95% CI. Leave blank to skip.")}</p>
            </fieldset>
          )}
          {type === "deming" && (
            <fieldset>
              <legend>{t("Measurement error")}</legend>
              <label className="field inline">
                <span>{t("Ratio of error variances, Y to X")}</span>
                <input type="number" min="0" step="any" value={demRatio} onChange={(e) => setDemRatio(e.target.value)} />
              </label>
              <p className="hint">{t("Use 1 when both methods are equally precise (orthogonal regression).")}</p>
            </fieldset>
          )}
          {(type === "multireg" || type === "logistic" || type === "poisson" || type === "glm") && picked.length > 0 && (
            <fieldset>
              <legend>{t("Outcome")}</legend>
              <label className="field inline">
                <span>{type === "logistic" ? t("Y (coded 0 or 1)") : type === "poisson" ? t("Y, the counts") : t("Y, the variable to predict")}</span>
                <select value={picked.includes(yVar) ? yVar : picked[0]} onChange={(e) => setYVar(e.target.value)}>
                  {picked.map((id) => {
                    const d = table.datasets.find((x) => x.id === id);
                    return (
                      <option key={id} value={id}>
                        {d?.title || id}
                      </option>
                    );
                  })}
                </select>
              </label>
              {type === "poisson" && (
                <label className="field inline">
                  <span>{t("Exposure (optional)")}</span>
                  <select value={picked.includes(exposureVar) ? exposureVar : ""} onChange={(e) => setExposureVar(e.target.value)}>
                    <option value="">{t("None: every count covers the same time or space")}</option>
                    {picked
                      .filter((id) => id !== (picked.includes(yVar) ? yVar : picked[0]))
                      .map((id) => {
                        const d = table.datasets.find((x) => x.id === id);
                        return (
                          <option key={id} value={id}>
                            {d?.title || id}
                          </option>
                        );
                      })}
                  </select>
                </label>
              )}
              {type !== "glm" && <p className="hint">{t("Every other chosen variable is a predictor. Rows with a blank value in any of them are left out.")}</p>}
            </fieldset>
          )}
          {type === "doe" && (() => {
            const roles = doeRoles(table, picked, doeFactors);
            const shown = [...roles.factors, ...roles.responses].sort((a, b) => picked.indexOf(a) - picked.indexOf(b));
            return (
              <>
                <fieldset>
                  <legend>{t("Factors and responses")}</legend>
                  <div className="glm-roles">
                    {shown.map((id) => {
                      const d = table.datasets.find((x) => x.id === id);
                      const isFactor = roles.factors.includes(id);
                      const setRole = (factor: boolean) =>
                        setDoeFactors(factor ? [...roles.factors.filter((x) => x !== id), id] : roles.factors.filter((x) => x !== id));
                      return (
                        <div className="glm-role" key={id}>
                          <span className="glm-name">{d?.title || id}</span>
                          <div className="seg" role="radiogroup" aria-label={d?.title || id}>
                            <button type="button" role="radio" aria-checked={isFactor} className={isFactor ? "on" : ""} onClick={() => setRole(true)}>
                              <span>{t("Factor")}</span>
                            </button>
                            <button type="button" role="radio" aria-checked={!isFactor} className={!isFactor ? "on" : ""} onClick={() => setRole(false)}>
                              <span>{t("Response")}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <p className="hint">{t("A factor is a setting you chose for each run, such as temperature. A response is what you measured. Columns with five or fewer different values start as factors; run order columns are left out.")}</p>
                  <p className="hint">
                    {t("No data yet?")}{" "}
                    <button type="button" className="btn link" onClick={() => { onClose(); useUI.getState().setDesignOpen(true); }}>
                      {t("Design an experiment…")}
                    </button>
                  </p>
                </fieldset>
                <fieldset>
                  <legend>{t("Model")}</legend>
                  <label className="radio">
                    <input type="radio" name="doemodel" checked={doeModel === "auto"} onChange={() => setDoeModel("auto")} />
                    <span>{t("The richest model the design supports")}<small>{t("Curvature terms when the factors have three or more levels, else two-factor interactions when there are enough runs, else main effects.")}</small></span>
                  </label>
                  <label className="radio">
                    <input type="radio" name="doemodel" checked={doeModel === "linear"} onChange={() => setDoeModel("linear")} />
                    <span>{t("Main effects only")}<small>{t("For screening designs, to find which factors matter.")}</small></span>
                  </label>
                  <label className="radio">
                    <input type="radio" name="doemodel" checked={doeModel === "interactions"} onChange={() => setDoeModel("interactions")} />
                    <span>{t("Main effects and two-factor interactions")}</span>
                  </label>
                  <label className="radio">
                    <input type="radio" name="doemodel" checked={doeModel === "quadratic"} onChange={() => setDoeModel("quadratic")} />
                    <span>{t("Response surface (with squared terms)")}<small>{t("Needs three or more levels of each factor, as in a central composite or Box-Behnken design.")}</small></span>
                  </label>
                </fieldset>
              </>
            );
          })()}
          {type === "glm" && picked.length > 1 && (
            <fieldset>
              <legend>{t("Factors and covariates")}</legend>
              <div className="glm-roles">
                {picked
                  .filter((id) => id !== (picked.includes(yVar) ? yVar : picked[0]))
                  .map((id) => {
                    const d = table.datasets.find((x) => x.id === id);
                    const isText = !!d?.levels;
                    const isFactor = glmFactorList(picked.includes(yVar) ? yVar : picked[0]).includes(id);
                    const setRole = (factor: boolean) => {
                      const cur = glmFactorList(picked.includes(yVar) ? yVar : picked[0]);
                      setGlmFactors(factor ? [...cur.filter((x) => x !== id), id] : cur.filter((x) => x !== id));
                    };
                    return (
                      <div className="glm-role" key={id}>
                        <span className="glm-name">{d?.title || id}</span>
                        <div className="seg" role="radiogroup" aria-label={d?.title || id}>
                          <button type="button" role="radio" aria-checked={isFactor} className={isFactor ? "on" : ""} onClick={() => setRole(true)}>
                            <span>{t("Factor")}</span>
                          </button>
                          <button
                            type="button"
                            role="radio"
                            aria-checked={!isFactor}
                            className={!isFactor ? "on" : ""}
                            disabled={isText}
                            title={isText ? t("Text columns can only be factors.") : undefined}
                            onClick={() => setRole(false)}
                          >
                            <span>{t("Covariate")}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
              <p className="hint">{t("A factor sorts rows into groups, such as site or coating. A covariate is a measured number, such as weight or hardness, that the model adjusts for.")}</p>
            </fieldset>
          )}
          {type === "glm" && (
            <fieldset>
              <legend>{t("Interactions")}</legend>
              <label className="radio">
                <input type="radio" name="glminter" checked={glmInter === "factors"} onChange={() => setGlmInter("factors")} />
                <span>{t("Between factors")}<small>{t("Does the effect of one factor depend on another?")}</small></span>
              </label>
              <label className="radio">
                <input type="radio" name="glminter" checked={glmInter === "all"} onChange={() => setGlmInter("all")} />
                <span>{t("Also each factor with each covariate")}<small>{t("Tests whether the covariate's slope is the same in every group, which ANCOVA assumes.")}</small></span>
              </label>
              <label className="radio">
                <input type="radio" name="glminter" checked={glmInter === "none"} onChange={() => setGlmInter("none")} />
                <span>{t("None (main effects only)")}<small>{t("Use when there are too few rows in some combinations of levels.")}</small></span>
              </label>
            </fieldset>
          )}
          {type === "poisson" && (
            <fieldset>
              <legend>{t("Model")}</legend>
              <label className="radio">
                <input type="radio" name="countmodel" checked={countModel === "poisson"} onChange={() => setCountModel("poisson")} />
                <span>{t("Poisson")}<small>{t("The variance equals the mean. Check the dispersion in the results: well above 1 means the counts vary more.")}</small></span>
              </label>
              <label className="radio">
                <input type="radio" name="countmodel" checked={countModel === "negbin"} onChange={() => setCountModel("negbin")} />
                <span>{t("Negative binomial")}<small>{t("For counts that vary more than the mean, which is common for cells, colonies and animals.")}</small></span>
              </label>
              <label className="radio">
                <input type="radio" name="countmodel" checked={countModel === "quasi"} onChange={() => setCountModel("quasi")} />
                <span>{t("Quasi-Poisson")}<small>{t("Poisson estimates with standard errors widened by the dispersion.")}</small></span>
              </label>
            </fieldset>
          )}
          {type === "rowstats" && (
            <fieldset>
              <legend>{t("Summarize")}</legend>
              <label className="radio">
                <input type="radio" name="rowscope" checked={rowScope === "each"} onChange={() => setRowScope("each")} />
                <span>{t("Each data set separately")}<small>{t("Mean, SD and n of that data set's replicates in each row.")}</small></span>
              </label>
              <label className="radio">
                <input type="radio" name="rowscope" checked={rowScope === "all"} onChange={() => setRowScope("all")} />
                <span>{t("All chosen data sets together")}<small>{t("Every value in the row counts.")}</small></span>
              </label>
            </fieldset>
          )}
          {type === "outliers" && (
            <fieldset>
              <legend>{t("Grubbs test")}</legend>
              <label className="field inline">
                <span>{t("Alpha")}</span>
                <select value={outAlpha} onChange={(e) => setOutAlpha(e.target.value)}>
                  <option value="0.01">{t("0.01 (fewer false outliers)")}</option>
                  <option value="0.05">0.05</option>
                  <option value="0.1">0.10</option>
                </select>
              </label>
              <label className="check">
                <input type="checkbox" checked={outIterate} onChange={(e) => setOutIterate(e.target.checked)} />
                <span>
                  {t("Repeat after removing an outlier")}
                  <small>{t("Clear to test only the single most extreme value.")}</small>
                </span>
              </label>
            </fieldset>
          )}
          {(type === "roc" || type === "blandaltman") && (
            <p className="hint">
              {type === "roc"
                ? t("Pick controls first, then patients. Patients are expected to have higher values.")
                : t("Rows are paired: each row is one subject measured by both methods. Differences are first minus second.")}
            </p>
          )}
          {type === "onesample" && (
            <fieldset>
              <legend>{t("Hypothetical value")}</legend>
              <label className="field inline">
                <span>{t("Compare with")}</span>
                <input
                  type="number"
                  value={mu}
                  onChange={(e) => setMu(e.target.value)}
                  data-autofocus
                />
              </label>
              {(
                [
                  [
                    "t",
                    msg("One sample t test"),
                    msg("Compares the mean. Assumes the values come from a Gaussian distribution."),
                  ],
                  [
                    "wilcoxon",
                    msg("Wilcoxon signed-rank test"),
                    msg("Compares the median, with no assumption about the distribution."),
                  ],
                  ["both", msg("Both tests"), ""],
                ] as const
              ).map(([v, name, note]) => (
                <label className="radio" key={v}>
                  <input
                    type="radio"
                    name="onetest"
                    checked={oneTest === v}
                    onChange={() => setOneTest(v)}
                  />
                  <span>
                    {t(name)}
                    {note && <small>{t(note)}</small>}
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {type === "frequency" && (
            <>
              <fieldset>
                <legend>{t("Bins")}</legend>
                <label className="radio">
                  <input
                    type="radio"
                    name="bins"
                    checked={binAuto}
                    onChange={() => setBinAuto(true)}
                  />
                  <span>
                    {t("Automatic")}
                    <small>
                      {t("A round width near the Freedman-Diaconis rule.")}
                    </small>
                  </span>
                </label>
                <label className="radio">
                  <input
                    type="radio"
                    name="bins"
                    checked={!binAuto}
                    onChange={() => setBinAuto(false)}
                  />
                  <span>{t("Set the bin width")}</span>
                </label>
                {!binAuto && (
                  <div className="size-row">
                    <label className="field">
                      <span>{t("Bin width")}</span>
                      <input
                        type="number"
                        min="0"
                        value={binWidth}
                        onChange={(e) => setBinWidth(e.target.value)}
                      />
                    </label>
                    <label className="field">
                      <span>{t("First bin starts at")}</span>
                      <input
                        type="number"
                        placeholder={t("Auto")}
                        value={binStart}
                        onChange={(e) => setBinStart(e.target.value)}
                      />
                    </label>
                  </div>
                )}
              </fieldset>
              <fieldset>
                <legend>{t("Tabulate")}</legend>
                {(
                  [
                    ["count", msg("Number of values")],
                    ["percent", msg("Percent of values")],
                    ["fraction", msg("Fraction of values")],
                  ] as const
                ).map(([v, name]) => (
                  <label className="radio" key={v}>
                    <input
                      type="radio"
                      name="freqas"
                      checked={freqAs === v}
                      onChange={() => setFreqAs(v)}
                    />
                    <span>{t(name)}</span>
                  </label>
                ))}
                <label className="check">
                  <input
                    type="checkbox"
                    checked={cumulative}
                    onChange={(e) => setCumulative(e.target.checked)}
                  />
                  {t("Cumulative")}
                </label>
              </fieldset>
            </>
          )}
          {type === "auc" && (
            <fieldset>
              <legend>{t("Baseline")}</legend>
              <label className="field inline">
                <span>Y = </span>
                <input
                  type="number"
                  value={baseline}
                  onChange={(e) => setBaseline(e.target.value)}
                />
              </label>
              <p className="hint">
                {t("Peaks lower than 10% of the distance from the baseline to the highest point are ignored.")}
              </p>
            </fieldset>
          )}
          {(type === "nonlin" || type === "interpolate") && (
            <fieldset>
              <legend>{t("Equation")}</legend>
              <label className="field">
                <select
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value as ModelId)}
                >
                  {[...new Set(MODELS.map((m) => m.group))].map((g) => (
                    <optgroup key={g} label={word(g)}>
                      {MODELS.filter((m) => m.group === g).map((m) => (
                        <option key={m.id} value={m.id}>
                          {word(m.name)}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                  <optgroup label={t("Your own")}>
                    <option value="custom">{t("User-defined equation")}</option>
                  </optgroup>
                </select>
              </label>
              {modelId === "custom" ? (
                <>
                  <label className="field">
                    <span>{t("Equation, using X and names of your choice for the parameters")}</span>
                    <textarea
                      className="eq-input"
                      rows={2}
                      spellCheck={false}
                      value={customEq}
                      onChange={(e) => setCustomEq(e.target.value)}
                      aria-invalid={!!eqError}
                    />
                  </label>
                  {eqError ? (
                    <p className="hint eq-error" role="alert">{eqError}</p>
                  ) : (
                    <p className="hint">
                      {t("Use + − * / ^ and exp, ln, log, sqrt, abs, sin, cos, min, max. Parameters found: {list}.", { list: curParams.join(", ") })}
                    </p>
                  )}
                </>
              ) : (
                <p className="equation">{curModel?.equation}</p>
              )}
              {curModel?.logX && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={logX}
                    onChange={(e) => setLogX(e.target.checked)}
                  />
                  {t("My X values are concentrations: fit log10(X)")}
                </label>
              )}
              {type === "interpolate" && (
                <p className="hint">
                  {t("Enter standards with their X values, then unknowns as Y values on rows with an empty X.")}
                </p>
              )}
            </fieldset>
          )}
          {(type === "nonlin" || type === "interpolate") && curParams.length > 0 && (
            <fieldset>
              <legend>{t("Parameters")}</legend>
              <div className={`param-grid${modelId === "custom" ? " with-init" : ""}`} role="group" aria-label={t("Parameter settings")}>
                <span className="pg-head">{t("Parameter")}</span>
                {modelId === "custom" && <span className="pg-head">{t("Initial value")}</span>}
                <span className="pg-head">{t("Hold constant at")}</span>
                {curParams.map((p) => (
                  <Fragment key={p}>
                    <span className="pg-name">{p}</span>
                    {modelId === "custom" && (
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={t("Initial value of {name}", { name: p })}
                        placeholder="1"
                        value={customInit[p] ?? ""}
                        onChange={(e) => setCustomInit({ ...customInit, [p]: e.target.value })}
                      />
                    )}
                    <span className="pg-fix">
                      <input
                        type="checkbox"
                        aria-label={t("Hold {name} constant", { name: p })}
                        checked={!!fixedOn[p]}
                        onChange={(e) => setFixedOn({ ...fixedOn, [p]: e.target.checked })}
                      />
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={t("Constant value of {name}", { name: p })}
                        disabled={!fixedOn[p]}
                        value={fixedVal[p] ?? ""}
                        onChange={(e) => setFixedVal({ ...fixedVal, [p]: e.target.value })}
                      />
                    </span>
                  </Fragment>
                ))}
              </div>
              <p className="hint">
                {modelId === "custom"
                  ? t("Starting values only need to be roughly right; the fit refines them.")
                  : t("For example, hold Bottom at 0 when the data are normalized to start there.")}
              </p>
            </fieldset>
          )}
          {(type === "nonlin" || type === "interpolate") && (
            <fieldset>
              <legend>{t("Fitting method")}</legend>
              <label className="radio">
                <input type="radio" name="fitm" checked={fitMethod === "ls"} onChange={() => setFitMethod("ls")} />
                <span>{t("Least squares")}<small>{t("The standard fit, with exact standard errors and CIs.")}</small></span>
              </label>
              <label className="radio">
                <input type="radio" name="fitm" checked={fitMethod === "rout"} onChange={() => setFitMethod("rout")} />
                <span>{t("Find and remove outliers, then least squares")}<small>{t("Flags points that sit far from a robust fit (the ROUT method) and fits the rest.")}</small></span>
              </label>
              {fitMethod === "rout" && (
                <label className="field inline">
                  <span>{t("Q, the false discovery rate for outliers (%)")}</span>
                  <input type="number" min="0.0001" max="10" step="any" value={routQ} onChange={(e) => setRoutQ(e.target.value)} />
                </label>
              )}
              <label className="radio">
                <input type="radio" name="fitm" checked={fitMethod === "robust"} onChange={() => setFitMethod("robust")} />
                <span>{t("Robust fit")}<small>{t("Down-weights stray points instead of removing them. Standard errors are approximate.")}</small></span>
              </label>
            </fieldset>
          )}
          {(type === "nonlin" || type === "interpolate") && (
            <fieldset>
              <legend>{t("Weighting")}</legend>
              <label className="radio">
                <input type="radio" name="fitw" checked={fitWeight === "none"} onChange={() => setFitWeight("none")} />
                <span>{t("No weighting")}<small>{t("Ordinary least squares: every point counts equally.")}</small></span>
              </label>
              <label className="radio">
                <input type="radio" name="fitw" checked={fitWeight === "y2"} onChange={() => setFitWeight("y2")} />
                <span>{t("Weight by 1/Y²")}<small>{t("When the scatter grows in proportion to Y (a constant percent error).")}</small></span>
              </label>
              <label className="radio">
                <input type="radio" name="fitw" checked={fitWeight === "y"} onChange={() => setFitWeight("y")} />
                <span>{t("Weight by 1/Y")}<small>{t("When the scatter grows with the square root of Y, as in counts.")}</small></span>
              </label>
            </fieldset>
          )}
          {type === "nonlin" && (
            <fieldset>
              <legend>{t("Compare data sets")}</legend>
              <label className="radio">
                <input
                  type="radio"
                  name="cmpfit"
                  checked={compareFit === "none"}
                  onChange={() => setCompareFit("none")}
                />
                <span>{t("No comparison")}</span>
              </label>
              <label className="radio">
                <input
                  type="radio"
                  name="cmpfit"
                  checked={compareFit === "oneCurve"}
                  onChange={() => setCompareFit("oneCurve")}
                />
                <span>
                  {t("Does one curve fit all the data sets?")}
                  <small>
                    {t("Compares one shared curve with a separate curve for each.")}
                  </small>
                </span>
              </label>
              <label className="radio">
                <input
                  type="radio"
                  name="cmpfit"
                  checked={compareFit !== "none" && compareFit !== "oneCurve"}
                  onChange={() =>
                    setCompareFit(
                      curParams.find((p) => /log/i.test(p)) ??
                        curParams[0],
                    )
                  }
                />
                <span>{t("Is one parameter different between data sets?")}</span>
              </label>
              {compareFit !== "none" && compareFit !== "oneCurve" && (
                <label className="field inline">
                  <span>{t("Parameter")}</span>
                  <select
                    value={
                      curParams.includes(compareFit)
                        ? compareFit
                        : curParams[0]
                    }
                    onChange={(e) => setCompareFit(e.target.value)}
                  >
                    {curParams.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {compareFit !== "none" && (
                <p className="hint">
                  {t("Extra sum-of-squares F test, with AICc alongside. Needs at least two data sets.")}
                </p>
              )}
            </fieldset>
          )}
          {type === "multit" && (
            <>
              <fieldset>
                <legend>{t("Each test")}</legend>
                <label className="radio">
                  <input
                    type="radio"
                    name="mtw"
                    checked={!welch && !multiMW}
                    onChange={() => {
                      setWelch(false);
                      setMultiMW(false);
                    }}
                  />
                  <span>
                    {t("Unpaired t test, assuming equal SDs in the two columns")}
                  </span>
                </label>
                <label className="radio">
                  <input
                    type="radio"
                    name="mtw"
                    checked={welch && !multiMW}
                    onChange={() => {
                      setWelch(true);
                      setMultiMW(false);
                    }}
                  />
                  <span>{t("Welch's t test, not assuming equal SDs")}</span>
                </label>
                <label className="radio">
                  <input
                    type="radio"
                    name="mtw"
                    checked={multiMW}
                    onChange={() => setMultiMW(true)}
                  />
                  <span>
                    {t("Mann-Whitney test")}
                    <small>{t("Compares ranks, with no assumption about the distribution.")}</small>
                  </span>
                </label>
              </fieldset>
              <fieldset>
                <legend>{t("Multiple comparisons")}</legend>
                <label className="radio">
                  <input
                    type="radio"
                    name="mtc"
                    checked={correction === "holm-sidak"}
                    onChange={() => setCorrection("holm-sidak")}
                  />
                  <span>
                    Holm-Šídák method (alpha = 0.05)
                    <small>
                      {t("Controls the chance of any false positive among all rows.")}
                    </small>
                  </span>
                </label>
                <label className="radio">
                  <input
                    type="radio"
                    name="mtc"
                    checked={correction === "fdr"}
                    onChange={() => setCorrection("fdr")}
                  />
                  <span>
                    {t("False discovery rate (Q = 1%)")}
                    <small>
                      {t("Two-stage step-up method of Benjamini, Krieger and Yekutieli. Reports q values.")}
                    </small>
                  </span>
                </label>
              </fieldset>
            </>
          )}
          {type === "contingency" && (
            <fieldset>
              <legend>{t("For a 2×2 table")}</legend>
              <label className="radio">
                <input
                  type="radio"
                  name="ct"
                  checked={contTest === "fisher"}
                  onChange={() => setContTest("fisher")}
                />
                <span>
                  {t("Fisher's exact test")}
                  <small>
                    {t("Exact, and right for small counts. Larger tables always use chi-square.")}
                  </small>
                </span>
              </label>
              <label className="radio">
                <input
                  type="radio"
                  name="ct"
                  checked={contTest === "chisq"}
                  onChange={() => setContTest("chisq")}
                />
                <span>{t("Chi-square test")}</span>
              </label>
              {contTest === "chisq" && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={yates}
                    onChange={(e) => setYates(e.target.checked)}
                  />
                  {t("Apply Yates' continuity correction")}
                </label>
              )}
              <label className="radio">
                <input
                  type="radio"
                  name="ct"
                  checked={contTest === "mcnemar"}
                  onChange={() => setContTest("mcnemar")}
                />
                <span>
                  {t("McNemar's test")}
                  <small>{t("For paired data: each subject counted once, before and after or by two methods.")}</small>
                </span>
              </label>
              {contTest !== "mcnemar" && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={diag}
                    onChange={(e) => setDiag(e.target.checked)}
                  />
                  <span>
                    {t("Report sensitivity, specificity and predictive values")}
                    <small>{t("Rows: test positive, test negative. Columns: disease, no disease.")}</small>
                  </span>
                </label>
              )}
            </fieldset>
          )}
          {type === "anova2" && (
            <>
              {!isSummary(table) && (
                <fieldset>
                  <legend>{t("Repeated measures")}</legend>
                  {RM2_CHOICES.map((c) => (
                    <label className="radio" key={c.v}>
                      <input
                        type="radio"
                        name="rm2"
                        checked={rm2 === c.v}
                        onChange={() => setRm2(c.v)}
                      />
                      <span>
                        {c.name}
                        <small>{c.note}</small>
                      </span>
                    </label>
                  ))}
                  {rmOn && (
                    <>
                      <label className="check sub">
                        <input
                          type="checkbox"
                          checked={sphericity}
                          onChange={(e) => setSphericity(e.target.checked)}
                        />
                        {t("Assume sphericity (equal variability of differences)")}
                      </label>
                      <p className="hint">
                        {sphericity ? t("Subjects with a blank cell are left out.") : t("Subjects with a blank cell are left out. The Geisser-Greenhouse correction is applied to each repeated factor.")}
                      </p>
                    </>
                  )}
                </fieldset>
              )}
              <fieldset>
                <legend>{t("Multiple comparisons")}</legend>
                {(Object.keys(FAMILY_NAMES) as TwoWayFamily[])
                  .filter((f) => !(f === "allCells" && rmOn && rm2 !== "both"))
                  .map((f) => (
                    <label className="radio" key={f}>
                      <input
                        type="radio"
                        name="fam2"
                        checked={fam2 === f}
                        onChange={() => setFamily2(f)}
                      />
                      <span>{word(FAMILY_NAMES[f])}</span>
                    </label>
                  ))}
                {fam2 !== "allCells" && (
                  <label className="check sub">
                    <input
                      type="checkbox"
                      checked={vsControl}
                      onChange={(e) => setVsControl(e.target.checked)}
                    />
                    {ctlWhat === "row" ? t("Compare each with the first row as control") : t("Compare each with the first column as control")}
                  </label>
                )}
                <label className="field inline">
                  <span>{t("Test")}</span>
                  <select
                    value={post2}
                    onChange={(e) =>
                      setPostHoc2(e.target.value as PostHocMethod | "")
                    }
                  >
                    <option value="">
                      {ctl2
                        ? t("Recommended (Dunnett)")
                        : t("Recommended (Tukey, or Šídák for two means)")}
                    </option>
                    {tests2.map(([v, label]) => (
                      <option key={v} value={v}>
                        {t(label.replace(" (recommended)", ""))}
                      </option>
                    ))}
                  </select>
                </label>
              </fieldset>
            </>
          )}
          {!def.makesTable && (
            <p className="defaults">
              {t("All P values are two-tailed. Confidence intervals are 95%.")}
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
