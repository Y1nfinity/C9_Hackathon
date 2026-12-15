// Shared data model. The Lab (canvas) and the Planner are two views over these objects.
// Rule: canvas shapes store only an object's `id`, never a copy of the object.
// Keep this file in sync with docs/design.md ("Data model").

export type Side = "blue" | "red";
/** Under 2026 First Selection, pick order is chosen separately from map side. */
export type Drafter = "first" | "second";
/** Our team or the opponent. Used where pick order may change between games. */
export type Party = "us" | "them";
export type ActionType = "ban" | "pick";
export type Role = "top" | "jungle" | "mid" | "bot" | "support";
export type FearlessMode = "full" | "soft" | "off";
export type SeriesFormat = "bo1" | "bo3" | "bo5";
/** Champion display name as GRID and Data Dragon write it, e.g. "K'Sante". The app maps it to a Data Dragon id for icons. */
export type ChampionId = string;
export type BanIntent = "protect" | "target" | "pinch" | "match";
export type CompIdentity = "engage" | "poke" | "scaling" | "split" | "pick" | "other";

/** One of the 20 steps of a tournament draft, filled or not. */
export interface DraftAction {
  /** 1-20, see packages/engine DRAFT_ORDER */
  step: number;
  drafter: Drafter;
  type: ActionType;
  champion: ChampionId | null;
  role?: Role;
  intent?: BanIntent;
}

/** Every number shown in the app is one of these, so it can be traced to its games. */
export interface EvidenceRef {
  statKey: string;
  value: number;
  /** Sample size. Always shown next to the value. */
  n: number;
  /** e.g. "26.1-26.3" */
  patchWindow: string;
  teamId?: string;
  lowEvidence?: boolean;
}

/**
 * Champions each team can't pick this game because of Fearless. Split per team because
 * Soft Fearless locks a team out of only its own earlier picks; under Full both lists match.
 * "us"/"them" (not first/second) because pick order can change between games.
 */
export interface Lockouts {
  us: ChampionId[];
  them: ChampionId[];
}

/** A draft state on the Lab canvas. */
export interface Board {
  id: string;
  name?: string;
  mode?: BoardMode;
  ourSide: Side;
  ourDrafter: Drafter;
  actions: DraftAction[];
  /** Champions unavailable because of Fearless lockouts from earlier games. */
  lockedOut: Lockouts;
  note?: string;
}

export type BoardMode = "sequential" | "sketch";

/** A hypothetical "if this, then that" drawn between two boards in the Lab. */
export interface Line {
  id: string;
  fromBoardId: string;
  toBoardId: string;
  trigger: Trigger;
  note?: string;
}

/** A reusable draft fragment: a pairing, an R3 block play, a ban set, a comp core. */
export interface Piece {
  id: string;
  name: string;
  kind: "pairing" | "block-play" | "ban-set" | "comp-core";
  actions: DraftAction[];
  note?: string;
}

export interface Comp {
  id: string;
  name?: string;
  champions: Partial<Record<Role, ChampionId>>;
  identity: CompIdentity;
  winCondition: string;
}

/**
 * The condition that selects a branch during a live draft.
 * `by` names a team as us/them (not first/second) so a playbook survives a change of pick
 * order; omitted means either team.
 */
export type Trigger =
  | { kind: "always" }
  | { kind: "banned"; champion: ChampionId; by?: Party }
  | { kind: "picked"; champion: ChampionId; by?: Party }
  | { kind: "open-at"; champion: ChampionId; step: number };

export interface Branch {
  id: string;
  parentId: string | null;
  trigger: Trigger;
  response: DraftAction[];
  evidence: EvidenceRef[];
  note?: string;
}

/** A tree of branches for one game of a series. */
export interface Playbook {
  id: string;
  name: string;
  gameNumber: number;
  branches: Branch[];
  /** Set when the playbook was promoted from Lab boards and lines. */
  promotedFromBoardIds?: string[];
}

export interface SeriesGamePlan {
  gameNumber: number;
  side?: Side;
  drafter?: Drafter;
  playbookId?: string;
}

export interface SeriesPlan {
  id: string;
  ourTeamId: string;
  opponentTeamId: string;
  format: SeriesFormat;
  fearless: FearlessMode;
  games: SeriesGamePlan[];
}

export interface RosterEntry {
  playerId: string;
  name: string;
  role: Role;
}

/** Read-only, produced by the stats pipeline. */
export interface TeamProfile {
  teamId: string;
  name: string;
  roster: RosterEntry[];
  patchWindow: string;
}

/** Where a tag comes from. Data tags are recomputed by the pipeline; kit tags ship curated. */
export type TagSource = "data" | "kit" | "custom";

/** A tag's identity is its id; the label is what the coach sees and can rename. */
export interface TagDef {
  id: string;
  label: string;
  source: TagSource;
  color?: string;
  hidden?: boolean;
}

/**
 * The coach's changes on top of the shipped tags. Kept separate from the defaults so that
 * rebuilding stats never wipes them out, and "reset" is just clearing this object.
 */
export interface TagEdits {
  /** Overrides for built-in tags (rename, colour, hide) and full definitions for custom tags. */
  defs: Record<string, Partial<TagDef>>;
  /** Tag ids added to / removed from a champion, by champion name. */
  added: Record<ChampionId, string[]>;
  removed: Record<ChampionId, string[]>;
}
