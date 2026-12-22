import type { Board, ChampionId, Container, InkLink, Line, Piece, TagEdits, Token } from "@c9/model";
import { createTag, deleteTag, EMPTY_TAG_EDITS, renameTag, setChampionTag, setTagHidden } from "@c9/engine";
import { del, get, set } from "idb-keyval";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BUILT_IN_TAGS } from "../data/tags";
import { DRAFT_STORE_VERSION, migratePersistedDraftState, type PersistedDraftState, selectPersistedDraftState } from "./persistedState";

// The shared store: every plan object lives here by id. Canvas shapes hold only an id and
// read from this store, so the Lab and (later) the Planner stay in sync.

/** The records the canvas sync may change. */
export type LabRecords = Pick<PersistedDraftState, "tokens" | "containers" | "lines">;

export type LabTab = "champions" | "reading" | "pieces" | "tags";

interface DraftState extends PersistedDraftState {
  // Not saved: what the side panel is showing.
  tab: LabTab;
  selectedLineId: string | null;
  /** Keeps a reading open after a click in it selected icons elsewhere, until the selection changes. */
  pinnedReading: { containerId: string; selection: string } | null;
  /** Containers laid side by side. Fewer than two means none. */
  comparing: string[];

  setTab(tab: LabTab): void;
  pinReading(containerId: string, selection: string): void;
  compare(containerIds: string[]): void;
  selectLine(id: string | null): void;
  setLeague(slug: string): void;
  setShowIconTags(show: boolean): void;

  /** Replace whole collections. Only the canvas code in lab/ should call this. */
  applyLab(changes: Partial<LabRecords>): void;
  putTokens(tokens: readonly Token[]): void;
  putContainer(container: Container): void;
  putLine(line: Line): void;
  putBoard(board: Board): void;
  setInkLinks(links: Record<string, InkLink>): void;

  updateLine(id: string, changes: Partial<Omit<Line, "id">>): void;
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

const STORE_NAME = "draftgraph-store";

// tldraw already shares the canvas between browser tabs. Without this, a second tab would keep
// an old copy of the store and overwrite newer labels the next time it saved.
const otherTabs = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(STORE_NAME);

let lastSaved = "";

const idbStorage = createJSONStorage<PersistedDraftState>(() => ({
  getItem: async (name: string) => {
    const value = (await get<string>(name)) ?? null;
    lastSaved = value ?? "";
    return value;
  },
  setItem: async (name: string, value: string) => {
    if (value === lastSaved) return; // selecting a line and the like change nothing we save
    lastSaved = value;
    await set(name, value);
    otherTabs?.postMessage("saved");
  },
  removeItem: (name: string) => del(name),
}));

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export const useDraftStore = create<DraftState>()(
  persist<DraftState, [], [], PersistedDraftState>(
    (setState, getState) => ({
      boards: {} as Record<string, Board>,
      tokens: {},
      containers: {},
      lines: {},
      pieces: {},
      inkLinks: {},
      tagEdits: EMPTY_TAG_EDITS,
      league: null,
      showIconTags: true,
      tab: "champions",
      selectedLineId: null,
      pinnedReading: null,
      comparing: [],

      setTab(tab) {
        setState({ tab });
      },
      pinReading(containerId, selection) {
        setState({ pinnedReading: { containerId, selection } });
      },
      compare(containerIds) {
        setState({ comparing: containerIds });
      },
      selectLine(id) {
        setState((s) => (s.selectedLineId === id ? s : { selectedLineId: id }));
      },
      setLeague(slug) {
        setState({ league: slug });
      },
      setShowIconTags(show) {
        setState({ showIconTags: show });
      },

      applyLab(changes) {
        setState(changes);
      },
      putTokens(tokens) {
        setState((s) => ({ tokens: { ...s.tokens, ...Object.fromEntries(tokens.map((t) => [t.id, t])) } }));
      },
      putContainer(container) {
        setState((s) => ({ containers: { ...s.containers, [container.id]: container } }));
      },
      putLine(line) {
        setState((s) => ({ lines: { ...s.lines, [line.id]: line } }));
      },
      putBoard(board) {
        setState((s) => ({ boards: { ...s.boards, [board.id]: board } }));
      },
      setInkLinks(inkLinks) {
        setState({ inkLinks });
      },

      updateLine(id, changes) {
        setState((s) => {
          const line = s.lines[id];
          return line ? { lines: { ...s.lines, [id]: { ...line, ...changes } } } : s;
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
      name: STORE_NAME,
      version: DRAFT_STORE_VERSION,
      storage: idbStorage,
      partialize: selectPersistedDraftState,
      migrate: migratePersistedDraftState,
    },
  ),
);

if (otherTabs) otherTabs.onmessage = () => void useDraftStore.persist.rehydrate();
