/**
 * Walkthroughs that wait for you: each step names one thing to do, points at the control,
 * and finishes only when the app sees it done. When you wander off (close the dialog the
 * step needs, open another sheet) the step says how to get back and offers to do it.
 */
import type { Project } from '../model/types';
import { useStore } from '../model/store';
import { useUI } from '../model/ui';
import { SAMPLES } from '../model/samples';
import { newProject } from '../io/library';
import { app } from '../menu/sheets';
import { msg } from '../i18n';

type Store = ReturnType<typeof useStore.getState>;

export interface Ctx {
  s: Store;
  /** The project as it was when the step began. */
  base: Project;
  /** Is this element on the page? */
  has: (selector: string) => boolean;
}

export interface Assist {
  label: string;
  run: () => void | Promise<void>;
}

/** What to say, and offer, when the person has left the place the step needs. */
export interface Lost {
  text: string;
  /** Values for {placeholders} in text. */
  vars?: Record<string, string>;
  fix: Assist;
}

export interface Step {
  title: string;
  text: string;
  /** The control to point at, when it's on screen. */
  target?: string;
  done: (c: Ctx) => boolean;
  /** A button that does the step for you, for setup steps. */
  assist?: Assist;
  lost?: (c: Ctx) => Lost | null;
}

export interface Walkthrough {
  id: string;
  title: string;
  about: string;
  minutes: number;
  /** A clip under /demos/ showing the same thing, for people who'd rather watch. */
  video?: string;
  steps: Step[];
}

const cur = (s: Store) => s.current;
const curTable = (s: Store) => {
  const c = s.current;
  return c.kind === 'table' ? s.project.tables.find((t) => t.id === c.id) : undefined;
};
const familyTable = (s: Store) => {
  const c = s.current;
  if (c.kind === 'table') return s.project.tables.find((t) => t.id === c.id);
  if (c.kind === 'graph') return s.project.tables.find((t) => t.id === s.project.graphs.find((g) => g.id === c.id)?.tableId);
  if (c.kind === 'analysis') return s.project.tables.find((t) => t.id === s.project.analyses.find((a) => a.id === c.id)?.tableId);
  return undefined;
};

/** Start with one of the built-in sample tables, in the open project or a new one. */
export async function startWithSample(key: string): Promise<void> {
  const sample = SAMPLES.find((x) => x.key === key)!;
  const st = useStore.getState();
  if (!st.projectId || st.viewOnly) await newProject();
  useStore.getState().importTables([sample.build()]);
}

const sampleAssist = (key: string, label: string): Assist => ({ label, run: () => startWithSample(key) });

const backToTable = (c: Ctx, kind?: string): Lost | null => {
  const t = familyTable(c.s);
  if (cur(c.s).kind === 'table' && (!kind || curTable(c.s)?.kind === kind)) return null;
  if (!t || (kind && t.kind !== kind)) return null;
  return { text: msg('You left the data table. Go back to {name} to carry on.'), vars: { name: t.name }, fix: { label: msg('Take me back'), run: () => useStore.getState().select({ kind: 'table', id: t.id }) } };
};

const anyExcluded = (p: Project) => p.tables.some((t) => t.datasets.some((d) => d.excluded?.some((row) => row?.some(Boolean))));

