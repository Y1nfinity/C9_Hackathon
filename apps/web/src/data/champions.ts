import { create } from "zustand";

// Champion names and icons from Riot Data Dragon, loaded at runtime. Names in the app are
// display names as GRID and Data Dragon write them ("K'Sante", "Wukong"); Data Dragon ids
// ("KSante", "MonkeyKing") are only used for icon URLs.

const DDRAGON = "https://ddragon.leagueoflegends.com";

export interface ChampionInfo {
  name: string;
  icon: string | null;
}

interface ChampionState {
  status: "loading" | "ready" | "offline";
  byKey: Record<string, ChampionInfo>;
  version: string | null;
}

/** "K'Sante" -> "ksante", "Nunu & Willump" -> "nunuwillump". Matches GRID and Data Dragon names. */
export const championKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

export const useChampions = create<ChampionState>(() => ({ status: "loading", byKey: {}, version: null }));

async function fetchWithTimeout(url: string, ms = 6000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function loadChampions(): Promise<void> {
  try {
    const versions = (await (await fetchWithTimeout(`${DDRAGON}/api/versions.json`)).json()) as string[];
    const version = versions[0];
    if (!version) throw new Error("no Data Dragon version");
    const res = await fetchWithTimeout(`${DDRAGON}/cdn/${version}/data/en_US/champion.json`);
    const data = (await res.json()) as { data: Record<string, { id: string; name: string }> };
    const byKey: Record<string, ChampionInfo> = {};
    for (const c of Object.values(data.data)) {
      byKey[championKey(c.name)] = { name: c.name, icon: `${DDRAGON}/cdn/${version}/img/champion/${c.id}.png` };
    }
    useChampions.setState({ status: "ready", byKey, version });
  } catch {
    // Offline or blocked: the app still works, with name tiles instead of icons.
    useChampions.setState({ status: "offline" });
  }
}

export function iconFor(name: string | null): string | null {
  if (!name) return null;
  return useChampions.getState().byKey[championKey(name)]?.icon ?? null;
}
