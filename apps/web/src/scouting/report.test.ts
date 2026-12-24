import { describe, expect, it } from "vitest";
import type { Evidence, LeagueBundle, TeamBundle } from "../data/bundles";
import { scoutingReport } from "./report";

const ev = (k: number, n: number): Evidence => ({ value: n === 0 ? null : k / n, k, n, lowEvidence: n < 5 });
const win = { label: "16.15-16.17", patches: ["16.17", "16.16", "16.15"], games: 20 };
const champ = (champion: string, k: number, n: number) => ({ champion, rate: ev(k, n) });
const pool = (champion: string, n: number, lastPatch = "16.17") => ({ champion, winRate: ev(0, n), lastPatch });

const team: TeamBundle = {
  teamId: "tl",
  name: "Team Liquid",
  league: "LCS",
  window: win,
  record: ev(12, 20),
  bySideAndPickOrder: [
    { side: "red", pickOrder: "second", winRate: ev(2, 6) },
    { side: "blue", pickOrder: "first", winRate: ev(4, 5) },
  ],
  roster: [
    { playerId: "s", name: "CoreJJ", role: "support", games: 20, pool: [pool("Rell", 2), pool("Rakan", 6), pool("Bard", 6, "16.15")] },
    { playerId: "t", name: "Morgan", role: "top", games: 19, pool: [pool("Ornn", 3), pool("Gnar", 1)] },
  ],
  bans: {
    by: { blue: [champ("Azir", 6, 10), champ("Vi", 2, 10)], red: [champ("Azir", 3, 10)] },
    against: { blue: [champ("Lucian", 4, 10)], red: [] },
  },
  firstRotationPicks: { first: [champ("Rakan", 3, 9)], second: [] },
  minPairGames: 3,
  pairs: [
    { a: "Bard", b: "Caitlyn", together: ev(3, 20) },
    { a: "Rakan", b: "Xayah", together: ev(4, 20) },
  ],
};

const leagueChamp = (champion: string, banK: number) => ({ champion, tags: [], roles: {}, presence: ev(banK, 80), pickRate: ev(0, 80), banRate: ev(banK, 80), winRate: ev(0, 0) });
const league: LeagueBundle = { league: "LCS", window: { label: "16.11-16.17", patches: [], games: 80 }, champions: [leagueChamp("Azir", 40), leagueChamp("Vi", 4)] };

describe("scoutingReport", () => {
  const r = scoutingReport(team, league);

  it("keeps all four side and pick-order combinations, leaving the unplayed ones empty", () => {
    expect(r.bySideAndOrder.map((c) => [c.side, c.order, c.record?.n])).toEqual([
      ["blue", "first", 5],
      ["blue", "second", undefined],
      ["red", "first", undefined],
      ["red", "second", 6],
    ]);
    expect(r.record).toMatchObject({ k: 12, n: 20, patchWindow: "16.15-16.17", teamId: "tl" });
  });

  it("lists players in role order, comfort picks by games then most recent, never by win rate", () => {
    expect(r.players.map((p) => p.name)).toEqual(["Morgan", "CoreJJ"]);
    expect(r.players[1]?.comfort.map((c) => c.champion)).toEqual(["Rakan", "Bard", "Rell"]);
    expect(r.players[1]?.comfort[0]).toEqual({ champion: "Rakan", games: 6, lastPatch: "16.17" });
  });

  it("puts each ban beside the league's rate, and marks the ones well above it", () => {
    const blue = r.bans.by.blue;
    expect(blue.map((b) => [b.champion, b.rate.k, b.rate.n, b.league?.k, b.aboveLeague])).toEqual([
      ["Azir", 6, 10, 40, false], // 60% against a 50% league rate
      ["Vi", 2, 10, 4, false], // 20% against 5%, but only 2 bans: too few to call
    ]);
  });

  it("calls a ban above the league at 1.5 times its rate with 3 or more bans", () => {
    const busy = scoutingReport({ ...team, bans: { ...team.bans, by: { blue: [champ("Vi", 4, 10)], red: [] } } }, league);
    expect(busy.bans.by.blue[0]).toMatchObject({ champion: "Vi", aboveLeague: true });
    const unknown = scoutingReport({ ...team, bans: { ...team.bans, by: { blue: [champ("Smolder", 3, 10)], red: [] } } }, league);
    expect(unknown.bans.by.blue[0]).toMatchObject({ champion: "Smolder", aboveLeague: true });
    expect(unknown.bans.by.blue[0]?.league).toBeUndefined();
  });

  it("orders pairs most common first and keeps first-rotation picks per pick order", () => {
    expect(r.pairs.map((p) => `${p.a}+${p.b}`)).toEqual(["Rakan+Xayah", "Bard+Caitlyn"]);
    expect(r.firstRotation.first[0]).toMatchObject({ champion: "Rakan", rate: { k: 3, n: 9 } });
    expect(r.firstRotation.second).toEqual([]);
  });

  it("works without a league bundle", () => {
    const alone = scoutingReport(team, null);
    expect(alone.bans.by.blue[0]?.league).toBeUndefined();
    expect(alone.bans.by.blue[0]?.aboveLeague).toBe(false);
  });
});
