import type { Container, Drafter, Token } from "@c9/model";
import { inferOurDrafter } from "@c9/engine";
import { Box as PageBox, createShapeId, type Editor, type TLFrameShape, type TLShape, type TLShapeId } from "tldraw";
import { newId, useDraftStore } from "../store/draftStore";
import { createLabMemory, type LabMemory } from "./labSync";
import { changeLabels, type LabelChange } from "./labels";
import { freeCell } from "./layout";
import { CHAMPION_TOKEN, type ChampionTokenShape, TOKEN_CELL, TOKEN_H, TOKEN_W } from "./shapes/ChampionTokenShapeUtil";
import { CONTAINER, CONTAINER_PAD, HEADER_H, holdsContainer, isCollapsed } from "./shapes/ContainerShapeUtil";

// Everything the Lab's buttons and keys do. Each is one undo step.

const memories = new WeakMap<Editor, LabMemory>();

/** What this canvas remembers for undo and copies. It lives as long as the open canvas does. */
export function memoryOf(editor: Editor): LabMemory {
  const existing = memories.get(editor);
  if (existing) return existing;
  const memory = createLabMemory();
  memories.set(editor, memory);
  return memory;
}

const isToken = (shape: TLShape | undefined): shape is ChampionTokenShape => shape?.type === CHAMPION_TOKEN;
const isContainer = (shape: TLShape | undefined): shape is TLFrameShape => shape?.type === CONTAINER;

/** The container a shape sits in, however deeply it is grouped. */
export function containerOf(editor: Editor, shape: TLShape): TLFrameShape | undefined {
  return editor.findShapeAncestor(shape, (s) => s.type === CONTAINER) as TLFrameShape | undefined;
}

export const selectedTokens = (editor: Editor): ChampionTokenShape[] => editor.getSelectedShapes().filter(isToken);

/** Save a record under a new rev, keeping the old one for undo. Returns the new rev. */
function saveRev(memory: LabMemory, before: Token | Container, oldRev: string, after: Token | Container): string {
  if (!memory.snapshots.has(oldRev)) memory.snapshots.set(oldRev, before);
  const rev = newId();
  memory.snapshots.set(rev, after);
  memory.revOf.set(after.id, rev);
  return rev;
}

// ---- tokens ---------------------------------------------------------------------------------

function pageBoxesIn(editor: Editor, parentId: TLShape["parentId"]) {
  return editor
    .getSortedChildIdsForParent(parentId)
    .flatMap((id) => {
      const box = editor.getShapePageBounds(id);
      const shape = editor.getShape(id);
      if (!box || !shape || shape.type === "draw" || shape.type === "arrow") return []; // fine to overlap ink
      const below = isToken(shape) ? TOKEN_CELL.h - TOKEN_H : 0;
      return [{ x: box.x, y: box.y, w: box.w, h: box.h + below }];
    });
}

/** Where a clicked champion goes: the selected container (or the one around the selection). */
function targetContainer(editor: Editor): TLFrameShape | undefined {
  const [first] = editor.getSelectedShapes();
  if (!first) return undefined;
  const container = isContainer(first) ? first : containerOf(editor, first);
  return container && !isCollapsed(container) ? container : undefined;
}

/** Add a champion at a page point (a drop), or wherever there's room (a click). */
export function addChampion(editor: Editor, champion: string, drop?: { x: number; y: number }): void {
  let container: TLFrameShape | undefined;
  let at: { x: number; y: number };
  if (drop) {
    const hit = editor
      .getShapesAtPoint(drop, { hitInside: true })
      .map((s) => (isContainer(s) ? s : containerOf(editor, s)))
      .find((s) => s !== undefined);
    container = hit && !isCollapsed(hit) ? hit : undefined;
    at = { x: drop.x - TOKEN_W / 2, y: drop.y - TOKEN_H / 2 };
  } else {
    container = targetContainer(editor);
    const area = container
      ? editor.getShapePageBounds(container)
      : PageBox.FromCenter(editor.getViewportPageBounds().center, { x: TOKEN_CELL.w * 5, y: TOKEN_CELL.h * 2 });
    if (!area) return;
    const top = container ? HEADER_H + 12 : 0;
    const pad = container ? CONTAINER_PAD : 0;
    const taken = pageBoxesIn(editor, container?.id ?? editor.getCurrentPageId());
    at = freeCell(taken, { x: area.x + pad, y: area.y + top }, area.w - pad * 2, TOKEN_CELL);
  }

  const token: Token = { id: newId(), champion, containerId: container ? String(container.meta.containerId) : null };
  const rev = newId();
  const memory = memoryOf(editor);
  memory.snapshots.set(rev, token);
  memory.revOf.set(token.id, rev);
  const id = createShapeId();
  memory.recordOf.set(id, token.id);

  editor.markHistoryStoppingPoint("add champion");
  useDraftStore.getState().putTokens([token]);
  const page = editor.getCurrentPageId();
  editor.createShape({ id, type: CHAMPION_TOKEN, parentId: page, x: at.x, y: at.y, props: { w: TOKEN_W, h: TOKEN_H, tokenId: token.id, rev } });
  if (container) {
    editor.reparentShapes([id], container.id);
    const box = editor.getShapePageBounds(container);
    const bottom = at.y + TOKEN_CELL.h;
    if (!drop && box && bottom > box.maxY) {
      editor.updateShape({ id: container.id, type: CONTAINER, props: { h: container.props.h + bottom - box.maxY } });
    }
  }
  editor.select(id);
}

