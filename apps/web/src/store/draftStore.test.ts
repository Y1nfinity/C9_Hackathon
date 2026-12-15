import { beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_TAG_EDITS } from "@c9/engine";
import { useDraftStore } from "./draftStore";

vi.mock("idb-keyval", () => ({
  del: vi.fn(async () => undefined),
  get: vi.fn(async () => null),
  set: vi.fn(async () => undefined),
}));

describe("draftStore sketch and shared objects", () => {
  beforeEach(() => {
    useDraftStore.setState({
      boards: {},
      lines: {},
      comps: {},
      pieces: {},
      selectedBoardId: null,
      selectedDraftSlot: null,
      selectedLineId: null,
      message: null,
      tagEdits: EMPTY_TAG_EDITS,
      league: null,
    });
  });

  it("creates, edits, and deletes ID-keyed lines, comps, and pieces", () => {
    const store = useDraftStore.getState();
    const line = store.createLine({ fromBoardId: "board-a", toBoardId: "board-b", trigger: { kind: "always" } });
    const comp = store.createComp({ champions: { mid: "Azir" }, identity: "scaling", winCondition: "Reach three items" });
    const piece = store.createPiece({ name: "R3 block", kind: "block-play", actions: [] });

    expect(useDraftStore.getState().lines[line.id]).toEqual(line);
    expect(useDraftStore.getState().comps[comp.id]).toEqual(comp);
    expect(useDraftStore.getState().pieces[piece.id]).toEqual(piece);

    useDraftStore.getState().updateLine(line.id, { note: "Only if Azir is open" });
    useDraftStore.getState().updateComp(comp.id, { winCondition: "Win through side lanes" });
    useDraftStore.getState().updatePiece(piece.id, { note: "Hold until second phase" });

    expect(useDraftStore.getState().lines[line.id]?.note).toBe("Only if Azir is open");
    expect(useDraftStore.getState().comps[comp.id]?.winCondition).toBe("Win through side lanes");
    expect(useDraftStore.getState().pieces[piece.id]?.note).toBe("Hold until second phase");

    useDraftStore.getState().deleteLine(line.id);
    useDraftStore.getState().deleteComp(comp.id);
    useDraftStore.getState().deletePiece(piece.id);

    expect(useDraftStore.getState().lines[line.id]).toBeUndefined();
    expect(useDraftStore.getState().comps[comp.id]).toBeUndefined();
    expect(useDraftStore.getState().pieces[piece.id]).toBeUndefined();
  });

  it("selects and replaces sketch slots while retaining pick roles", () => {
    const board = useDraftStore.getState().createBoard({ ourSide: "blue", ourDrafter: "first" });
    useDraftStore.getState().setBoardMode(board.id, "sketch");
    useDraftStore.getState().selectDraftSlot(board.id, 8);

    expect(useDraftStore.getState().play("Orianna", board.id, "mid")).toBe(true);
    expect(useDraftStore.getState().boards[board.id]?.actions).toEqual([
      { step: 8, drafter: "second", type: "pick", champion: "Orianna", role: "mid" },
    ]);

    useDraftStore.getState().selectDraftSlot(board.id, 8);
    expect(useDraftStore.getState().play("Azir", board.id, "mid")).toBe(true);
    expect(useDraftStore.getState().boards[board.id]?.actions[0]).toMatchObject({ step: 8, champion: "Azir", role: "mid" });

    useDraftStore.getState().removeDraftAction(board.id, 8);
    expect(useDraftStore.getState().boards[board.id]?.actions).toEqual([]);
  });

  it("blocks sequential continuation after switching from a sparse sketch", () => {
    const board = useDraftStore.getState().createBoard({ ourSide: "red", ourDrafter: "second" });
    useDraftStore.getState().setBoardMode(board.id, "sketch");
    useDraftStore.getState().selectDraftSlot(board.id, 3);
    expect(useDraftStore.getState().play("Azir", board.id)).toBe(true);

    useDraftStore.getState().setBoardMode(board.id, "sequential");
    expect(useDraftStore.getState().play("Corki", board.id)).toBe(false);
    expect(useDraftStore.getState().message?.text).toContain("Remove later sketch steps");
  });
});