import { championKey } from "../data/champions";

// Matching what the coach types to a champion, fast enough to keep up with a broadcast draft.

export interface ChampionMatch {
  name: string;
  /** Fearless or this draft rules it out for the team on the clock. Listed last, never first. */
  unavailable: boolean;
}

const words = (name: string) => name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const initials = (name: string) => words(name).map((w) => w[0]).join("");

/** How well a name matches: lower is better, undefined is no match. */
function rank(name: string, query: string): number | undefined {
  const key = championKey(name);
  if (key === query) return 0;
  if (key.startsWith(query)) return 1;
  if (words(name).some((w) => w.startsWith(query))) return 2;
  if (query.length >= 2 && initials(name).startsWith(query)) return 3;
  if (query.length >= 2 && key.includes(query)) return 4;
  return undefined;
}

/**
 * Champions matching the text, best first: exact, start of the name, start of a word, initials
 * ("tf" for Twisted Fate), then anywhere in the name. Unavailable champions come after the rest.
 */
export function matchChampions(text: string, names: readonly string[], unavailable: ReadonlySet<string>, limit = 6): ChampionMatch[] {
  const query = championKey(text);
  if (!query) return [];
  return names
    .flatMap((name) => {
      const r = rank(name, query);
      return r === undefined ? [] : [{ name, r, unavailable: unavailable.has(championKey(name)) }];
    })
    .sort((a, b) => Number(a.unavailable) - Number(b.unavailable) || a.r - b.r || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map(({ name, unavailable: u }) => ({ name, unavailable: u }));
}
