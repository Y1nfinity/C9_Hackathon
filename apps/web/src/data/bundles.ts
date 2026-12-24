import type { Role } from "@c9/model";
import { create } from "zustand";

// Loads the aggregate stats bundles written by `pipeline.build_bundles` into public/bundles/.
// Missing bundles (pipeline not run yet) are not an error: the app works without stats.

export interface Evidence {
  value: number | null;
  k: number;
  n: number;
  lowEvidence: boolean;
  shrunk?: number;
}

export interface BundleWindow {
  label: string;
  patches: string[];
  games: number;
}

/** Game 1, game 2, or game 3 and later of a series. */
export type GameBucket = "G1" | "G2" | "G3+";

export interface LeagueChampion {
  champion: string;
  tags: string[];
  roles: Record<string, Evidence>;
  presence: Evidence;
  pickRate: Evidence;
  banRate: Evidence;
  winRate: Evidence;
  /** Missing in bundles built before T02b. */
  byGame?: Partial<Record<GameBucket, { presence: Evidence; pickRate: Evidence; banRate: Evidence }>>;
}

export interface Pair {
  a: string;
  b: string;
  together: Evidence;
}

export interface LeagueBundle {
  league: string;
  window: BundleWindow;
  /** Side and pick-order results in the window. */
  sides?: { blueWinRate: Evidence; firstPickWinRate: Evidence; firstPickOnRed: Evidence };
  /** Games in the window by game of the series. */
  gamesByBucket?: Partial<Record<GameBucket, number>>;
  champions: LeagueChampion[];
  /** Pairs are only listed from this many games up. */
  minPairGames?: number;
  /** Two champions on the same team. */
  pairs?: Pair[];
  /** Two champions banned by opposite teams in the first ban phase; `expected` is chance alone. */
  banPairs?: (Pair & { expected: number })[];
}

interface TeamChampion {
  champion: string;
  rate: Evidence;
}

export interface TeamBundle {
  teamId: string;
  name: string;
  league: string;
  window: BundleWindow;
  record: Evidence;
  /** The team's results by map side and pick order. A combination it never played is missing. */
  bySideAndPickOrder?: { side: "blue" | "red"; pickOrder: "first" | "second"; winRate: Evidence }[];
  roster: { playerId: string; name: string; role: Role; games: number; pool: { champion: string; winRate: Evidence; lastPatch: string }[] }[];
  bans: { by: Record<"blue" | "red", TeamChampion[]>; against: Record<"blue" | "red", TeamChampion[]> };
  firstRotationPicks: Record<"first" | "second", TeamChampion[]>;
  minPairGames?: number;
  pairs?: Pair[];
}

export interface BundleIndex {
  builtAt: string;
  leagues: { league: string; slug: string; window: BundleWindow }[];
  teams: { teamId: string; name: string; league: string; window: BundleWindow }[];
}

/** A missing key hasn't been asked for or is loading; null means there is no such file. */
interface BundleState {
  index?: BundleIndex | null;
  leagues: Record<string, LeagueBundle | null>;
  teams: Record<string, TeamBundle | null>;
}

export const useBundles = create<BundleState>(() => ({ leagues: {}, teams: {} }));

/** How long to wait for a stats file before treating it as unavailable. */
const FETCH_TIMEOUT_MS = 15_000;

/** A missing file (pipeline not run for it) is normal and returns null; a failed request also warns. */
async function getJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}bundles/${path}`, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch (err) {
    console.warn(`Stats file ${path} couldn't be loaded; showing it as unavailable.`, err);
    return null;
  }
}

const asked = new Set<string>();

/** Fetch a bundle once; later calls do nothing. */
function load<T>(path: string, save: (bundle: T | null) => void) {
  if (asked.has(path)) return;
  asked.add(path);
  void getJson<T>(path).then(save);
}

export const loadIndex = () => load<BundleIndex>("index.json", (index) => useBundles.setState({ index }));
export const loadLeague = (slug: string) =>
  load<LeagueBundle>(`leagues/${slug}.json`, (b) => useBundles.setState((s) => ({ leagues: { ...s.leagues, [slug]: b } })));
export const loadTeam = (id: string) =>
  load<TeamBundle>(`teams/${id}.json`, (b) => useBundles.setState((s) => ({ teams: { ...s.teams, [id]: b } })));

/** The league whose stats are shown: the coach's choice, or LCS. */
export const leagueSlug = (chosen: string | null, index: BundleIndex | null | undefined): string | null =>
  chosen ?? index?.leagues.find((l) => l.league === "LCS")?.slug ?? index?.leagues[0]?.slug ?? null;
