import type { Board, Branch, ChampionId, PlannedToken, Role, Trigger } from "@c9/model";
import { describe, expect, it } from "vitest";
import { applyAction, NO_LOCKOUTS } from "./draft";
import { stepAt } from "./draftOrder";
import { planRisk, type PressureChampion, pressureChampions, type PressureFacts, type PressureReason } from "./pressure";
import { snapshotOfBoard } from "./readouts";

function play(ourDrafter: "first" | "second", champions: ReadonlyArray<ChampionId | null>, lockedOut = NO_LOCKOUTS): Board {
  const empty: Board = { id: "g", ourSide: "blue", ourDrafter, actions: [], lockedOut };
  return champions.reduce<Board>((b, champion, i) => {
    const s = stepAt(i + 1);
    const res = applyAction(b, { step: s.step, drafter: s.drafter, type: s.type, champion });
    if (!res.ok) throw new Error(`step ${i + 1}: ${res.error.code}`);
    return res.board;
  }, empty);
}

const t = (champion: string, by: "us" | "them", as: PlannedToken["as"], step?: number): PlannedToken => ({ champion, by, as, ...(step ? { step } : {}) });
const node = (id: string, parentId: string | null, trigger: Trigger, response: PlannedToken[]): Branch => ({ id, parentId, trigger, response, evidence: [], ...(parentId ? { lineId: `${parentId}>${id}` } : {}) });

// The live-draft example: three bans; Orianna if she's open at B1; the bot lane if they ban her.
const OPENING = node("A", null, { kind: "always" }, [t("Cassiopeia", "us", "ban", 1), t("Nocturne", "us", "ban", 3), t("Olaf", "us", "ban", 5)]);
const ORI = node("B", "A", { kind: "open-at", champion: "Orianna", step: 7 }, [t("Orianna", "us", "pick", 7), t("Bard", "us", "maybe")]);
const GONE = node("C", "A", { kind: "banned", champion: "Orianna", by: "them" }, [t("Lucian", "us", "pick", 7), t("Milio", "us", "pick", 11)]);
const LATER = node("D", "B", { kind: "picked", champion: "Lucian", by: "them" }, [t("Varus", "us", "pick", 10)]);
const BOOK = [OPENING, ORI, GONE, LATER];
const BANS = ["Cassiopeia", "Vi", "Nocturne", "Akali", "Olaf"];

const champ = (champion: string, roles: Role[], tags: string[] = [], k = 10): PressureChampion => ({ champion, roles, tags, presence: { k, n: 40 } });
const ROLE: Record<string, Role> = { Orianna: "mid", Syndra: "mid", Lucian: "bot", Xayah: "bot", Rakan: "support", Milio: "support", Nautilus: "support", Rell: "support", Bard: "support", Varus: "bot", Sejuani: "jungle", Gragas: "top" };
const usualRole = (c: string) => ROLE[c];

const FACTS: PressureFacts = {
  champions: [
    champ("Orianna", ["mid"], [], 30),
    champ("Syndra", ["mid"], [], 12),
    champ("Lucian", ["bot"], [], 20),
    champ("Xayah", ["bot"]),
    champ("Rakan", ["support"], ["hard-engage"], 15),
    champ("Nautilus", ["support"], ["hard-engage"], 8),
    champ("Rell", ["support"], ["hard-engage"], 6),
    champ("Milio", ["support"], [], 18),
    champ("Gragas", ["top", "jungle", "support"], ["hard-engage"], 9),
    champ("Sejuani", ["jungle"], ["hard-engage"], 5),
    champ("Varus", ["bot", "mid"], [], 7),
  ],
  ourRoster: [
    { name: "Loki", role: "mid", pool: [{ champion: "Orianna", games: 6 }, { champion: "Syndra", games: 3 }] },
    { name: "Vulcan", role: "support", pool: [{ champion: "Rakan", games: 4 }] },
  ],
  theirRoster: [
    { name: "Quid", role: "mid", pool: [{ champion: "Orianna", games: 4 }, { champion: "Syndra", games: 1 }] },
    { name: "CoreJJ", role: "support", pool: [{ champion: "Rakan", games: 4 }, { champion: "Nautilus", games: 2 }] },
  ],
  pairs: [
    { a: "Rakan", b: "Xayah", together: 4, games: 19, source: "them" },
    { a: "Lucian", b: "Milio", together: 16, games: 74, source: "league" },
  ],
  needTags: [{ id: "hard-engage", label: "Hard engage" }],
  fearless: "full",
  gamesAfter: 1,
};

const kinds = (rs: PressureReason[]) => rs.map((r) => r.kind);

describe("planRisk", () => {
  it("counts the positions that break if they ban a champion the plan hangs on", () => {
    const board = play("first", BANS); // their R ban 3 (step 6) is next
    expect(planRisk({ branches: BOOK, board }, "Orianna")).toEqual({ breaks: ["B", "D"], blocks: [], of: 4 });
  });

  it("counts a lost planned move apart from a break", () => {
    const board = play("first", BANS);
    // Banning Lucian takes the bot lane answer (C) and rules out their Lucian pick (D).
    expect(planRisk({ branches: BOOK, board }, "Lucian")).toEqual({ breaks: ["D"], blocks: ["C"], of: 4 });
  });

  it("finds nothing for a champion the plan doesn't use", () => {
    expect(planRisk({ branches: BOOK, board: play("first", BANS) }, "Garen")).toEqual({ breaks: [], blocks: [], of: 4 });
  });

  it("looks past our own turns to their next one", () => {
    // After R ban 3 it's our B1 (step 7), then their R1 (step 8): Lucian picked by them there triggers D, breaks nothing.
    const board = play("first", [...BANS, "Lee Sin"]);
    expect(planRisk({ branches: BOOK, board }, "Lucian")?.breaks).toEqual([]);
  });

  it("has no answer when their next turn is a pick Fearless forbids them", () => {
    const board = play("first", [...BANS, "Lee Sin", "Orianna"], { us: [], them: ["Lucian"] });
    expect(planRisk({ branches: BOOK, board }, "Lucian")).toBeUndefined();
  });
});

