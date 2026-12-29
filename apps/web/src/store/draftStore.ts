import type { Board, ChampionId, Container, InkLink, Line, Piece, Playbook, SeriesGamePlan, SeriesPlan, TagEdits, Token } from "@c9/model";
import { applyAction, branchesOf, clearBoard, setSketchAction, createTag, deleteTag, DRAFT_ORDER, EMPTY_TAG_EDITS, maxGames, renameTag, seriesLockouts, setChampionTag, setTagHidden, undoLast, withSeriesLocks } from "@c9/engine";
import { del, get, set } from "idb-keyval";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BUILT_IN_TAGS } from "../data/tags";
import { noteFailed, noteLoaded, noteSaved, noteSavedElsewhere } from "./saveStatus";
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
  /** The Planner's last refused or doubtful move in a game's draft. */
  gameMessage: { seriesId: string; gameNumber: number; kind: "error" | "warning"; text: string } | null;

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

  createSeries(input: Omit<SeriesPlan, "id" | "games">): SeriesPlan;
  updateSeries(id: string, changes: Partial<Omit<SeriesPlan, "id" | "games">>): void;
  deleteSeries(id: string): void;
  selectSeries(id: string | null): void;
  updateGame(seriesId: string, gameNumber: number, changes: Partial<Omit<SeriesGamePlan, "gameNumber">>): void;
  /** Enter the next step of a game's draft. `null` skips a ban. */
  playGame(seriesId: string, gameNumber: number, champion: ChampionId | null): boolean;
  undoGame(seriesId: string, gameNumber: number): void;
  /** Change a step already entered. Refused, with the reason, if it breaks a rule (a champion used twice, a Fearless-locked pick). */
  replaceGameStep(seriesId: string, gameNumber: number, step: number, champion: ChampionId | null): boolean;
  clearGame(seriesId: string, gameNumber: number): void;
  dismissGameMessage(): void;
  /** Make a playbook the plan for its game, replacing any earlier one. */
  createPlaybook(input: Omit<Playbook, "id">): Playbook;
  /** Save a series and its playbooks copied from a share (ids already fresh) and select it. */
  addCopiedSeries(series: SeriesPlan, playbooks: readonly Playbook[]): void;
  updatePlaybook(id: string, changes: Partial<Omit<Playbook, "id">>): void;
  deletePlaybook(id: string): void;
  /** Freeze the game's playbook for a live draft (or re-read it from the Lab). False if the game has no playbook. */
  startLive(seriesId: string, gameNumber: number): boolean;
  endLive(seriesId: string, gameNumber: number): void;
  /** A team's scouting note; empty text removes it. */
  setScoutNote(teamId: string, text: string): void;
  /** Merge into a game's review; a blank grade or note is removed. */
  setReview(seriesId: string, gameNumber: number, changes: { grade?: number | null; notes?: string }): void;
  /** Replace everything saved, from an export file. */
  importState(state: PersistedDraftState): void;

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

// A failed write is shown in the header (saveStatus) instead of being lost: the work stays in this
// tab, the next change tries again, and closing the tab asks first.
const idbStorage = createJSONStorage<PersistedDraftState>(() => ({
  getItem: async (name: string) => {
    try {
      const value = (await get<string>(name)) ?? null;
      lastSaved = value ?? "";
      noteLoaded();
      return value;
    } catch (err) {
      noteFailed(err);
      return null;
    }
  },
  setItem: async (name: string, value: string) => {
    if (value === lastSaved) return; // selecting a line and the like change nothing we save
    try {
      await set(name, value);
      lastSaved = value;
      noteSaved();
      otherTabs?.postMessage("saved");
    } catch (err) {
      noteFailed(err);
    }
  },
  removeItem: (name: string) => del(name),
}));

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Games 1..N for a format, keeping what earlier games hold. A game past the end is kept if a draft was entered. */
export function gamesFor(format: SeriesPlan["format"], games: readonly SeriesGamePlan[]): SeriesGamePlan[] {
  const max = maxGames(format);
  const out: SeriesGamePlan[] = [];
  for (let n = 1; n <= max; n += 1) out.push(games.find((g) => g.gameNumber === n) ?? { gameNumber: n });
  return [...out, ...games.filter((g) => g.gameNumber > max && (g.result?.actions.length ?? 0) > 0)];
}

