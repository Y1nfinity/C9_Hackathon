import { describe, expect, it } from "vitest";
import type { Board, Comp, Line, Piece, TagEdits } from "@c9/model";
import { EMPTY_TAG_EDITS } from "@c9/engine";
import { DRAFT_STORE_VERSION, migratePersistedDraftState, selectPersistedDraftState } from "./persistedState";

describe("migratePersistedDraftState", () => {
  it("preserves version-1 boards and initializes the new shared collections", () => {
    const board: Board = {
      id: "board-1",
      ourSide: "blue",
      ourDrafter: "first",
      actions: [],
      lockedOut: { us: [], them: [] },
    };
    const boards = { [board.id]: board };
    const tagEdits: TagEdits = { defs: {}, added: {}, removed: {} };

    const migrated = migratePersistedDraftState({ boards, tagEdits, league: "lcs" }, 1);

    expect(migrated.boards).toBe(boards);
    expect(migrated.boards[board.id]).toBe(board);
    expect(migrated.tagEdits).toBe(tagEdits);
    expect(migrated.league).toBe("lcs");
    expect(migrated.lines).toEqual({});
    expect(migrated.comps).toEqual({});
    expect(migrated.pieces).toEqual({});
  });

  it("uses defaults for absent or malformed persisted values", () => {
    const migrated = migratePersistedDraftState({ boards: null, tagEdits: null, league: 42 }, 1);

    expect(migrated.boards).toEqual({});
    expect(migrated.tagEdits).toBe(EMPTY_TAG_EDITS);
    expect(migrated.league).toBeNull();
    expect(migrated.lines).toEqual({});
    expect(migrated.comps).toEqual({});
    expect(migrated.pieces).toEqual({});
  });

  it("preserves existing object collections when present", () => {
    const line: Line = { id: "line1", fromBoardId: "board1", toBoardId: "board2", trigger: { kind: "always" } };
    const comp: Comp = { id: "comp1", champions: {}, identity: "other", winCondition: "Scale" };
    const piece: Piece = { id: "piece1", name: "R3 block", kind: "block-play", actions: [] };
    const lines = { [line.id]: line };
    const comps = { [comp.id]: comp };
    const pieces = { [piece.id]: piece };
    const migrated = migratePersistedDraftState({ lines, comps, pieces }, 1);

    expect(migrated.lines).toBe(lines);
    expect(migrated.comps).toBe(comps);
    expect(migrated.pieces).toBe(pieces);
  });

  it("includes all shared object collections in the persisted payload", () => {
    const line: Line = { id: "line1", fromBoardId: "board1", toBoardId: "board2", trigger: { kind: "always" } };
    const comp: Comp = { id: "comp1", champions: {}, identity: "other", winCondition: "Scale" };
    const piece: Piece = { id: "piece1", name: "R3 block", kind: "block-play", actions: [] };
    const state = {
      boards: {},
      tagEdits: EMPTY_TAG_EDITS,
      league: null,
      lines: { [line.id]: line },
      comps: { [comp.id]: comp },
      pieces: { [piece.id]: piece },
    };

    expect(selectPersistedDraftState(state)).toEqual(state);
  });

  it("does not silently downgrade a future persisted version", () => {
    expect(() => migratePersistedDraftState({}, DRAFT_STORE_VERSION + 1)).toThrow(
      `Cannot migrate draft store version ${DRAFT_STORE_VERSION + 1} to version ${DRAFT_STORE_VERSION}.`,
    );
  });
});