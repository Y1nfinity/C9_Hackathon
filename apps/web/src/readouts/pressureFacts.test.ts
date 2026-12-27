import { describe, expect, it } from "vitest";
import type { Evidence, LeagueBundle, TeamBundle } from "../data/bundles";
import { NEED_TAGS, pressureFacts, pressureSource, rolesOf } from "./pressureFacts";
import { reasonText, shortTag } from "./PressureList";

const ev = (k: number, n: number): Evidence => ({ value: n === 0 ? null : k / n, k, n, lowEvidence: n < 5 });
const c = (champion: string, roles: Record<string, Evidence>, tags: string[] = []) => ({ champion, tags, roles, presence: ev(30, 74), pickRate: ev(0, 74), banRate: ev(0, 74), winRate: ev(0, 0) });
const league: LeagueBundle = {
  league: "LCS",
  window: { label: "16.11-16.17", patches: [], games: 74 },
  champions: [c("Cassiopeia", { mid: ev(7, 9), bot: ev(2, 9) }, ["flex"]), c("Ornn", { top: ev(9, 10), support: ev(1, 10) }), c("Rakan", { support: ev(12, 12) })],
  pairs: [{ a: "Lucian", b: "Milio", together: ev(16, 74) }],
};
const team = (name: string, pairs: TeamBundle["pairs"] = []): TeamBundle => ({
  teamId: name,
  name,
  league: "LCS",
  window: { label: "16.15-16.17", patches: [], games: 19 },
  record: ev(14, 19),
  roster: [{ playerId: "p", name: "CoreJJ", role: "support", games: 19, pool: [{ champion: "Bard", winRate: ev(1, 3), lastPatch: "16.17" }, { champion: "Rakan", winRate: ev(3, 4), lastPatch: "16.17" }] }],
  bans: { by: { blue: [], red: [] }, against: { blue: [], red: [] } },
  firstRotationPicks: { first: [], second: [] },
  pairs,
});

describe("pressure facts", () => {
  it("counts a role from 2 picks and 20% of them", () => {
    expect(rolesOf(league.champions[0]!)).toEqual(["mid", "bot"]);
    expect(rolesOf(league.champions[1]!)).toEqual(["top"]); // one support game is not a role
  });

  it("takes pools by games played, pairs as counts, and core kit tags", () => {
    const theirs = team("Team Liquid", [{ a: "Rakan", b: "Xayah", together: ev(4, 19) }]);
    const f = pressureFacts({ league, ours: null, theirs, fearless: "full", gamesAfter: 1 });
    expect(f.theirRoster?.[0]?.pool).toEqual([
      { champion: "Rakan", games: 4 },
      { champion: "Bard", games: 3 },
    ]);
    expect(f.ourRoster).toBeUndefined();
    expect(f.pairs).toEqual([
      { a: "Rakan", b: "Xayah", together: 4, games: 19, source: "them" },
      { a: "Lucian", b: "Milio", together: 16, games: 74, source: "league" },
    ]);
    expect(f.needTags.map((t) => t.id)).toEqual([...NEED_TAGS]);
    expect(f.needTags.every((t) => t.label !== t.id)).toBe(true); // every need tag has a label
    expect(f.champions.find((x) => x.champion === "Rakan")?.tags).toContain("hard_engage"); // a core kit tag
  });

  it("names its sources with their game counts", () => {
    expect(pressureSource({ league, theirs: team("Team Liquid"), fearless: "full", gamesAfter: 0 })).toBe("LCS, patches 16.11-16.17 (74 games); Team Liquid (19 games)");
  });
});

describe("reason text", () => {
  const names: Record<string, string> = { b: "Orianna first", d: "Lucian answer", c: "Orianna is gone" };
  it("says each reason in words with its count", () => {
    expect(reasonText({ kind: "plan", breaks: ["b", "d"], blocks: ["c"], of: 4 }, (id) => names[id] ?? id)).toBe(
      "If they take it next: breaks Orianna first and Lucian answer; rules out a planned move in Orianna is gone (3 of 4 positions)",
    );
    expect(reasonText({ kind: "player", side: "them", player: "Quid", role: "mid", games: 4 })).toBe("their mid Quid: 4 games on it");
    expect(reasonText({ kind: "pair", side: "them", with: "Xayah", together: 4, games: 19, source: "them" })).toBe("pairs with their Xayah: 4 of their 19 games");
    expect(reasonText({ kind: "pair", side: "us", with: "Lucian", together: 16, games: 74, source: "league" })).toBe("pairs with our Lucian: 16 of 74 league games");
    expect(reasonText({ kind: "scarce", side: "us", tag: "hard_engage", label: "Hard engage", left: 1 })).toBe("the last Hard engage left for us");
    expect(reasonText({ kind: "scarce", side: "them", tag: "frontline", label: "Frontline", left: 3 })).toBe("1 of 3 Frontline left for them");
    expect(reasonText({ kind: "flex", sides: ["them"], roles: ["top", "jungle", "support"] })).toBe("flex for them: top, jungle and support");
    expect(reasonText({ kind: "flex", sides: ["us", "them"], roles: ["top", "support"] })).toBe("flex for both teams: top and support");
    expect(reasonText({ kind: "spend", player: "Loki", games: 6, gamesAfter: 1 })).toBe("spends Loki's 6-game pick, 1 game may follow");
  });
});

describe("short tag", () => {
  const p = (reasons: Parameters<typeof shortTag>[0]["reasons"]) => ({ champion: "X", openFor: { us: true, them: true }, reasons });
  it("leads with the plan, then the strongest of the rest", () => {
    expect(shortTag(p([{ kind: "player", side: "us", player: "Loki", role: "mid", games: 6 }, { kind: "plan", breaks: ["b"], blocks: [], of: 3 }]))).toBe("breaks 1 line");
    expect(shortTag(p([{ kind: "plan", breaks: [], blocks: ["c"], of: 3 }]))).toBe("in the plan");
    expect(
      shortTag(
        p([
          { kind: "player", side: "us", player: "Loki", role: "mid", games: 6 },
          { kind: "player", side: "them", player: "Quid", role: "mid", games: 3 },
        ]),
      ),
    ).toBe("both mids");
    expect(shortTag(p([{ kind: "flex", sides: ["us"], roles: ["top", "mid"] }, { kind: "scarce", side: "us", tag: "hard_engage", label: "Hard engage", left: 1 }]))).toBe("last hard engage");
    expect(shortTag(p([{ kind: "flex", sides: ["us"], roles: ["top", "mid"] }, { kind: "spend", player: "Loki", games: 6, gamesAfter: 1 }]))).toBe("flex");
  });
});
