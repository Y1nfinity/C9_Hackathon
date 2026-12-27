import type { Branch, ChampionId, DraftAction, Drafter, FearlessMode, Party, Role } from "@c9/model";
import { type BoardState, matchBranch } from "./branch";
import { DRAFT_ORDER } from "./draftOrder";
import { type DraftSnapshot, filledSteps, type PoolPlayer } from "./readouts";

// Pressure champions: the few open champions where the next pick or ban matters most, each with
// the plain reasons why and the counts behind them. No score and no prediction: champions the
// plan rides on come first (breaks before lost moves), then those with more kinds of reason, then
// by league presence. The facts come in as arguments, so this file knows nothing about bundles.

export interface PressureChampion {
  champion: ChampionId;
  /** Roles it was picked in often enough to count (see `rolesOf` in the web app). */
  roles: Role[];
  /** Tag ids: core kit tags and data tags. */
  tags: string[];
  /** Picked or banned in k of n games in the league window. */
  presence?: { k: number; n: number };
}

export interface PressurePair {
  a: ChampionId;
  b: ChampionId;
  /** Played together in `together` of `games` games. */
  together: number;
  games: number;
  /** Whose games: the league's, or one team's. */
  source: "league" | Party;
}

export interface PressureFacts {
  champions: readonly PressureChampion[];
  ourRoster?: readonly PoolPlayer[];
  theirRoster?: readonly PoolPlayer[];
  pairs: readonly PressurePair[];
  /** Tags a team may be short of; checked only for a team that has none of them yet. */
  needTags: readonly { id: string; label: string }[];
  fearless: FearlessMode;
  /** Games that may still follow this one in the series. */
  gamesAfter: number;
  key?: (champion: ChampionId) => string;
}

export type PressureReason =
  /** If they take it at their next turn, these positions break (or lose a planned move) that are fine now. */
  | { kind: "plan"; breaks: string[]; blocks: string[]; of: number }
  /** A player whose role is still open on that side has played it. */
  | { kind: "player"; side: Party; player: string; role: Role; games: number }
  /** It pairs with a champion that side has picked. */
  | { kind: "pair"; side: Party; with: ChampionId; together: number; games: number; source: "league" | Party }
  /** One of the last open champions with a tag that side has none of, for its open roles. */
  | { kind: "scarce"; side: Party; tag: string; label: string; left: number }
  /** Played in two or more of the roles the side (or both, when the roles are the same) still has open. */
  | { kind: "flex"; sides: Party[]; roles: Role[] }
  /** One of our comfort picks: using it now spends it for the games that may follow. */
  | { kind: "spend"; player: string; games: number; gamesAfter: number };

export interface Pressure {
  champion: ChampionId;
  openFor: Record<Party, boolean>;
  presence?: { k: number; n: number };
  reasons: PressureReason[];
}

export interface PressurePlan {
  branches: readonly Branch[];
  board: BoardState;
}

/** A comfort pick, for the Fearless cost: this many games on it. */
export const COMFORT_GAMES = 5;
/** A tag counts as scarce at this many open champions or fewer. */
export const SCARCE_AT = 3;
/** Player reasons need this many games, as the pools elsewhere do. */
export const PLAYER_MIN_GAMES = 2;
export const PRESSURE_LIMIT = 5;

const ROLES: Role[] = ["top", "jungle", "mid", "bot", "support"];
const drafterOf = (side: Party, ourDrafter: Drafter): Drafter => (side === "us" ? ourDrafter : ourDrafter === "first" ? "second" : "first");

/** The roles a side has filled, from roles on its picks. */
function filledRoles(s: DraftSnapshot, side: Party): Set<Role> {
  return new Set(s.taken.flatMap((t) => (t.as === "pick" && t.by === side && t.role ? [t.role] : [])));
}

/** How many picks a side has left; every pick slot when the pick order is unknown. */
function picksLeft(s: DraftSnapshot, side: Party): number {
  const filled = filledSteps(s);
  const drafter = s.ourDrafter ? drafterOf(side, s.ourDrafter) : undefined;
  return DRAFT_ORDER.filter((d) => d.type === "pick" && !filled.has(d.step) && (!drafter || d.drafter === drafter)).length;
}

