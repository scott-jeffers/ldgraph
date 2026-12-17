/**
 * Free-form figure layouts: graphs, text and pictures placed anywhere on the page. Drag to
 * move, drag the corner to resize (Shift keeps the shape), with snapping to the page, to other
 * items and to whole millimetres. Arrow keys nudge, Delete removes.
 */
import { forwardRef, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { uiScale } from "../ui/zoom";
import { useCoarse } from "../ui/coarse";
import { usePref } from "../ui/usePref";
import { Rulers } from "./Rulers";
import { RichField, richKey } from "./RichField";
import { plainText, rich } from "../graph/richText";
import { useStore } from "../model/store";
import type { Layout, LayoutItem, Project } from "../model/types";
import { GraphSVG, PX_PER_MM } from "../graph/GraphSVG";
import { graphOutputs, graphSource } from "../graph/outputs";
import { layoutTableData, layoutTableRows, tableSourceKey, tableSources } from "../model/layoutTable";
import { HEADER_COLORS, layoutTableSvg, tableNaturalMm } from "../graph/layoutTableDraw";
import { clampPt, DEFAULT_FONT, fontCss, fontInfo, FONTS, stepSize, TEXT_SIZES } from "../graph/fonts";
import { PtInput } from "./FontFields";

/** The four table looks, as the Format panel and the right-click menu name them. */
const TABLE_STYLES: { v: NonNullable<LayoutItem["tableStyle"]>; label: string; hint: string }[] = [
  { v: "journal", label: msg("Journal"), hint: msg("Three rules, no lines between rows") },
  { v: "grid", label: msg("Grid"), hint: msg("Every cell ruled") },
  { v: "banded", label: msg("Banded"), hint: msg("Colored header, shaded rows, for slides") },
  { v: "plain", label: msg("Plain"), hint: msg("One rule under the header") },
];
import { uid } from "../model/ids";
import { menuHandler, useMenu } from "../menu/menu";
import { SEP, tidy, type MenuSource } from "../menu/model";
import { sheetMenu } from "../menu/sheets";
import { useUI } from "../model/ui";
import { useFormatSheet } from "./mobile/FormatSheet";
import {
  spotOrGrow,
  alignItems,
  clampItem,
  distributeItems,
  freeLetters,
  freeSpot,
  LETTER_GUTTER_MM,
  sizeItems,
  centerOnPage,
  restack,
  snapMove,
  snapSize,
  boundsOf,
  describeChoice,
  expandGroups,
  groupItems,
  itemsInBox,
  lockItems,
  mmText,
  type AlignHow,
  type Gap,
  type Guide,
} from "../model/layoutItems";
import { msg, t, useT } from "../i18n";

const PT_PX = 96 / 72;
const LINE = 1.25;
const mm = (v: number) => v * PX_PER_MM;

/** Lines of a text item and the height they need, in mm. */
function textHeightMm(it: LayoutItem) {
  const lines = (it.text ?? "").split("\n").length;
  return ((it.fontSize ?? 9) * PT_PX * LINE * lines) / PX_PER_MM + 1;
}

/** Roughly how wide a text item's longest line is, in mm (Arial averages about 0.55 em). */
function textWidthMm(it: LayoutItem) {
  const longest = Math.max(1, ...plainText(it.text).split("\n").map((s) => s.length));
  return (longest * (it.fontSize ?? 9) * PT_PX * (it.bold ? 0.6 : 0.55)) / PX_PER_MM + 1;
}

interface Edit {
  selected: string[];
  guides: Guide[];
  /** Equal spaces to draw while an item snaps to even spacing. */
  gaps?: Gap[];
  onItemDown: (e: React.PointerEvent, id: string) => void;
  onHandleDown: (e: React.PointerEvent, id: string) => void;
  onItemMenu: (id: string) => (e: React.MouseEvent) => void;
  onItemDouble: (id: string) => void;
  /** The box being dragged on the empty page to choose items, in mm. */
  marquee: { x: number; y: number; w: number; h: number } | null;
  /** Size or position shown beside the item while dragging, in mm. */
  readout: { x: number; y: number; text: string } | null;
  /** Touch screen: bigger handles. */
  coarse?: boolean;
  /** A text item being typed in place: drawn by the text box over it, so hidden here. */
  editingId: string | null;
}

/** The free-form page as SVG. With `edit`, also the screen-only selection frames and handles. */
export const FreeLayoutSVG = forwardRef<SVGSVGElement, { layout: Layout; project: Project; edit?: Edit }>(function FreeLayoutSVG(
  { layout: l, project, edit },
  ref,
) {
  useT();
  const W = mm(l.widthMm);
  const H = mm(l.heightMm);
  const items = useMemo(() => l.items ?? [], [l.items]);
  const letters = useMemo(() => freeLetters(l), [l]);
  const gut = l.letters === "none" ? 0 : LETTER_GUTTER_MM;
  const outs = useMemo(() => {
    const m = new Map<string, ReturnType<typeof graphOutputs> | null>();
    for (const it of items) {
      const g = project.graphs.find((x) => x.id === it.graphId);
      const tb = g && project.tables.find((x) => x.id === g.tableId);
      if (g && tb) m.set(it.id, graphOutputs(project, g, tb));
    }
    return m;
  }, [items, project]);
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
      {items.map((it) => {
        const x = mm(it.x);
        const y = mm(it.y);
        const w = mm(it.w);
        const h = mm(it.h);
        if (it.kind === "graph") {
          const g = project.graphs.find((gg) => gg.id === it.graphId);
          const tb = g && project.tables.find((tt) => tt.id === g.tableId);
          const out = outs.get(it.id);
          const lt = letters.get(it.id);
          return (
            <g key={it.id}>
              {g && tb ? (
                <svg x={x + mm(gut)} y={y} width={Math.max(1, w - mm(gut))} height={h} viewBox={`0 0 ${mm(g.options.widthMm)} ${mm(g.options.heightMm)}`} preserveAspectRatio="xMidYMid meet">
                  <GraphSVG table={graphSource(project, g, tb)} graph={g} comparisons={out?.comparisons} fit={out?.fit} />
                </svg>
              ) : edit ? (
                <text data-screen-only x={x + w / 2} y={y + h / 2} textAnchor="middle" fontSize={11} fill="#5e5b7a">
                  {t("Graph deleted")}
                </text>
              ) : null}
              {lt && (
                <text x={x} y={y + 12} fontSize={13.5} fontWeight={700} fill="#000">
                  {lt}
                </text>
              )}
            </g>
          );
        }
        if (it.kind === "text") {
          if (edit?.editingId === it.id) return null;
          const fs = (it.fontSize ?? 9) * PT_PX;
          return (
            <text key={it.id} x={x} y={y + fs} fontSize={fs} fontWeight={it.bold ? 700 : 400} fill="#000" fontFamily={it.fontFamily ? fontCss(it.fontFamily) : undefined}>
              {(it.text ?? "").split("\n").map((line, i) => (
                // Each line sits at its own height, so raised or lowered text never shifts the next line.
                <tspan key={i} x={x} y={y + fs + i * fs * LINE}>
                  {line ? rich(line, fs) : " "}
                </tspan>
              ))}
            </text>
          );
        }
        if (it.kind === "table") {
          const data = layoutTableData(project, it);
          return data ? (
            <g key={it.id}>{layoutTableSvg(it.id, data, x, y, w, h, it.fontSize ?? 7, it)}</g>
          ) : edit ? (
            <text key={it.id} data-screen-only x={x + w / 2} y={y + h / 2} textAnchor="middle" fontSize={11} fill="#5e5b7a">
              {t("Table deleted")}
            </text>
          ) : null;
        }
        return it.src ? (
          <image key={it.id} href={it.src} x={x} y={y} width={w} height={h} preserveAspectRatio="xMidYMid meet">
            {it.alt && <title>{it.alt}</title>}
          </image>
        ) : null;
      })}
      {edit && (
        <g data-screen-only>
          {items.map((it) => {
            const on = edit.selected.includes(it.id);
            return (
              <g key={it.id}>
                <rect
                  data-item={it.id}
                  x={mm(it.x)}
                  y={mm(it.y)}
                  width={mm(it.w)}
                  height={mm(it.h)}
                  fill="transparent"
                  stroke={on ? "#3b4ba8" : "transparent"}
                  strokeWidth={on ? 1.5 : 1}
                  strokeDasharray={on && it.locked ? "4 3" : undefined}
                  className={`free-item${it.locked ? " locked" : ""}`}
                  onPointerDown={(e) => edit.onItemDown(e, it.id)}
                  onDoubleClick={() => edit.onItemDouble(it.id)}
                  onContextMenu={edit.onItemMenu(it.id)}
                >
                  <title>{it.locked ? t("{name} (locked)", { name: itemLabel(it, project) }) : itemLabel(it, project)}</title>
                </rect>
                {on && it.locked && (
                  <g transform={`translate(${mm(it.x + it.w) - 14},${mm(it.y) + 4})`} pointerEvents="none">
                    <rect width={11} height={11} rx={2} fill="#3b4ba8" />
                    <path d="M3.5 5.2V4a2 2 0 0 1 4 0v1.2M2.6 5.2h5.8v4.2H2.6z" fill="none" stroke="#fff" strokeWidth={1} />
                  </g>
                )}
              </g>
            );
          })}
          {edit.selected.length === 1 &&
            items
              // Text sizes itself to what is typed (its size is set in points), so a corner
              // handle on it would do nothing visible: only graphs, tables and pictures get one.
              .filter((it) => it.id === edit.selected[0] && !it.locked && it.kind !== "text")
              .map((it) => (
                <rect
                  key="handle"
                  className="free-handle"
                  x={mm(it.x + it.w) - (edit.coarse ? 11 : 5)}
                  y={mm(it.y + it.h) - (edit.coarse ? 11 : 5)}
                  width={edit.coarse ? 22 : 10}
                  height={edit.coarse ? 22 : 10}
                  rx={edit.coarse ? 5 : 2}
                  fill="#fff"
                  stroke="#3b4ba8"
                  strokeWidth={1.5}
                  onPointerDown={(e) => edit.onHandleDown(e, it.id)}
                >
                  <title>{t("Drag to resize. Hold Shift to keep the shape.")}</title>
                </rect>
              ))}
          {edit.marquee && (
            <rect
              className="free-marquee"
              x={mm(Math.min(edit.marquee.x, edit.marquee.x + edit.marquee.w))}
              y={mm(Math.min(edit.marquee.y, edit.marquee.y + edit.marquee.h))}
              width={mm(Math.abs(edit.marquee.w))}
              height={mm(Math.abs(edit.marquee.h))}
              pointerEvents="none"
            />
          )}
          {edit.readout && (
            <g transform={`translate(${Math.min(W - 4, Math.max(edit.readout.text.length * 5.6 + 20, mm(edit.readout.x)))},${Math.min(H - 21, mm(edit.readout.y) + 8)})`} pointerEvents="none" className="free-readout">
              <rect x={-(edit.readout.text.length * 5.6 + 16)} y={0} width={edit.readout.text.length * 5.6 + 16} height={17} rx={8.5} />
              <text x={-(edit.readout.text.length * 5.6 + 16) / 2} y={12} textAnchor="middle">
                {edit.readout.text}
              </text>
            </g>
          )}
          {edit.gaps?.map((gp, i) => {
            // An equal space: a short dimension line with end ticks and its size in mm.
            const a = mm(gp.a);
            const b = mm(gp.b);
            const at = mm(gp.at);
            const label = `${mmText(gp.b - gp.a)}`;
            const horiz = gp.axis === "x";
            return (
              <g key={`gap${i}`} className="free-gap" pointerEvents="none" data-screen-only="">
                {horiz ? (
                  <path d={`M${a},${at}H${b}M${a},${at - 4}V${at + 4}M${b},${at - 4}V${at + 4}`} />
                ) : (
                  <path d={`M${at},${a}V${b}M${at - 4},${a}H${at + 4}M${at - 4},${b}H${at + 4}`} />
                )}
                {Math.abs(b - a) > 18 && (
                  <text x={horiz ? (a + b) / 2 : at + 6} y={horiz ? at - 6 : (a + b) / 2 + 3.5} textAnchor={horiz ? "middle" : "start"}>
                    {label}
                  </text>
                )}
              </g>
            );
          })}
          {edit.guides.map((gd, i) =>
            gd.axis === "x" ? (
              <line key={i} x1={mm(gd.at)} x2={mm(gd.at)} y1={0} y2={H} stroke="#2f3d8f" strokeWidth={0.8} strokeDasharray="4 3" pointerEvents="none" />
            ) : (
              <line key={i} y1={mm(gd.at)} y2={mm(gd.at)} x1={0} x2={W} stroke="#2f3d8f" strokeWidth={0.8} strokeDasharray="4 3" pointerEvents="none" />
            ),
          )}
        </g>
      )}
    </svg>
  );
});

