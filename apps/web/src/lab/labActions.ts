import type { Board, Container, Drafter, Line, Party, Token, TokenLabels, Trigger } from "@c9/model";
import { fromBoard, inferOurDrafter, type Reading, toBoard, type Version } from "@c9/engine";
import { Box as PageBox, createShapeId, type Editor, type TLFrameShape, type TLShape, type TLShapeId } from "tldraw";
import { newId, useDraftStore } from "../store/draftStore";
import { baseRev, blankContainer, createLabMemory, type LabMemory, nextContainerName } from "./labSync";
import { changeLabels, type LabelChange } from "./labels";
import { besides, type Box, freeCell } from "./layout";
import { CHAMPION_TOKEN, type ChampionTokenShape, TOKEN_CELL, TOKEN_H, TOKEN_W } from "./shapes/ChampionTokenShapeUtil";
import { CONTAINER, CONTAINER_H, CONTAINER_PAD, CONTAINER_W, HEADER_H, holdsContainer, isCollapsed } from "./shapes/ContainerShapeUtil";
import { BOARD_H, BOARD_W, DRAFT_BOARD, type DraftBoardShape } from "./shapes/DraftBoardShapeUtil";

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
function saveRev<T extends Token | Container | Line>(memory: LabMemory, before: T, oldRev: string, after: T): string {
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

/** Make a container taller, moving what's under it down if it would be covered. */
function growDown(editor: Editor, container: TLFrameShape, by: number): void {
  const box = editor.getShapePageBounds(container);
  editor.updateShape({ id: container.id, type: CONTAINER, props: { h: container.props.h + by } });
  if (!box) return;
  const under = editor.getCurrentPageShapes().flatMap((s) => {
    const other = editor.getShapePageBounds(s);
    const isUnder = other && other.y >= box.maxY && other.x < box.maxX && other.maxX > box.x;
    return isUnder && s.parentId === editor.getCurrentPageId() && s.type !== "arrow" ? [{ shape: s, top: other.y }] : [];
  });
  if (!under.some((u) => u.top < box.maxY + by + 16)) return;
  editor.updateShapes(under.map(({ shape }) => ({ id: shape.id, type: shape.type, y: shape.y + by })));
}

export type TokenInput = TokenLabels & { champion: string };

/** Save new tokens and draw their icons at page points. The caller sets the undo point. */
function createTokens(editor: Editor, items: readonly TokenInput[], at: readonly { x: number; y: number }[], container?: TLFrameShape): TLShapeId[] {
  const memory = memoryOf(editor);
  const containerId = container ? String(container.meta.containerId) : null;
  const made = items.map(({ champion, by, as, step, role, notes }) => {
    const token: Token = { id: newId(), champion, containerId, by, as, step, role, notes };
    const rev = newId();
    const id = createShapeId();
    memory.snapshots.set(rev, token);
    memory.revOf.set(token.id, rev);
    memory.recordOf.set(id, token.id);
    return { id, rev, token };
  });
  useDraftStore.getState().putTokens(made.map((m) => m.token));
  editor.createShapes(
    made.map(({ id, rev, token }, i) => ({
      id,
      type: CHAMPION_TOKEN,
      parentId: editor.getCurrentPageId(),
      ...(at[i] ?? { x: 0, y: 0 }),
      props: { w: TOKEN_W, h: TOKEN_H, tokenId: token.id, rev },
    })),
  );
  const ids = made.map((m) => m.id);
  if (container) editor.reparentShapes(ids, container.id);
  return ids;
}

/**
 * Add champions or a whole piece at a page point (a drop), or wherever there's room (a click).
 * Several at once are laid out in a grid.
 */
export function addTokens(editor: Editor, items: readonly TokenInput[], drop?: { x: number; y: number }): void {
  if (items.length === 0) return;
  let container: TLFrameShape | undefined;
  if (drop) {
    const hit = editor
      .getShapesAtPoint(drop, { hitInside: true })
      .map((s) => (isContainer(s) ? s : containerOf(editor, s)))
      .find((s) => s !== undefined);
    container = hit && !isCollapsed(hit) ? hit : undefined;
  } else container = targetContainer(editor);

  let at: { x: number; y: number }[];
  if (drop && (items.length === 1 || !container)) {
    const columns = Math.min(5, items.length);
    at = items.map((_, i) => ({
      x: drop.x - TOKEN_W / 2 + (i % columns) * TOKEN_CELL.w,
      y: drop.y - TOKEN_H / 2 + Math.floor(i / columns) * TOKEN_CELL.h,
    }));
  } else {
    const area = container
      ? editor.getShapePageBounds(container)
      : PageBox.FromCenter(editor.getViewportPageBounds().center, { x: TOKEN_CELL.w * 5, y: TOKEN_CELL.h * 2 });
    if (!area) return;
    const top = container ? HEADER_H + 12 : 0;
    const pad = container ? CONTAINER_PAD : 0;
    const taken = pageBoxesIn(editor, container?.id ?? editor.getCurrentPageId());
    at = items.map(() => {
      const cell = freeCell(taken, { x: area.x + pad, y: area.y + top }, area.w - pad * 2, TOKEN_CELL);
      taken.push(cell);
      return { x: cell.x, y: cell.y };
    });
  }

  editor.markHistoryStoppingPoint("add champions");
  const ids = createTokens(editor, items, at, container);
  const box = container && editor.getShapePageBounds(container);
  const bottom = Math.max(...at.map((p) => p.y)) + TOKEN_CELL.h;
  if (container && box && bottom > box.maxY && !(drop && items.length === 1)) {
    growDown(editor, container, bottom - box.maxY);
  }
  editor.select(...ids);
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

/** Change an arrow's trigger or note as one undo step, like a label edit. */
export function changeLine(editor: Editor, lineId: string, changes: Partial<Pick<Line, "trigger" | "note">>): void {
  const { lines, updateLine } = useDraftStore.getState();
  const before = lines[lineId];
  if (!before) return;
  const after: Line = { ...before, ...changes };
  if ("note" in changes && !changes.note) delete after.note;
  // An arrow names its line in meta.lineId, or the sync has paired them (older arrows have no meta).
  const memory = memoryOf(editor);
  const shape = editor.getCurrentPageShapes().find((s) => s.type === "arrow" && (s.meta.lineId === lineId || memory.recordOf.get(s.id) === lineId));
  editor.markHistoryStoppingPoint("change arrow");
  updateLine(lineId, changes);
  if (!shape) return;
  const oldRev = typeof shape.meta.rev === "string" ? shape.meta.rev : baseRev(lineId);
  const rev = saveRev(memory, before, oldRev, after);
  editor.updateShape({ id: shape.id, type: shape.type, meta: { ...shape.meta, rev } });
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

// ---- whole experiments ----------------------------------------------------------------------

/** Rows of icons, so a new container can keep bans and picks on separate lines. */
export interface ContainerInput {
  settings: Partial<Omit<Container, "id">>;
  rows: readonly (readonly TokenInput[])[];
}

const COLUMNS = Math.floor((CONTAINER_W - CONTAINER_PAD * 2) / TOKEN_CELL.w);

const linesOf = (rows: ContainerInput["rows"]) =>
  rows.flatMap((row) => Array.from({ length: Math.ceil(row.length / COLUMNS) }, (_, i) => row.slice(i * COLUMNS, (i + 1) * COLUMNS)));

const sizeFor = (rows: ContainerInput["rows"]) => ({
  w: CONTAINER_W,
  h: Math.max(rows.length > 0 ? 0 : CONTAINER_H, HEADER_H + 12 + linesOf(rows).length * TOKEN_CELL.h + CONTAINER_PAD),
});

/** Make a container with its contents. The caller sets the undo point. */
export function createContainer(editor: Editor, { settings, rows }: ContainerInput, at: { x: number; y: number }): TLFrameShape | undefined {
  const { containers, putContainer } = useDraftStore.getState();
  const id = newId();
  const container: Container = { ...blankContainer(id, nextContainerName(containers)), ...settings };
  const memory = memoryOf(editor);
  const rev = newId();
  const shapeId = createShapeId();
  memory.snapshots.set(rev, container);
  memory.revOf.set(id, rev);
  memory.recordOf.set(shapeId, id);
  putContainer(container);
  editor.createShape({ id: shapeId, type: CONTAINER, parentId: editor.getCurrentPageId(), ...at, props: sizeFor(rows), meta: { containerId: id, rev } });
  const shape = editor.getShape(shapeId);
  if (!isContainer(shape)) return undefined;

  const lines = linesOf(rows);
  const points = lines.flatMap((line, y) =>
    line.map((_, x) => ({ x: at.x + CONTAINER_PAD + x * TOKEN_CELL.w, y: at.y + HEADER_H + 12 + y * TOKEN_CELL.h })),
  );
  createTokens(editor, lines.flat(), points, shape);
  return shape;
}

/** An empty container in the middle of the view, selected, ready to drop champions into. */
export function newContainerInView(editor: Editor): TLFrameShape | undefined {
  const view = editor.getViewportPageBounds();
  const size = sizeFor([]);
  editor.markHistoryStoppingPoint("new container");
  const shape = createContainer(editor, { settings: {}, rows: [] }, { x: view.midX - size.w / 2, y: view.midY - size.h / 2 });
  if (shape) editor.select(shape.id);
  return shape;
}

/** Draw an arrow so that `to` continues from `from`. The caller sets the undo point. */
export function continueFrom(editor: Editor, from: TLFrameShape, to: TLFrameShape, trigger: Trigger = { kind: "always" }, note?: string): void {
  const line: Line = { id: newId(), fromId: String(from.meta.containerId), toId: String(to.meta.containerId), trigger, ...(note ? { note } : {}) };
  useDraftStore.getState().putLine(line);
  const id = createShapeId();
  editor.createShape({ id, type: "arrow", parentId: editor.getCurrentPageId(), meta: { lineId: line.id }, props: { size: "m", dash: "solid" } });
  // Side to side, so arrows to a column of containers don't cut across each other's boxes.
  const props = { isExact: false, isPrecise: true, snap: "none" as const };
  editor.createBindings([
    { type: "arrow", fromId: id, toId: from.id, props: { ...props, terminal: "start", normalizedAnchor: { x: 1, y: 0.5 } } },
    { type: "arrow", fromId: id, toId: to.id, props: { ...props, terminal: "end", normalizedAnchor: { x: 0, y: 0.5 } } },
  ]);
}

/** Page boxes of everything big enough to be in the way. */
const obstacles = (editor: Editor): Box[] =>
  editor
    .getCurrentPageShapes()
    .filter((s) => s.parentId === editor.getCurrentPageId() && s.type !== "arrow" && s.type !== "draw")
    .flatMap((s) => editor.getShapePageBounds(s) ?? []);

// Ids are unique across plans, so these look on every page: a playbook or a reading can point at
// a container on a plan that isn't open.
const allShapes = (editor: Editor) => editor.store.query.records("shape").get();

export const shapeOfContainer = (editor: Editor, containerId: string): TLFrameShape | undefined =>
  allShapes(editor).find((s): s is TLFrameShape => isContainer(s) && s.meta.containerId === containerId);

const shapeOfToken = (editor: Editor, tokenId: string) =>
  allShapes(editor).find((s): s is ChampionTokenShape => isToken(s) && s.props.tokenId === tokenId);

/** Open the plan a shape is on, if it isn't the open one. */
function openPlanOf(editor: Editor, shape: TLShape): void {
  const page = editor.getAncestorPageId(shape);
  if (page && page !== editor.getCurrentPageId()) editor.setCurrentPage(page);
}

/** Turn versions into containers of their own, each continuing from the one being read. */
export function splitVersions(editor: Editor, reading: Reading, versions: readonly Version[]): void {
  const parent = shapeOfContainer(editor, reading.container.id);
  const box = parent && editor.getShapePageBounds(parent);
  if (!parent || !box) return;
  // Centre the new column on the parent.
  const each = sizeFor([[]]).h + TOKEN_CELL.h + 41;
  const from = { x: box.x, y: box.midY - (each * versions.length - 41) / 2, w: box.w, h: box.h };
  editor.markHistoryStoppingPoint("split into containers");
  const made = versions.flatMap(({ choices }) => {
    const rows = [choices.map((t): TokenInput => ({ ...t, as: "pick" }))];
    const at = besides(from, obstacles(editor), sizeFor(rows));
    const names = choices.map((t) => t.champion).join(", ");
    const child = createContainer(editor, { settings: { name: `${reading.container.name}: ${names}` }, rows }, at);
    if (!child) return [];
    continueFrom(editor, parent, child);
    return [child.id];
  });
  editor.select(...made);
  editor.zoomToSelectionIfOffscreen(80, { animation: { duration: 200 } });
}

/** Put the reading on the canvas as a slot-by-slot board. It's a copy: later changes don't follow. */
export function openAsBoard(editor: Editor, reading: Reading): void {
  const tidy = toBoard(reading);
  const from = shapeOfContainer(editor, reading.container.id);
  const box = from && editor.getShapePageBounds(from);
  if (!tidy || !box) return;
  const board: Board = { ...tidy.board, id: newId() };
  editor.markHistoryStoppingPoint("open as draft board");
  useDraftStore.getState().putBoard(board);
  const id = createShapeId();
  const at = besides(box, obstacles(editor), { w: BOARD_W, h: BOARD_H });
  editor.createShape({ id, type: DRAFT_BOARD, parentId: editor.getCurrentPageId(), ...at, props: { w: BOARD_W, h: BOARD_H, boardId: board.id } });
  editor.select(id);
  editor.zoomToSelectionIfOffscreen(80, { animation: { duration: 200 } });
}

export function boardToContainer(editor: Editor, shape: DraftBoardShape): void {
  const board = useDraftStore.getState().boards[shape.props.boardId];
  const box = editor.getShapePageBounds(shape);
  if (!board || !box) return;
  const tokens = fromBoard(board);
  const row = (by: Party, as: "pick" | "ban") => tokens.filter((t) => t.by === by && t.as === as);
  const rows = [row("us", "ban"), row("them", "ban"), row("us", "pick"), row("them", "pick")].filter((r) => r.length > 0);
  const { name, note, ourSide, ourDrafter, lockedOut } = board;
  editor.markHistoryStoppingPoint("turn into container");
  const settings = { ...(name ? { name } : {}), ...(note ? { note } : {}), ourSide, ourDrafter, lockedOut };
  const made = createContainer(editor, { settings, rows }, besides(box, obstacles(editor), sizeFor(rows)));
  if (!made) return;
  editor.select(made.id);
  editor.zoomToSelectionIfOffscreen(80, { animation: { duration: 200 } });
}

// ---- moving around from the side panel -------------------------------------------------------

/** Select the icons a reading talks about, without the panel jumping to another container. */
export function showTokens(editor: Editor, containerId: string, tokenIds: readonly string[]): void {
  const shapes = tokenIds.flatMap((id) => shapeOfToken(editor, id) ?? []);
  for (const container of new Set(shapes.map((s) => containerOf(editor, s)))) {
    if (container && isCollapsed(container)) setCollapsed(editor, container.id, false);
  }
  editor.select(...shapes.map((s) => s.id));
  useDraftStore.getState().pinReading(containerId, editor.getSelectedShapeIds().join());
  editor.zoomToSelectionIfOffscreen(80, { animation: { duration: 200 } });
}

/** Where tokens sent from another view (Scouting) go: a loose grid right of everything on the page. */
let tray: { pageId: string; x: number; y: number; n: number } | null = null;
const TRAY_COLUMNS = 5;

/**
 * Add loose tokens from outside the Lab. Never into the selected container, which the coach
 * can't see from another view. Returns the new token shape ids, so the Lab can show them.
 */
export function addFromOutside(editor: Editor, items: readonly TokenInput[]): TLShapeId[] {
  const pageId = editor.getCurrentPageId();
  if (!tray || tray.pageId !== pageId) {
    const bounds = editor.getCurrentPageBounds();
    tray = { pageId, x: bounds ? bounds.maxX + 200 : 0, y: bounds ? bounds.y : 0, n: 0 };
  }
  const before = new Set(editor.getCurrentPageShapeIds());
  for (const item of items) {
    const { x, y, n } = tray;
    addTokens(editor, [item], {
      x: x + (n % TRAY_COLUMNS) * TOKEN_CELL.w + TOKEN_W / 2,
      y: y + Math.floor(n / TRAY_COLUMNS) * TOKEN_CELL.h + TOKEN_H / 2,
    });
    tray.n += 1;
  }
  return [...editor.getCurrentPageShapeIds()].filter((id) => !before.has(id) && isToken(editor.getShape(id)));
}

export function showContainer(editor: Editor, containerId: string): void {
  const shape = shapeOfContainer(editor, containerId);
  if (!shape) return;
  openPlanOf(editor, shape);
  editor.select(shape.id);
  editor.zoomToSelectionIfOffscreen(80, { animation: { duration: 200 } });
}

export function showLine(editor: Editor, lineId: string): void {
  const arrow = allShapes(editor).find((s) => s.type === "arrow" && s.meta.lineId === lineId);
  if (!arrow) return;
  openPlanOf(editor, arrow);
  editor.select(arrow.id);
}