/**
 * The positions that would break, or lose a planned move, if `champion` went to them at their next
 * turn. Compared with the same draft where that turn goes to nobody in particular, so only this
 * champion's effect counts. Undefined when their next turn is a pick that Fearless forbids them.
 */
export function planRisk(plan: PressurePlan, champion: ChampionId): { breaks: string[]; blocks: string[]; of: number } | undefined {
  const { board, branches } = plan;
  const theirs = drafterOf("them", board.ourDrafter);
  const from = board.actions.length;
  const nextTheirs = DRAFT_ORDER.slice(from).find((d) => d.drafter === theirs);
  if (!nextTheirs) return undefined;
  if (nextTheirs.type === "pick" && board.lockedOut.them.includes(champion)) return undefined;

  // Steps before their turn are filled with names no plan uses, the same in both drafts.
  const filler = (step: number) => `\u0000step-${step}`;
  const draft = (at: ChampionId): BoardState => ({
    ...board,
    actions: [
      ...board.actions,
      ...DRAFT_ORDER.slice(from, nextTheirs.step).map((d): DraftAction => ({ step: d.step, drafter: d.drafter, type: d.type, champion: d.step === nextTheirs.step ? at : filler(d.step) })),
    ],
  });
  const before = matchBranch(branches, draft(filler(nextTheirs.step)));
  const after = matchBranch(branches, draft(champion));
  const brokenBefore = new Set(before.broken.map((b) => b.id));
  const blockedBefore = new Set(before.blockedResponse.map((b) => b.id));
  const breaks = after.broken.filter((b) => !brokenBefore.has(b.id)).map((b) => b.id);
  const broke = new Set(breaks);
  const blocks = after.blockedResponse.filter((b) => !blockedBefore.has(b.id) && !broke.has(b.id)).map((b) => b.id);
  const now = matchBranch(branches, board);
  return { breaks, blocks, of: now.live.length + now.pending.length };
}

