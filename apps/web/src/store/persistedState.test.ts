import { describe, expect, it } from "vitest";
import type { Board, Line, Piece, TagEdits } from "@c9/model";
import { EMPTY_TAG_EDITS } from "@c9/engine";
import { DRAFT_STORE_VERSION, fromExportFile, migratePersistedDraftState, selectPersistedDraftState, toExportFile } from "./persistedState";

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
      seriesPlans: {},
      playbooks: {},
      selectedSeriesId: null,
      scoutNotes: {},
    };

    expect(selectPersistedDraftState(state)).toEqual(state);
  });

  it("does not silently downgrade a future persisted version", () => {
    expect(() => migratePersistedDraftState({}, DRAFT_STORE_VERSION + 1)).toThrow(
      `Cannot migrate draft store version ${DRAFT_STORE_VERSION + 1} to version ${DRAFT_STORE_VERSION}.`,
    );
  });
});

describe("version 5: series and playbooks", () => {
  it("opens a version-4 save with its Lab data intact and no series", () => {
    const containers = { c1: { id: "c1", name: "Opening", enabled: true, lockedOut: { us: [], them: [] } } };
    const migrated = migratePersistedDraftState({ containers, league: "lcs", showIconTags: false }, 4);
    expect(migrated.containers).toBe(containers);
    expect(migrated.showIconTags).toBe(false);
    expect(migrated.seriesPlans).toEqual({});
    expect(migrated.playbooks).toEqual({});
    expect(migrated.selectedSeriesId).toBeNull();
  });

  it("round-trips through an export file", () => {
    const state = migratePersistedDraftState(
      {
        seriesPlans: { s1: { id: "s1", ourTeamId: "47351", opponentTeamId: "47363", format: "bo3", fearless: "full", games: [{ gameNumber: 1, outcome: "win" }] } },
        playbooks: { p1: { id: "p1", name: "G2", seriesId: "s1", gameNumber: 2, rootContainerId: "c1", mainLine: ["c1"] } },
        selectedSeriesId: "s1",
      },
      DRAFT_STORE_VERSION,
    );
    const text = JSON.stringify(toExportFile(state, { shapes: 1 }, "2026-12-21T00:00:00Z"));
    const back = fromExportFile(text);
    expect(back.state).toEqual(state);
    expect(back.canvas).toEqual({ shapes: 1 });
  });

  it("migrates an older export and refuses files that aren't exports", () => {
    const old = JSON.stringify({ app: "draftgraph", version: 4, savedAt: "", state: { league: "lec" } });
    expect(fromExportFile(old).state.seriesPlans).toEqual({});
    expect(() => fromExportFile("not json")).toThrow(/isn't JSON/);
    expect(() => fromExportFile(JSON.stringify({ hello: 1 }))).toThrow(/isn't a DraftGraph export/);
    expect(() => fromExportFile(JSON.stringify({ app: "draftgraph", version: 99, state: {} }))).toThrow(/newer/);
  });
});

describe("version 6: live copies", () => {
  it("opens a version-5 save unchanged", () => {
    const seriesPlans = { s1: { id: "s1", ourTeamId: "a", opponentTeamId: "b", format: "bo3", fearless: "full", games: [{ gameNumber: 1 }] } };
    expect(migratePersistedDraftState({ seriesPlans }, 5).seriesPlans).toBe(seriesPlans);
  });
});

describe("checked migration", () => {
  it("renames line ends and drops a line that has lost one, instead of keeping it broken", () => {
    const lines = {
      ok: { id: "ok", fromBoardId: "a", toBoardId: "b", trigger: { kind: "always" } },
      broken: { id: "broken", fromBoardId: "a", trigger: { kind: "always" } },
    };
    const migrated = migratePersistedDraftState({ lines }, 3);
    expect(migrated.lines).toEqual({ ok: { id: "ok", fromId: "a", toId: "b", trigger: { kind: "always" } } });
  });

  it("keeps tag edits only when they have all three parts", () => {
    expect(migratePersistedDraftState({ tagEdits: { defs: {}, added: {} } }, 6).tagEdits).toEqual({ defs: {}, added: {}, removed: {} });
  });
});

describe("scouting notes", () => {
  it("opens a version-6 save with no notes, and keeps only text notes", () => {
    expect(migratePersistedDraftState({ league: "lcs" }, 6).scoutNotes).toEqual({});
    expect(migratePersistedDraftState({ scoutNotes: { tl: "Bans Azir on blue", bad: 3 } }, 7).scoutNotes).toEqual({ tl: "Bans Azir on blue" });
  });
});

describe("game reviews", () => {
  const plan = (review: unknown) => ({ s1: { id: "s1", games: [{ gameNumber: 1, review }, { gameNumber: 2 }] } });
  it("opens a version-7 save unchanged", () => {
    const old = { s1: { id: "s1", games: [{ gameNumber: 1, outcome: "win" }] } };
    expect(migratePersistedDraftState({ seriesPlans: old }, 7).seriesPlans).toEqual(old);
  });
  it("keeps a valid grade and notes, and drops a grade that isn't 0-100", () => {
    expect(migratePersistedDraftState({ seriesPlans: plan({ grade: 55, notes: "Won lane phase" }) }, 8).seriesPlans.s1?.games[0]?.review).toEqual({ grade: 55, notes: "Won lane phase" });
    expect(migratePersistedDraftState({ seriesPlans: plan({ grade: 140, notes: "x" }) }, 8).seriesPlans.s1?.games[0]?.review).toEqual({ notes: "x" });
    expect(migratePersistedDraftState({ seriesPlans: plan({ grade: "55" }) }, 8).seriesPlans.s1?.games[0]).toEqual({ gameNumber: 1 });
  });
});
