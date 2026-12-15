import type { Board, Comp, Line, Piece, TagEdits } from "@c9/model";
import { EMPTY_TAG_EDITS } from "@c9/engine";

export interface PersistedDraftState {
  boards: Record<string, Board>;
  tagEdits: TagEdits;
  league: string | null;
  lines: Record<string, Line>;
  comps: Record<string, Comp>;
  pieces: Record<string, Piece>;
}

export const DRAFT_STORE_VERSION = 2;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

export function selectPersistedDraftState(state: PersistedDraftState): PersistedDraftState {
  return {
    boards: state.boards,
    tagEdits: state.tagEdits,
    league: state.league,
    lines: state.lines,
    comps: state.comps,
    pieces: state.pieces,
  };
}

export function migratePersistedDraftState(value: unknown, version: number): PersistedDraftState {
  if (version > DRAFT_STORE_VERSION) {
    throw new Error(`Cannot migrate draft store version ${version} to version ${DRAFT_STORE_VERSION}.`);
  }

  const state = asRecord(value);
  const persistedTagEdits = state.tagEdits;
  const tagEdits =
    isRecord(persistedTagEdits) &&
    isRecord(persistedTagEdits.defs) &&
    isRecord(persistedTagEdits.added) &&
    isRecord(persistedTagEdits.removed)
      ? (persistedTagEdits as unknown as TagEdits)
      : EMPTY_TAG_EDITS;

  return {
    ...state,
    boards: asRecord(state.boards) as Record<string, Board>,
    tagEdits,
    league: typeof state.league === "string" ? state.league : null,
    lines: asRecord(state.lines) as Record<string, Line>,
    comps: asRecord(state.comps) as Record<string, Comp>,
    pieces: asRecord(state.pieces) as Record<string, Piece>,
  };
}