import type { Reading } from "@c9/engine";
import { partyOfToken } from "@c9/engine";
import type { ChampionId, EvidenceRef, InkLink, Side, Token } from "@c9/model";
import type { BundleWindow, Evidence, GameBucket, LeagueBundle, Pair, TeamBundle } from "../data/bundles";
import { championKey } from "../data/champions";

// Turns bundle fields into EvidenceRefs: a value, its sample size and the patches it comes from.
// "No data" is undefined, never 0. A 0 here means it was looked for in n games and didn't happen.

export function evidence(statKey: string, e: Evidence | undefined, window: BundleWindow, teamId?: string): EvidenceRef | undefined {
  if (!e || e.value === null || e.n === 0) return undefined;
  return {
    statKey,
    value: e.value,
    k: e.k,
    n: e.n,
    patchWindow: window.label,
    ...(teamId ? { teamId } : {}),
    ...(e.lowEvidence ? { lowEvidence: true } : {}),
  };
}

/** "82% (61 of 74)" */
export const evidenceText = (e: EvidenceRef): string => `${Math.round(e.value * 100)}% (${e.k ?? Math.round(e.value * e.n)} of ${e.n})`;

export interface ChampionEvidence {
  champion: ChampionId;
  picked?: EvidenceRef;
  banned?: EvidenceRef;
  /** Picked or banned, by game of the series. */
  byGame: { bucket: GameBucket; present: EvidenceRef }[];
}

const BUCKETS: GameBucket[] = ["G1", "G2", "G3+"];

/** Undefined when nobody picked or banned the champion in the league's window. */
export function championEvidence(league: LeagueBundle, champion: ChampionId): ChampionEvidence | undefined {
  const key = championKey(champion);
  const c = league.champions.find((x) => championKey(x.champion) === key);
  if (!c) return undefined;
  return {
    champion,
    picked: evidence("league.pickRate", c.pickRate, league.window),
    banned: evidence("league.banRate", c.banRate, league.window),
    byGame: BUCKETS.flatMap((bucket) => {
      const present = evidence(`league.presence.${bucket}`, c.byGame?.[bucket]?.presence, league.window);
      return present ? [{ bucket, present }] : [];
    }),
  };
}

const isPair = (p: Pair, a: string, b: string) => {
  const keys = [championKey(p.a), championKey(p.b)];
  return keys.includes(championKey(a)) && keys.includes(championKey(b)) && championKey(a) !== championKey(b);
};

export type PairEvidence = { a: ChampionId; b: ChampionId } & (
  | { together: EvidenceRef }
  /** The bundle only lists pairs from `min` games up, so all we know is "fewer than that". */
  | { fewerThan: number; n: number; patchWindow: string }
);

type PairSource = Pick<LeagueBundle, "pairs" | "minPairGames" | "window">;

/** How often two champions were on the same team. Undefined when the bundle has no pair stats. */
export function pairEvidence(source: PairSource, a: ChampionId, b: ChampionId, teamId?: string): PairEvidence | undefined {
  if (!source.pairs || source.minPairGames === undefined) return undefined;
  const together = evidence("pair.together", source.pairs.find((p) => isPair(p, a, b))?.together, source.window, teamId);
  return together ? { a, b, together } : { a, b, fewerThan: source.minPairGames, n: source.window.games, patchWindow: source.window.label };
}

/** The same in a few characters, for the canvas: "14 of 74" or "under 5 of 74". */
export const pairShort = (p: PairEvidence): string =>
  "together" in p ? `${p.together.k} of ${p.together.n}` : `under ${p.fewerThan} of ${p.n}`;

export function pairText(p: PairEvidence): string {
  return "together" in p
    ? `Same team in ${p.together.k} of ${p.together.n} games`
    : `Same team in fewer than ${p.fewerThan} of ${p.n} games`;
}

/** Known pairs among some champions, most common first. Leaves out the ones that are too rare to list. */
export function pairsAmong(source: PairSource, champions: readonly ChampionId[], teamId?: string): (PairEvidence & { together: EvidenceRef })[] {
  const found = champions.flatMap((a, i) => champions.slice(i + 1).flatMap((b) => pairEvidence(source, a, b, teamId) ?? []));
  return found.flatMap((p) => ("together" in p ? [p] : [])).sort((x, y) => y.together.n * y.together.value - x.together.n * x.together.value);
}

export interface BanPairEvidence {
  a: ChampionId;
  b: ChampionId;
  together: EvidenceRef;
  /** Games this would happen in by chance, given how often each is banned. */
  expected: number;
}

/**
 * Bans that opposing teams trade in the first ban phase more often than chance alone would give,
 * for the bans in this reading. Furthest above chance first.
 */
export function banPairsAmong(league: LeagueBundle, ours: readonly Token[], theirs: readonly Token[]): BanPairEvidence[] {
  const found = ours.flatMap((a) =>
    theirs.flatMap((b) => {
      const pair = league.banPairs?.find((p) => isPair(p, a.champion, b.champion));
      const together = evidence("league.banPair", pair?.together, league.window);
      return pair && together ? [{ a: a.champion, b: b.champion, together, expected: pair.expected }] : [];
    }),
  );
  const above = (p: BanPairEvidence) => (p.together.k ?? 0) - p.expected;
  return found.filter((p) => above(p) >= 1).sort((x, y) => above(y) - above(x));
}

// ---- teams ----------------------------------------------------------------------------------

type Rated = { champion: ChampionId; rate: EvidenceRef };

/** One side's list, or both added up when the side isn't known. Most common first. */
function rated(statKey: string, team: TeamBundle, lists: { champion: string; rate: Evidence }[][]): Rated[] {
  const games = lists.reduce((n, l) => n + (l[0]?.rate.n ?? 0), 0);
  if (games === 0) return [];
  const k = new Map<string, number>();
  for (const { champion, rate } of lists.flat()) k.set(champion, (k.get(champion) ?? 0) + rate.k);
  return [...k.entries()]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .flatMap(([champion, count]) => {
      const rate = evidence(statKey, { value: count / games, k: count, n: games, lowEvidence: games < 5 }, team.window, team.teamId);
      return rate ? [{ champion, rate }] : [];
    });
}

export function teamBans(team: TeamBundle, side: Side | undefined): Rated[] {
  return rated("team.bans", team, side ? [team.bans.by[side]] : [team.bans.by.blue, team.bans.by.red]);
}

export function teamFirstRotation(team: TeamBundle, order: "first" | "second" | undefined): Rated[] {
  const picks = team.firstRotationPicks;
  return rated("team.firstRotation", team, order ? [picks[order]] : [picks.first, picks.second]);
}

// ---- ink ------------------------------------------------------------------------------------

/** The two champions a stroke joins, if it touches exactly two of our picks in one experiment. */
export function inkPair(link: InkLink, tokens: Record<string, Token>, readings: Map<string, Reading>) {
  const ours = link.tokenIds.flatMap((id) => {
    const t = tokens[id];
    if (!t || t.removed || t.as === "ban" || t.as === undefined) return [];
    const drafter = t.containerId ? readings.get(t.containerId)?.ourDrafter : undefined;
    return partyOfToken(t, drafter) === "us" ? [t] : [];
  });
  const [a, b] = ours;
  if (ours.length !== 2 || !a || !b || a.champion === b.champion || a.containerId !== b.containerId) return undefined;
  return { a, b };
}
