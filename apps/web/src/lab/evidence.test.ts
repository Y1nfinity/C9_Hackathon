import type { Token } from "@c9/model";
import { describe, expect, it } from "vitest";
import type { Evidence, LeagueBundle, TeamBundle } from "../data/bundles";
import { banPairsAmong, championEvidence, evidence, evidenceText, inkPair, pairEvidence, pairsAmong, pairText, teamBans } from "./evidence";

const e = (k: number, n: number): Evidence => ({ value: n ? k / n : null, k, n, lowEvidence: n < 5 });
const window = { label: "16.1-16.3", patches: [], games: 74 };
const league: LeagueBundle = {
  league: "LCS",
  window,
  champions: [
    {
      champion: "Vi", tags: [], roles: {}, presence: e(48, 74), pickRate: e(12, 74), banRate: e(36, 74), winRate: e(6, 12),
      byGame: { G1: { presence: e(0, 24), pickRate: e(0, 24), banRate: e(0, 24) }, G2: { presence: e(0, 0), pickRate: e(0, 0), banRate: e(0, 0) } },
    },
  ],
  minPairGames: 5,
  pairs: [{ a: "Lulu", b: "Yunara", together: e(14, 74) }, { a: "Lucian", b: "Milio", together: e(16, 74) }],
  banPairs: [{ a: "Nocturne", b: "Vi", together: e(19, 74), expected: 10.6 }],
};

describe("evidence", () => {
  it("carries k, n and the patches, and has nothing to say without games", () => {
    expect(evidence("x", e(61, 74), window)).toEqual({ statKey: "x", value: 61 / 74, k: 61, n: 74, patchWindow: "16.1-16.3" });
    expect(evidence("x", e(1, 3), window)?.lowEvidence).toBe(true);
    expect(evidence("x", e(0, 0), window)).toBeUndefined();
    expect(evidenceText({ statKey: "x", value: 61 / 74, k: 61, n: 74, patchWindow: "" })).toBe("82% (61 of 74)");
  });

  it("tells a real 0 from no data", () => {
    const vi = championEvidence(league, "Vi");
    expect(vi?.byGame).toMatchObject([{ bucket: "G1", present: { value: 0, n: 24 } }]);
    expect(championEvidence(league, "Teemo")).toBeUndefined();
  });
});

describe("pairs", () => {
  it("finds a pair either way round", () => {
    const p = pairEvidence(league, "Yunara", "Lulu");
    expect(p && pairText(p)).toBe("Same team in 14 of 74 games");
  });

  it("says fewer, not zero, for a pair that isn't listed", () => {
    const p = pairEvidence(league, "Vi", "Lulu");
    expect(p && pairText(p)).toBe("Same team in fewer than 5 of 74 games");
    expect(pairEvidence({ window }, "Vi", "Lulu")).toBeUndefined();
  });

  it("lists known pairs, most common first", () => {
    expect(pairsAmong(league, ["Yunara", "Milio", "Lulu", "Lucian"]).map((p) => p.together.k)).toEqual([16, 14]);
  });

  it("only counts ban pairs across the two teams", () => {
    const ban = (champion: string): Token => ({ id: champion, champion, containerId: null, as: "ban" });
    expect(banPairsAmong(league, [ban("Vi")], [ban("Nocturne")])).toMatchObject([{ together: { k: 19 }, expected: 10.6 }]);
    expect(banPairsAmong(league, [ban("Vi"), ban("Nocturne")], [])).toEqual([]);
  });

  it("leaves out ban pairs that only happen as often as chance", () => {
    const asChance = { ...league, banPairs: [{ a: "Olaf", b: "Vi", together: e(6, 74), expected: 7.5 }] };
    const ban = (champion: string): Token => ({ id: champion, champion, containerId: null, as: "ban" });
    expect(banPairsAmong(asChance, [ban("Olaf")], [ban("Vi")])).toEqual([]);
  });
});

describe("team bans", () => {
  const row = (champion: string, k: number, n: number) => ({ champion, rate: e(k, n) });
  const team: TeamBundle = {
    teamId: "t",
    name: "Team",
    league: "LCS",
    window,
    record: e(18, 30),
    roster: [],
    bans: { by: { blue: [row("Vi", 7, 12)], red: [row("Olaf", 10, 18), row("Vi", 2, 18)] }, against: { blue: [], red: [] } },
    firstRotationPicks: { first: [], second: [] },
  };

  it("uses one side when it's known, and adds both up when it isn't", () => {
    expect(teamBans(team, "blue").map((b) => [b.champion, b.rate.k, b.rate.n])).toEqual([["Vi", 7, 12]]);
    expect(teamBans(team, undefined).map((b) => [b.champion, b.rate.k, b.rate.n])).toEqual([["Olaf", 10, 30], ["Vi", 9, 30]]);
  });
});

describe("inkPair", () => {
  const t = (id: string, more: Partial<Token> = {}): Token => ({ id, champion: id, containerId: "A", by: "us", as: "pick", ...more });
  const run = (...tokens: Token[]) => inkPair({ id: "s", tokenIds: tokens.map((x) => x.id) }, Object.fromEntries(tokens.map((x) => [x.id, x])), new Map());

  it("needs exactly two of our picks in the same container", () => {
    expect(run(t("Lulu"), t("Yunara", { as: "maybe" }))).toMatchObject({ a: { id: "Lulu" }, b: { id: "Yunara" } });
    expect(run(t("Lulu"), t("Vi", { by: "them" }), t("Yunara"))).toMatchObject({ a: { id: "Lulu" }, b: { id: "Yunara" } });
    expect(run(t("Lulu"), t("Vi"), t("Yunara"))).toBeUndefined();
    expect(run(t("Lulu"), t("Yunara", { containerId: "B" }))).toBeUndefined();
    expect(run(t("Lulu"), t("Yunara", { as: "ban" }))).toBeUndefined();
    expect(run(t("Lulu"), t("Yunara", { removed: true }))).toBeUndefined();
  });
});
