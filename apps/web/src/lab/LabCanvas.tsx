import { type DragEvent, useEffect, useState } from "react";
import {
  ArrowToolbarItem,
  DefaultColorStyle,
  DefaultColorThemePalette,
  DefaultSizeStyle,
  DefaultStylePanel,
  DefaultToolbar,
  DrawToolbarItem,
  type Editor,
  EraserToolbarItem,
  FrameToolbarItem,
  HandToolbarItem,
  NoteToolbarItem,
  react,
  SelectToolbarItem,
  TextToolbarItem,
  type TLComponents,
  type TLEventInfo,
  type TLDefaultColorStyle,
  type TLDefaultSizeStyle,
  Tldraw,
  type TLShape,
  type TLShapeId,
  type TLShapePartial,
  type TLUiOverrides,
  useEditor,
  useValue,
} from "tldraw";
import "tldraw/tldraw.css";
import { loadChampions } from "../data/champions";
import { type LabRecords, newId, useDraftStore } from "../store/draftStore";
import { addChampion, containerOf, memoryOf } from "./labActions";
import { LabelBar } from "./LabelBar";
import { dropRemoved, type Placed, type PlacedArrow, syncLab } from "./labSync";
import { CHAMPION_DRAG, Palette } from "./Palette";
import { CHAMPION_TOKEN, ChampionTokenShapeUtil } from "./shapes/ChampionTokenShapeUtil";
import { CONTAINER, ContainerShapeUtil, ContainerTool, HEADER_H, isCollapsed, renaming } from "./shapes/ContainerShapeUtil";
import { DRAFT_BOARD, DraftBoardShapeUtil } from "./shapes/DraftBoardShapeUtil";

// The Lab: an infinite canvas of loose champion icons, containers that each read as one draft
// experiment, arrows between them and yellow ink over the top. See docs/tasks/T04-lab-cards.md.

const shapeUtils = [ChampionTokenShapeUtil, ContainerShapeUtil, DraftBoardShapeUtil];
const tools = [ContainerTool];
const options = { createTextOnCanvasDoubleClick: false }; // it would fire when renaming; there is a text tool
const licenseKey = import.meta.env.VITE_TLDRAW_LICENSE_KEY as string | undefined;

// tldraw's "yellow" is closer to orange.
Object.assign(DefaultColorThemePalette.lightMode.yellow, { solid: "#f2b90c" });
Object.assign(DefaultColorThemePalette.darkMode.yellow, { solid: "#f2b90c" });

const overrides: TLUiOverrides = {
  tools(_editor, all) {
    if (all.frame) all.frame = { ...all.frame, label: "Container", kbd: "f,c" };
    if (all.draw) all.draw = { ...all.draw, label: "Yellow pen" };
    return all;
  },
};

const components: TLComponents = {
  InFrontOfTheCanvas: LabelBar,
  Toolbar: () => (
    <DefaultToolbar>
      <SelectToolbarItem />
      <HandToolbarItem />
      <FrameToolbarItem />
      <DrawToolbarItem />
      <ArrowToolbarItem />
      <EraserToolbarItem />
      <TextToolbarItem />
      <NoteToolbarItem />
    </DefaultToolbar>
  ),
  StylePanel: LabStylePanel,
};

/** Colours and sizes only matter for ink, arrows, text and notes, so stay out of the way otherwise. */
function LabStylePanel() {
  const editor = useEditor();
  const needed = useValue(
    "needs style panel",
    () => {
      if (["draw", "arrow", "text", "note"].includes(editor.getCurrentToolId())) return true;
      return editor.getSelectedShapes().some((s) => s.type !== CHAMPION_TOKEN && s.type !== CONTAINER && s.type !== DRAFT_BOARD);
    },
    [editor],
  );
  return needed ? <DefaultStylePanel /> : null;
}

function hideCollapsed(shape: TLShape, editor: Editor) {
  const container = containerOf(editor, shape);
  return container && isCollapsed(container) ? "hidden" : "inherit";
}

