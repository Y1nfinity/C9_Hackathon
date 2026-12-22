import type { Board, ChampionId, Drafter, Side, TagEdits } from "@c9/model";
import {
  applyAction,
  clearBoard,
  createTag,
  deleteTag,
  DRAFT_ORDER,
  EMPTY_TAG_EDITS,
  NO_LOCKOUTS,
  renameTag,
  setChampionTag,
  setTagHidden,
  undoLast,
} from "@c9/engine";
import { del, get, set } from "idb-keyval";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BUILT_IN_TAGS } from "../data/tags";

// The shared store: every plan object lives here by id. Canvas shapes hold only an id and
// read from this store, so the Lab and (later) the Planner stay in sync.

export interface BoardMessage {
  boardId: string;
  text: string;
  kind: "error" | "warning";
}

interface DraftState {
  boards: Record<string, Board>;
  selectedBoardId: string | null;
  message: BoardMessage | null;
  tagEdits: TagEdits;
  league: string | null;

  createBoard(opts: { ourSide: Side; ourDrafter: Drafter; name?: string }): Board;
  selectBoard(id: string | null): void;
  /** Fill the selected board's next step. `null` skips a ban. */
  play(champion: ChampionId | null, boardId?: string): boolean;
  undo(boardId: string): void;
  clear(boardId: string): void;
  dismissMessage(): void;
  setLeague(slug: string): void;

  renameTag(id: string, label: string): void;
  setTagHidden(id: string, hidden: boolean): void;
  createTag(label: string): string;
  deleteTag(id: string): void;
  setChampionTag(champion: ChampionId, id: string, on: boolean, hasByDefault: boolean): void;
  resetTags(): void;
}

const idbStorage = createJSONStorage(() => ({
  getItem: async (name: string) => (await get<string>(name)) ?? null,
  setItem: (name: string, value: string) => set(name, value),
  removeItem: (name: string) => del(name),
}));

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `b-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export const useDraftStore = create<DraftState>()(
  persist(
    (setState, getState) => ({
      boards: {},
      selectedBoardId: null,
      message: null,
      tagEdits: EMPTY_TAG_EDITS,
      league: null,

      createBoard({ ourSide, ourDrafter, name }) {
        const board: Board = { id: newId(), ourSide, ourDrafter, actions: [], lockedOut: NO_LOCKOUTS };
        if (name) board.name = name;
        setState((s) => ({ boards: { ...s.boards, [board.id]: board }, selectedBoardId: board.id }));
        return board;
      },

      selectBoard(id) {
        setState({ selectedBoardId: id });
      },

      play(champion, boardId) {
        const id = boardId ?? getState().selectedBoardId;
        const board = id ? getState().boards[id] : undefined;
        if (!id || !board) {
          setState({ message: { boardId: "", kind: "error", text: "Select a board on the canvas first." } });
          return false;
        }
        const step = DRAFT_ORDER[board.actions.length];
        if (!step) {
          setState({ message: { boardId: id, kind: "error", text: "This draft is complete. Undo or clear it to change it." } });
          return false;
        }
        const res = applyAction(board, { step: step.step, drafter: step.drafter, type: step.type, champion });
        if (!res.ok) {
          setState({ message: { boardId: id, kind: "error", text: res.error.message } });
          return false;
        }
        const warning = res.warnings[0];
        setState((s) => ({
          boards: { ...s.boards, [id]: res.board },
          message: warning
            ? { boardId: id, kind: "warning", text: `${warning.champion} is already locked out for both teams.` }
            : null,
        }));
        return true;
      },

      undo(boardId) {
        setState((s) => {
          const b = s.boards[boardId];
          return b ? { boards: { ...s.boards, [boardId]: undoLast(b) }, message: null } : s;
        });
      },

      clear(boardId) {
        setState((s) => {
          const b = s.boards[boardId];
          return b ? { boards: { ...s.boards, [boardId]: clearBoard(b) }, message: null } : s;
        });
      },

      dismissMessage() {
        setState({ message: null });
      },

      setLeague(slug) {
        setState({ league: slug });
      },

      renameTag(id, label) {
        setState((s) => ({ tagEdits: renameTag(s.tagEdits, id, label) }));
      },
      setTagHidden(id, hidden) {
        setState((s) => ({ tagEdits: setTagHidden(s.tagEdits, id, hidden) }));
      },
      createTag(label) {
        const { edits, id } = createTag(getState().tagEdits, label);
        setState({ tagEdits: edits });
        return id;
      },
      deleteTag(id) {
        setState((s) => ({ tagEdits: deleteTag(s.tagEdits, id, BUILT_IN_TAGS) }));
      },
      setChampionTag(champion, id, on, hasByDefault) {
        setState((s) => ({ tagEdits: setChampionTag(s.tagEdits, champion, id, on, hasByDefault) }));
      },
      resetTags() {
        setState({ tagEdits: EMPTY_TAG_EDITS });
      },
    }),
    {
      name: "draftgraph-store",
      version: 1,
      storage: idbStorage,
      partialize: (s) => ({ boards: s.boards, tagEdits: s.tagEdits, league: s.league }),
    },
  ),
);
