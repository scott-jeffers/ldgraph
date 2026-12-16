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
}

const lic = (f: string) => `examples/licenses/${f}.txt`;

export const EXAMPLES: Example[] = [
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
];

export const CORPUS_URL = 'https://github.com/scott-jeffers/ldgraph-testdata';

/** URL of a bundled file, under whatever base path the app is served from. */
export function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`;
}

export function exampleFileUrl(e: Example): string {
  return assetUrl(`examples/${e.id}.pzfx`);
}