/** Everything on every page that the shared store needs to know about. */
function readCanvas(editor: Editor): Placed {
  const shapes = editor.store.query.records("shape").get();
  const endOf = (id: TLShapeId): PlacedArrow["start"] => {
    const shape = editor.getShape(id);
    if (shape?.type === CONTAINER) return { container: shape.id };
    return shape?.type === DRAFT_BOARD ? { board: shape.props.boardId } : undefined;
  };
  const placed = { tokens: [], containers: [], arrows: [] } as { -readonly [K in keyof Placed]: Placed[K][number][] };
  for (const shape of shapes) {
    if (shape.type === CHAMPION_TOKEN) {
      placed.tokens.push({
        shapeId: shape.id,
        tokenId: shape.props.tokenId,
        rev: shape.props.rev,
        inShapeId: containerOf(editor, shape)?.id ?? null,
      });
    } else if (shape.type === CONTAINER) {
      const { containerId, rev } = shape.meta;
      placed.containers.push({
        shapeId: shape.id,
        ...(typeof containerId === "string" ? { containerId } : {}),
        rev: typeof rev === "string" ? rev : "",
      });
    } else if (shape.type === "arrow") {
      const ends = editor.getBindingsFromShape(shape.id, "arrow");
      const start = ends.find((b) => b.props.terminal === "start");
      const end = ends.find((b) => b.props.terminal === "end");
      const from = start && endOf(start.toId);
      const to = end && endOf(end.toId);
      placed.arrows.push({
        shapeId: shape.id,
        ...(typeof shape.meta.lineId === "string" ? { lineId: shape.meta.lineId } : {}),
        ...(from ? { start: from } : {}),
        ...(to ? { end: to } : {}),
      });
    }
  }
  return placed;
}

/** Keep the store and canvas in step for as long as the canvas is open. Returns a stop function. */
function startSync(editor: Editor): () => void {
  const memory = memoryOf(editor);
  let running = false;
  let first = true;

  const sync = () => {
    if (running || !useDraftStore.persist.hasHydrated()) return;
    running = true;
    try {
      const store = useDraftStore.getState();
      const placed = readCanvas(editor);
      const isEmpty = placed.tokens.length + placed.containers.length + placed.arrows.length === 0;
      // An empty canvas beside a full store means the canvas was lost, not that the coach deleted
      // everything, so leave the store alone.
      if (first && isEmpty) {
        first = false;
        return;
      }

      const records: LabRecords = { tokens: store.tokens, containers: store.containers, lines: store.lines };
      const { changes, relink } = syncLab(placed, records, memory, newId);
      if (first) store.applyLab(dropRemoved({ ...records, ...changes }));
      else if (Object.keys(changes).length > 0) store.applyLab(changes);
      first = false;

      const updates = relink.flatMap(({ shapeId, kind, id }): TLShapePartial[] => {
        const shape = editor.getShape(shapeId as TLShapeId);
        if (!shape) return [];
        if (kind === "token") return [{ id: shape.id, type: CHAMPION_TOKEN, props: { tokenId: id } }];
        const key = kind === "line" ? "lineId" : "containerId";
        return [{ id: shape.id, type: shape.type, meta: { ...shape.meta, [key]: id } }];
      });
      if (updates.length > 0) {
        editor.run(() => editor.updateShapes(updates), { history: "ignore", ignoreShapeLock: true });
      }
    } finally {
      running = false;
    }
  };

  /** Show the selected arrow in the Lines panel. */
  const followSelection = () => {
    const selected = editor.getOnlySelectedShape();
    const lineId = selected?.type === "arrow" ? selected.meta.lineId : undefined;
    useDraftStore.getState().selectLine(typeof lineId === "string" ? lineId : null);
  };

  const stops = [
    editor.store.listen(sync, { scope: "document" }),
    editor.store.listen(followSelection, { scope: "session" }),
    useDraftStore.persist.onFinishHydration(sync),
  ];
  sync();
  return () => {
    for (const stop of stops) stop();
  };
}

