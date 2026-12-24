import { describe, expect, it } from "vitest";
import type { Evidence, LeagueBundle, TeamBundle } from "../data/bundles";
import { draftStateFacts, TOP_TIER } from "./stateFacts";

const ev = (k: number, n: number): Evidence => ({ value: n === 0 ? null : k / n, k, n, lowEvidence: n < 5 });
const c = (champion: string, present: number, g3: number, roles: Record<string, Evidence> = {}) => ({
  champion,
  tags: [],
  roles,
  presence: ev(present, 80),
  pickRate: ev(0, 80),
  banRate: ev(0, 80),
  winRate: ev(0, 0),
  byGame: { "G3+": { presence: ev(g3, 20), pickRate: ev(0, 20), banRate: ev(0, 20) } },
});
const league: LeagueBundle = {
  league: "LCS",
  window: { label: "16.11-16.17", patches: [], games: 80 },
  gamesByBucket: { "G3+": 20 },
  champions: [c("Azir", 60, 5), c("Ornn", 30, 15, { top: ev(9, 10), support: ev(1, 10) }), c("Rell", 0, 0), ...Array.from({ length: 12 }, (_, i) => c(`Champ${i}`, 20 - i, 1))],
};
const them: TeamBundle = {
  teamId: "tl",
  name: "Team Liquid",
  league: "LCS",
  window: { label: "16.15-16.17", patches: [], games: 19 },
  record: ev(14, 19),
  roster: [{ playerId: "m", name: "Morgan", role: "top", games: 19, pool: [{ champion: "Gnar", winRate: ev(0, 1), lastPatch: "16.17" }, { champion: "Ornn", winRate: ev(2, 3), lastPatch: "16.17" }] }],
  bans: { by: { blue: [], red: [] }, against: { blue: [], red: [] } },
  firstRotationPicks: { first: [], second: [] },
};

describe("draftStateFacts", () => {
  it("ranks the league's top tier by presence, and by the game of the series when given", () => {
    const all = draftStateFacts(league, undefined);
    expect(all.ranking).toHaveLength(TOP_TIER);
    expect(all.ranking.slice(0, 2)).toEqual(["Azir", "Ornn"]);
    expect(all.ranking).not.toContain("Rell"); // never picked or banned
    expect(all.rankingSource).toBe("Most picked or banned in LCS, patches 16.11-16.17 (80 games)");
    const g3 = draftStateFacts(league, undefined, 3);
    expect(g3.ranking[0]).toBe("Ornn");
    expect(g3.rankingSource).toContain("game 3+ of a series");
    expect(g3.rankingSource).toContain("(20 games)");
  });

  it("turns the opponent's roster into pools by games, and knows a champion's usual role", () => {
    const f = draftStateFacts(league, them);
    expect(f.roster).toEqual([{ name: "Morgan", role: "top", pool: [{ champion: "Ornn", games: 3 }, { champion: "Gnar", games: 1 }] }]);
    expect(f.usualRole("ornn")).toBe("top");
    expect(f.usualRole("Azir")).toBeUndefined();
    expect(draftStateFacts(league, undefined).roster).toBeUndefined();
  });
});