function itemLabel(it: LayoutItem, p: Project) {
  if (it.kind === "graph") return t("Graph: {name}", { name: p.graphs.find((g) => g.id === it.graphId)?.name ?? t("deleted") });
  if (it.kind === "text") return t("Text: {text}", { text: plainText(it.text).split("\n")[0].slice(0, 30) });
  if (it.kind === "table") return t("Table: {name}", { name: (it.analysisId ? p.analyses.find((a) => a.id === it.analysisId)?.name : p.tables.find((tb) => tb.id === it.tableId)?.name) ?? t("deleted") });
  return it.alt ? t("Picture: {name}", { name: it.alt }) : t("Picture");
}

/** Reads a picture file as a data URL, scaled down to at most 2400 px across. */
async function readPicture(file: File): Promise<{ src: string; w: number; h: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const src = file.type === "image/jpeg" ? c.toDataURL("image/jpeg", 0.9) : c.toDataURL("image/png");
    return { src, w: c.width, h: c.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

const ALIGN: { how: AlignHow; label: string; d: string }[] = [
  { how: "left", label: msg("Align left edges"), d: "M3 2v12M5 5h8M5 10h5" },
  { how: "hcenter", label: msg("Align centres across"), d: "M8 2v12M4 5h8M5.5 10h5" },
  { how: "right", label: msg("Align right edges"), d: "M13 2v12M3 5h8M6 10h5" },
  { how: "top", label: msg("Align top edges"), d: "M2 3h12M5 5v8M10 5v5" },
  { how: "vcenter", label: msg("Align middles"), d: "M2 8h12M5 4v8M10 5.5v5" },
  { how: "bottom", label: msg("Align bottom edges"), d: "M2 13h12M5 3v8M10 6v5" },
];

/** Canvas and format panel for a free-form layout. `common` holds the page and letter fields. */
export function FreeLayoutEditor({
  layout: l,
  svgRef,
  canvas,
  common,
}: {
  layout: Layout;
  svgRef: React.Ref<SVGSVGElement>;
  canvas: { deskProps: object; control: ReactNode };
  common: ReactNode;
}) {
  useT();
  const { project, updateLayout, select, updateGraph } = useStore();
  const tables = useMemo(() => tableSources(project), [project]);
  const [selected, setSelected] = useState<string[]>([]);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [gaps, setGaps] = useState<Gap[]>([]);
  const [marquee, setMarquee] = useState<Edit["marquee"]>(null);
  const [readout, setReadout] = useState<Edit["readout"]>(null);
  const coarse = useCoarse();
  const [rulers, setRulers] = usePref("ldgraph.layout.rulers", true);
  // Read out the choice when it settles, not on every frame of a drag.
  const spoken = useRef("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const items = l.items ?? [];
  const sel = selected.filter((id) => items.some((it) => it.id === id));
  const cur = sel.length === 1 ? items.find((it) => it.id === sel[0]) : undefined;
  const toast = useUI.getState().toast;
  const fmt = useFormatSheet(sel.join(","));

  const setItems = (next: LayoutItem[], key?: string) => updateLayout(l.id, { items: next }, key);
  const patchItem = (id: string, patch: Partial<LayoutItem>, key?: string) => setItems(items.map((it) => (it.id === id ? clampItem(l, { ...it, ...patch }) : it)), key);

  const toMm = (clientX: number, clientY: number) => {
    const svg = pageRef.current?.querySelector("svg");
    const m = svg?.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return { x: p.x / PX_PER_MM, y: p.y / PX_PER_MM };
  };

  function drag(e: React.PointerEvent, onMove: (d: { x: number; y: number }, ev: PointerEvent) => void) {
    const start = toMm(e.clientX, e.clientY);
    if (!start) return;
    pageRef.current?.focus();
    const move = (ev: PointerEvent) => {
      const p = toMm(ev.clientX, ev.clientY);
      if (p) onMove({ x: p.x - start.x, y: p.y - start.y }, ev);
    };
    const up = () => {
      setGuides([]);
      setGaps([]);
      setReadout(null);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  function onItemDown(e: React.PointerEvent, id: string) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    if (editingId) setEditingId(null);
    // A group is chosen as one: clicking any member chooses them all.
    const mine = expandGroups(items, [id]);
    let ids = sel;
    if (e.shiftKey || e.ctrlKey || e.metaKey) ids = sel.includes(id) ? sel.filter((x) => !mine.includes(x)) : [...sel, ...mine.filter((x) => !sel.includes(x))];
    else if (!sel.includes(id)) ids = mine;
    setSelected(ids);
    if (!ids.includes(id)) return;
    const key = `free-move-${l.id}-${uid("d")}`;
    const unlocked = ids.filter((x) => !items.find((it) => it.id === x)?.locked);
    if (!unlocked.length) return;
    let base = items;
    let moving = unlocked;
    let leadId = unlocked.includes(id) ? id : unlocked[0];
    // Alt-drag leaves the originals where they are and moves copies.
    if (e.altKey) {
      const regroup = new Map<string, string>();
      const copies = items
        .filter((it) => unlocked.includes(it.id))
        .map((it) => ({ ...it, id: uid("it"), group: it.group && (regroup.get(it.group) ?? (regroup.set(it.group, uid("grp")), regroup.get(it.group)!)) }));
      base = [...items, ...copies];
      setItems(base, key);
      moving = copies.map((c) => c.id);
      leadId = moving[unlocked.indexOf(leadId)] ?? moving[0];
      setSelected(moving);
    }
    const from = new Map(base.filter((it) => moving.includes(it.id)).map((it) => [it.id, { x: it.x, y: it.y }]));
    const lead = base.find((it) => it.id === leadId)!;
    const others = base.filter((it) => !moving.includes(it.id));
    let moved = false;
    drag(e, (d) => {
      if (!moved && Math.hypot(d.x, d.y) < 0.6) return;
      moved = true;
      const s = snapMove(l, { ...lead, x: lead.x + d.x, y: lead.y + d.y }, others);
      const dx = s.x - lead.x;
      const dy = s.y - lead.y;
      setGuides(s.guides);
      setGaps(s.gaps);
      const next = useStore.getState().project.layouts!.find((x) => x.id === l.id)!.items!.map((it) => {
        const f = from.get(it.id);
        return f ? clampItem(l, { ...it, x: f.x + dx, y: f.y + dy }) : it;
      });
      const b = boundsOf(next.filter((it) => from.has(it.id)));
      if (b) setReadout({ x: b.x + b.w, y: b.y + b.h, text: `${mmText(b.x)}, ${mmText(b.y)} mm` });
      setItems(next, key);
    });
  }

  function onHandleDown(e: React.PointerEvent, id: string) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const it0 = items.find((it) => it.id === id)!;
    const others = items.filter((it) => it.id !== id);
    const key = `free-size-${l.id}-${uid("d")}`;
    drag(e, (d, ev) => {
      let w = Math.max(5, it0.w + d.x);
      let h = Math.max(5, it0.h + d.y);
      let gs: Guide[] = [];
      if (ev.shiftKey) {
        const k = Math.max(w / it0.w, h / it0.h);
        w = it0.w * k;
        h = it0.h * k;
      } else {
        const s = snapSize(l, { x: it0.x, y: it0.y, w, h }, others);
        w = s.w;
        h = s.h;
        gs = s.guides;
      }
      setGuides(gs);
      setReadout({ x: it0.x + w, y: it0.y + h, text: `${mmText(w)} × ${mmText(h)} mm` });
      const latest = useStore.getState().project.layouts!.find((x) => x.id === l.id)!.items!;
      setItems(latest.map((it) => (it.id === id ? clampItem(l, { ...it, w, h }) : it)), key);
    });
  }

  function add(it: Omit<LayoutItem, "id" | "x" | "y"> & { x?: number; y?: number }) {
    const spot = it.x !== undefined && it.y !== undefined ? { x: it.x, y: it.y } : freeSpot(l, it.w, it.h);
    const n = clampItem(l, { ...it, ...spot, id: uid("it") } as LayoutItem);
    setItems([...items, n]);
    setSelected([n.id]);
    return n;
  }
  const addGraph = (graphId: string, at?: { x: number; y: number }) => {
    const g = project.graphs.find((x) => x.id === graphId);
    if (!g) return;
    const k = Math.min(1, (l.widthMm * 0.6) / (g.options.widthMm + LETTER_GUTTER_MM), (l.heightMm * 0.6) / g.options.heightMm);
    add({ kind: "graph", graphId, w: Math.round((g.options.widthMm + LETTER_GUTTER_MM) * k), h: Math.round(g.options.heightMm * k), ...at });
  };
  const addText = (at?: { x: number; y: number }) => {
    const n = add({ kind: "text", text: "Text", fontSize: 9, w: 30, h: 6, ...at });
    requestAnimationFrame(() => document.getElementById(`free-text-${n.id}`)?.focus());
  };
  const addTable = (key: string, at?: { x: number; y: number }) => {
    const src = tableSources(project).find((t) => t.key === key);
    if (!src) return;
    const w = Math.min(90, l.widthMm);
    const h = 55;
    if (at) return add({ kind: "table", ...src.patch, fontSize: 7, w, h: Math.min(h, l.heightMm), ...at });
    // Never on top of what is already there: a full page grows taller to make room.
    const spot = spotOrGrow(l, w, h);
    const n = { id: uid("it"), kind: "table" as const, ...src.patch, fontSize: 7, w, h, x: spot.x, y: spot.y };
    updateLayout(l.id, { ...(spot.heightMm ? { heightMm: spot.heightMm } : {}), items: [...items, n] });
    setSelected([n.id]);
  };
  async function addPicture(file: File, at?: { x: number; y: number }) {
    if (!/^image\/(png|jpeg)$/.test(file.type)) return toast("Pictures can be PNG or JPEG files.");
    try {
      const pic = await readPicture(file);
      const w = Math.min(60, l.widthMm / 2);
      add({ kind: "picture", src: pic.src, alt: file.name.replace(/\.[^.]+$/, ""), w, h: Math.max(5, Math.round((w * pic.h) / pic.w)), ...at });
    } catch {
      toast(t("Couldn't read {name} as a picture.", { name: file.name }));
    }
  }
  const pictureAt = useRef<{ x: number; y: number } | undefined>(undefined);
  const pickPicture = (at?: { x: number; y: number }) => {
    pictureAt.current = at;
    fileRef.current?.click();
  };

  const removeSel = (ids: string[] = sel) => {
    setItems(items.filter((it) => !ids.includes(it.id) || it.locked));
    setSelected([]);
  };
  const duplicateSel = (ids: string[] = sel) => {
    const regroup = new Map<string, string>();
    const copies = items
      .filter((it) => ids.includes(it.id))
      .map((it) => clampItem(l, { ...it, id: uid("it"), x: it.x + 4, y: it.y + 4, locked: undefined, group: it.group && (regroup.get(it.group) ?? (regroup.set(it.group, uid("grp")), regroup.get(it.group)!)) }));
    setItems([...items, ...copies]);
    setSelected(copies.map((c) => c.id));
  };

  function onKey(e: React.KeyboardEvent) {
    if ((e.target as Element).closest("input, textarea, select")) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && (e.key === "a" || e.key === "A")) {
      e.preventDefault();
      setSelected(items.map((it) => it.id));
      return;
    }
    if (e.key === "Tab" && items.length && !mod && !e.altKey) {
      // Tab steps through the items in stacking order, as one stop per group.
      const stops = items.filter((it, i) => !it.group || items.findIndex((o) => o.group === it.group) === i);
      const at = stops.findIndex((it) => sel.includes(it.id));
      const next = at < 0 ? (e.shiftKey ? stops.length - 1 : 0) : at + (e.shiftKey ? -1 : 1);
      if (next < 0 || next >= stops.length) return;
      e.preventDefault();
      setSelected(expandGroups(items, [stops[next].id]));
      return;
    }
    if (!sel.length) return;
    if (mod && (e.key === "g" || e.key === "G")) {
      e.preventDefault();
      setItems(groupItems(items, sel, !e.shiftKey));
      return;
    }
    if (e.key === "Enter" || e.key === "F2") {
      if (sel.length === 1) {
        e.preventDefault();
        onItemDouble(sel[0]);
      }
      return;
    }
    const step = e.shiftKey ? 5 : 1;
    const nudge: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (nudge[e.key]) {
      e.preventDefault();
      const [dx, dy] = nudge[e.key];
      setItems(items.map((it) => (sel.includes(it.id) && !it.locked ? clampItem(l, { ...it, x: it.x + dx, y: it.y + dy }) : it)), `free-nudge-${l.id}`);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      removeSel();
    } else if (e.key === "Escape") {
      setSelected([]);
    } else if ((e.key === "d" || e.key === "D") && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      duplicateSel();
    }
  }

  const arrangeItems = (ids: string[]): MenuSource => [
    ids.length > 1 && {
      kind: "sub",
      label: msg("Align"),
      items: ALIGN.map((a) => ({ label: a.label, run: () => setItems(alignItems(items, ids, a.how)) })),
    },
    ids.length > 2 && {
      kind: "sub",
      label: msg("Space evenly"),
      items: [
        { label: msg("Across"), run: () => setItems(distributeItems(items, ids, "x")) },
        { label: msg("Down"), run: () => setItems(distributeItems(items, ids, "y")) },
      ],
    },
    ids.length > 1 && {
      kind: "sub",
      label: msg("Make the same size"),
      items: [
        { label: msg("As the first chosen"), run: () => setItems(sizeItems(items, ids, "first")) },
        { label: msg("As the smallest"), run: () => setItems(sizeItems(items, ids, "smallest")) },
        { label: msg("As the largest"), run: () => setItems(sizeItems(items, ids, "largest")) },
        SEP,
        { label: msg("Width only (the widest)"), run: () => setItems(sizeItems(items, ids, "width")) },
        { label: msg("Height only (the tallest)"), run: () => setItems(sizeItems(items, ids, "height")) },
      ],
    },
    ids.length > 0 && {
      kind: "sub",
      label: msg("Center on the page"),
      items: [
        { label: msg("Across and down"), run: () => setItems(centerOnPage(items, ids, l, "both")) },
        { label: msg("Across"), run: () => setItems(centerOnPage(items, ids, l, "x")) },
        { label: msg("Down"), run: () => setItems(centerOnPage(items, ids, l, "y")) },
      ],
    },
    { label: msg("Bring to front"), run: () => setItems(restack(items, ids, "front")) },
    { label: msg("Send to back"), run: () => setItems(restack(items, ids, "back")) },
    SEP,
    ids.length > 1 && !sameGroup(items, ids) && { label: msg("Group"), shortcut: "Mod+G", run: () => setItems(groupItems(items, ids, true)) },
    items.some((it) => ids.includes(it.id) && it.group) && { label: msg("Ungroup"), shortcut: "Mod+Shift+G", run: () => setItems(groupItems(items, ids, false)) },
    items.some((it) => ids.includes(it.id) && it.locked)
      ? { label: msg("Unlock"), run: () => setItems(lockItems(items, ids, false)) }
      : { label: ids.length > 1 ? msg("Lock these items") : msg("Lock in place"), run: () => setItems(lockItems(items, ids, true)) },
  ];

  /** Font and text size for a text or table item, the same submenus graphs have. */
  const itemTextMenus = (it: LayoutItem): MenuSource => {
    const cur = it.fontSize ?? (it.kind === "table" ? 7 : 9);
    const setPt = (pt: number) => {
      const fontSize = clampPt(pt);
      patchItem(it.id, it.kind === "text" ? { fontSize, w: textWidthMm({ ...it, fontSize }), h: textHeightMm({ ...it, fontSize }) } : { fontSize });
    };
    return [
      {
        kind: "sub",
        label: msg("Font"),
        value: fontInfo(it.fontFamily).name,
        items: FONTS.map((f) => ({ label: f.name, font: f.css, role: "radio" as const, checked: fontInfo(it.fontFamily).id === f.id, run: () => patchItem(it.id, { fontFamily: f.id === DEFAULT_FONT ? undefined : f.id }) })),
      },
      {
        kind: "sub",
        label: msg("Text size"),
        value: `${cur} pt`,
        items: [
          ...TEXT_SIZES.map((pt) => ({ label: `${pt} pt`, role: "radio" as const, checked: cur === pt, run: () => setPt(pt) })),
          SEP,
          { label: msg("Larger"), run: () => setPt(stepSize(cur, 1)) },
          { label: msg("Smaller"), run: () => setPt(stepSize(cur, -1)) },
        ],
      },
    ];
  };
  /** Size a table item's box to show every row at its text size. */
  const fitTableBox = (it: LayoutItem) => {
    const d = layoutTableData(project, it);
    if (!d) return;
    const nat = tableNaturalMm(d, it.fontSize ?? 7, it);
    const w = Math.min(nat.w, Math.max(20, l.widthMm - it.x));
    const grow = it.y + nat.h > l.heightMm ? { heightMm: Math.ceil(it.y + nat.h + 4) } : {};
    updateLayout(l.id, { ...grow, items: items.map((x) => (x.id === it.id ? { ...x, w, h: nat.h } : x)) });
  };

  /** Graphs and pictures: what "Same size" changes when nothing is chosen. */
  const allSizable = items.filter((i) => i.kind === "graph" || i.kind === "picture").map((i) => i.id);

  const onItemMenu = (id: string) =>
    menuHandler(t("Layout item"), () => {
      const ids = sel.includes(id) ? sel : expandGroups(items, [id]);
      if (!sel.includes(id)) setSelected(ids);
      const it = items.find((x) => x.id === id)!;
      const g = it.graphId ? project.graphs.find((x) => x.id === it.graphId) : undefined;
      return [
        g && ids.length === 1 && { label: msg("Open this graph"), primary: true, run: () => select({ kind: "graph", id: g.id }) },
        it.kind === "text" && ids.length === 1 && { label: msg("Edit text"), primary: true, shortcut: "F2", run: () => onItemDouble(it.id) },
        g &&
          ids.length === 1 && {
            label: msg("Resize the graph to fill this box"),
            run: () => updateGraph(g.id, { widthMm: Math.round(it.w - (l.letters === "none" ? 0 : LETTER_GUTTER_MM)), heightMm: Math.round(it.h) }),
          },
        it.kind === "table" && ids.length === 1 && {
          kind: "sub",
          label: msg("Table style"),
          items: TABLE_STYLES.map((st) => ({ label: st.label, role: "radio" as const, checked: (it.tableStyle ?? "journal") === st.v, run: () => patchItem(it.id, { tableStyle: st.v }) })),
        },
        it.kind === "table" && ids.length === 1 && { label: msg("Fit the box to the table"), run: () => fitTableBox(it) },
        (it.kind === "text" || it.kind === "table") && ids.length === 1 && SEP,
        ...((it.kind === "text" || it.kind === "table") && ids.length === 1 ? itemTextMenus(it) : []),
        SEP,
        ...arrangeItems(ids),
        SEP,
        { label: ids.length > 1 ? t("Duplicate {n} items", { n: ids.length }) : msg("Duplicate"), shortcut: "Mod+D", run: () => duplicateSel(ids) },
        { label: ids.length > 1 ? t("Remove {n} items", { n: ids.length }) : msg("Remove from the layout"), shortcut: "Del", run: () => removeSel(ids) },
      ];
    });

  const pageMenu = menuHandler(l.name, (e) => {
    const at = toMm(e.clientX, e.clientY) ?? undefined;
    return [
      { kind: "sub", label: msg("Place a graph here"), disabled: project.graphs.length ? false : msg("Make a graph first"), items: project.graphs.map((g) => ({ label: g.name, run: () => addGraph(g.id, at) })) },
      { label: msg("Add text here"), run: () => addText(at) },
      { label: msg("Add a picture here…"), run: () => pickPicture(at) },
      { kind: "sub", label: msg("Place a table here"), disabled: tables.length ? false : msg("Make a table first"), items: tables.map((src) => ({ label: src.label, run: () => addTable(src.key, at) })) },
      SEP,
      // Nothing chosen: tidy the whole page at once.
      allSizable.length > 1 && {
        kind: "sub",
        label: msg("Make every graph the same size"),
        items: [
          { label: msg("As the smallest"), run: () => setItems(sizeItems(items, allSizable, "smallest")) },
          { label: msg("As the largest"), run: () => setItems(sizeItems(items, allSizable, "largest")) },
          SEP,
          { label: msg("Width only (the widest)"), run: () => setItems(sizeItems(items, allSizable, "width")) },
          { label: msg("Height only (the tallest)"), run: () => setItems(sizeItems(items, allSizable, "height")) },
        ],
      },
      items.length > 0 && { label: msg("Center everything on the page"), run: () => setItems(centerOnPage(items, items.map((i) => i.id), l, "both")) },
      SEP,
      ...sheetMenu({ kind: "layout", id: l.id }, { open: false }),
    ];
  });

  /** Double-click: type in a text box, open a graph. */
  function onItemDouble(id: string) {
    const it = items.find((x) => x.id === id);
    if (!it) return;
    if (it.kind === "text") {
      setSelected([id]);
      setEditingId(id);
    } else if (it.kind === "graph" && it.graphId && project.graphs.some((g) => g.id === it.graphId)) select({ kind: "graph", id: it.graphId });
  }

  /** Drag on the empty page to choose every item the box touches. Shift adds to the choice. */
  function onPageDown(e: React.PointerEvent) {
    if (e.button !== 0 || !(e.target as Element).closest(".free-page") || (e.target as Element).closest(".free-item, .free-handle, .free-inline")) return;
    // A finger on the empty page scrolls it; boxes are drawn with a mouse or pen.
    if (e.pointerType === "touch") return;
    const start = toMm(e.clientX, e.clientY);
    if (!start) return;
    if (editingId) setEditingId(null);
    const keep = e.shiftKey ? sel : [];
    let moved = false;
    const move = (ev: PointerEvent) => {
      const p = toMm(ev.clientX, ev.clientY);
      if (!p) return;
      const box = { x: start.x, y: start.y, w: p.x - start.x, h: p.y - start.y };
      if (!moved && Math.hypot(box.w, box.h) < 1) return;
      moved = true;
      setMarquee(box);
      const hit = expandGroups(items, itemsInBox(items, box));
      setSelected([...keep, ...hit.filter((x) => !keep.includes(x))]);
    };
    const up = () => {
      setMarquee(null);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  const edit: Edit = { selected: sel, guides, gaps, onItemDown, onHandleDown, onItemMenu, onItemDouble, marquee, readout, editingId, coarse };
  const editing = editingId ? items.find((it) => it.id === editingId && it.kind === "text") : undefined;
  const num = (label: string, v: number, onSet: (n: number) => void, key: string) => (
    <label className="field">
      <span>{label}</span>
      <input type="number" step={0.5} value={Math.round(v * 10) / 10} onChange={(e) => Number.isFinite(+e.target.value) && e.target.value !== "" && onSet(+e.target.value)} data-key={key} />
    </label>
  );

  return (
    <div className="graph-view">
      <div className="canvas-wrap">
        <div className="desk" {...canvas.deskProps} onContextMenu={pageMenu} onPointerDown={(e) => {
          (canvas.deskProps as { onPointerDown?: (e: React.PointerEvent) => void }).onPointerDown?.(e);
          if (e.button === 0 && !e.shiftKey && !(e.target as Element).closest(".free-item, .free-handle, .free-inline")) setSelected([]);
          onPageDown(e);
        }}>
          <div className="paper">
            <div
              className="graph-zoom layout-zoom free-page"
              data-canvas-content=""
              ref={pageRef}
              tabIndex={0}
              aria-label={t("{name}: free-form page. Arrow keys move the chosen items, Delete removes them.", { name: l.name })}
              onKeyDown={onKey}
              onDragOver={(e) => e.dataTransfer.types.includes("Files") && (e.preventDefault(), e.stopPropagation())}
              onDrop={(e) => {
                const f = e.dataTransfer.files[0];
                if (!f || !f.type.startsWith("image/")) return;
                e.preventDefault();
                e.stopPropagation();
                void addPicture(f, toMm(e.clientX, e.clientY) ?? undefined);
              }}
            >
              <FreeLayoutSVG ref={svgRef} layout={l} project={project} edit={edit} />
              {rulers && (
                <Rulers
                  pageRef={pageRef}
                  widthMm={l.widthMm}
                  heightMm={l.heightMm}
                  span={boundsOf(items.filter((it) => sel.includes(it.id)))}
                  deps={[l.widthMm, l.heightMm]}
                />
              )}
              <div className="sr-only" aria-live="polite">
                {readout ? spoken.current : (spoken.current = describeChoice(items, sel, (id) => project.graphs.find((g) => g.id === id)?.name))}
              </div>
              {editing && (
                <FreeInlineText
                  key={editing.id}
                  item={editing}
                  pageRef={pageRef}
                  onSave={(text) => {
                    const next = { ...editing, text };
                    patchItem(editing.id, { text, w: textWidthMm(next), h: textHeightMm(next) });
                  }}
                  onDone={() => {
                    setEditingId(null);
                    pageRef.current?.focus({ preventScroll: true });
                  }}
                />
              )}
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
        {common}

        <fieldset>
          <legend>{t("Rulers and spacing")}</legend>
          <label className="check">
            <input type="checkbox" checked={rulers} onChange={(e) => setRulers(e.target.checked)} />
            {t("Show rulers")}
          </label>
          <p className="hint">{t("Items also snap to even spacing between their neighbours. The equal spaces show while you drag.")}</p>
        </fieldset>
        <fieldset>
          <legend>{t("Add to the page")}</legend>
          <label className="field">
            <span>{t("Graph")}</span>
            <select value="" onChange={(e) => e.target.value && addGraph(e.target.value)} disabled={!project.graphs.length}>
              <option value="">{project.graphs.length ? t("Choose a graph…") : t("Make a graph first")}</option>
              {project.graphs.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t("Table")}</span>
            <select value="" onChange={(e) => e.target.value && addTable(e.target.value)} disabled={!tables.length}>
              <option value="">{tables.length ? t("Choose results or data…") : t("Make a table first")}</option>
              {tables.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <div className="free-add">
            <button className="btn ghost small" onClick={() => addText()}>
              {t("Add text")}
            </button>
            <button className="btn ghost small" onClick={() => pickPicture()}>
              {t("Add a picture…")}
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void addPicture(f, pictureAt.current);
            }}
          />
          <p className="hint">{t("Drag items to move them; they snap to the page, to each other and to whole millimetres. Drag the corner square to resize. Drag on the empty page or Shift-click to choose several, Ctrl+A for all. Alt-drag copies. Double-click text to type in it.")}</p>
        </fieldset>

        {sel.length === 0 && allSizable.length > 1 && (
          <fieldset data-learn="layout-all">
            <legend>{t("All graphs and pictures")}</legend>
            <div className="free-add">
              <button
                className="btn ghost small"
                aria-haspopup="menu"
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  useMenu.getState().show(r.left, r.bottom + 4, tidy([
                    { label: msg("As the smallest"), run: () => setItems(sizeItems(items, allSizable, "smallest")) },
                    { label: msg("As the largest"), run: () => setItems(sizeItems(items, allSizable, "largest")) },
                    SEP,
                    { label: msg("Width only (the widest)"), run: () => setItems(sizeItems(items, allSizable, "width")) },
                    { label: msg("Height only (the tallest)"), run: () => setItems(sizeItems(items, allSizable, "height")) },
                  ]), t("Same size"), e.currentTarget);
                }}
              >
                {t("Same size")} <span aria-hidden>▾</span>
              </button>
              <button className="btn ghost small" onClick={() => setItems(centerOnPage(items, items.map((i) => i.id), l, "both"))}>
                {t("Center on page")}
              </button>
            </div>
            <p className="hint">{t("Nothing is chosen, so Same size changes every graph and picture, and Center moves everything on the page together. Choose some first to change only those.")}</p>
          </fieldset>
        )}
        {sel.length > 1 && (
          <fieldset>
            <legend>{sel.length} items chosen</legend>
            <div className="align-row" role="group" aria-label={t("Align")}>
              {ALIGN.map((a) => (
                <button key={a.how} className="icon-btn" title={t(a.label)} aria-label={t(a.label)} onClick={() => setItems(alignItems(items, sel, a.how))}>
                  <svg viewBox="0 0 16 16" aria-hidden>
                    <path d={a.d} />
                  </svg>
                </button>
              ))}
            </div>
            <div className="free-add">
              <button className="btn ghost small" disabled={sel.length < 3} onClick={() => setItems(distributeItems(items, sel, "x"))}>
                {t("Space evenly across")}
              </button>
              <button className="btn ghost small" disabled={sel.length < 3} onClick={() => setItems(distributeItems(items, sel, "y"))}>
                {t("Space evenly down")}
              </button>
              <button
                className="btn ghost small"
                aria-haspopup="menu"
                disabled={sel.length < 2}
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  useMenu.getState().show(r.left, r.bottom + 4, tidy([
                    { label: msg("As the first chosen"), run: () => setItems(sizeItems(items, sel, "first")) },
                    { label: msg("As the smallest"), run: () => setItems(sizeItems(items, sel, "smallest")) },
                    { label: msg("As the largest"), run: () => setItems(sizeItems(items, sel, "largest")) },
                    SEP,
                    { label: msg("Width only (the widest)"), run: () => setItems(sizeItems(items, sel, "width")) },
                    { label: msg("Height only (the tallest)"), run: () => setItems(sizeItems(items, sel, "height")) },
                  ]), t("Same size"), e.currentTarget);
                }}
              >
                {t("Same size")} <span aria-hidden>▾</span>
              </button>
              <button className="btn ghost small" disabled={!sel.length} onClick={() => setItems(centerOnPage(items, sel, l, "both"))}>
                {t("Center on page")}
              </button>
              {sameGroup(items, sel) ? (
                <button className="btn ghost small" onClick={() => setItems(groupItems(items, sel, false))}>
                  {t("Ungroup")}
                </button>
              ) : (
                <button className="btn ghost small" onClick={() => setItems(groupItems(items, sel, true))}>
                  {t("Group")}
                </button>
              )}
            </div>
          </fieldset>
        )}

        {cur && (
          <fieldset>
            <legend>{cur.kind === "graph" ? t("Graph") : cur.kind === "text" ? t("Text") : cur.kind === "table" ? t("Table") : t("Picture")}</legend>
            {cur.kind === "table" && (
              <>
                <label className="field">
                  <span>{t("Shows")}</span>
                  <select value={tableSourceKey(cur)} onChange={(e) => { const src = tables.find((t) => t.key === e.target.value); if (src) patchItem(cur.id, src.patch); }}>
                    {!tables.some((t) => t.key === tableSourceKey(cur)) && <option value={tableSourceKey(cur)}>{t("Deleted")}</option>}
                    {tables.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="field">
                  <span>{t("Style")}</span>
                  <div className="table-styles" role="radiogroup" aria-label={t("Style")}>
                    {TABLE_STYLES.map((st) => (
                      <button key={st.v} type="button" role="radio" aria-checked={(cur.tableStyle ?? "journal") === st.v} className={(cur.tableStyle ?? "journal") === st.v ? "on" : undefined} title={t(st.hint)} onClick={() => patchItem(cur.id, { tableStyle: st.v })}>
                        <TableStyleIcon v={st.v} />
                        {t(st.label)}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="field">
                  <span>{t("Font")}</span>
                  <select value={fontInfo(cur.fontFamily).id} style={{ fontFamily: fontCss(cur.fontFamily) }} onChange={(e) => patchItem(cur.id, { fontFamily: e.target.value === DEFAULT_FONT ? undefined : (e.target.value as LayoutItem["fontFamily"]) })}>
                    {FONTS.map((f) => (
                      <option key={f.id} value={f.id} style={{ fontFamily: f.css }}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="size-row">
                  <label className="field">
                    <span>{t("Text size")}</span>
                    <PtInput label={t("Text size")} value={cur.fontSize ?? 7} onChange={(pt) => patchItem(cur.id, { fontSize: pt ?? 7 }, `free-tfs-${cur.id}`)} />
                  </label>
                  <label className="field">
                    <span>{t("Decimals")}</span>
                    <select value={cur.decimals ?? ""} onChange={(e) => patchItem(cur.id, { decimals: e.target.value === "" ? null : +e.target.value })}>
                      <option value="">{t("As in the results")}</option>
                      {[0, 1, 2, 3, 4].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="field">
                  <span>{t("Title")}</span>
                  <input type="text" value={cur.title ?? layoutTableData(project, { ...cur, title: undefined })?.title ?? ""} placeholder={t("No title")} onChange={(e) => patchItem(cur.id, { title: e.target.value }, `free-ttl-${cur.id}`)} />
                </label>
                <div className="field">
                  <span>{t("Header color")}</span>
                  <div className="swatch-pick header-colors" role="radiogroup" aria-label={t("Header color")}>
                    {HEADER_COLORS.map((c) => {
                      const on = (cur.headerColor ?? "") === c;
                      return <button key={c || "none"} type="button" role="radio" aria-checked={on} className={`${on ? "on" : ""}${c ? "" : " none"}`} style={{ background: c || "#fff" }} title={c ? c : t("None")} aria-label={c ? c : t("None")} onClick={() => patchItem(cur.id, { headerColor: c || undefined })} />;
                    })}
                  </div>
                </div>
                <details className="table-rows">
                  <summary>{t("Rows to show")}</summary>
                  {layoutTableRows(project, cur).map((r) => (
                    <label key={r.key} className={`check${r.section ? " section" : ""}`}>
                      <input
                        type="checkbox"
                        checked={!(cur.hiddenRows ?? []).includes(r.key)}
                        onChange={(e) => {
                          const hidden = new Set(cur.hiddenRows ?? []);
                          if (e.target.checked) hidden.delete(r.key);
                          else hidden.add(r.key);
                          patchItem(cur.id, { hiddenRows: hidden.size ? [...hidden] : undefined });
                        }}
                      />
                      {r.label}
                    </label>
                  ))}
                </details>
                <button type="button" className="btn ghost small" onClick={() => fitTableBox(cur)}>
                  {t("Fit the box to the table")}
                </button>
                <p className="hint">{t("The table follows its data and results. Text shrinks to fit the width; make the box taller to show more rows. Export the layout as a picture or PDF for slides and papers.")}</p>
              </>
            )}
            {cur.kind === "graph" && (
              <label className="field">
                <span>{t("Shows")}</span>
                <select value={cur.graphId ?? ""} onChange={(e) => patchItem(cur.id, { graphId: e.target.value })}>
                  {project.graphs.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {cur.kind === "text" && (
              <>
                <label className="field">
                  <span>{t("Text")}</span>
                  <RichField
                    multiline
                    id={`free-text-${cur.id}`}
                    rows={3}
                    value={cur.text ?? ""}
                    onFocus={(e) => e.target.value === "Text" && e.target.select()}
                    onValue={(v) => {
                      const next = { ...cur, text: v };
                      patchItem(cur.id, { text: next.text, w: textWidthMm(next), h: textHeightMm(next) }, `free-text-${cur.id}`);
                    }}
                  />
                </label>
                <div className="size-row">
                  <label className="field">
                    <span>{t("Size (pt)")}</span>
                    <input
                      type="number"
                      min={5}
                      max={36}
                      value={cur.fontSize ?? 9}
                      onChange={(e) => {
                        const fontSize = Math.max(5, Math.min(36, +e.target.value || 9));
                        patchItem(cur.id, { fontSize, w: textWidthMm({ ...cur, fontSize }), h: textHeightMm({ ...cur, fontSize }) }, `free-fs-${cur.id}`);
                      }}
                    />
                  </label>
                  <label className="check">
                    <input type="checkbox" checked={!!cur.bold} onChange={(e) => patchItem(cur.id, { bold: e.target.checked })} />
                    {t("Bold")}
                  </label>
                </div>
                <label className="field">
                  <span>{t("Font")}</span>
                  <select value={fontInfo(cur.fontFamily).id} style={{ fontFamily: fontCss(cur.fontFamily) }} onChange={(e) => patchItem(cur.id, { fontFamily: e.target.value === DEFAULT_FONT ? undefined : (e.target.value as LayoutItem["fontFamily"]) })}>
                    {FONTS.map((f) => (
                      <option key={f.id} value={f.id} style={{ fontFamily: f.css }}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {cur.kind === "picture" && (
              <label className="field">
                <span>{t("Description, for screen readers")}</span>
                <input value={cur.alt ?? ""} onChange={(e) => patchItem(cur.id, { alt: e.target.value }, `free-alt-${cur.id}`)} />
              </label>
            )}
            <div className="size-row">
              {num(t("Left"), cur.x, (v) => patchItem(cur.id, { x: v }, `free-x-${cur.id}`), "x")}
              {num(t("Top"), cur.y, (v) => patchItem(cur.id, { y: v }, `free-y-${cur.id}`), "y")}
            </div>
            <div className="size-row">
              {num(t("Width"), cur.w, (v) => patchItem(cur.id, { w: v }, `free-w-${cur.id}`), "w")}
              {num(t("Height"), cur.h, (v) => patchItem(cur.id, { h: v }, `free-h-${cur.id}`), "h")}
            </div>
            <div className="free-add">
              <button className="btn ghost small" onClick={() => setItems(lockItems(items, [cur.id], !cur.locked))}>
                {cur.locked ? t("Unlock") : t("Lock in place")}
              </button>
              <button className="btn ghost small" disabled={!!cur.locked} onClick={() => removeSel()}>
                {t("Remove from the layout")}
              </button>
            </div>
          </fieldset>
        )}

        <p className="hint">{t("Export the whole figure from Picture in the toolbar. Graphs stay linked: edit the data and the figure updates.")}</p>
      </aside>
    </div>
  );
}

/** True when the chosen items are exactly one whole group. */
function sameGroup(items: LayoutItem[], ids: string[]): boolean {
  const chosen = items.filter((it) => ids.includes(it.id));
  const g = chosen[0]?.group;
  return !!g && chosen.every((it) => it.group === g) && items.filter((it) => it.group === g).length === chosen.length;
}

/**
 * Typing in a text box on the page: a text area laid over it at the same size. Enter makes a
 * new line, Ctrl+Enter or clicking away keeps the text, Esc puts it back.
 */
function FreeInlineText({
  item,
  pageRef,
  onSave,
  onDone,
}: {
  item: LayoutItem;
  pageRef: React.RefObject<HTMLDivElement | null>;
  onSave: (text: string) => void;
  onDone: () => void;
}) {
  const [value, setValue] = useState(item.text ?? "");
  const [box, setBox] = useState<{ left: number; top: number; width: number; height: number; font: number } | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);
  useLayoutEffect(() => {
    const page = pageRef.current;
    const rect = page?.querySelector(`[data-item="${item.id}"]`)?.getBoundingClientRect();
    const svg = page?.querySelector("svg");
    const sr = svg?.getBoundingClientRect();
    const pr = page?.getBoundingClientRect();
    if (!rect || !svg || !sr || !pr) return;
    const s = uiScale();
    const widthMm = parseFloat(svg.getAttribute("width") ?? "1") || 1;
    const pxPerMm = sr.width / s / widthMm;
    setBox({
      left: (rect.left - pr.left) / s,
      top: (rect.top - pr.top) / s,
      width: Math.max(rect.width / s, 120),
      height: Math.max(rect.height / s, 28),
      font: (item.fontSize ?? 9) * PT_PX * (pxPerMm / PX_PER_MM),
    });
  }, [item.id, item.fontSize, pageRef]);
  const ready = box !== null;
  useEffect(() => {
    if (!ready) return;
    ref.current?.focus();
    ref.current?.select();
  }, [ready]);
  const finish = (keep: boolean) => {
    if (done.current) return;
    done.current = true;
    if (keep && value !== item.text) onSave(value);
    onDone();
  };
  if (!box) return null;
  return (
    <textarea
      ref={ref}
      className="free-inline"
      aria-label={t("Edit text. Ctrl+Enter keeps it, Esc puts it back.")}
      value={value}
      rows={Math.max(1, value.split("\n").length)}
      style={{ left: box.left - 3, top: box.top - 3, minWidth: box.width + 6, minHeight: box.height + 6, fontSize: box.font, fontWeight: item.bold ? 700 : 400 }}
      onChange={(e) => setValue(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (richKey(e, setValue)) return;
        if (e.key === "Escape") finish(false);
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) finish(true);
      }}
      onBlur={() => finish(true)}
    />
  );
}

/** A small picture of each table look, for the style buttons. */
function TableStyleIcon({ v }: { v: NonNullable<LayoutItem["tableStyle"]> }) {
  return (
    <svg viewBox="0 0 30 20" aria-hidden>
      {v === "banded" && <rect x="1" y="1" width="28" height="5" fill="currentColor" />}
      {v === "banded" && <rect x="1" y="11" width="28" height="4" fill="currentColor" opacity="0.18" />}
      {v === "grid" && <rect x="1" y="1" width="28" height="18" fill="none" stroke="currentColor" />}
      {v === "grid" && <path d="M1 6.5H29M1 11H29M1 15H29M11 1V19M20 1V19" stroke="currentColor" strokeWidth="0.7" />}
      {v === "journal" && <path d="M1 1.5H29M1 6.5H29M1 18.5H29" stroke="currentColor" strokeWidth="1.1" />}
      {v === "plain" && <path d="M1 6.5H29" stroke="currentColor" strokeWidth="1" />}
      <path d="M4 9H9M14 9H18M23 9H26M4 13H9M14 13H18M23 13H26M4 17H9M14 17H18M23 17H26" stroke="currentColor" strokeWidth="0.9" opacity={v === "banded" ? 0.8 : 0.6} />
    </svg>
  );
}
