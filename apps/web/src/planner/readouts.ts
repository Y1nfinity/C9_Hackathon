import type { ChampionId, EvidenceRef, Party, Role, SeriesPlan, Side } from "@c9/model";
import type { Evidence, GameBucket, LeagueBundle, TeamBundle } from "../data/bundles";
import { championKey } from "../data/champions";
import { evidence, teamFirstRotation } from "../lab/evidence";

// The Planner's two readouts: what each player has left under Fearless, and how the side and
// pick-order options compare. Pure functions over the bundles, so they can be tested.

// ---- champion budget ------------------------------------------------------------------------

/** Tier 3 adds league champions for the role that are at least this present. */
export const LEAGUE_PRESENCE = 0.2;
/** A champion counts for a role when at least this share of its league picks were there. */
export const ROLE_SHARE = 0.15;

export interface BudgetChampion {
  champion: ChampionId;
  /** Games this player played it in the team's window. 0 for league-only champions. */
  games: number;
  lastPatch?: string;
  /** League presence, for champions the player hasn't played. */
  presence?: EvidenceRef;
  /** Set when Fearless has taken it. */
  usedIn?: UsedChampion;
}

export interface UsedChampion {
  gameNumber: number;
  by: Party;
}

export interface PlayerBudget {
  playerId: string;
  name: string;
  role: Role;
  /** Games the player played in the window: the n behind every count here. */
  games: number;
  /** 1: played 5+ games. 2: 2-4 games. 3: played once, or common in the league for the role. */
  tiers: [BudgetChampion[], BudgetChampion[], BudgetChampion[]];
  /** Champions in the player's pool that Fearless has taken. */
  used: BudgetChampion[];
}

const patchValue = (p: string | undefined) => {
  const [major = 0, minor = 0] = (p ?? "").split(".").map(Number);
  return major * 1000 + minor;
};

/** Who picked each champion in the games before `gameNumber`. Bans don't count: they never lock. */
export function usedInSeries(plan: SeriesPlan, gameNumber: number): Map<string, UsedChampion> {
  const used = new Map<string, UsedChampion>();
  for (const g of plan.games) {
    if (g.gameNumber >= gameNumber || !g.result) continue;
    for (const a of g.result.actions) {
      if (a.type !== "pick" || !a.champion) continue;
      used.set(championKey(a.champion), { gameNumber: g.gameNumber, by: a.drafter === g.result.ourDrafter ? "us" : "them" });
    }
  }
  return used;
}

/**
 * Each player's pool in three tiers, ranked by games then by how recently played. Never by win
 * rate: almost every pool entry has fewer than 5 games behind it.
 */
export function budgetFor(team: TeamBundle, league: LeagueBundle | null, locked: readonly ChampionId[], used: Map<string, UsedChampion>): PlayerBudget[] {
  const lockedKeys = new Set(locked.map(championKey));
  return team.roster.map((player) => {
    const tiers: PlayerBudget["tiers"] = [[], [], []];
    const usedRow: BudgetChampion[] = [];
    const seen = new Set<string>();
    const pool = [...player.pool].sort((a, b) => b.winRate.n - a.winRate.n || patchValue(b.lastPatch) - patchValue(a.lastPatch) || a.champion.localeCompare(b.champion));
    for (const p of pool) {
      const key = championKey(p.champion);
      seen.add(key);
      const entry: BudgetChampion = { champion: p.champion, games: p.winRate.n, lastPatch: p.lastPatch };
      if (lockedKeys.has(key)) {
        const usedIn = used.get(key);
        usedRow.push(usedIn ? { ...entry, usedIn } : entry);
        continue;
      }
      const tier = p.winRate.n >= 5 ? 0 : p.winRate.n >= 2 ? 1 : 2;
      tiers[tier].push(entry);
    }
    for (const c of league ? leagueForRole(league, player.role) : []) {
      const key = championKey(c.champion);
      if (seen.has(key) || lockedKeys.has(key)) continue;
      tiers[2].push({ champion: c.champion, games: 0, ...(c.presence ? { presence: c.presence } : {}) });
    }
    return { playerId: player.playerId, name: player.name, role: player.role, games: player.games, tiers, used: usedRow };
  });
}

