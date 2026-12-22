import type { Board, SeriesPlan } from "@c9/model";
import { describe, expect, it } from "vitest";
import type { Evidence, LeagueBundle, TeamBundle } from "../data/bundles";
import { advisorOptions, budgetFor, bucketOf, contestedInGame, usedInSeries } from "./readouts";

const ev = (k: number, n: number): Evidence => ({ value: n === 0 ? null : k / n, k, n, lowEvidence: n < 5 });
const window = { label: "16.15-16.17", patches: ["16.17", "16.16", "16.15"], games: 30 };
const pool = (champion: string, n: number, lastPatch = "16.17") => ({ champion, winRate: ev(Math.floor(n / 2), n), lastPatch });

const team = (teamId: string, cells: TeamBundle["bySideAndPickOrder"] = []): TeamBundle => ({
  teamId,
  name: teamId,
  league: "LCS",
  window,
  record: ev(18, 30),
  bySideAndPickOrder: cells,
  roster: [{ playerId: "p1", name: "Thanatos", role: "top", games: 30, pool: [pool("Gnar", 2, "16.15"), pool("Rumble", 5), pool("K'Sante", 4), pool("Jax", 1), pool("Ornn", 2, "16.17")] }],
  bans: { by: { blue: [], red: [] }, against: { blue: [], red: [] } },
  firstRotationPicks: { first: [{ champion: "Ezreal", rate: ev(6, 14) }], second: [{ champion: "Lulu", rate: ev(3, 16) }] },
});

const champ = (champion: string, roles: LeagueBundle["champions"][number]["roles"], presence: Evidence, byGame?: LeagueBundle["champions"][number]["byGame"]) => ({
  champion,
  tags: [],
  roles,
  presence,
  pickRate: ev(0, 74),
  banRate: ev(0, 74),
  winRate: ev(0, 0),
  ...(byGame ? { byGame } : {}),
});

const league: LeagueBundle = {
  league: "LCS",
  window: { label: "16.11-16.17", patches: [], games: 74 },
  sides: { blueWinRate: ev(52, 74), firstPickWinRate: ev(28, 74), firstPickOnRed: ev(52, 74) },
  champions: [
    champ("Sion", { top: ev(9, 10) }, ev(30, 74), { G1: { presence: ev(10, 24), pickRate: ev(1, 24), banRate: ev(9, 24) } }),
    champ("Rumble", { top: ev(20, 21) }, ev(32, 74), { G1: { presence: ev(20, 24), pickRate: ev(5, 24), banRate: ev(15, 24) } }),
    champ("Ashe", { top: ev(1, 10), bot: ev(9, 10) }, ev(40, 74)), // top share under 15%
    champ("Malphite", { top: ev(5, 5) }, ev(5, 74)), // not present enough
  ],
};

describe("budgetFor", () => {
  it("puts each pool champion in a tier by games, then most recent first", () => {
    const [p] = budgetFor(team("c9"), null, [], new Map());
    expect(p?.tiers.map((t) => t.map((c) => c.champion))).toEqual([["Rumble"], ["K'Sante", "Ornn", "Gnar"], ["Jax"]]);
  });

  it("adds league champions common in the role to tier 3, with their presence", () => {
    const [p] = budgetFor(team("c9"), league, [], new Map());
    const extra = p?.tiers[2].filter((c) => c.games === 0);
    expect(extra?.map((c) => c.champion)).toEqual(["Sion"]); // Rumble is already in the pool; Ashe and Malphite don't qualify
    expect(extra?.[0]?.presence).toMatchObject({ value: 30 / 74, n: 74 });
  });

  it("moves Fearless-locked champions to the used row, saying which game took them", () => {
    const [p] = budgetFor(team("c9"), league, ["Rumble", "Sion"], new Map([["rumble", { gameNumber: 1, by: "them" as const }]]));
    expect(p?.tiers[0]).toEqual([]);
    expect(p?.used).toEqual([{ champion: "Rumble", games: 5, lastPatch: "16.17", usedIn: { gameNumber: 1, by: "them" } }]);
    expect(p?.tiers[2].map((c) => c.champion)).not.toContain("Sion");
  });
});

describe("usedInSeries", () => {
  it("records who picked what in earlier games, through a change of pick order", () => {
    const board = (ourDrafter: "first" | "second", picks: [string, "first" | "second"][]): Board => ({
      id: "b",
      ourSide: "blue",
      ourDrafter,
      lockedOut: { us: [], them: [] },
      actions: [{ step: 1, drafter: "first", type: "ban", champion: "Azir" }, ...picks.map(([champion, drafter], i) => ({ step: 7 + i, drafter, type: "pick" as const, champion }))],
    });
    const plan: SeriesPlan = {
      id: "s",
      ourTeamId: "a",
      opponentTeamId: "b",
      format: "bo3",
      fearless: "full",
      games: [
        { gameNumber: 1, result: board("first", [["Rumble", "first"]]) },
        { gameNumber: 2, result: board("second", [["Vi", "first"], ["Lulu", "second"]]) },
        { gameNumber: 3, result: board("first", [["Jax", "first"]]) },
      ],
    };
    const used = usedInSeries(plan, 3);
    expect(Object.fromEntries(used)).toEqual({ rumble: { gameNumber: 1, by: "us" }, vi: { gameNumber: 2, by: "them" }, lulu: { gameNumber: 2, by: "us" } });
  });
});

describe("advisorOptions", () => {
  const ours = team("c9", [{ side: "blue", pickOrder: "first", winRate: ev(3, 4) }, { side: "red", pickOrder: "first", winRate: ev(5, 10) }]);
  const theirs = team("tl", [{ side: "red", pickOrder: "second", winRate: ev(2, 6) }]);

  it("gives four options, each with our record and the opponent's on the other side and order", () => {
    const options = advisorOptions(ours, theirs, league);
    expect(options.map((o) => `${o.side}-${o.order}`)).toEqual(["blue-first", "blue-second", "red-first", "red-second"]);
    const blueFirst = options[0];
    expect(blueFirst?.ours).toMatchObject({ value: 0.75, k: 3, n: 4, lowEvidence: true, patchWindow: "16.15-16.17" });
    expect(blueFirst?.theirs).toMatchObject({ k: 2, n: 6 }); // they'd be red, second
    expect(blueFirst?.theirFirstRotation[0]?.champion).toBe("Lulu"); // they draft second
  });

  it("leaves a combination a team never played empty, not zero", () => {
    expect(advisorOptions(ours, theirs, league)[1]?.ours).toBeUndefined();
  });

  it("turns the league's blue and first-pick results into red and second-pick ones", () => {
    const [, , redFirst, redSecond] = advisorOptions(ours, theirs, league);
    expect(redFirst?.leagueSide).toMatchObject({ k: 22, n: 74 });
    expect(redFirst?.leagueOrder).toMatchObject({ k: 28, n: 74 });
    expect(redSecond?.leagueOrder).toMatchObject({ k: 46, n: 74 });
  });
});

describe("contestedInGame", () => {
  it("ranks champions by presence in that game of the series", () => {
    expect(bucketOf(1)).toBe("G1");
    expect(bucketOf(4)).toBe("G3+");
    expect(contestedInGame(league, 1).map((c) => c.champion)).toEqual(["Rumble", "Sion"]);
    expect(contestedInGame(league, 2)).toEqual([]);
  });
});
