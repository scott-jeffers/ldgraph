/**
 * Example files people can open to try LDGraph.
 *
 * Every file comes from the public LDGraph test corpus
 * (https://github.com/scott-jeffers/ldgraph-testdata), which only holds data shared
 * under open licenses (MIT, Apache-2.0, CC0 and similar). The .pzfx files and their
 * license texts are bundled in public/examples so the gallery works offline and the
 * app never contacts a third party. Credit travels with the data: each imported table
 * keeps its source, author and license.
 */
import type { TableKind } from './model/types';
import { msg } from './i18n';

export interface Example {
  id: string;
  title: string;
  kind: TableKind;
  /** What the data is, in plain words. */
  description: string;
  /** A first thing to do with it in LDGraph. */
  tryThis: string;
  author: string;
  license: string;
  /** Bundled license text, relative to the app's base URL. */
  licenseFile: string;
  /** The file as published by its authors. */
  sourceUrl: string;
  repository: string;
  /** The bundled file, when it isn't `<id>.pzfx`: an LDGraph project file for data a .pzfx can't hold. */
  file?: string;
  /** Made-up data (said on its card), not data shared by researchers. */
  synthetic?: boolean;
  /** Open the graph builder on the first table once the example is open. */
  builder?: boolean;
}

const lic = (f: string) => `examples/licenses/${f}.txt`;

