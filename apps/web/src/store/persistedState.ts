import type { Board, Container, GameReviewNotes, InkLink, Line, Piece, Playbook, SeriesPlan, TagEdits, Token } from "@c9/model";
import { EMPTY_TAG_EDITS } from "@c9/engine";

export interface PersistedDraftState {
  /** Drafts laid out by slot. Read-only in the Lab. */
  boards: Record<string, Board>;
  tagEdits: TagEdits;
  league: string | null;
  tokens: Record<string, Token>;
  containers: Record<string, Container>;
  lines: Record<string, Line>;
  pieces: Record<string, Piece>;
  /** Pen strokes that touch two or more tokens, worked out from the canvas. */
  inkLinks: Record<string, InkLink>;
  /** Show core kit tags under the icons on the canvas. */
  showIconTags: boolean;
  /** Planner: series and the playbooks promoted into them. Added in version 5. */
  seriesPlans: Record<string, SeriesPlan>;
  playbooks: Record<string, Playbook>;
  selectedSeriesId: string | null;
  /** Scouting notes by team id. Added in version 7. */
  scoutNotes: Record<string, string>;
}

// Version 6 added SeriesGamePlan.live, 7 scoutNotes and 8 SeriesGamePlan.review and .played; none needs
// converting, but reviews are checked on the way in (a grade must be a number from 0 to 100).
export const DRAFT_STORE_VERSION = 8;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function isTagEdits(value: unknown): value is TagEdits {
  return isRecord(value) && isRecord(value.defs) && isRecord(value.added) && isRecord(value.removed);
}

export function selectPersistedDraftState(state: PersistedDraftState): PersistedDraftState {
  return {
    boards: state.boards,
    tagEdits: state.tagEdits,
    league: state.league,
    tokens: state.tokens,
    containers: state.containers,
    lines: state.lines,
    pieces: state.pieces,
    inkLinks: state.inkLinks,
    showIconTags: state.showIconTags,
    seriesPlans: state.seriesPlans,
    playbooks: state.playbooks,
    selectedSeriesId: state.selectedSeriesId,
    scoutNotes: state.scoutNotes,
  };
}

// Version 3 replaced the 11 placeholder kit tags. These five changed id; the rest kept theirs.
const RENAMED_TAGS: Record<string, string> = {
  engage: "hard_engage",
  enchanter: "enabler",
  splitpush: "split_push",
  early: "early_game",
  // "Global" is now two tags, so we can't tell which one was meant. Keep it as the coach's own tag.
  global: "custom-global",
};

/** Carry the coach's tag edits over to the new ids. */
function renamePlaceholderTags(edits: TagEdits): TagEdits {
  const rename = (id: string) => RENAMED_TAGS[id] ?? id;
  const renameLists = (lists: TagEdits["added"]) =>
    Object.fromEntries(Object.entries(lists).map(([champion, ids]) => [champion, [...new Set(ids.map(rename))]]));

  const defs = Object.fromEntries(Object.entries(edits.defs).map(([id, def]) => [rename(id), def]));
  const added = renameLists(edits.added);
  if (Object.values(added).some((ids) => ids.includes("custom-global"))) {
    defs["custom-global"] = { label: "Global", ...defs["custom-global"] };
  } else {
    delete defs["custom-global"];
  }
  return { defs, added, removed: renameLists(edits.removed) };
}

/** Version 4 renamed a line's fromBoardId and toBoardId, since lines now join containers too. */
function renameLineEnds(lines: Record<string, unknown>): Record<string, Line> {
  const out: Record<string, Line> = {};
  for (const [id, value] of Object.entries(lines)) {
    const { fromBoardId, toBoardId, ...rest } = asRecord(value);
    // A line without both ends can't be drawn or read; leave it out rather than keep a broken one.
    if (typeof fromBoardId !== "string" || typeof toBoardId !== "string" || !isRecord(rest.trigger)) continue;
    out[id] = { ...(rest as Omit<Line, "fromId" | "toId">), fromId: fromBoardId, toId: toBoardId };
  }
  return out;
}