function leagueForRole(league: LeagueBundle, role: Role): { champion: string; presence?: EvidenceRef }[] {
  return league.champions
    .filter((c) => (c.roles[role]?.value ?? 0) >= ROLE_SHARE && (c.presence.value ?? 0) >= LEAGUE_PRESENCE)
    .sort((a, b) => (b.presence.value ?? 0) - (a.presence.value ?? 0))
    .map((c) => {
      const presence = evidence("league.presence", c.presence, league.window);
      return presence ? { champion: c.champion, presence } : { champion: c.champion };
    });
}

// ---- side and pick order --------------------------------------------------------------------

export type PickOrder = "first" | "second";

export interface AdvisorOption {
  side: Side;
  order: PickOrder;
  /** Our record with this side and pick order. */
  ours?: EvidenceRef;
  /** The opponent's record with the other side and the other pick order: what they'd have. */
  theirs?: EvidenceRef;
  /** League results for this side, and for this pick order. */
  leagueSide?: EvidenceRef;
  leagueOrder?: EvidenceRef;
  /** What the opponent took in the first rotation when drafting in the other order. */
  theirFirstRotation: { champion: ChampionId; rate: EvidenceRef }[];
}

const other = <T extends string>(x: T, a: T, b: T): T => (x === a ? b : a);

/** The other half of a share: red side's win rate from blue's. */
function flip(statKey: string, e: Evidence | undefined, window: LeagueBundle["window"]): EvidenceRef | undefined {
  if (!e || e.value === null) return undefined;
  return evidence(statKey, { ...e, value: 1 - e.value, k: e.n - e.k }, window);
}

function record(team: TeamBundle | null, side: Side, order: PickOrder): EvidenceRef | undefined {
  const cell = team?.bySideAndPickOrder?.find((c) => c.side === side && c.pickOrder === order);
  return team && cell ? evidence(`team.record.${side}.${order}`, cell.winRate, team.window, team.teamId) : undefined;
}

/** The four choices side by side. Never a single score: the coach weighs them. */
export function advisorOptions(ours: TeamBundle | null, theirs: TeamBundle | null, league: LeagueBundle | null): AdvisorOption[] {
  const options: AdvisorOption[] = [];
  for (const side of ["blue", "red"] as const) {
    for (const order of ["first", "second"] as const) {
      const theirSide = other(side, "blue", "red");
      const theirOrder = other(order, "first", "second");
      const s = league?.sides;
      const option: AdvisorOption = { side, order, theirFirstRotation: theirs ? teamFirstRotation(theirs, theirOrder).slice(0, 3) : [] };
      const o = record(ours, side, order);
      const t = record(theirs, theirSide, theirOrder);
      const ls = league && s ? (side === "blue" ? evidence("league.blueWinRate", s.blueWinRate, league.window) : flip("league.redWinRate", s.blueWinRate, league.window)) : undefined;
      const lo = league && s ? (order === "first" ? evidence("league.firstPickWinRate", s.firstPickWinRate, league.window) : flip("league.secondPickWinRate", s.firstPickWinRate, league.window)) : undefined;
      if (o) option.ours = o;
      if (t) option.theirs = t;
      if (ls) option.leagueSide = ls;
      if (lo) option.leagueOrder = lo;
      options.push(option);
    }
  }
  return options;
}

export const bucketOf = (gameNumber: number): GameBucket => (gameNumber <= 1 ? "G1" : gameNumber === 2 ? "G2" : "G3+");

/** The champions most often picked or banned in this game of a series, across the league. */
export function contestedInGame(league: LeagueBundle, gameNumber: number, count = 5): { champion: ChampionId; presence: EvidenceRef }[] {
  const bucket = bucketOf(gameNumber);
  return league.champions
    .flatMap((c) => {
      const presence = evidence(`league.presence.${bucket}`, c.byGame?.[bucket]?.presence, league.window);
      return presence ? [{ champion: c.champion, presence }] : [];
    })
    .sort((a, b) => b.presence.value - a.presence.value || a.champion.localeCompare(b.champion))
    .slice(0, count);
}
