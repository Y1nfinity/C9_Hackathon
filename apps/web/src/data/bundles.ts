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

export interface LeagueChampion {
  champion: string;
  tags: string[];
  roles: Record<string, Evidence>;
  presence: Evidence;
  pickRate: Evidence;
  banRate: Evidence;
  winRate: Evidence;
}

export interface LeagueBundle {
  league: string;
  window: BundleWindow;
  champions: LeagueChampion[];
}

export interface BundleIndex {
  builtAt: string;
  leagues: { league: string; slug: string; window: BundleWindow }[];
  teams: { teamId: string; name: string; league: string; window: BundleWindow }[];
}

async function getJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}bundles/${path}`);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export const loadIndex = () => getJson<BundleIndex>("index.json");
export const loadLeague = (slug: string) => getJson<LeagueBundle>(`leagues/${slug}.json`);
