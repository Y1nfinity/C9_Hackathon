import type { Drafter, Side } from "@c9/model";
import { useEffect, useRef, useState } from "react";
import { createShapeId, type Editor, Tldraw } from "tldraw";
import "tldraw/tldraw.css";
import { loadChampions } from "../data/champions";
import { useDraftStore } from "../store/draftStore";
import { reconcileLineArrows } from "./lineReconciliation";
import { Palette } from "./Palette";
import { BOARD_H, BOARD_W, DRAFT_BOARD, DraftBoardShapeUtil } from "./shapes/DraftBoardShapeUtil";

// The Lab: an infinite canvas for sketching drafts, with the champion palette beside it.

const shapeUtils = [DraftBoardShapeUtil];
const licenseKey = import.meta.env.VITE_TLDRAW_LICENSE_KEY as string | undefined;

export function LabCanvas() {
  const editorRef = useRef<Editor | null>(null);

  useEffect(() => {
    void loadChampions();
  }, []);

  const onMount = (editor: Editor) => {
    editorRef.current = editor;
    let reconciling = false;
    const lineIdByArrowId = new Map<string, string>();
    const sync = () => {
      if (reconciling || !useDraftStore.persist.hasHydrated()) return;
      reconciling = true;
      try {
        const shapes = editor.getCurrentPageShapes();
        const arrows = shapes.filter((shape) => shape.type === "arrow");
        const snapshots = arrows.map((shape) => {
          const bindings = editor.getBindingsFromShape(shape.id, "arrow");
          const start = bindings.find((binding) => binding.props.terminal === "start");
          const end = bindings.find((binding) => binding.props.terminal === "end");
          const startShape = start ? editor.getShape(start.toId) : undefined;
          const endShape = end ? editor.getShape(end.toId) : undefined;
          return {
            shapeId: shape.id,
            lineId:
              typeof shape.meta.lineId === "string" ? shape.meta.lineId : lineIdByArrowId.get(shape.id),
            startBoardId: startShape?.type === DRAFT_BOARD ? startShape.props.boardId : undefined,
            endBoardId: endShape?.type === DRAFT_BOARD ? endShape.props.boardId : undefined,
          };
        });
        const store = useDraftStore.getState();
        const result = reconcileLineArrows(snapshots, store.lines, newLineId);
        for (const snapshot of snapshots) {
          if (snapshot.lineId) lineIdByArrowId.set(snapshot.shapeId, snapshot.lineId);
        }
        for (const update of result.metaUpdates) lineIdByArrowId.set(update.shapeId, update.lineId);
        store.upsertLines([...result.created, ...result.updated]);

        const updates = result.metaUpdates.flatMap(({ shapeId, lineId }) => {
          const shape = arrows.find((item) => item.id === shapeId);
          return shape ? [{ id: shape.id, type: "arrow" as const, meta: { ...shape.meta, lineId } }] : [];
        });
        if (updates.length > 0) {
          editor.run(() => editor.updateShapes(updates), { history: "ignore" });
        }

        const selected = editor.getOnlySelectedShape();
        const current = useDraftStore.getState();
        if (selected?.type === DRAFT_BOARD) {
          if (current.selectedBoardId !== selected.props.boardId) current.selectBoard(selected.props.boardId);
          current.selectLine(null);
        } else if (selected?.type === "arrow") {
          if (current.selectedBoardId !== null) current.selectBoard(null);
          const reconciledLineId = result.metaUpdates.find((item) => item.shapeId === selected.id)?.lineId;
          const lineId =
            typeof selected.meta.lineId === "string"
              ? selected.meta.lineId
              : reconciledLineId ?? lineIdByArrowId.get(selected.id);
          const latest = useDraftStore.getState();
          latest.selectLine(lineId && latest.lines[lineId] ? lineId : null);
        } else {
          current.selectLine(null);
        }
      } finally {
        reconciling = false;
      }
    };
    const stopSessionListen = editor.store.listen(sync, { scope: "session" });
    const stopDocumentListen = editor.store.listen(sync, { scope: "document" });
    const stopHydrationListen = useDraftStore.persist.onFinishHydration(sync);
    sync();
    return () => {
      stopSessionListen();
      stopDocumentListen();
      stopHydrationListen();
    };
  };

  const createBoard = (ourSide: Side, ourDrafter: Drafter, name: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    const board = useDraftStore.getState().createBoard({ ourSide, ourDrafter, name: name || undefined });
    const center = editor.getViewportPageBounds().center;
    const id = createShapeId();
    editor.createShape({
      id,
      type: DRAFT_BOARD,
      x: center.x - BOARD_W / 2,
      y: center.y - BOARD_H / 2,
      props: { boardId: board.id, w: BOARD_W, h: BOARD_H },
    });
    editor.select(id);
  };

  return (
    <div className="lab">
      <div className="lab-canvas">
        <NewBoardForm onCreate={createBoard} />
        <Tldraw persistenceKey="draft-lab" shapeUtils={shapeUtils} onMount={onMount} licenseKey={licenseKey} />
      </div>
      <Palette />
    </div>
  );
}

function newLineId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? `line-${crypto.randomUUID()}`
    : `line-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function NewBoardForm({ onCreate }: { onCreate: (side: Side, drafter: Drafter, name: string) => void }) {
  const [side, setSide] = useState<Side>("blue");
  const [drafter, setDrafter] = useState<Drafter>("first");
  const [name, setName] = useState("");
  return (
    <form
      className="new-board"
      onSubmit={(e) => {
        e.preventDefault();
        onCreate(side, drafter, name.trim());
        setName("");
      }}
    >
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Board name" aria-label="Board name" />
      <label>
        Our side
        <select value={side} onChange={(e) => setSide(e.target.value as Side)}>
          <option value="blue">Blue</option>
          <option value="red">Red</option>
        </select>
      </label>
      <label>
        We pick
        <select value={drafter} onChange={(e) => setDrafter(e.target.value as Drafter)}>
          <option value="first">First</option>
          <option value="second">Second</option>
        </select>
      </label>
      <button type="submit">New board</button>
    </form>
  );
}