export function pressureChampions(s: DraftSnapshot, facts: PressureFacts, plan?: PressurePlan, limit = PRESSURE_LIMIT): Pressure[] {
  const key = facts.key ?? ((c: ChampionId) => c);
  const taken = new Set(s.taken.map((t) => key(t.champion)));
  const lockedUs = new Set(s.lockedOut.us.map(key));
  const lockedThem = new Set(s.lockedOut.them.map(key));
  const openFor = (c: ChampionId): Record<Party, boolean> => ({ us: !taken.has(key(c)) && !lockedUs.has(key(c)), them: !taken.has(key(c)) && !lockedThem.has(key(c)) });

  const sides: Party[] = ["us", "them"];
  const filled = { us: filledRoles(s, "us"), them: filledRoles(s, "them") };
  const left = { us: picksLeft(s, "us"), them: picksLeft(s, "them") };
  const openRoles = (side: Party) => ROLES.filter((r) => !filled[side].has(r));
  const roster = { us: facts.ourRoster ?? [], them: facts.theirRoster ?? [] };
  const info = new Map(facts.champions.map((c) => [key(c.champion), c]));
  const picked = (side: Party) => s.taken.filter((t) => t.as === "pick" && t.by === side).map((t) => t.champion);

  // Which tags each side lacks, and how many open champions could still give it one.
  const scarce = new Map<string, { side: Party; tag: string; label: string; left: number }[]>();
  for (const side of sides) {
    if (left[side] === 0) continue;
    const has = new Set(picked(side).flatMap((c) => info.get(key(c))?.tags ?? []));
    const roles = new Set(openRoles(side));
    for (const need of facts.needTags) {
      if (has.has(need.id)) continue;
      const options = facts.champions.filter((c) => c.tags.includes(need.id) && openFor(c.champion)[side] && c.roles.some((r) => roles.has(r)));
      if (options.length === 0 || options.length > SCARCE_AT) continue;
      for (const c of options) {
        const list = scarce.get(key(c.champion)) ?? [];
        list.push({ side, tag: need.id, label: need.label, left: options.length });
        scarce.set(key(c.champion), list);
      }
    }
  }

  // Champions worth looking at: anything the plan, a pool, a pair or a scarce tag points to, plus the league's own.
  const candidates = new Map<string, ChampionId>();
  const consider = (c: ChampionId) => {
    const o = openFor(c);
    if (o.us || o.them) candidates.set(key(c), c);
  };
  for (const c of facts.champions) consider(c.champion);
  for (const side of sides) for (const p of roster[side]) for (const c of p.pool) consider(c.champion);
  for (const pair of facts.pairs) {
    consider(pair.a);
    consider(pair.b);
  }
  for (const b of plan?.branches ?? []) for (const t of b.response) consider(t.champion);

  const out: Pressure[] = [];
  for (const champion of candidates.values()) {
    const o = openFor(champion);
    const c = info.get(key(champion));
    const reasons: PressureReason[] = [];

    if (plan && o.them) {
      const risk = planRisk(plan, champion);
      if (risk && risk.breaks.length + risk.blocks.length > 0) reasons.push({ kind: "plan", ...risk });
    }

    for (const side of sides) {
      if (!o[side] || left[side] === 0) continue;
      const roles = new Set(openRoles(side));
      const best = roster[side]
        .filter((p) => roles.has(p.role))
        .flatMap((p) => {
          const games = p.pool.find((x) => key(x.champion) === key(champion))?.games ?? 0;
          return games >= PLAYER_MIN_GAMES ? [{ player: p.name, role: p.role, games }] : [];
        })
        .sort((a, b) => b.games - a.games)[0];
      if (best) reasons.push({ kind: "player", side, ...best });
    }

    for (const side of sides) {
      if (!o[side] || left[side] === 0) continue;
      const mine = picked(side).map(key);
      // A team's own pair says more than the league's; show the league's only when the team has none.
      const pairs = facts.pairs.filter((p) => (key(p.a) === key(champion) && mine.includes(key(p.b))) || (key(p.b) === key(champion) && mine.includes(key(p.a))));
      const own = pairs.filter((p) => p.source === side);
      const pair = (own.length > 0 ? own : pairs.filter((p) => p.source === "league")).sort((a, b) => b.together - a.together)[0];
      if (pair) reasons.push({ kind: "pair", side, with: key(pair.a) === key(champion) ? pair.b : pair.a, together: pair.together, games: pair.games, source: pair.source });
    }

    for (const sc of scarce.get(key(champion)) ?? []) reasons.push({ kind: "scarce", ...sc });

    if (c) {
      const flex = sides.flatMap((side) => {
        if (!o[side] || left[side] === 0) return [];
        const roles = c.roles.filter((r) => openRoles(side).includes(r));
        return roles.length >= 2 ? [{ side, roles }] : [];
      });
      const [a, b] = flex;
      if (a && b && a.roles.join() === b.roles.join()) reasons.push({ kind: "flex", sides: ["us", "them"], roles: a.roles });
      else for (const f of flex) reasons.push({ kind: "flex", sides: [f.side], roles: f.roles });
    }

    if (o.us && facts.fearless !== "off" && facts.gamesAfter > 0) {
      const comfort = roster.us
        .flatMap((p) => {
          const games = p.pool.find((x) => key(x.champion) === key(champion))?.games ?? 0;
          return games >= COMFORT_GAMES ? [{ player: p.name, games }] : [];
        })
        .sort((a, b) => b.games - a.games)[0];
      if (comfort) reasons.push({ kind: "spend", ...comfort, gamesAfter: facts.gamesAfter });
    }

    const hasPlan = reasons.some((r) => r.kind === "plan");
    if (hasPlan || reasons.length >= 2) out.push({ champion, openFor: o, ...(c?.presence ? { presence: c.presence } : {}), reasons });
  }

  const planWeight = (p: Pressure) => {
    const r = p.reasons.find((x) => x.kind === "plan");
    return r && r.kind === "plan" ? r.breaks.length * 2 + r.blocks.length : 0;
  };
  const kinds = (p: Pressure) => new Set(p.reasons.map((r) => r.kind)).size;
  const share = (p: Pressure) => (p.presence && p.presence.n > 0 ? p.presence.k / p.presence.n : 0);
  return out
    .sort((a, b) => planWeight(b) - planWeight(a) || kinds(b) - kinds(a) || b.reasons.length - a.reasons.length || share(b) - share(a) || a.champion.localeCompare(b.champion))
    .slice(0, limit);
}
