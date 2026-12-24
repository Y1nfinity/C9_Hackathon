import type { Board, ChampionId, Drafter, Lockouts, Party, Role, Token } from "@c9/model";
import { DRAFT_ORDER, type DraftStep, type Phase } from "./draftOrder";
import { partyOfToken, type Reading } from "./reading";

// Three counts that say how a draft is going: top-tier champions still open, each enemy player's
// options left in their role, and how many times the enemy still gets to answer our picks.
// Counts, not advice. The facts they need (presence ranking, player pools) come in as arguments.

/** A pick or ban already on the board, or labelled on a container. */
export interface Taken {
  champion: ChampionId;
  as: "pick" | "ban";
  by?: Party;
  step?: number;
  role?: Role;
}

/** What the readouts need from a board or a container. */
export interface DraftSnapshot {
  ourDrafter?: Drafter;
  taken: Taken[];
  lockedOut: Lockouts;
}

type Key = (champion: ChampionId) => string;
const same: Key = (c) => c;

/** `usualRole` fills in a pick's role when the board has none (live entry records no roles). */
export function snapshotOfBoard(board: Pick<Board, "ourDrafter" | "actions" | "lockedOut">, usualRole?: (champion: ChampionId) => Role | undefined): DraftSnapshot {
  return {
    ourDrafter: board.ourDrafter,
    lockedOut: board.lockedOut,
    taken: board.actions.flatMap((a): Taken[] => {
      if (a.champion === null) return [];
      const role = a.role ?? (a.type === "pick" ? usualRole?.(a.champion) : undefined);
      return [{ champion: a.champion, as: a.type, by: a.drafter === board.ourDrafter ? "us" : "them", step: a.step, ...(role ? { role } : {}) }];
    }),
  };
}

/** `usualRole` fills in a pick's role when the token has none, as the reading does. */
export function snapshotOfReading(reading: Reading, usualRole?: (champion: ChampionId) => Role | undefined): DraftSnapshot {
  const { ourDrafter } = reading;
  const taken = reading.resolved.tokens.flatMap((t: Token): Taken[] => {
    if (t.as !== "pick" && t.as !== "ban") return [];
    const by = partyOfToken(t, ourDrafter);
    const role = t.role ?? (t.as === "pick" ? usualRole?.(t.champion) : undefined);
    return [{ champion: t.champion, as: t.as, ...(by ? { by } : {}), ...(t.step ? { step: t.step } : {}), ...(role ? { role } : {}) }];
  });
  return { ...(ourDrafter ? { ourDrafter } : {}), taken, lockedOut: reading.resolved.lockedOut };
}

const drafterOf = (by: Party, ourDrafter: Drafter): Drafter => (by === "us" ? ourDrafter : ourDrafter === "first" ? "second" : "first");

/**
 * Which slots are filled. Labelled slots first; unlabelled picks and bans take the earliest free
 * slot of their kind (and of their team, when the pick order is known).
 */
export function filledSteps(s: DraftSnapshot): Set<number> {
  const filled = new Set<number>();
  const loose: Taken[] = [];
  for (const t of s.taken) {
    const slot = t.step ? DRAFT_ORDER[t.step - 1] : undefined;
    if (slot && slot.type === t.as && !filled.has(slot.step)) filled.add(slot.step);
    else loose.push(t);
  }
  for (const t of loose) {
    const drafter = t.by && s.ourDrafter ? drafterOf(t.by, s.ourDrafter) : undefined;
    const slot = DRAFT_ORDER.find((d) => d.type === t.as && (!drafter || d.drafter === drafter) && !filled.has(d.step));
    if (slot) filled.add(slot.step);
  }
  return filled;
}

/** The first empty slot, or undefined when the draft is full. */
export function nextStep(s: DraftSnapshot): DraftStep | undefined {
  const filled = filledSteps(s);
  return DRAFT_ORDER.find((d) => !filled.has(d.step));
}

// ---- top tier still open ---------------------------------------------------------------------

export type GoneReason = "banned" | "picked by us" | "picked by them" | "picked" | "locked for us";

export interface TopTier {
  /** In ranking order. */
  open: ChampionId[];
  gone: { champion: ChampionId; why: GoneReason }[];
  /** Our picks from the next slot until their next pick; undefined without a pick order or once they have no picks left. */
  ourPicksBeforeTheirs?: { count: number; theirNext: string };
}

