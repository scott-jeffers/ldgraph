import { useCanvasZoom } from "../ui/CanvasZoom";
import { forwardRef, useMemo, useState } from "react";
import { useStore } from "../model/store";
import type { Layout, Project } from "../model/types";
import { GraphSVG, PX_PER_MM } from "../graph/GraphSVG";
import { graphOutputs, graphSource } from "../graph/outputs";
import { letter } from "../model/factory";
import { menuHandler } from "../menu/menu";
import { SEP } from "../menu/model";
import { sheetMenu } from "../menu/sheets";
import { FreeLayoutEditor, FreeLayoutSVG } from "./FreeLayout";
import { toFree } from "../model/layoutItems";
import { useFormatSheet } from "./mobile/FormatSheet";
import { msg, t, useT } from "../i18n";

/** Journal figure widths keep the page height; whole sheets set both, less 15 mm margins all round. */
const PAGE_PRESETS: { label: string; w: number; h?: number }[] = [
  { label: msg("One column, 85 mm"), w: 85 },
  { label: msg("One and a half columns, 114 mm"), w: 114 },
  { label: msg("Full page width, 175 mm"), w: 175 },
  { label: msg("A4 sheet, 180 × 267 mm"), w: 180, h: 267 },
  { label: msg("US Letter sheet, 186 × 249 mm"), w: 186, h: 249 },
];
const presetKey = (p: { w: number; h?: number }) => (p.h ? `${p.w}x${p.h}` : String(p.w));
const presetFor = (w: number, h: number) => PAGE_PRESETS.find((p) => p.w === w && (!p.h || p.h === h)) ?? null;
const GRIDS: [number, number][] = [
  [1, 2],
  [1, 3],
  [2, 1],
  [2, 2],
  [2, 3],
  [3, 2],
  [3, 3],
];

function panelLetter(l: Layout, i: number) {
  if (l.letters === "none") return "";
  const s = letter(i);
  return l.letters === "lower" ? s.toLowerCase() : s;
}

function cellBox(l: Layout, i: number) {
  const W = l.widthMm * PX_PER_MM;
  const H = l.heightMm * PX_PER_MM;
  const gap = l.gapMm * PX_PER_MM;
  const cw = (W - gap * (l.cols - 1)) / l.cols;
  const ch = (H - gap * (l.rows - 1)) / l.rows;
  const r = Math.floor(i / l.cols);
  const c = i % l.cols;
  // Panel letters get their own gutter on the left so they never sit on a graph title.
  const gut = l.letters === "none" ? 0 : 4 * PX_PER_MM;
  const x = c * (cw + gap);
  return {
    x,
    y: r * (ch + gap),
    w: cw,
    h: ch,
    gx: x + gut,
    gw: cw - gut,
    wMm: (cw - gut) / PX_PER_MM,
    hMm: ch / PX_PER_MM,
  };
}

/** The whole figure as one SVG: what export writes. Empty cells draw nothing. */
export const LayoutSVG = forwardRef<
  SVGSVGElement,
  {
    layout: Layout;
    project: Project;
    selected?: number;
    onPick?: (i: number) => void;
    onPanelMenu?: (i: number) => (e: React.MouseEvent) => void;
    onSwap?: (from: number, to: number) => void;
    onOpen?: (i: number) => void;
  }
>(function LayoutSVG(props, ref) {
  useT();
  if (props.layout.mode === "free") return <FreeLayoutSVG ref={ref} layout={props.layout} project={props.project} />;
  return <GridLayoutSVG ref={ref} {...props} />;
});

const GridLayoutSVG = forwardRef<
  SVGSVGElement,
  {
    layout: Layout;
    project: Project;
    selected?: number;
    onPick?: (i: number) => void;
    onPanelMenu?: (i: number) => (e: React.MouseEvent) => void;
    onSwap?: (from: number, to: number) => void;
    onOpen?: (i: number) => void;
  }