function cleanReview(review: unknown): GameReviewNotes | undefined {
  const r = asRecord(review);
  const grade = typeof r.grade === "number" && r.grade >= 0 && r.grade <= 100 ? Math.round(r.grade) : undefined;
  const notes = typeof r.notes === "string" && r.notes !== "" ? r.notes : undefined;
  return grade === undefined && notes === undefined ? undefined : { ...(grade !== undefined ? { grade } : {}), ...(notes ? { notes } : {}) };
}

function cleanReviews(plans: Record<string, SeriesPlan>): Record<string, SeriesPlan> {
  const hasReview = (plan: SeriesPlan) => Array.isArray(plan?.games) && plan.games.some((g) => g && "review" in g);
  if (!Object.values(plans).some(hasReview)) return plans;
  const out: Record<string, SeriesPlan> = {};
  for (const [id, plan] of Object.entries(plans)) {
    if (!hasReview(plan)) {
      out[id] = plan;
      continue;
    }
    out[id] = {
      ...plan,
      games: plan.games.map((g) => {
        if (!("review" in g)) return g;
        const { review, ...rest } = g;
        const clean = cleanReview(review);
        return clean ? { ...rest, review: clean } : rest;
      }),
    };
  }
  return out;
}

export function migratePersistedDraftState(value: unknown, version: number): PersistedDraftState {
  if (version > DRAFT_STORE_VERSION) {
    throw new Error(`Cannot migrate draft store version ${version} to version ${DRAFT_STORE_VERSION}.`);
  }

  const state = asRecord(value);
  const tagEdits = isTagEdits(state.tagEdits) ? state.tagEdits : EMPTY_TAG_EDITS;

  return {
    boards: asRecord(state.boards) as Record<string, Board>,
    tagEdits: version < 3 ? renamePlaceholderTags(tagEdits) : tagEdits,
    league: typeof state.league === "string" ? state.league : null,
    tokens: asRecord(state.tokens) as Record<string, Token>,
    containers: asRecord(state.containers) as Record<string, Container>,
    lines: version < 4 ? renameLineEnds(asRecord(state.lines)) : (asRecord(state.lines) as Record<string, Line>),
    // Pieces changed shape in version 4. No earlier version could create one, so there's nothing to convert.
    pieces: version < 4 ? {} : (asRecord(state.pieces) as Record<string, Piece>),
    inkLinks: asRecord(state.inkLinks) as Record<string, InkLink>,
    showIconTags: state.showIconTags !== false,
    seriesPlans: cleanReviews(asRecord(state.seriesPlans) as Record<string, SeriesPlan>),
    playbooks: asRecord(state.playbooks) as Record<string, Playbook>,
    selectedSeriesId: typeof state.selectedSeriesId === "string" ? state.selectedSeriesId : null,
    scoutNotes: Object.fromEntries(Object.entries(asRecord(state.scoutNotes)).filter((e): e is [string, string] => typeof e[1] === "string")),
  };
}

// ---- export and import -----------------------------------------------------------------------

/** What an exported file holds. `canvas` is the Lab canvas (tldraw's document), saved alongside. */
export interface ExportFile {
  app: "draftgraph";
  version: number;
  savedAt: string;
  state: PersistedDraftState;
  canvas?: unknown;
}

export function toExportFile(state: PersistedDraftState, canvas: unknown, savedAt = new Date().toISOString()): ExportFile {
  return { app: "draftgraph", version: DRAFT_STORE_VERSION, savedAt, state: selectPersistedDraftState(state), ...(canvas ? { canvas } : {}) };
}

/** Read an exported file, migrating it to the current version. Throws with a message a coach can read. */
export function fromExportFile(text: string): { state: PersistedDraftState; canvas?: unknown } {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a DraftGraph export: it isn't JSON.");
  }
  if (!isRecord(file) || file.app !== "draftgraph" || typeof file.version !== "number" || !isRecord(file.state)) {
    throw new Error("That file isn't a DraftGraph export.");
  }
  if (file.version > DRAFT_STORE_VERSION) throw new Error("That file comes from a newer version of DraftGraph.");
  return { state: migratePersistedDraftState(file.state, file.version), ...(file.canvas ? { canvas: file.canvas } : {}) };
}