/** The pen draws thick yellow lines. Other tools keep whatever colour was set before. */
function startYellowPen(editor: Editor): () => void {
  type InkStyle = { color: TLDefaultColorStyle; size: TLDefaultSizeStyle };
  let before: InkStyle | null = null;
  let pen: InkStyle = { color: "yellow", size: "l" };
  const read = (): InkStyle => ({ color: editor.getStyleForNextShape(DefaultColorStyle), size: editor.getStyleForNextShape(DefaultSizeStyle) });
  const write = (style: InkStyle) =>
    // One update for both: two setStyleForNextShapes calls in a row here lose the first.
    editor.updateInstanceState(
      {
        stylesForNextShape: {
          ...editor.getInstanceState().stylesForNextShape,
          [DefaultColorStyle.id]: style.color,
          [DefaultSizeStyle.id]: style.size,
        },
      },
      { history: "ignore" },
    );
  return react("yellow pen", () => {
    const drawing = editor.getCurrentToolId() === "draw";
    if (drawing && !before) {
      before = read();
      write(pen);
    } else if (!drawing && before) {
      pen = read(); // remember a colour the coach chose for the pen
      write(before);
      before = null;
    }
  });
}

/**
 * Two things tldraw's frames do differently from what a container needs:
 * - Dragging an icon always moves the icon. On its own, tldraw drags the whole container when the
 *   container is selected, which it is right after you draw it or click its header.
 * - Double-clicking the header renames the container.
 */
function startContainerGestures(editor: Editor): () => void {
  const shapeUnderPointer = () => editor.getShapeAtPoint(editor.inputs.getCurrentPagePoint(), { hitInside: true, renderingOnly: true });

  // "before-event", so the container is already deselected when tldraw decides what to drag.
  const onPress = (info: TLEventInfo) => {
    if (info.type !== "pointer" || info.name !== "pointer_down" || !editor.isIn("select.idle")) return;
    const hit = shapeUnderPointer();
    if (!hit || hit.type === CONTAINER) return;
    const container = containerOf(editor, hit);
    if (container && editor.getSelectedShapeIds().includes(container.id)) editor.deselect(container.id);
  };
  const onDoubleClick = (info: TLEventInfo) => {
    if (info.type !== "click" || info.name !== "double_click" || info.phase !== "up" || !editor.isIn("select")) return;
    const hit = shapeUnderPointer();
    if (hit?.type !== CONTAINER) return;
    if (editor.getPointInShapeSpace(hit, editor.inputs.getCurrentPagePoint()).y <= HEADER_H) renaming.set(hit.id);
  };
  editor.on("before-event", onPress);
  editor.on("event", onDoubleClick);
  return () => {
    editor.off("before-event", onPress);
    editor.off("event", onDoubleClick);
  };
}

export function LabCanvas() {
  const [editor, setEditor] = useState<Editor | null>(null);

  useEffect(() => {
    void loadChampions();
  }, []);

  const onMount = (mounted: Editor) => {
    setEditor(mounted);
    const stopSync = startSync(mounted);
    const stopPen = startYellowPen(mounted);
    const stopGestures = startContainerGestures(mounted);
    return () => {
      stopSync();
      stopPen();
      stopGestures();
      setEditor(null);
    };
  };

  const isChampion = (e: DragEvent) => e.dataTransfer.types.includes(CHAMPION_DRAG);
  return (
    <div className="lab">
      <div
        className="lab-canvas"
        onDragOverCapture={(e) => {
          if (!isChampion(e)) return;
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = "copy";
        }}
        onDropCapture={(e) => {
          if (!editor || !isChampion(e)) return;
          e.preventDefault();
          e.stopPropagation();
          addChampion(editor, e.dataTransfer.getData(CHAMPION_DRAG), editor.screenToPage({ x: e.clientX, y: e.clientY }));
          editor.focus();
        }}
      >
        <Tldraw
          persistenceKey="draft-lab"
          shapeUtils={shapeUtils}
          tools={tools}
          options={options}
          overrides={overrides}
          components={components}
          getShapeVisibility={hideCollapsed}
          onMount={onMount}
          licenseKey={licenseKey}
        />
      </div>
      <Palette
        onAdd={(champion, byKeyboard) => {
          if (!editor) return;
          addChampion(editor, champion);
          if (!byKeyboard) editor.focus(); // so the label keys and Delete work straight away
        }}
      />
    </div>
  );
}
