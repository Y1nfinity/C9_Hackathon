import { describe, expect, it } from "vitest";
import type { Board, Line, Piece, TagEdits } from "@c9/model";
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
    expect(migrated.tagEdits).toEqual(tagEdits);
    expect(migrated.league).toBe("lcs");
    expect(migrated.lines).toEqual({});
    expect(migrated.pieces).toEqual({});
  });

  it("uses defaults for absent or malformed persisted values", () => {
    const migrated = migratePersistedDraftState({ boards: null, tagEdits: null, league: 42 }, 1);

    expect(migrated.boards).toEqual({});
    expect(migrated.tagEdits).toEqual(EMPTY_TAG_EDITS);
    expect(migrated.league).toBeNull();
    expect(migrated.lines).toEqual({});
    expect(migrated.pieces).toEqual({});
  });

  it("preserves existing object collections when present", () => {
    const line: Line = { id: "line1", fromId: "a", toId: "b", trigger: { kind: "always" } };
    const piece: Piece = { id: "piece1", name: "R3 block", kind: "block-play", tokens: [] };
    const lines = { [line.id]: line };
    const pieces = { [piece.id]: piece };
    const migrated = migratePersistedDraftState({ lines, pieces }, 4);

    expect(migrated.lines).toBe(lines);
    expect(migrated.pieces).toBe(pieces);
  });

  it("drops comps saved by version 2 and leaves the rest alone", () => {
    const migrated = migratePersistedDraftState({ boards: {}, league: "lec", comps: { c1: { id: "c1" } } }, 2);

    expect(migrated).not.toHaveProperty("comps");
    expect(migrated.league).toBe("lec");
  });

  it("moves version-2 tag edits from the placeholder ids to the new ones", () => {
    const tagEdits: TagEdits = {
      defs: { engage: { label: "Go button" }, global: { hidden: true }, "custom-lane-bully": { label: "Lane bully" } },
      added: { Rell: ["engage", "dash"], Draven: ["custom-lane-bully"] },
      removed: { Lulu: ["enchanter"] },
    };

    expect(migratePersistedDraftState({ tagEdits }, 2).tagEdits).toEqual({
      defs: { hard_engage: { label: "Go button" }, "custom-lane-bully": { label: "Lane bully" } },
      added: { Rell: ["hard_engage", "dash"], Draven: ["custom-lane-bully"] },
      removed: { Lulu: ["enabler"] },
    });
  });

  it("keeps the old Global tag as the coach's own, since it now covers two tags", () => {
    const tagEdits: TagEdits = { defs: {}, added: { Karthus: ["global"] }, removed: {} };

    expect(migratePersistedDraftState({ tagEdits }, 2).tagEdits).toEqual({
      defs: { "custom-global": { label: "Global" } },
      added: { Karthus: ["custom-global"] },
      removed: {},
    });
  });

  it("doesn't touch tag edits that are already on version 3", () => {
    const tagEdits: TagEdits = { defs: {}, added: { Rell: ["hard_engage"] }, removed: {} };

    expect(migratePersistedDraftState({ tagEdits }, 3).tagEdits).toBe(tagEdits);
  });

  it("renames the ends of lines saved before version 4, and keeps the rest of them", () => {
    const old = { id: "l1", fromBoardId: "a", toBoardId: "b", trigger: { kind: "picked", champion: "Azir" }, note: "Watch this" };

    expect(migratePersistedDraftState({ lines: { l1: old } }, 3).lines).toEqual({
      l1: { id: "l1", fromId: "a", toId: "b", trigger: { kind: "picked", champion: "Azir" }, note: "Watch this" },
    });
  });

  it("starts version 3 saves with an empty canvas and icon tags on", () => {
    expect(migratePersistedDraftState({}, 3)).toMatchObject({ tokens: {}, containers: {}, showIconTags: true });
  });

  it("includes all shared object collections in the persisted payload", () => {
    const line: Line = { id: "line1", fromId: "a", toId: "b", trigger: { kind: "always" } };
    const piece: Piece = { id: "piece1", name: "R3 block", kind: "block-play", tokens: [] };
    const state = {
      boards: {},
      tokens: {},
      containers: {},
      tagEdits: EMPTY_TAG_EDITS,
      league: null,
      showIconTags: false,
      lines: { [line.id]: line },
      pieces: { [piece.id]: piece },
      inkLinks: {},
    };

    expect(selectPersistedDraftState(state)).toEqual(state);
  });

  it("does not silently downgrade a future persisted version", () => {
    expect(() => migratePersistedDraftState({}, DRAFT_STORE_VERSION + 1)).toThrow(
      `Cannot migrate draft store version ${DRAFT_STORE_VERSION + 1} to version ${DRAFT_STORE_VERSION}.`,
    );
  });
});