export const EXAMPLES: Example[] = [
  {
    id: 'state_scores',
    title: msg('State test scores (synthetic)'),
    kind: 'multi',
    description: msg('Made-up test scores, spending and class sizes for every US state and year from 2001 to 2008: 408 rows, plus five tables cut from them, six analyses, five graphs and a figure layout to explore. Generated at random, not real data.'),
    tryThis: msg('Explore it in the graph builder. Drag Verbal score to X, Math score to Y, Region to Color and Year to Panels.'),
    author: 'LDGraph (synthetic data)',
    license: 'CC0-1.0',
    licenseFile: lic('ldgraph-synthetic'),
    sourceUrl: 'https://github.com/scott-jeffers/ldgraph/blob/main/scripts/make-state-scores.ts',
    repository: 'https://github.com/scott-jeffers/ldgraph',
    file: 'state_scores.ldgraph',
    synthetic: true,
    builder: true,
  },
  {
    id: 'temp_by_sex',
    title: msg('Body temperature by sex'),
    kind: 'column',
    description: msg('Body temperature of 130 adults, 65 men and 65 women, from a biostatistics course.'),
    tryThis: msg('Run an unpaired t test, then look at the dot plot with the comparison drawn on it.'),
    author: 'Taehoon Ha, CSHL Biostatistics 2024',
    license: 'MIT',
    licenseFile: lic('taehoonh__CSHLbiostat2024'),
    sourceUrl: 'https://github.com/taehoonh/CSHLbiostat2024/blob/HEAD/files/lec3/temp_by_sex.pzfx',
    repository: 'https://github.com/taehoonh/CSHLbiostat2024',
  },
  {
    id: 'bloodpressure',
    title: msg('Blood pressure before and after'),
    kind: 'column',
    description: msg('Blood pressure of 40 people measured before and after a treatment. Each row is one person.'),
    tryThis: msg('Run a paired t test. Each row is matched, so compare it with the unpaired result.'),
    author: 'Taehoon Ha, CSHL Biostatistics 2024',
    license: 'MIT',
    licenseFile: lic('taehoonh__CSHLbiostat2024'),
    sourceUrl: 'https://github.com/taehoonh/CSHLbiostat2024/blob/HEAD/files/lec3/bloodpressure.pzfx',
    repository: 'https://github.com/taehoonh/CSHLbiostat2024',
  },
  {
    id: 'geneY',
    title: msg('Gene expression, control and treatment'),
    kind: 'column',
    description: msg('Expression level of one gene in control and treated samples, with unequal group sizes.'),
    tryThis: msg("Compare the pooled t test with Welch's t test, which doesn't assume equal variances."),
    author: 'Taehoon Ha, CSHL Biostatistics 2024',
    license: 'MIT',
    licenseFile: lic('taehoonh__CSHLbiostat2024'),
    sourceUrl: 'https://github.com/taehoonh/CSHLbiostat2024/blob/HEAD/files/lec3/geneY.pzfx',
    repository: 'https://github.com/taehoonh/CSHLbiostat2024',
  },
  {
    id: 'u251',
    title: msg('Glioblastoma cells treated with two drugs'),
    kind: 'column',
    description: msg('U251 glioblastoma cells treated with pamidronate at four doses, or nimodipine at three doses with a temozolomide comparison. Two tables.'),
    tryThis: msg('Run a one-way ANOVA with Tukey comparisons on each drug table.'),
    author: 'Lasseigne Lab, Cancer Signature Reversion',
    license: 'MIT',
    licenseFile: lic('lasseignelab__Cancer_Signature_Reversion'),
    sourceUrl:
      'https://github.com/lasseignelab/Cancer_Signature_Reversion/blob/HEAD/data/Lasseigne%20Collaboration%20U251%20Final%20Repeat%20Pamid%20and%20Nim%201.29.23.pzfx',
    repository: 'https://github.com/lasseignelab/Cancer_Signature_Reversion',
  },
  {
    id: 'smc',
    title: msg('MicroRNAs and smooth muscle cell growth'),
    kind: 'column',
    description: msg('EdU proliferation assays in three kinds of smooth muscle cells after microRNA treatments, as raw values and ranks. Six tables.'),
    tryThis: msg('Run a one-way ANOVA on a raw table and see which microRNAs differ from the control.'),
    author: 'Effie Klimi, novel-mirna',
    license: 'MIT',
    licenseFile: lic('effieklimi__novel-mirna'),
    sourceUrl: 'https://github.com/effieklimi/novel-mirna/blob/HEAD/prism-files/SMC-validations.pzfx',
    repository: 'https://github.com/effieklimi/novel-mirna',
  },
  {
    id: 'cd8',
    title: msg('CD8 T cell self-tolerance'),
    kind: 'column',
    description: msg('Source data for Figure 3 of an eLife paper: tetramer-positive T cells after transfer into wild-type and Dct knockout mice. Six tables.'),
    tryThis: msg('Open the graphs, switch between bars and dots, and run descriptive statistics.'),
    author: 'Collected by the data-from-book project (middleprofessor)',
    license: 'CC0-1.0',
    licenseFile: lic('middleprofessor__data-from-book'),
    sourceUrl:
      'https://github.com/middleprofessor/data-from-book/blob/HEAD/data%20from/CD8%2B%20T%20cell%20self-tolerance%20permits%20responsiveness%20but%20limits%20tissue%20damage/elife-65615-fig3-data1-v2.pzfx',
    repository: 'https://github.com/middleprofessor/data-from-book',
  },
  {
    id: 'sbp',
    title: msg('Systolic blood pressure'),
    kind: 'column',
    description: msg('Systolic blood pressure of 12 people, one column.'),
    tryThis: msg('Run a one sample t test against a reference value such as 120 mmHg.'),
    author: 'Taehoon Ha, CSHL Biostatistics 2024',
    license: 'MIT',
    licenseFile: lic('taehoonh__CSHLbiostat2024'),
    repository: 'https://github.com/taehoonh/CSHLbiostat2024',
    sourceUrl: 'https://github.com/taehoonh/CSHLbiostat2024/blob/HEAD/files/lec3/sbp.pzfx',
  },
  {
    id: 'oncogene',
    title: msg('Oncogene expression and tumor size'),
    kind: 'column',
    description: msg('Expression of one gene and the size of the tumor in 50 samples, as two columns.'),
    tryThis: msg('Change the table type to XY, then run a correlation or a linear regression.'),
    author: 'Taehoon Ha, CSHL Biostatistics 2024',
    license: 'MIT',
    licenseFile: lic('taehoonh__CSHLbiostat2024'),
    repository: 'https://github.com/taehoonh/CSHLbiostat2024',
    sourceUrl: 'https://github.com/taehoonh/CSHLbiostat2024/blob/HEAD/files/lec4/oncogene.pzfx',
  },
  {
    id: 'cats',
    title: msg('Cat body and heart weight'),
    kind: 'xy',
    description: msg('Body weight (kg) and heart weight (g) of 144 cats, a classic regression data set.'),
    tryThis: msg('Run simple linear regression and read the slope, R squared and the fitted line.'),
    author: 'Taehoon Ha, CSHL Biostatistics 2024',
    license: 'MIT',
    licenseFile: lic('taehoonh__CSHLbiostat2024'),
    sourceUrl: 'https://github.com/taehoonh/CSHLbiostat2024/blob/HEAD/files/lec5/cats.pzfx',
    repository: 'https://github.com/taehoonh/CSHLbiostat2024',
  },
  {
    id: 'decay',
    title: msg('Exponential decay'),
    kind: 'xy',
    description: msg('Control and treated signal over time, in triplicate. Ships as a test file with the pzfx R package.'),
    tryThis: msg('Look at the mean and error bars for each time point on the graph.'),
    author: 'Yue Jiang, pzfx R package',
    license: 'MIT',
    licenseFile: lic('Yue-Jiang__pzfx'),
    sourceUrl: 'https://github.com/Yue-Jiang/pzfx/blob/HEAD/inst/extdata/exponential_decay.pzfx',
    repository: 'https://github.com/Yue-Jiang/pzfx',
  },
  {
    id: 'dr4pl',
    title: msg('Dose-response curves'),
    kind: 'xy',
    description: msg('Four compounds across a range of concentrations in triplicate, including a partial curve and one with outliers.'),
    tryThis: msg('Open the graph, which uses a logarithmic X axis. Curve fitting for IC50 and EC50 is coming next.'),
    author: 'Datagrok',
    license: 'MIT',
    licenseFile: lic('datagrok-ai__public'),
    sourceUrl: 'https://github.com/datagrok-ai/public/blob/HEAD/packages/Curves/files/dose-response-4pl.pzfx',
    repository: 'https://github.com/datagrok-ai/public',
  },
  {
    id: 'stauro',
    title: msg('Tumor spheroid viability'),
    kind: 'xy',
    description: msg('Viability of MC38 tumor spheroids across staurosporine doses, six replicates each, from a published spheroid study.'),
    tryThis: msg('Compare the raw signal table with the percent viability table.'),
    author: 'Hammer Lab, spheroid',
    license: 'Apache-2.0',
    licenseFile: lic('hammerlab__spheroid'),
    sourceUrl: 'https://github.com/hammerlab/spheroid/blob/HEAD/Prism_files/Fig3a-mc38-staurosporine-viability.pzfx',
    repository: 'https://github.com/hammerlab/spheroid',
  },
  {
    id: 'growth',
    title: msg('Bacterial growth curves'),
    kind: 'xy',
    description: msg('Growth over time of two bacterial strains, in triplicate, from a genome-wide association study.'),
    tryThis: msg('Look at the two strains on one graph, with SD or SEM error bars.'),
    author: 'Kevin C. Ma, Grad Lab',
    license: 'MIT',
    licenseFile: lic('gradlab__rplD-conditional-gwas'),
    sourceUrl: 'https://github.com/gradlab/rplD-conditional-gwas/blob/HEAD/growth-assays/rplD-growth-assays.pzfx',
    repository: 'https://github.com/gradlab/rplD-conditional-gwas',
  },
  {
    id: 'mtt_cap',
    title: msg('Cell viability after cold plasma'),
    kind: 'xy',
    description: msg('MTT viability of B16-F10 melanoma and L929 fibroblast cells after increasing cold atmospheric plasma exposure, as mean, SD and n.'),
    tryThis: msg('Right-click the graph and choose Fit a curve to compare how the two cell lines respond.'),
    author: 'Yazdani et al., PLOS ONE 2022',
    license: 'CC-BY-4.0',
    licenseFile: lic('CC-BY-4.0'),
    sourceUrl: 'https://plos.figshare.com/articles/dataset/MTT_results_of_CAP_on_B16-F10_and_L929_cells_/21752292',
    repository: 'https://doi.org/10.1371/journal.pone.0279120.s002',
  },
  {
    id: 'growth_cone',
    title: msg('Growth cones over time in worms'),
    kind: 'xy',
    description: msg('Growth cone measurements over time, in hours, for four C. elegans strains, from Figure 7C of a PLOS Genetics paper.'),
    tryThis: msg('Look at the four strains over time on one graph, then try Area under curve.'),
    author: 'Amezquita et al., PLOS Genetics 2024',
    license: 'CC-BY-4.0',
    licenseFile: lic('CC-BY-4.0'),
    sourceUrl: 'https://doi.org/10.1371/journal.pgen.1011496.s019',
    repository: 'https://doi.org/10.1371/journal.pgen.1011496.s019',
  },
  {
    id: 'earthickness',
    title: msg('Ear thickness by food dose'),
    kind: 'grouped',
    description: msg('Ear thickness measured with normal food and with a low, medium and high dose, from a biostatistics course.'),
    tryThis: msg('Run Row statistics or descriptive statistics, then show the doses as grouped bars.'),
    author: 'Taehoon Ha, CSHL Biostatistics 2024',
    license: 'MIT',
    licenseFile: lic('taehoonh__CSHLbiostat2024'),
    repository: 'https://github.com/taehoonh/CSHLbiostat2024',
    sourceUrl: 'https://github.com/taehoonh/CSHLbiostat2024/blob/HEAD/files/lec4/earthickness.pzfx',
  },
  {
    id: 'cli095',
    title: msg('Chitosan, LPS and a TLR4 blocker'),
    kind: 'grouped',
    description: msg('A cell response with and without LPS, native chitosan and the TLR4 inhibitor CLI-095, repeated on three days (one row per day).'),
    tryThis: msg('Run a two-way ANOVA with treatment and day as the two factors.'),
    author: 'Sophie Louise Reay, Newcastle University',
    license: 'CC-BY-4.0',
    licenseFile: lic('CC-BY-4.0'),
    sourceUrl: 'https://outputs.ncl.ac.uk/articles/dataset/CLI-095_experiment/22093181',
    repository: 'https://doi.org/10.25405/data.ncl.22093181.v1',
  },
  {
    id: 'nanofire',
    title: msg('Progesterone receptor reporter'),
    kind: 'grouped',
    description: msg('Reporter signal for progesterone receptor A and B with and without the hormone R5020, in triplicate, from the NanoFIRE study.'),
    tryThis: msg('Run a two-way ANOVA: does R5020 change the signal, and differently for A and B?'),
    author: 'Roennfeldt et al., University of Adelaide 2023',
    license: 'CC-BY-4.0',
    licenseFile: lic('CC-BY-4.0'),
    sourceUrl: 'https://doi.org/10.25909/24323299.v1',
    repository: 'https://doi.org/10.25909/24323299.v1',
  },
  {
    id: 'bcl2',
    title: msg('BCL2 expression after cold plasma'),
    kind: 'grouped',
    description: msg('Relative BCL2 expression in B16-F10 and L929 cells after control, cold atmospheric plasma (CAP), nanoparticles (NP) or both, as mean and SD.'),
    tryThis: msg('Show it as grouped bars and compare the treatments within each cell line.'),
    author: 'Yazdani et al., PLOS ONE 2022',
    license: 'CC-BY-4.0',
    licenseFile: lic('CC-BY-4.0'),
    sourceUrl: 'https://plos.figshare.com/articles/dataset/Expression_of_BCL2_/21752304',
    repository: 'https://doi.org/10.1371/journal.pone.0279120.s006',
  },
  {
    id: 'aip',
    title: msg('A screening test for porphyria'),
    kind: 'contingency',
    description: msg('A two-by-two table of a PBGD screening test result against acute intermittent porphyria (AIP), from a biostatistics course.'),
    tryThis: msg("Run chi-square and Fisher's exact test on the two-by-two table."),
    author: 'Taehoon Ha, CSHL Biostatistics 2024',
    license: 'MIT',
    licenseFile: lic('taehoonh__CSHLbiostat2024'),
    repository: 'https://github.com/taehoonh/CSHLbiostat2024',
    sourceUrl: 'https://github.com/taehoonh/CSHLbiostat2024/blob/HEAD/files/lec1/lec1_aip_test.pzfx',
  },
  {
    id: 'arbuthnot',
    title: msg('Boys and girls born in London'),
    kind: 'contingency',
    description: msg('Boys and girls christened in London each year from 1629, the counts John Arbuthnot used in 1710 to argue that more boys are born.'),
    tryThis: msg('Run chi-square on the table, or graph the yearly counts.'),
    author: 'Taehoon Ha, CSHL Biostatistics 2024',
    license: 'MIT',
    licenseFile: lic('taehoonh__CSHLbiostat2024'),
    repository: 'https://github.com/taehoonh/CSHLbiostat2024',
    sourceUrl: 'https://github.com/taehoonh/CSHLbiostat2024/blob/HEAD/files/lec2/arbuthnott.pzfx',
  },
  {
    id: 'zikv_il7',
    title: msg('Zika virus and IL-7 against brain tumors'),
    kind: 'survival',
    description: msg('Survival of mice with glioblastoma treated with Zika virus, long-acting IL-7, both, or neither.'),
    tryThis: msg('Run Kaplan-Meier with the log-rank test and compare the four curves.'),
    author: 'Milan G. Chheda and colleagues, 2026',
    license: 'CC-BY-4.0',
    licenseFile: lic('CC-BY-4.0'),
    sourceUrl: 'https://springernature.figshare.com/articles/dataset/Long-acting_interleukin-7_improves_the_efficacy_of_oncolytic_viral_therapy_in_glioblastoma/30521282',
    repository: 'https://doi.org/10.6084/m9.figshare.30521282.v1',
  },
  {
    id: 'lungcancer',
    title: msg('Lung cancer treatment trial'),
    kind: 'survival',
    description: msg('Survival times of 137 lung cancer patients on the standard or a test chemotherapy, a classic clinical trial data set.'),
    tryThis: msg('Run Kaplan-Meier with the log-rank test: does the test treatment help?'),
    author: 'Taehoon Ha, CSHL Biostatistics 2024',
    license: 'MIT',
    licenseFile: lic('taehoonh__CSHLbiostat2024'),
    repository: 'https://github.com/taehoonh/CSHLbiostat2024',
    sourceUrl: 'https://github.com/taehoonh/CSHLbiostat2024/blob/HEAD/files/lec5/lungcancer.pzfx',
  },
  {
    id: 'alnd',
    title: msg('Breast cancer and lymph node surgery'),
    kind: 'survival',
    description: msg('Survival in years of 856 breast cancer patients with or without axillary lymph node dissection (ALND).'),
    tryThis: msg('Plot both survival curves and read the median survival and the hazard ratio.'),
    author: 'Taehoon Ha, CSHL Biostatistics 2024',
    license: 'MIT',
    licenseFile: lic('taehoonh__CSHLbiostat2024'),
    repository: 'https://github.com/taehoonh/CSHLbiostat2024',
    sourceUrl: 'https://github.com/taehoonh/CSHLbiostat2024/blob/HEAD/files/lec5/survival.pzfx',
  },
  {
    id: 'mbovis',
    title: msg('Blocking IL-17A in tuberculosis'),
    kind: 'survival',
    description: msg('Survival of mice infected with Mycobacterium bovis and treated with an antibody that blocks IL-17A, or a control antibody.'),
    tryThis: msg('Run the log-rank test, then make a forest plot of the hazard ratio from its results.'),
    author: 'Rodríguez-Míguez et al., PLOS ONE 2024',
    license: 'CC-BY-4.0',
    licenseFile: lic('CC-BY-4.0'),
    sourceUrl: 'https://plos.figshare.com/articles/dataset/Survival_rates_of_infected_with_i_M_i_i_bovis_i_strains_and_treated_mice_with_IL-17A_neutralizing_antibodies_/26327467',
    repository: 'https://doi.org/10.1371/journal.pone.0307307.s004',
  },
  {
    id: 'peas',
    title: msg("Mendel's peas"),
    kind: 'parts',
    description: msg("Mendel's cross of round yellow peas: 556 peas counted by shape and color."),
    tryThis: msg('Run chi-square goodness of fit against the expected 9:3:3:1 ratio.'),
    author: 'Taehoon Ha, CSHL Biostatistics 2024',
    license: 'MIT',
    licenseFile: lic('taehoonh__CSHLbiostat2024'),
    repository: 'https://github.com/taehoonh/CSHLbiostat2024',
    sourceUrl: 'https://github.com/taehoonh/CSHLbiostat2024/blob/HEAD/files/lec2/peas.pzfx',
  },
  {
    id: 'flips',
    title: msg('A hundred coin flips'),
    kind: 'parts',
    description: msg('One hundred coin flips: 62 heads and 38 tails.'),
    tryThis: msg('Run chi-square goodness of fit: is the coin fair?'),
    author: 'Taehoon Ha, CSHL Biostatistics 2024',
    license: 'MIT',
    licenseFile: lic('taehoonh__CSHLbiostat2024'),
    repository: 'https://github.com/taehoonh/CSHLbiostat2024',
    sourceUrl: 'https://github.com/taehoonh/CSHLbiostat2024/blob/HEAD/files/lec2/flips.pzfx',
  },
  {
    id: 'food_metabolites',
    title: msg('Metabolites in mouse food'),
    kind: 'parts',
    description: msg('Share of each class of metabolite in the mouse food used at 15 animal facilities.'),
    tryThis: msg('Run Fraction of total, then compare the facilities as stacked bars.'),
    author: 'Bahtiyar Yilmaz lab, Vivaria-Microbiota',
    license: 'MIT',
    licenseFile: lic('yilmazlab__Vivaria-Microbiota'),
    sourceUrl: 'https://github.com/yilmazlab/Vivaria-Microbiota',
    repository: 'https://github.com/yilmazlab/Vivaria-Microbiota',
  },
];

export const CORPUS_URL = 'https://github.com/scott-jeffers/ldgraph-testdata';

/** URL of a bundled file, under whatever base path the app is served from. */
export function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`;
}

export function exampleFileUrl(e: Example): string {
  return assetUrl(`examples/${e.file ?? `${e.id}.pzfx`}`);
}