export const WALKTHROUGHS: Walkthrough[] = [
  {
    id: 'first-graph',
    title: msg('Make your first graph'),
    about: msg('From a data table to a graph, then change how it looks.'),
    minutes: 2,
    video: 'graphs',
    steps: [
      {
        title: msg('Open a data table'),
        text: msg('Open any data table in the navigator, or start with the sample of plant heights.'),
        target: '.navigator',
        done: (c) => cur(c.s).kind === 'table',
        assist: sampleAssist('plant', msg('Use the sample data')),
      },
      {
        title: msg('Click New graph'),
        text: msg('The graph button sits on the row of tabs above the table. The next step appears when the window opens.'),
        target: '[data-learn="new-graph"]',
        done: (c) => c.has('[data-learn="create-graph"]') || c.s.project.graphs.length > c.base.graphs.length,
        lost: (c) => backToTable(c),
      },
      {
        title: msg('Pick a style and make the graph'),
        text: msg('Each preview is your data drawn that way. Pick one, then click Create graph.'),
        target: '[data-learn="create-graph"]',
        done: (c) => c.s.project.graphs.length > c.base.graphs.length,
        lost: (c) =>
          c.has('[data-learn="create-graph"]') || c.s.project.graphs.length > c.base.graphs.length
            ? null
            : { text: msg('You closed the New graph window. Reopen it with the graph button over the table.'), fix: { label: msg('Reopen it for me'), run: () => app.newGraph() } },
      },
      {
        title: msg('Change how it looks'),
        text: msg('Click a data set on the graph, then change its color or marker in the Format panel. Right-click any part for quick choices.'),
        target: '.format',
        done: (c) => {
          if (cur(c.s).kind !== 'graph') return false;
          const id = (cur(c.s) as { id: string }).id;
          const now = c.s.project.graphs.find((g) => g.id === id);
          const then = c.base.graphs.find((g) => g.id === id);
          return !!now && !!then && JSON.stringify(now.options) !== JSON.stringify(then.options);
        },
      },
    ],
  },
  {
    id: 'fit-curve',
    title: msg('Fit a curve to your data'),
    about: msg('Run a curve fit on an XY table and see the fit on its graph.'),
    minutes: 2,
    video: 'curvefit',
    steps: [
      {
        title: msg('Open an XY table'),
        text: msg('Open a table with X values, or start with the sample of bacterial growth.'),
        target: '.navigator',
        done: (c) => curTable(c.s)?.kind === 'xy',
        assist: sampleAssist('growth', msg('Use the sample data')),
      },
      {
        title: msg('Click Analyze'),
        text: msg('The pink button lists every test and fit for this table. The next step appears when the window opens.'),
        target: '[data-learn="analyze"]',
        done: (c) => c.has('[data-learn="run-analysis"]'),
        lost: (c) => backToTable(c, 'xy'),
      },
      {
        title: msg('Pick the curve fit'),
        text: msg('In the list on the left, pick Nonlinear regression (curve fit).'),
        target: '.an-item[data-type="nonlin"]',
        done: (c) => c.has('.an-item[data-type="nonlin"][aria-pressed="true"]'),
        lost: (c) => analyzeClosed(c),
      },
      {
        title: msg('Choose a model and run it'),
        text: msg('Pick the equation that fits your experiment, then click Run analysis.'),
        target: '[data-learn="run-analysis"]',
        done: (c) => c.s.project.analyses.some((a) => a.type === 'nonlin' && !c.base.analyses.some((b) => b.id === a.id)),
        lost: (c) => analyzeClosed(c),
      },
      {
        title: msg('See the fit on the graph'),
        text: msg('Open the graph of this table in the navigator. The fitted curve is drawn over your points.'),
        target: '.navigator',
        done: (c) => {
          const g = cur(c.s).kind === 'graph' ? c.s.project.graphs.find((x) => x.id === (cur(c.s) as { id: string }).id) : undefined;
          return !!g?.options.fitFrom;
        },
        assist: {
          label: msg('Show me the graph'),
          run: () => {
            const s = useStore.getState();
            const g = s.project.graphs.find((x) => x.options.fitFrom);
            if (g) s.select({ kind: 'graph', id: g.id });
          },
        },
      },
    ],
  },
  {
    id: 'exclude',
    title: msg('Exclude an outlier'),
    about: msg('Leave one value out of the analyses without deleting it.'),
    minutes: 1,
    steps: [
      {
        title: msg('Open a data table'),
        text: msg('Open any data table, or start with the sample of plant heights.'),
        target: '.navigator',
        done: (c) => cur(c.s).kind === 'table',
        assist: sampleAssist('plant', msg('Use the sample data')),
      },
      {
        title: msg('Exclude one value'),
        text: msg('Right-click a value in the table and choose Exclude this value. It stays in the table, struck through, and results leave it out.'),
        target: '.grid',
        done: (c) => anyExcluded(c.s.project) && !anyExcludedSame(c),
        lost: (c) => backToTable(c),
      },
      {
        title: msg('See it on the graph'),
        text: msg('Open the graph of this table. The excluded value is drawn faded, so readers can still see it.'),
        target: '.navigator',
        done: (c) => cur(c.s).kind === 'graph',
      },
    ],
  },
  {
    id: 'figure',
    title: msg('Build a figure page'),
    about: msg('Put graphs side by side on one page, ready for a paper.'),
    minutes: 2,
    steps: [
      {
        title: msg('Have a graph to place'),
        text: msg('A layout holds graphs, so the project needs at least one. Start with the sample data if it has none.'),
        done: (c) => c.s.project.graphs.length > 0,
        assist: sampleAssist('plant', msg('Use the sample data')),
      },
      {
        title: msg('Make a layout'),
        text: msg('Click + beside Layouts in the navigator.'),
        target: '[data-learn="new-layout"]',
        done: (c) => cur(c.s).kind === 'layout',
      },
      {
        title: msg('Place a graph'),
        text: msg('Drag a graph from the navigator onto a panel, or click an empty panel and pick one.'),
        target: '.sheet',
        done: (c) => {
          const id = cur(c.s).kind === 'layout' ? (cur(c.s) as { id: string }).id : null;
          const l = id ? (c.s.project.layouts ?? []).find((x) => x.id === id) : undefined;
          const then = id ? (c.base.layouts ?? []).find((x) => x.id === id) : undefined;
          return !!l && JSON.stringify(l) !== JSON.stringify(then);
        },
      },
    ],
  },
  {
    id: 'share',
    title: msg('Share a link'),
    about: msg('Send the whole project as a link anyone can open. Nothing is uploaded.'),
    minutes: 1,
    steps: [
      {
        title: msg('Have a project open'),
        text: msg('Open a project, or start with the sample data.'),
        done: (c) => !!c.s.projectId && !c.s.viewOnly,
        assist: sampleAssist('plant', msg('Use the sample data')),
      },
      {
        title: msg('Click Share'),
        text: msg('Share is on the toolbar, and in the File menu on small screens.'),
        target: '[data-learn="share"]',
        done: () => useUI.getState().shareOpen,
      },
      {
        title: msg('Copy the link'),
        text: msg('Click Copy link, then paste it into an email or chat. The project lives inside the link itself.'),
        target: '[data-learn="copy-link"]',
        done: (c) => c.has('[data-learn="copy-link"][data-copied]'),
        lost: () => (useUI.getState().shareOpen ? null : { text: msg('You closed the Share window.'), fix: { label: msg('Reopen it for me'), run: () => useUI.getState().setShareOpen(true) } }),
      },
    ],
  },
];

function anyExcludedSame(c: Ctx): boolean {
  // Already excluded before the step began doesn't count: the step wants a new one.
  return JSON.stringify(c.s.project.tables.map((t) => t.datasets.map((d) => d.excluded ?? null))) === JSON.stringify(c.base.tables.map((t) => t.datasets.map((d) => d.excluded ?? null)));
}

function analyzeClosed(c: Ctx): Lost | null {
  if (c.has('[data-learn="run-analysis"]')) return null;
  if (c.s.project.analyses.some((a) => a.type === 'nonlin' && !c.base.analyses.some((b) => b.id === a.id))) return null;
  const t = familyTable(c.s);
  if (!t || t.kind !== 'xy') return null;
  return {
    text: msg('You closed the Analyze window. Reopen it: Analyze, then Nonlinear regression (curve fit).'),
    fix: { label: msg('Reopen it for me'), run: () => app.analyze(t.id, 'nonlin') },
  };
}
