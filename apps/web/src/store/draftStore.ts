import type { Board, BoardMode, ChampionId, Comp, DraftAction, Drafter, Line, Piece, Role, Side, TagEdits } from "@c9/model";
import {
  applyAction,
  clearBoard,
  createTag,
  deleteTag,
  DRAFT_ORDER,
  EMPTY_TAG_EDITS,
  NO_LOCKOUTS,
  removeSketchAction,
  renameTag,
  setSketchAction,
  setChampionTag,
  setTagHidden,
  undoLast,
} from "@c9/engine";
import { del, get, set } from "idb-keyval";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BUILT_IN_TAGS } from "../data/tags";
import { DRAFT_STORE_VERSION, migratePersistedDraftState, selectPersistedDraftState } from "./persistedState";

// The shared store: every plan object lives here by id. Canvas shapes hold only an id and
// read from this store, so the Lab and (later) the Planner stay in sync.

export interface BoardMessage {
  boardId: string;
  text: string;
  kind: "error" | "warning";
}

export interface SelectedDraftSlot {
  boardId: string;
  step: number;
}

interface DraftState {
  boards: Record<string, Board>;
  lines: Record<string, Line>;
  comps: Record<string, Comp>;
  pieces: Record<string, Piece>;
  selectedBoardId: string | null;
  selectedDraftSlot: SelectedDraftSlot | null;
  selectedLineId: string | null;
  message: BoardMessage | null;
  tagEdits: TagEdits;
  league: string | null;

  createBoard(opts: { ourSide: Side; ourDrafter: Drafter; name?: string }): Board;
  selectBoard(id: string | null): void;
  selectDraftSlot(boardId: string, step: number): void;
  selectLine(id: string | null): void;
  setBoardMode(boardId: string, mode: BoardMode): void;
  /** Fill the selected board's next step. `null` skips a ban. */
  play(champion: ChampionId | null, boardId?: string, role?: Role): boolean;
  removeDraftAction(boardId: string, step: number): void;
  undo(boardId: string): void;
  clear(boardId: string): void;
  dismissMessage(): void;
  setLeague(slug: string): void;

  createLine(line: Omit<Line, "id">): Line;
  upsertLines(lines: readonly Line[]): void;
  updateLine(id: string, changes: Partial<Omit<Line, "id">>): void;
  deleteLine(id: string): void;
  createComp(comp: Omit<Comp, "id">): Comp;
  updateComp(id: string, changes: Partial<Omit<Comp, "id">>): void;
  deleteComp(id: string): void;
  createPiece(piece: Omit<Piece, "id">): Piece;
  updatePiece(id: string, changes: Partial<Omit<Piece, "id">>): void;
  deletePiece(id: string): void;

  renameTag(id: string, label: string): void;
  setTagHidden(id: string, hidden: boolean): void;
  createTag(label: string): string;
  deleteTag(id: string): void;
  setChampionTag(champion: ChampionId, id: string, on: boolean, hasByDefault: boolean): void;
  resetTags(): void;
}