>(function GridLayoutSVG({ layout: l, project, selected, onPick, onPanelMenu, onSwap, onOpen }, ref) {
  const [drop, setDrop] = useState<{ from: number; to: number | null } | null>(null);
  /** Drag a panel onto another to swap them. */
  const startSwap = (e: React.PointerEvent, i: number) => {
    if (e.button !== 0 || !onSwap) return;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let to: number | null = null;
    let dragging = false;
    const move = (ev: PointerEvent) => {
      if (!dragging && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
      dragging = true;
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest("[data-panel]");
      const j = el ? Number(el.getAttribute("data-panel")) : null;
      to = j !== null && j !== i ? j : null;
      setDrop({ from: i, to });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setDrop(null);
      if (dragging && to !== null) onSwap(i, to);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const W = l.widthMm * PX_PER_MM;
  const H = l.heightMm * PX_PER_MM;
  const cells = useMemo(
    () =>
      l.panels.slice(0, l.rows * l.cols).map((gid, i) => {
        const g = project.graphs.find((x) => x.id === gid);
        const raw = g && project.tables.find((x) => x.id === g.tableId);
        const tb = g && raw ? graphSource(project, g, raw) : undefined;
        return { i, g, tb, out: g && tb ? graphOutputs(project, g, tb) : null };
      }),
    [l, project],
  );
  return (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      width={`${l.widthMm}mm`}
      height={`${l.heightMm}mm`}
      viewBox={`0 0 ${W.toFixed(2)} ${H.toFixed(2)}`}
      fontFamily="Arial, Helvetica, sans-serif"
      style={{ background: "#fff" }}
      role="img"
      aria-label={l.name}
    >
      <rect width={W} height={H} fill="#fff" />
      {cells.map(({ i, g, tb, out }) => {
        const b = cellBox(l, i);
        const letterText = panelLetter(l, i);
        return (
          <g key={i}>
            {g && tb ? (
              <svg
                x={b.gx}
                y={b.y}
                width={b.gw}
                height={b.h}
                viewBox={`0 0 ${g.options.widthMm * PX_PER_MM} ${g.options.heightMm * PX_PER_MM}`}
                preserveAspectRatio="xMidYMid meet"
              >
                <GraphSVG
                  table={tb}
                  graph={g}
                  comparisons={out?.comparisons}
                  fit={out?.fit}
                />
              </svg>
            ) : onPick ? (
              <g data-screen-only>
                <rect
                  x={b.gx + 1}
                  y={b.y + 1}
                  width={b.gw - 2}
                  height={b.h - 2}
                  fill="none"
                  stroke="#b9b6d8"
                  strokeDasharray="5 4"
                />
                <text
                  x={b.gx + b.gw / 2}
                  y={b.y + b.h / 2}
                  textAnchor="middle"
                  fontSize={11}
                  fill="#5e5b7a"
                >
                  {t("Choose a graph for this panel")}
                </text>
              </g>
            ) : null}
            {letterText && (g || onPick) && (
              <text
                x={b.x}
                y={b.y + 12}
                fontSize={13.5}
                fontWeight={700}
                fill="#000"
              >
                {letterText}
              </text>
            )}
            {onPick && (
              <rect
                data-screen-only
                x={b.x}
                y={b.y}
                width={b.w}
                height={b.h}
                fill="transparent"
                data-panel={i}
                stroke={selected === i ? "#3b4ba8" : "none"}
                strokeWidth={2}
                style={{ cursor: drop ? "grabbing" : onSwap && g ? "grab" : "pointer" }}
                onClick={() => onPick(i)}
                onPointerDown={(e) => g && startSwap(e, i)}
                onDoubleClick={() => g && onOpen?.(i)}
                onContextMenu={onPanelMenu?.(i)}
              >
                <title>{g ? t("Panel {letter}. Drag onto another panel to swap them; double-click to open the graph.", { letter: letter(i) }) : t("Panel {letter}", { letter: letter(i) })}</title>
              </rect>
            )}
            {drop?.to === i && <rect data-screen-only className="grid-drop" x={b.x + 1} y={b.y + 1} width={b.w - 2} height={b.h - 2} rx={3} pointerEvents="none" />}
          </g>
        );
      })}
    </svg>
  );
});

export const LayoutView = forwardRef<SVGSVGElement, { layout: Layout }>(
  function LayoutView({ layout: l }, ref) {
  useT();
    const { project, updateLayout, updateGraph } = useStore();
    const [sel, setSel] = useState(0);
    const canvas = useCanvasZoom(`layout:${l.id}`);
    const fmt = useFormatSheet();
    const set = (patch: Partial<Layout>, key?: string) =>
      updateLayout(l.id, patch, key);
    const n = l.rows * l.cols;
    const cur = Math.min(sel, n - 1);

    function setGrid(rows: number, cols: number) {
      const panels = Array.from(
        { length: rows * cols },
        (_, i) => l.panels[i] ?? null,
      );
      // Keep graphs that no longer fit by moving them into empty cells.
      const dropped = l.panels.slice(rows * cols).filter(Boolean) as string[];
      for (let i = 0; i < panels.length && dropped.length; i++)
        if (!panels[i]) panels[i] = dropped.shift()!;
      set({ rows, cols, panels });
    }

    function fitGraphs() {
      l.panels.slice(0, n).forEach((gid, i) => {
        if (!gid) return;
        const b = cellBox(l, i);
        updateGraph(gid, {
          widthMm: Math.round(b.wMm),
          heightMm: Math.round(b.hMm),
        });
      });
    }

    const { select } = useStore();
    const panelMenu = (i: number) =>
      menuHandler(t("Panel {letter}", { letter: letter(i) }), () => {
        setSel(i);
        const gid = l.panels[i] ?? null;
        const setPanel = (id: string | null) => {
          const panels = [...l.panels];
          panels[i] = id;
          set({ panels });
        };
        const b = cellBox(l, i);
        return [
          gid && { label: msg("Open this graph"), primary: true, run: () => select({ kind: "graph", id: gid }) },
          {
            kind: "sub",
            label: gid ? msg("Replace with") : msg("Place a graph"),
            disabled: project.graphs.length ? false : msg("Make a graph first"),
            items: project.graphs.map((gg) => ({
              label: gg.name,
              role: "radio" as const,
              checked: gg.id === gid,
              run: () => setPanel(gg.id),
            })),
          },
          n > 1 && {
            kind: "sub",
            label: msg("Swap with panel"),
            items: Array.from({ length: n }, (_, j) => j)
              .filter((j) => j !== i)
              .map((j) => ({
                label: `Panel ${letter(j)}${l.panels[j] ? `: ${project.graphs.find((x) => x.id === l.panels[j])?.name ?? ""}` : " (empty)"}`,
                run: () => {
                  const panels = [...l.panels];
                  while (panels.length < n) panels.push(null);
                  [panels[i], panels[j]] = [panels[j], panels[i]];
                  set({ panels });
                  setSel(j);
                },
              })),
          },
          gid && {
            label: msg("Resize the graph to fill this panel"),
            run: () => updateGraph(gid, { widthMm: Math.round(b.wMm), heightMm: Math.round(b.hMm) }),
          },
          gid && { label: msg("Clear panel"), run: () => setPanel(null) },
          SEP,
          ...sheetMenu({ kind: "layout", id: l.id }, { open: false }),
        ];
      });

    const box = cellBox(l, cur);
    const g = project.graphs.find((x) => x.id === l.panels[cur]);
    const scale = g
      ? Math.min(box.wMm / g.options.widthMm, box.hMm / g.options.heightMm)
      : 1;
    const anyScaled = l.panels.slice(0, n).some((gid, i) => {
      const gg = project.graphs.find((x) => x.id === gid);
      if (!gg) return false;
      const b = cellBox(l, i);
      return (
        Math.abs(
          Math.min(b.wMm / gg.options.widthMm, b.hMm / gg.options.heightMm) - 1,
        ) > 0.02
      );
    });

    const arrangementField = (
          <fieldset>
            <legend>{t("Arrangement")}</legend>
            <div className="seg" role="radiogroup" aria-label={t("Arrangement")}>
              {(
                [
                  ["grid", msg("Grid")],
                  ["free", msg("Free-form")],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  role="radio"
                  aria-checked={(l.mode ?? "grid") === v}
                  className={(l.mode ?? "grid") === v ? "on" : ""}
                  onClick={() => (v === "free" ? set(toFree(l)) : set({ mode: "grid" }))}
                >
                  <span>{t(label)}</span>
                </button>
              ))}
            </div>
            <p className="hint">
              {l.mode === "free"
                ? t("Place graphs, text and pictures anywhere. Back on Grid, the grid is as you left it.")
                : t("Free-form starts from this grid and lets you move and resize each graph, and add text, pictures and tables.")}
            </p>
          </fieldset>
    );
    const lettersField = (
          <fieldset>
            <legend>{t("Panel letters")}</legend>
            <div className="seg" role="radiogroup" aria-label={t("Panel letters")}>
              {(
                [
                  ["upper", "A, B, C"],
                  ["lower", "a, b, c"],
                  ["none", msg("None")],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  role="radio"
                  aria-checked={l.letters === v}
                  className={l.letters === v ? "on" : ""}
                  onClick={() => set({ letters: v })}
                >
                  <span>{t(label)}</span>
                </button>
              ))}
            </div>
          </fieldset>

    );
    const pageField = (
          <fieldset>
            <legend>{t("Page (mm)")}</legend>
            <label className="field">
              <span>{t("Size")}</span>
              <select
                value={presetFor(l.widthMm, l.heightMm) ? presetKey(presetFor(l.widthMm, l.heightMm)!) : ""}
                onChange={(e) => {
                  const p = PAGE_PRESETS.find((x) => presetKey(x) === e.target.value);
                  if (p) set(p.h ? { widthMm: p.w, heightMm: p.h } : { widthMm: p.w });
                }}
              >
                {!presetFor(l.widthMm, l.heightMm) && <option value="">{t("Custom")}</option>}
                {PAGE_PRESETS.map((p) => (
                  <option key={presetKey(p)} value={presetKey(p)}>
                    {t(p.label)}
                  </option>
                ))}
              </select>
            </label>
            <div className="size-row">
              <label className="field">
                <span>{t("Width")}</span>
                <input
                  type="number"
                  min={40}
                  max={300}
                  value={l.widthMm}
                  onChange={(e) =>
                    set(
                      {
                        widthMm: Math.max(
                          40,
                          Math.min(300, +e.target.value || 40),
                        ),
                      },
                      `lw-${l.id}`,
                    )
                  }
                />
              </label>
              <label className="field">
                <span>{t("Height")}</span>
                <input
                  type="number"
                  min={30}
                  max={300}
                  value={l.heightMm}
                  onChange={(e) =>
                    set(
                      {
                        heightMm: Math.max(
                          30,
                          Math.min(300, +e.target.value || 30),
                        ),
                      },
                      `lh-${l.id}`,
                    )
                  }
                />
              </label>
            </div>
            {l.mode !== "free" && (<label className="field">
              <span>{t("Space between panels")}</span>
              <input
                type="number"
                min={0}
                max={20}
                value={l.gapMm}
                onChange={(e) =>
                  set(
                    { gapMm: Math.max(0, Math.min(20, +e.target.value || 0)) },
                    `lg-${l.id}`,
                  )
                }
              />
            </label>)}
            {(project.layouts?.length ?? 0) > 1 && (
              <button
                className="btn ghost small"
                onClick={() => void import("../io/batchExport").then((m) => m.exportLayoutsWithNotice(useStore.getState().project))}
              >
                {t("Export every layout as one PDF")}
              </button>
            )}
          </fieldset>
    );

    if (l.mode === "free")
      return (
        <FreeLayoutEditor
          layout={l}
          svgRef={ref}
          canvas={canvas}
          common={
            <>
              {arrangementField}
              {lettersField}
              {pageField}
            </>
          }
        />
      );

    return (
      <div className="graph-view">
        <div className="canvas-wrap">
        <div className="desk" {...canvas.deskProps} onContextMenu={menuHandler(l.name, () => sheetMenu({ kind: "layout", id: l.id }, { open: false }))}>
          <div className="paper">
            <div className="graph-zoom layout-zoom" data-canvas-content="">
              <LayoutSVG
                ref={ref}
                layout={l}
                project={project}
                selected={cur}
                onPick={setSel}
                onPanelMenu={panelMenu}
                onSwap={(i, j) => {
                  const panels = [...l.panels];
                  while (panels.length < n) panels.push(null);
                  [panels[i], panels[j]] = [panels[j], panels[i]];
                  set({ panels });
                  setSel(j);
                }}
                onOpen={(i) => {
                  const gid = l.panels[i];
                  if (gid) select({ kind: "graph", id: gid });
                }}
              />
            </div>
            <div className="paper-size">
              {l.widthMm} × {l.heightMm} mm
            </div>
          </div>
        </div>
        {canvas.control}
        </div>

        <aside className="format" aria-label={t("Format layout")} {...fmt.attrs}>
          {fmt.grab}
          <h3>{t("Arrange the figure")}</h3>
          {arrangementField}

          <fieldset>
            <legend>{t("Panels")}</legend>
            <div
              className="grid-picker"
              role="radiogroup"
              aria-label={t("Panel grid")}
            >
              {GRIDS.map(([r, c]) => (
                <button
                  key={`${r}x${c}`}
                  role="radio"
                  aria-checked={l.rows === r && l.cols === c}
                  className={l.rows === r && l.cols === c ? "on" : ""}
                  onClick={() => setGrid(r, c)}
                  title={`${r} row${r > 1 ? "s" : ""}, ${c} column${c > 1 ? "s" : ""}`}
                >
                  <span
                    className="mini"
                    style={{
                      gridTemplateColumns: `repeat(${c}, 1fr)`,
                      gridTemplateRows: `repeat(${r}, 1fr)`,
                    }}
                  >
                    {Array.from({ length: r * c }, (_, i) => (
                      <i key={i} />
                    ))}
                  </span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>
              {t("Panel {letter}", { letter: panelLetter({ ...l, letters: "upper" }, cur) })}
            </legend>
            <label className="field">
              <span>{t("Graph in this panel")}</span>
              <select
                value={l.panels[cur] ?? ""}
                onChange={(e) => {
                  const panels = [...l.panels];
                  panels[cur] = e.target.value || null;
                  set({ panels });
                }}
              >
                <option value="">{t("Empty")}</option>
                {project.graphs.map((gg) => (
                  <option key={gg.id} value={gg.id}>
                    {gg.name}
                  </option>
                ))}
              </select>
            </label>
            <p className="hint">
              {g
                ? scale < 0.98
                  ? t("The graph is shrunk to {pct}% to fit. The panel is {w} × {h} mm.", { pct: Math.round(scale * 100), w: box.wMm.toFixed(0), h: box.hMm.toFixed(0) })
                  : t("The panel is {w} × {h} mm.", { w: box.wMm.toFixed(0), h: box.hMm.toFixed(0) })
                : t("Click a panel on the page to choose it.")}
            </p>
            {anyScaled && (
              <button className="btn ghost small" onClick={fitGraphs}>
                {t("Resize graphs to fill their panels")}
              </button>
            )}
          </fieldset>

          {lettersField}
          {pageField}
          <p className="hint">
            {t("Export the whole figure with Picture in the toolbar. Graphs stay linked: edit the data and the figure updates.")}
          </p>

        </aside>
      </div>
    );
  },
);

export function LayoutsEmpty() {
  useT();
  const addLayout = useStore((s) => s.addLayout);
  const nGraphs = useStore((s) => s.project.graphs.length);
  return (
    <div className="empty-state">
      <h3>{t("Put several graphs on one page")}</h3>
      <p>
        {t("A layout arranges graphs into a figure with panel letters, at a journal's column width. Graphs stay linked to their data.")}
      </p>
      <button
        className="btn primary"
        onClick={() => addLayout()}
        disabled={!nGraphs}
      >
        {t("New layout")}
      </button>
      {!nGraphs && <p className="hint">{t("Make a graph first.")}</p>}
    </div>
  );
}
