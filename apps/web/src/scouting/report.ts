import type { ChampionId, EvidenceRef, Role, Side } from "@c9/model";
import type { BundleWindow, LeagueBundle, TeamBundle } from "../data/bundles";
import { championKey } from "../data/champions";
import { evidence, pairsAmong, teamFirstRotation } from "../lab/evidence";

// A scouting report on one team, built from its stats bundle and its league's. Every number is an
// EvidenceRef with its sample size; what the data doesn't have is left out, never shown as 0.

export const ROLE_ORDER: readonly Role[] = ["top", "jungle", "mid", "bot", "support"];

/** A team's ban counts as "well above the league" from this multiple of the league's rate... */
export const ABOVE_LEAGUE = 1.5;
/** ...and only with at least this many bans behind it. */
export const ABOVE_LEAGUE_MIN_BANS = 3;
/** Comfort picks listed per player. */
export const COMFORT_PICKS = 6;

export type PickOrder = "first" | "second";

export interface ScoutedChampion {
  champion: ChampionId;
  /** Games the player played it in the team's window. */
  games: number;
  lastPatch?: string;
}

export interface ScoutedPlayer {
  playerId: string;
  name: string;
  role: Role;
  games: number;
  comfort: ScoutedChampion[];
}

export interface ScoutedBan {
  champion: ChampionId;
  rate: EvidenceRef;
  /** The league's ban rate for the same champion, over all its games. */
  league?: EvidenceRef;
  aboveLeague: boolean;
}

export interface ScoutingReport {
  teamId: string;
  name: string;
  league: string;
  window: BundleWindow;
  record?: EvidenceRef;
  /** All four combinations; `record` is missing for one the team never played. */
  bySideAndOrder: { side: Side; order: PickOrder; record?: EvidenceRef }[];
  players: ScoutedPlayer[];
  bans: Record<"by" | "against", Record<Side, ScoutedBan[]>>;
  firstRotation: Record<PickOrder, { champion: ChampionId; rate: EvidenceRef }[]>;
  pairs: { a: ChampionId; b: ChampionId; together: EvidenceRef }[];
}

const patchValue = (p: string | undefined) => {
  const [major = 0, minor = 0] = (p ?? "").split(".").map(Number);
  return major * 1000 + minor;
};

function bansOf(team: TeamBundle, league: LeagueBundle | null, who: "by" | "against", side: Side): ScoutedBan[] {
  const leagueRates = new Map(league?.champions.map((c) => [championKey(c.champion), c.banRate]) ?? []);
  return team.bans[who][side].flatMap(({ champion, rate }) => {
    const ref = evidence(`team.bans.${who}.${side}`, rate, team.window, team.teamId);
    if (!ref) return [];
    const leagueRef = league ? evidence("league.banRate", leagueRates.get(championKey(champion)), league.window) : undefined;
    const enough = (ref.k ?? 0) >= ABOVE_LEAGUE_MIN_BANS;
    // A champion the league never banned counts as a 0% league rate.
    const aboveLeague = league !== null && enough && ref.value >= ABOVE_LEAGUE * (leagueRef?.value ?? 0);
    return [{ champion, rate: ref, ...(leagueRef ? { league: leagueRef } : {}), aboveLeague }];
  });
}

export function scoutingReport(team: TeamBundle, league: LeagueBundle | null): ScoutingReport {
  const record = evidence("team.record", team.record, team.window, team.teamId);
  const bySideAndOrder = (["blue", "red"] as const).flatMap((side) =>
    (["first", "second"] as const).map((order) => {
      const cell = team.bySideAndPickOrder?.find((c) => c.side === side && c.pickOrder === order);
      const ref = cell ? evidence(`team.record.${side}.${order}`, cell.winRate, team.window, team.teamId) : undefined;
      return ref ? { side, order, record: ref } : { side, order };
    }),
  );
  const players = [...team.roster]
    .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role))
    .map((p) => ({
      playerId: p.playerId,
      name: p.name,
      role: p.role,
      games: p.games,
      comfort: [...p.pool]
        .sort((a, b) => b.winRate.n - a.winRate.n || patchValue(b.lastPatch) - patchValue(a.lastPatch) || a.champion.localeCompare(b.champion))
        .slice(0, COMFORT_PICKS)
        .map((c) => ({ champion: c.champion, games: c.winRate.n, lastPatch: c.lastPatch })),
    }));
  const pairSource = { pairs: team.pairs, minPairGames: team.minPairGames, window: team.window };
  const listed = [...new Set((team.pairs ?? []).flatMap((p) => [p.a, p.b]))];
  return {
    teamId: team.teamId,
    name: team.name,
    league: team.league,
    window: team.window,
    ...(record ? { record } : {}),
    bySideAndOrder,
    players,
    bans: {
      by: { blue: bansOf(team, league, "by", "blue"), red: bansOf(team, league, "by", "red") },
      against: { blue: bansOf(team, league, "against", "blue"), red: bansOf(team, league, "against", "red") },
    },
    firstRotation: { first: teamFirstRotation(team, "first"), second: teamFirstRotation(team, "second") },
    pairs: pairsAmong(pairSource, listed, team.teamId).map(({ a, b, together }) => ({ a, b, together })),
  };
}
