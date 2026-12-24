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
  /** How many of the n, when the value is a share. */
  k?: number;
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

/** A draft laid out slot by slot. The Lab shows these read-only (the "tidy view"). */
export interface Board {
  id: string;
  name?: string;
  ourSide: Side;
  ourDrafter: Drafter;
  actions: DraftAction[];
  /** Champions unavailable because of Fearless lockouts from earlier games. */
  lockedOut: Lockouts;
  note?: string;
}

/** What a coach says about a champion on the canvas. Every part is optional. */
export interface TokenLabels {
  by?: Party;
  /** "maybe" is a possible pick, by either team. */
  as?: "pick" | "ban" | "maybe";
  /** Draft step 1-20. Shown as "B1", "R3" or "B ban 2" (see slotLabel in the engine). */
  step?: number;
  role?: Role;
  /** The coach's own words: "first pick", "bait", "only if Azir is gone". */
  notes?: string[];
}

/** One champion icon on the Lab canvas. The same champion can appear many times. */
export interface Token extends TokenLabels {
  id: string;
  champion: ChampionId;
  /** The container it sits in, or null when it's loose on the canvas. */
  containerId: string | null;
  /** Deleted from the canvas. Kept until the next load so undo can bring it back; ignore it. */
  removed?: true;
}

/** A box on the canvas that reads as one draft experiment. Where things sit inside it means nothing. */
export interface Container {
  id: string;
  name: string;
  note?: string;
  /** Off = greyed out and not read. */
  enabled: boolean;
  ourSide?: Side;
  ourDrafter?: Drafter;
  /** Team ids from the stats bundles, for showing their habits next to the draft. */
  teams?: { us?: string; them?: string };
  /** Fearless "already picked". Series-wide Fearless lives in the Planner. */
  lockedOut: Lockouts;
  /** Read with a series' Fearless locks before this game, as the Planner reads it. */
  readAs?: { seriesId: string; gameNumber: number };
  /** See Token.removed. */
  removed?: true;
}

/** An arrow: "to" continues from "from" when the trigger happens. Ends are container (or old board) ids. */
export interface Line {
  id: string;
  fromId: string;
  toId: string;
  trigger: Trigger;
  note?: string;
  /** See Token.removed. */
  removed?: true;
}

/** Derived from a pen stroke: the tokens it touches. `id` is the stroke's shape id. */
export interface InkLink {
  id: string;
  tokenIds: string[];
}

/** A reusable group of tokens: a pairing, an R3 block play, a ban set, a comp core, a whole comp. */
export interface Piece {
  id: string;
  name: string;
  kind: "pairing" | "block-play" | "ban-set" | "comp-core" | "comp";
  tokens: (TokenLabels & { champion: ChampionId })[];
  note?: string;
  /** Only for kind "comp": what the comp is, and how it wins. */
  identity?: string;
  winCondition?: string;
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

/** What a branch plans to do: a champion with Lab labels, always for a named team. */
export type PlannedToken = TokenLabels & { champion: ChampionId; by: Party };

/**
 * One position in a playbook. Derived from the Lab (see engine `branchesOf`), never stored:
 * `id` is the container's id and `parentId` the container it continues from.
 */
export interface Branch {
  id: string;
  parentId: string | null;
  /** The arrow this branch comes from. None for the root. */
  lineId?: string;
  trigger: Trigger;
  /** The container's own counted tokens, by team, so a change of pick order doesn't move them. */
  response: PlannedToken[];
  evidence: EvidenceRef[];
  note?: string;
}

/**
 * A playbook for one game of a series. It points at a Lab container (the opening position); the
 * branches are the "continues" arrows below it, read from the Lab each time, never copied.
 */
export interface Playbook {
  id: string;
  name: string;
  seriesId: string;
  gameNumber: number;
  rootContainerId: string;
  /** Container ids the coach marked as the main line, root first. */
  mainLine: string[];
  note?: string;
}

export type GameOutcome = "win" | "loss";

export interface SeriesGamePlan {
  gameNumber: number;
  /** Our map side. Separate from pick order under First Selection. */
  side?: Side;
  /** Our pick order. */
  drafter?: Drafter;
  playbookId?: string;
  /** The draft as it happened, entered step by step. Its picks set Fearless for later games. */
  result?: Board;
  outcome?: GameOutcome;
  /** The playbook as it stood when the live draft started, so Lab edits mid-draft change nothing. */
  live?: LiveCopy;
  /** The copy a finished draft was played against, kept when live mode closes, for the review. */
  played?: LiveCopy;
  /** The coach's look back after the series. */
  review?: GameReviewNotes;
}

export interface GameReviewNotes {
  /** The coach's share of the draft, 0-100: 55 for "55/45 our way". Their call, never computed. */
  grade?: number;
  notes?: string;
}

export interface LiveCopy {
  playbookId: string;
  branches: Branch[];
  /** Container names at the time, by branch id. */
  names: Record<string, string>;
  frozenAt: string;
}

export interface SeriesPlan {
  id: string;
  name?: string;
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
  /** Heading the tag sits under, e.g. "Mobility". */
  group?: string;
  /** A judgment call rather than a fact about the kit. The UI marks these. */
  opinion?: boolean;
  definition?: string;
}

/** A curated tag on one champion. */
export interface KitTag {
  id: string;
  /** A main reason to draft the champion. Only core tags show on icons. */
  core: boolean;
  /** Ability slots responsible: P, Q, W, E, R. */
  via?: string[];
}

/** A tag as it applies to one champion. */
export interface ResolvedTag extends TagDef {
  core: boolean;
  via?: string[];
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