export function labelSelected(editor: Editor, change: LabelChange): void {
  const { tokens: all, containers, putTokens } = useDraftStore.getState();
  const shapes = selectedTokens(editor).filter((s) => all[s.props.tokenId]);
  const before = shapes.map((s) => all[s.props.tokenId] as Token);
  if (before.length === 0) return;

  // Pick order comes from the container's setting, then from slots already labelled in it.
  const drafterOf = (t: Token): Drafter => {
    if (t.containerId === null) return "first";
    const siblings = Object.values(all).filter((o) => o.containerId === t.containerId && !o.removed && !before.includes(o));
    return containers[t.containerId]?.ourDrafter ?? inferOurDrafter(siblings) ?? "first";
  };
  const after = changeLabels(before, change, drafterOf);

  const memory = memoryOf(editor);
  editor.markHistoryStoppingPoint("label");
  putTokens(after);
  editor.updateShapes(
    shapes.map((s, i) => ({
      id: s.id,
      type: CHAMPION_TOKEN,
      props: { rev: saveRev(memory, before[i] as Token, s.props.rev, after[i] as Token) },
    })),
  );
}

// ---- containers -----------------------------------------------------------------------------

export function changeContainer(editor: Editor, shapeId: TLShapeId, changes: Partial<Omit<Container, "id">>): void {
  const shape = editor.getShape(shapeId);
  const { containers, putContainer } = useDraftStore.getState();
  const before = containers[String(shape?.meta.containerId)];
  if (!isContainer(shape) || !before) return;
  const after: Container = { ...before, ...changes };
  editor.markHistoryStoppingPoint("change container");
  putContainer(after);
  const rev = saveRev(memoryOf(editor), before, String(shape.meta.rev ?? ""), after);
  editor.updateShape({ id: shape.id, type: CONTAINER, meta: { ...shape.meta, rev } });
}

/** Collapsing hides what's inside (see getShapeVisibility in LabCanvas) and keeps the header. */
export function setCollapsed(editor: Editor, shapeId: TLShapeId, collapsed: boolean): void {
  const shape = editor.getShape(shapeId);
  if (!isContainer(shape) || isCollapsed(shape) === collapsed) return;
  const openH = typeof shape.meta.openH === "number" ? shape.meta.openH : shape.props.h;
  editor.markHistoryStoppingPoint("collapse container");
  editor.updateShape({
    id: shape.id,
    type: CONTAINER,
    props: { h: collapsed ? HEADER_H : openH },
    meta: { ...shape.meta, collapsed, openH: collapsed ? shape.props.h : openH },
  });
  editor.select(shape.id);
}

/**
 * For keyboard use: from a container to the first icon inside it, or from an icon to its
 * container. Tab then moves between neighbours. Returns false when there's nowhere to go.
 */
export function stepInOrOut(editor: Editor, shape: TLShape): boolean {
  const to = isContainer(shape)
    ? editor.getSortedChildIdsForParent(shape.id).find((id) => !isCollapsed(shape) && isToken(editor.getShape(id)))
    : containerOf(editor, shape)?.id;
  if (to) editor.select(to);
  return to !== undefined;
}

/** Selected shapes that could go into a new container: anything loose that isn't a container. */
export const looseSelection = (editor: Editor): TLShape[] =>
  editor.getSelectedShapes().filter((s) => s.parentId === editor.getCurrentPageId() && !holdsContainer(editor, s));

export function containSelected(editor: Editor): void {
  const shapes = looseSelection(editor);
  const boxes = shapes.flatMap((s) => editor.getShapePageBounds(s) ?? []);
  if (boxes.length === 0) return;
  const around = PageBox.Common(boxes);
  const below = shapes.some(isToken) ? TOKEN_CELL.h - TOKEN_H : 0;
  const id = createShapeId();
  editor.markHistoryStoppingPoint("make container");
  editor.createShape({
    id,
    type: CONTAINER,
    parentId: editor.getCurrentPageId(),
    x: around.x - CONTAINER_PAD,
    y: around.y - HEADER_H - 12,
    props: { w: Math.max(around.w + CONTAINER_PAD * 2, 340), h: around.h + HEADER_H + 12 + below + CONTAINER_PAD },
  });
  editor.sendToBack([id]);
  editor.reparentShapes(shapes.map((s) => s.id), id);
  editor.select(id);
}
