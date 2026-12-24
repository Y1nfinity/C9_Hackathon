import type { PoolPlayer } from "@c9/engine";
import type { ChampionId, Role } from "@c9/model";
import type { LeagueBundle, TeamBundle } from "../data/bundles";
import { championKey } from "../data/champions";
import { bucketOf } from "../planner/readouts";

// The facts the draft-state readouts need, taken from the bundles: the league's top tier by
// presence, the opponent's pools, and each champion's usual role. Each says where it came from.

export const TOP_TIER = 10;
/** A champion's usual role is where at least this share of its league picks went. */
const USUAL_ROLE_SHARE = 0.5;

export interface DraftStateFacts {
  ranking: ChampionId[];
  /** "LCS, game 3+ of a series, patches 16.11-16.17 (31 games)" */
  rankingSource: string;
  roster?: PoolPlayer[];
  rosterSource?: string;
  key: (champion: ChampionId) => string;
  usualRole: (champion: ChampionId) => Role | undefined;
}

export function draftStateFacts(league: LeagueBundle, them: TeamBundle | null | undefined, gameNumber?: number): DraftStateFacts {
  const bucket = gameNumber ? bucketOf(gameNumber) : undefined;
  const presence = (c: LeagueBundle["champions"][number]) => (bucket ? c.byGame?.[bucket]?.presence.value : c.presence.value) ?? 0;
  const ranking = league.champions
    .filter((c) => presence(c) > 0)
    .sort((a, b) => presence(b) - presence(a) || a.champion.localeCompare(b.champion))
    .slice(0, TOP_TIER)
    .map((c) => c.champion);
  const games = bucket ? league.gamesByBucket?.[bucket] : league.window.games;
  const which = bucket ? `, game ${bucket.replace("G", "")} of a series` : "";
  const rankingSource = `Most picked or banned in ${league.league}${which}, patches ${league.window.label}${games ? ` (${games} games)` : ""}`;

  const roles = new Map<string, Role>();
  for (const c of league.champions) {
    const top = Object.entries(c.roles).sort((a, b) => (b[1].value ?? 0) - (a[1].value ?? 0))[0];
    if (top && (top[1].value ?? 0) >= USUAL_ROLE_SHARE) roles.set(championKey(c.champion), top[0] as Role);
  }

  const facts: DraftStateFacts = { ranking, rankingSource, key: championKey, usualRole: (c) => roles.get(championKey(c)) };
  if (them) {
    facts.roster = them.roster.map((p) => ({ name: p.name, role: p.role, pool: p.pool.map((c) => ({ champion: c.champion, games: c.winRate.n })).sort((a, b) => b.games - a.games) }));
    facts.rosterSource = `${them.name}'s champions with 2+ games, patches ${them.window.label} (${them.window.games} games)`;
  }
  return facts;
}