const idbStorage = createJSONStorage<ReturnType<typeof selectPersistedDraftState>>(() => ({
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
  persist<DraftState, [], [], ReturnType<typeof selectPersistedDraftState>>(
    (setState, getState) => ({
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

      createBoard({ ourSide, ourDrafter, name }) {
        const board: Board = { id: newId(), ourSide, ourDrafter, mode: "sequential", actions: [], lockedOut: NO_LOCKOUTS };
        if (name) board.name = name;
        setState((s) => ({
          boards: { ...s.boards, [board.id]: board },
          selectedBoardId: board.id,
          selectedDraftSlot: null,
          selectedLineId: null,
        }));
        return board;
      },

      selectBoard(id) {
        setState({ selectedBoardId: id, selectedDraftSlot: null, selectedLineId: null });
      },

      selectDraftSlot(boardId, step) {
        setState((s) =>
          s.boards[boardId] && DRAFT_ORDER[step - 1]
            ? { selectedBoardId: boardId, selectedDraftSlot: { boardId, step } }
            : s,
        );
      },

      selectLine(id) {
        setState((s) => (s.selectedLineId === id ? s : { selectedLineId: id }));
      },

      setBoardMode(boardId, mode) {
        setState((s) => {
          const board = s.boards[boardId];
          return board
            ? {
                boards: { ...s.boards, [boardId]: { ...board, mode } },
                selectedDraftSlot: s.selectedDraftSlot?.boardId === boardId ? null : s.selectedDraftSlot,
              }
            : s;
        });
      },

      play(champion, boardId, role) {
        const state = getState();
        const id = boardId ?? state.selectedBoardId;
        const board = id ? state.boards[id] : undefined;
        if (!id || !board) {
          setState({ message: { boardId: "", kind: "error", text: "Select a board on the canvas first." } });
          return false;
        }
        const selectedStep =
          board.mode === "sketch" && state.selectedDraftSlot?.boardId === id ? state.selectedDraftSlot.step : undefined;
        const step = selectedStep
          ? DRAFT_ORDER[selectedStep - 1]
          : DRAFT_ORDER.find((draftStep) => !board.actions.some((action) => action.step === draftStep.step));
        if (!step) {
          setState({ message: { boardId: id, kind: "error", text: "This draft is complete. Undo or clear it to change it." } });
          return false;
        }
        const existing = board.actions.find((action) => action.step === step.step);
        const assignedRole = role ?? existing?.role;
        const action: DraftAction = {
          step: step.step,
          drafter: step.drafter,
          type: step.type,
          champion,
          ...(step.type === "pick" && assignedRole ? { role: assignedRole } : {}),
        };
        const res = board.mode === "sketch" ? setSketchAction(board, action) : applyAction(board, action);
        if (!res.ok) {
          setState({ message: { boardId: id, kind: "error", text: res.error.message } });
          return false;
        }
        const warning = res.warnings[0];
        setState((s) => ({
          boards: { ...s.boards, [id]: res.board },
          selectedDraftSlot: s.selectedDraftSlot?.boardId === id ? null : s.selectedDraftSlot,
          message: warning
            ? { boardId: id, kind: "warning", text: `${warning.champion} is already locked out for both teams.` }
            : null,
        }));
        return true;
      },

      undo(boardId) {
        setState((s) => {
          const b = s.boards[boardId];
          return b
            ? {
                boards: { ...s.boards, [boardId]: undoLast(b) },
                selectedDraftSlot: s.selectedDraftSlot?.boardId === boardId ? null : s.selectedDraftSlot,
                message: null,
              }
            : s;
        });
      },

      clear(boardId) {
        setState((s) => {
          const b = s.boards[boardId];
          return b
            ? {
                boards: { ...s.boards, [boardId]: clearBoard(b) },
                selectedDraftSlot: s.selectedDraftSlot?.boardId === boardId ? null : s.selectedDraftSlot,
                message: null,
              }
            : s;
        });
      },

      removeDraftAction(boardId, step) {
        setState((s) => {
          const board = s.boards[boardId];
          return board
            ? { boards: { ...s.boards, [boardId]: removeSketchAction(board, step) }, message: null }
            : s;
        });
      },

      dismissMessage() {
        setState({ message: null });
      },

      setLeague(slug) {
        setState({ league: slug });
      },

      createLine(input) {
        const line: Line = { ...input, id: newId() };
        setState((s) => ({ lines: { ...s.lines, [line.id]: line } }));
        return line;
      },
      upsertLines(lines) {
        if (lines.length === 0) return;
        setState((s) => ({ lines: { ...s.lines, ...Object.fromEntries(lines.map((line) => [line.id, line])) } }));
      },
      updateLine(id, changes) {
        setState((s) => {
          const line = s.lines[id];
          return line ? { lines: { ...s.lines, [id]: { ...line, ...changes } } } : s;
        });
      },
      deleteLine(id) {
        setState((s) => {
          if (!s.lines[id]) return s;
          const lines = { ...s.lines };
          delete lines[id];
          return { lines, selectedLineId: s.selectedLineId === id ? null : s.selectedLineId };
        });
      },
      createComp(input) {
        const comp: Comp = { ...input, id: newId() };
        setState((s) => ({ comps: { ...s.comps, [comp.id]: comp } }));
        return comp;
      },
      updateComp(id, changes) {
        setState((s) => {
          const comp = s.comps[id];
          return comp ? { comps: { ...s.comps, [id]: { ...comp, ...changes } } } : s;
        });
      },
      deleteComp(id) {
        setState((s) => {
          if (!s.comps[id]) return s;
          const comps = { ...s.comps };
          delete comps[id];
          return { comps };
        });
      },
      createPiece(input) {
        const piece: Piece = { ...input, id: newId() };
        setState((s) => ({ pieces: { ...s.pieces, [piece.id]: piece } }));
        return piece;
      },
      updatePiece(id, changes) {
        setState((s) => {
          const piece = s.pieces[id];
          return piece ? { pieces: { ...s.pieces, [id]: { ...piece, ...changes } } } : s;
        });
      },
      deletePiece(id) {
        setState((s) => {
          if (!s.pieces[id]) return s;
          const pieces = { ...s.pieces };
          delete pieces[id];
          return { pieces };
        });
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
      version: DRAFT_STORE_VERSION,
      storage: idbStorage,
      partialize: selectPersistedDraftState,
      migrate: migratePersistedDraftState,
    },
  ),
);