function withoutPlaybook(g: SeriesGamePlan): Omit<SeriesGamePlan, "gameNumber" | "playbookId"> {
  const { gameNumber: _n, playbookId: _p, ...rest } = g;
  return rest;
}

function withGame(s: PersistedDraftState, seriesId: string, gameNumber: number, change: (g: SeriesGamePlan) => SeriesGamePlan) {
  const plan = s.seriesPlans[seriesId];
  if (!plan) return {};
  const games = plan.games.map((g) => (g.gameNumber === gameNumber ? change(g) : g));
  return { seriesPlans: { ...s.seriesPlans, [seriesId]: { ...plan, games } } };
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
      showIconTags: false,
      tab: "champions",
      selectedLineId: null,
      pinnedReading: null,
      comparing: [],
      seriesPlans: {},
      playbooks: {},
      selectedSeriesId: null,
      scoutNotes: {},
      gameMessage: null,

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

      createSeries(input) {
        const plan: SeriesPlan = { ...input, id: newId(), games: gamesFor(input.format, []) };
        setState((s) => ({ seriesPlans: { ...s.seriesPlans, [plan.id]: plan }, selectedSeriesId: plan.id }));
        return plan;
      },
      updateSeries(id, changes) {
        setState((s) => {
          const plan = s.seriesPlans[id];
          if (!plan) return s;
          const next = { ...plan, ...changes };
          next.games = gamesFor(next.format, plan.games);
          return { seriesPlans: { ...s.seriesPlans, [id]: next } };
        });
      },
      deleteSeries(id) {
        setState((s) => {
          if (!s.seriesPlans[id]) return s;
          const seriesPlans = { ...s.seriesPlans };
          delete seriesPlans[id];
          const playbooks = Object.fromEntries(Object.entries(s.playbooks).filter(([, p]) => p.seriesId !== id));
          return { seriesPlans, playbooks, selectedSeriesId: s.selectedSeriesId === id ? null : s.selectedSeriesId };
        });
      },
      selectSeries(id) {
        setState({ selectedSeriesId: id });
      },
      updateGame(seriesId, gameNumber, changes) {
        setState((s) => withGame(s, seriesId, gameNumber, (g) => ({ ...g, ...changes })));
      },
      playGame(seriesId, gameNumber, champion) {
        const plan = getState().seriesPlans[seriesId];
        const game = plan?.games.find((g) => g.gameNumber === gameNumber);
        const say = (kind: "error" | "warning", text: string) => setState({ gameMessage: { seriesId, gameNumber, kind, text } });
        if (!plan || !game) return false;
        if (!game.side || !game.drafter) {
          say("error", "Set our side and pick order for this game first.");
          return false;
        }
        const board: Board = {
          ...(game.result ?? { id: newId(), ourSide: game.side, ourDrafter: game.drafter, actions: [] }),
          lockedOut: seriesLockouts(plan, gameNumber).lockedOut,
        };
        const step = DRAFT_ORDER[board.actions.length];
        if (!step) {
          say("error", "This draft is complete. Undo or clear it to change it.");
          return false;
        }
        const res = applyAction(board, { step: step.step, drafter: step.drafter, type: step.type, champion });
        if (!res.ok) {
          say("error", res.error.message);
          return false;
        }
        const warning = res.warnings[0];
        setState((s) => ({
          ...withGame(s, seriesId, gameNumber, (g) => ({ ...g, result: res.board })),
          gameMessage: warning ? { seriesId, gameNumber, kind: "warning", text: `${warning.champion} is already locked by Fearless for both teams.` } : null,
        }));
        return true;
      },
      replaceGameStep(seriesId, gameNumber, step, champion) {
        const plan = getState().seriesPlans[seriesId];
        const game = plan?.games.find((g) => g.gameNumber === gameNumber);
        const say = (text: string) => setState({ gameMessage: { seriesId, gameNumber, kind: "error", text } });
        const slot = DRAFT_ORDER[step - 1];
        if (!plan || !game?.result || !slot || !game.result.actions.some((a) => a.step === step)) return false;
        const board: Board = { ...game.result, lockedOut: seriesLockouts(plan, gameNumber).lockedOut };
        const res = setSketchAction(board, { step, drafter: slot.drafter, type: slot.type, champion });
        if (!res.ok) {
          say(res.error.message);
          return false;
        }
        setState((s) => ({ ...withGame(s, seriesId, gameNumber, (g) => ({ ...g, result: res.board })), gameMessage: null }));
        return true;
      },
      undoGame(seriesId, gameNumber) {
        setState((s) => ({ ...withGame(s, seriesId, gameNumber, (g) => (g.result ? { ...g, result: undoLast(g.result) } : g)), gameMessage: null }));
      },
      clearGame(seriesId, gameNumber) {
        setState((s) => ({ ...withGame(s, seriesId, gameNumber, (g) => (g.result ? { ...g, result: clearBoard(g.result) } : g)), gameMessage: null }));
      },
      dismissGameMessage() {
        setState({ gameMessage: null });
      },
      addCopiedSeries(series, playbooks) {
        setState((s) => ({
          seriesPlans: { ...s.seriesPlans, [series.id]: series },
          playbooks: { ...s.playbooks, ...Object.fromEntries(playbooks.map((p) => [p.id, p])) },
          selectedSeriesId: series.id,
        }));
      },
      createPlaybook(input) {
        const playbook: Playbook = { ...input, id: newId() };
        setState((s) => {
          const old = s.seriesPlans[input.seriesId]?.games.find((g) => g.gameNumber === input.gameNumber)?.playbookId;
          const playbooks = { ...s.playbooks, [playbook.id]: playbook };
          if (old) delete playbooks[old];
          return { ...withGame(s, input.seriesId, input.gameNumber, (g) => ({ ...g, playbookId: playbook.id })), playbooks };
        });
        return playbook;
      },
      updatePlaybook(id, changes) {
        setState((s) => {
          const p = s.playbooks[id];
          return p ? { playbooks: { ...s.playbooks, [id]: { ...p, ...changes } } } : s;
        });
      },
      deletePlaybook(id) {
        setState((s) => {
          const p = s.playbooks[id];
          if (!p) return s;
          const playbooks = { ...s.playbooks };
          delete playbooks[id];
          return { ...withGame(s, p.seriesId, p.gameNumber, (g) => (g.playbookId === id ? { gameNumber: g.gameNumber, ...withoutPlaybook(g) } : g)), playbooks };
        });
      },
      startLive(seriesId, gameNumber) {
        const s = getState();
        const plan = s.seriesPlans[seriesId];
        const game = plan?.games.find((g) => g.gameNumber === gameNumber);
        const playbook = game?.playbookId ? s.playbooks[game.playbookId] : undefined;
        if (!plan || !game || !playbook) return false;
        const lab = withSeriesLocks({ tokens: s.tokens, containers: s.containers, lines: s.lines }, plan, gameNumber);
        const branches = branchesOf(lab, playbook);
        const names = Object.fromEntries(branches.map((b) => [b.id, s.containers[b.id]?.name ?? "Untitled"]));
        setState((st) => withGame(st, seriesId, gameNumber, (g) => ({ ...g, live: { playbookId: playbook.id, branches, names, frozenAt: new Date().toISOString() } })));
        return true;
      },
      endLive(seriesId, gameNumber) {
        setState((st) =>
          withGame(st, seriesId, gameNumber, (g) => {
            const { live, ...rest } = g;
            // A finished draft keeps the plan it was played against, so the review reads the same plan.
            const finished = (g.result?.actions.length ?? 0) === DRAFT_ORDER.length;
            return live && finished ? { ...rest, played: live } : rest;
          }),
        );
      },
      setReview(seriesId, gameNumber, changes) {
        setState((s) =>
          withGame(s, seriesId, gameNumber, (g) => {
            const next = { ...g.review };
            if (changes.grade === null) delete next.grade;
            else if (changes.grade !== undefined) next.grade = Math.max(0, Math.min(100, Math.round(changes.grade)));
            if (changes.notes !== undefined) {
              if (changes.notes === "") delete next.notes;
              else next.notes = changes.notes;
            }
            const { review: _old, ...rest } = g;
            return Object.keys(next).length > 0 ? { ...rest, review: next } : rest;
          }),
        );
      },
      setScoutNote(teamId, text) {
        setState((s) => {
          const scoutNotes = { ...s.scoutNotes };
          if (text.trim()) scoutNotes[teamId] = text;
          else delete scoutNotes[teamId];
          return { scoutNotes };
        });
      },
      importState(state) {
        setState({ ...state, selectedLineId: null, pinnedReading: null, comparing: [], gameMessage: null });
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

if (otherTabs)
  otherTabs.onmessage = () => {
    noteSavedElsewhere();
    void useDraftStore.persist.rehydrate();
  };