export function topTierOpen(s: DraftSnapshot, ranking: readonly ChampionId[], key: Key = same): TopTier {
  const why = new Map<string, GoneReason>();
  for (const c of s.lockedOut.us) why.set(key(c), "locked for us");
  for (const t of s.taken) why.set(key(t.champion), t.as === "ban" ? "banned" : t.by ? (`picked by ${t.by}` as const) : "picked");
  const open: ChampionId[] = [];
  const gone: TopTier["gone"] = [];
  for (const champion of ranking) {
    const reason = why.get(key(champion));
    if (reason) gone.push({ champion, why: reason });
    else open.push(champion);
  }
  const result: TopTier = { open, gone };
  const before = ourPicksBeforeTheirs(s);
  if (before) result.ourPicksBeforeTheirs = before;
  return result;
}

function ourPicksBeforeTheirs(s: DraftSnapshot): TopTier["ourPicksBeforeTheirs"] {
  const { ourDrafter } = s;
  if (!ourDrafter) return undefined;
  const filled = filledSteps(s);
  let count = 0;
  for (const d of DRAFT_ORDER) {
    if (filled.has(d.step) || d.type !== "pick") continue;
    if (d.drafter === ourDrafter) count += 1;
    else return { count, theirNext: d.label ?? `step ${d.step}` };
  }
  return undefined;
}

// ---- enemy options by role -------------------------------------------------------------------

export interface PoolPlayer {
  name: string;
  role: Role;
  /** Most played first. */
  pool: { champion: ChampionId; games: number }[];
}

export interface EnemyOptions {
  name: string;
  role: Role;
  /** Set once they've picked for this role: options no longer matter. */
  picked?: ChampionId;
  /** Pool champions with enough games still open to them, most played first. */
  left: ChampionId[];
  /** Pool champions with enough games, open or not. */
  of: number;
}

export const POOL_MIN_GAMES = 2;

export function enemyOptions(s: DraftSnapshot, roster: readonly PoolPlayer[], key: Key = same, minGames = POOL_MIN_GAMES): EnemyOptions[] {
  const closed = new Set([...s.taken.map((t) => key(t.champion)), ...s.lockedOut.them.map(key)]);
  const theirPicks = s.taken.filter((t) => t.as === "pick" && t.by === "them");
  return roster.map((p) => {
    const pool = p.pool.filter((c) => c.games >= minGames).map((c) => c.champion);
    const picked = theirPicks.find((t) => t.role === p.role)?.champion;
    return {
      name: p.name,
      role: p.role,
      ...(picked ? { picked } : {}),
      left: picked ? [] : pool.filter((c) => !closed.has(key(c))),
      of: pool.length,
    };
  });
}

// ---- counterpicks left -----------------------------------------------------------------------

export interface Counterpicks {
  /** The pick they answer: our last filled pick, or our first pick slot before we've picked. */
  after?: { label: string; done: boolean };
  /** Their empty pick slots after it, by phase. */
  byPhase: Partial<Record<Extract<Phase, "pick1" | "pick2">, number>>;
  total: number;
}

/** Undefined without a pick order. */
export function counterpicksLeft(s: DraftSnapshot): Counterpicks | undefined {
  const { ourDrafter } = s;
  if (!ourDrafter) return undefined;
  const filled = filledSteps(s);
  const ourSlots = DRAFT_ORDER.filter((d) => d.type === "pick" && d.drafter === ourDrafter);
  const done = ourSlots.filter((d) => filled.has(d.step));
  const anchor = done[done.length - 1] ?? ourSlots[0];
  const byPhase: Counterpicks["byPhase"] = {};
  let total = 0;
  for (const d of DRAFT_ORDER) {
    if (d.type !== "pick" || d.drafter === ourDrafter || filled.has(d.step) || (anchor && d.step < anchor.step)) continue;
    const phase = d.phase as "pick1" | "pick2";
    byPhase[phase] = (byPhase[phase] ?? 0) + 1;
    total += 1;
  }
  return { ...(anchor?.label ? { after: { label: anchor.label, done: done.length > 0 } } : {}), byPhase, total };
}
