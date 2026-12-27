import type { PoolPlayer, PressureChampion, PressureFacts, PressurePair } from "@c9/engine";
import type { FearlessMode, Role } from "@c9/model";
import type { LeagueBundle, TeamBundle } from "../data/bundles";
import { championKey } from "../data/champions";
import { BUILT_IN_TAGS, kitTagsFor } from "../data/tags";

// The facts the pressure list needs, taken from the bundles. Every count stays a count: games
// in a role, games together, games on a champion.

/** A role counts for a champion with at least this many of its picks there, and this share of them. */
const ROLE_MIN_PICKS = 2;
const ROLE_MIN_SHARE = 0.2;

/** Tags a composition can be short of. Checked only for a team that has none of them yet. */
export const NEED_TAGS = ["hard_engage", "frontline", "disengage", "waveclear"] as const;

export function rolesOf(c: LeagueBundle["champions"][number]): Role[] {
  return Object.entries(c.roles)
    .filter(([, e]) => e.k >= ROLE_MIN_PICKS && (e.value ?? 0) >= ROLE_MIN_SHARE)
    .sort((a, b) => b[1].k - a[1].k)
    .map(([r]) => r as Role);
}

const roster = (team: TeamBundle): PoolPlayer[] =>
  team.roster.map((p) => ({ name: p.name, role: p.role, pool: p.pool.map((c) => ({ champion: c.champion, games: c.winRate.n })).sort((a, b) => b.games - a.games) }));

const pairsOf = (pairs: LeagueBundle["pairs"], source: PressurePair["source"]): PressurePair[] =>
  (pairs ?? []).map((p) => ({ a: p.a, b: p.b, together: p.together.k, games: p.together.n, source }));

export interface PressureContext {
  league: LeagueBundle;
  ours?: TeamBundle | null;
  theirs?: TeamBundle | null;
  fearless: FearlessMode;
  gamesAfter: number;
}

export function pressureFacts({ league, ours, theirs, fearless, gamesAfter }: PressureContext): PressureFacts {
  const champions: PressureChampion[] = league.champions.map((c) => ({
    champion: c.champion,
    roles: rolesOf(c),
    tags: [...c.tags, ...kitTagsFor(c.champion).flatMap((t) => (t.core ? [t.id] : []))],
    presence: { k: c.presence.k, n: c.presence.n },
  }));
  const labels = new Map(BUILT_IN_TAGS.map((t) => [t.id, t.label]));
  return {
    champions,
    ...(ours ? { ourRoster: roster(ours) } : {}),
    ...(theirs ? { theirRoster: roster(theirs) } : {}),
    pairs: [...(ours ? pairsOf(ours.pairs, "us") : []), ...(theirs ? pairsOf(theirs.pairs, "them") : []), ...pairsOf(league.pairs, "league")],
    needTags: NEED_TAGS.map((id) => ({ id, label: labels.get(id) ?? id })),
    fearless,
    gamesAfter,
    key: championKey,
  };
}

/** Where the counts come from, for the list's tooltip. */
export function pressureSource({ league, ours, theirs }: PressureContext): string {
  const teams = [ours, theirs].flatMap((t) => (t ? [`${t.name} (${t.window.games} games)`] : []));
  return `${league.league}, patches ${league.window.label} (${league.window.games} games)${teams.length > 0 ? `; ${teams.join(", ")}` : ""}`;
}
