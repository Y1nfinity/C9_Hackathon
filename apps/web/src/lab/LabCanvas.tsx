import type { Drafter, Side } from "@c9/model";
import { useEffect, useRef, useState } from "react";
import { createShapeId, type Editor, Tldraw } from "tldraw";
import "tldraw/tldraw.css";
import { loadChampions } from "../data/champions";
import { useDraftStore } from "../store/draftStore";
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
    const sync = () => {
      const shape = editor.getOnlySelectedShape();
      if (shape?.type === DRAFT_BOARD) {
        const id = shape.props.boardId;
        if (useDraftStore.getState().selectedBoardId !== id) useDraftStore.getState().selectBoard(id);
      }
    };
    sync();
    return editor.store.listen(sync, { scope: "session" });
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