describe("pressureChampions", () => {
  it("puts the champion the plan and both mids hang on first, with every reason and its count", () => {
    const board = play("first", BANS);
    const [first] = pressureChampions(snapshotOfBoard(board, usualRole), FACTS, { branches: BOOK, board });
    expect(first?.champion).toBe("Orianna");
    expect(first?.openFor).toEqual({ us: true, them: true });
    expect(first?.reasons).toEqual([
      { kind: "plan", breaks: ["B", "D"], blocks: [], of: 4 },
      { kind: "player", side: "us", player: "Loki", role: "mid", games: 6 },
      { kind: "player", side: "them", player: "Quid", role: "mid", games: 4 },
      { kind: "spend", player: "Loki", games: 6, gamesAfter: 1 },
    ]);
  });

  it("names a pair with a champion that side has picked, the team's own pair before the league's", () => {
    const board = play("first", [...BANS, "Lee Sin", "Orianna", "Xayah"]); // they took Xayah at R1
    const rakan = pressureChampions(snapshotOfBoard(board, usualRole), FACTS).find((p) => p.champion === "Rakan");
    expect(rakan?.reasons).toContainEqual({ kind: "pair", side: "them", with: "Xayah", together: 4, games: 19, source: "them" });
    expect(kinds(rakan?.reasons ?? [])).toContain("player");
  });

  it("marks the last few champions with a tag a side lacks, for the roles it still has open", () => {
    // Four open hard-engage champions, then three once Nautilus is banned: now scarce for both.
    const four = play("first", BANS);
    expect(pressureChampions(snapshotOfBoard(four, usualRole), FACTS, undefined, 20).flatMap((p) => p.reasons).some((r) => r.kind === "scarce")).toBe(false);
    const three = play("first", ["Nautilus", ...BANS.slice(1)]);
    const rell = pressureChampions(snapshotOfBoard(three, usualRole), { ...FACTS, champions: FACTS.champions.filter((c) => c.champion !== "Sejuani") }, undefined, 20).find((p) => p.champion === "Rell");
    expect(rell?.reasons).toContainEqual({ kind: "scarce", side: "us", tag: "hard-engage", label: "Hard engage", left: 3 });
  });

  it("calls a champion flex only across roles that side still has open", () => {
    // Their top laner plays Gragas, so it has a second reason and makes the list.
    const withMorgan: PressureFacts = { ...FACTS, theirRoster: [...(FACTS.theirRoster ?? []), { name: "Morgan", role: "top", pool: [{ champion: "Gragas", games: 3 }] }] };
    const board = play("first", BANS);
    const gragas = pressureChampions(snapshotOfBoard(board, usualRole), withMorgan, undefined, 20).find((p) => p.champion === "Gragas");
    // The same open roles on both sides: one reason, not two.
    expect(gragas?.reasons.filter((r) => r.kind === "flex")).toEqual([{ kind: "flex", sides: ["us", "them"], roles: ["top", "jungle", "support"] }]);
    // Once we have a jungler, only their side has three of its roles open; ours has two.
    const after = play("first", [...BANS, "Lee Sin", "Sejuani"]);
    const g2 = pressureChampions(snapshotOfBoard(after, usualRole), withMorgan, undefined, 20).find((p) => p.champion === "Gragas");
    expect(g2?.reasons.filter((r) => r.kind === "flex")).toEqual([
      { kind: "flex", sides: ["us"], roles: ["top", "support"] },
      { kind: "flex", sides: ["them"], roles: ["top", "jungle", "support"] },
    ]);
  });

  it("leaves out taken champions, one-reason champions, and the Fearless cost when no game follows", () => {
    const board = play("first", BANS);
    const all = pressureChampions(snapshotOfBoard(board, usualRole), { ...FACTS, gamesAfter: 0 }, undefined, 50);
    expect(all.map((p) => p.champion)).not.toContain("Cassiopeia");
    expect(all.every((p) => p.reasons.length >= 2)).toBe(true);
    expect(all.flatMap((p) => p.reasons).some((r) => r.kind === "spend")).toBe(false);
  });

  it("keeps a champion only one side can still pick, saying so", () => {
    const board = play("first", BANS, { us: ["Orianna"], them: [] });
    const ori = pressureChampions(snapshotOfBoard(board, usualRole), FACTS, { branches: BOOK, board }).find((p) => p.champion === "Orianna");
    expect(ori?.openFor).toEqual({ us: false, them: true });
    expect(kinds(ori?.reasons ?? [])).not.toContain("spend");
    expect(ori?.reasons.filter((r) => r.kind === "player").map((r) => (r.kind === "player" ? r.side : ""))).toEqual(["them"]);
  });

  it("puts what the plan rides on ahead of champions with more but thinner reasons", () => {
    // Gragas has more reasons (flex, scarce...) but nothing in the plan depends on it; Orianna breaks two positions.
    const board = play("first", BANS);
    const order = pressureChampions(snapshotOfBoard(board, usualRole), FACTS, { branches: BOOK, board }, 20).map((p) => p.champion);
    expect(order.indexOf("Orianna")).toBe(0);
    expect(order.indexOf("Lucian")).toBe(1); // a break and a lost move
  });

  it("returns at most the limit", () => {
    expect(pressureChampions(snapshotOfBoard(play("first", BANS), usualRole), FACTS, undefined, 2)).toHaveLength(2);
  });
});
