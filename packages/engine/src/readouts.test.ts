import type { Board, ChampionId } from "@c9/model";
import { describe, expect, it } from "vitest";
import { applyAction, NO_LOCKOUTS } from "./draft";
import { stepAt } from "./draftOrder";
import { counterpicksLeft, type DraftSnapshot, enemyOptions, filledSteps, nextStep, type PoolPlayer, snapshotOfBoard, topTierOpen } from "./readouts";

function play(ourDrafter: "first" | "second", champions: ReadonlyArray<ChampionId | null>, lockedOut = NO_LOCKOUTS): Board {
  const empty: Board = { id: "g", ourSide: "blue", ourDrafter, actions: [], lockedOut };
  return champions.reduce<Board>((b, champion, i) => {
    const s = stepAt(i + 1);
    const res = applyAction(b, { step: s.step, drafter: s.drafter, type: s.type, champion });
    if (!res.ok) throw new Error(`step ${i + 1}: ${res.error.code}`);
    return res.board;
  }, empty);
}

const TOP = ["Azir", "Vi", "Orianna", "Rakan", "Xayah", "Ornn", "Nocturne", "Lee Sin", "Rell", "Ambessa"];
const BANS = ["Azir", "Vi", "Nocturne", "Lee Sin", "Rell", "Ambessa"];
const TL: PoolPlayer[] = [
  { name: "Morgan", role: "top", pool: [{ champion: "Ornn", games: 3 }, { champion: "Renekton", games: 2 }, { champion: "Ambessa", games: 2 }, { champion: "Gnar", games: 1 }] },
  { name: "Quid", role: "mid", pool: [{ champion: "Viktor", games: 4 }, { champion: "Orianna", games: 3 }, { champion: "Ahri", games: 2 }] },
];

describe("draft-state readouts", () => {
  it("on an empty board everything is open and the enemy answers five times", () => {
    const s = snapshotOfBoard(play("first", []));
    const top = topTierOpen(s, TOP);
    expect(top.open).toEqual(TOP);
    expect(top.ourPicksBeforeTheirs).toEqual({ count: 1, theirNext: "R1" });
    expect(enemyOptions(s, TL).map((p) => [p.name, p.left, p.of])).toEqual([
      ["Morgan", ["Ornn", "Renekton", "Ambessa"], 3],
      ["Quid", ["Viktor", "Orianna", "Ahri"], 3],
    ]);
    expect(counterpicksLeft(s)).toEqual({ after: { label: "B1", done: false }, byPhase: { pick1: 3, pick2: 2 }, total: 5 });
  });

  it("at the end of the bans, banned champions leave the top tier and the pools", () => {
    const s = snapshotOfBoard(play("first", BANS));
    const top = topTierOpen(s, TOP);
    expect(top.open).toEqual(["Orianna", "Rakan", "Xayah", "Ornn"]);
    expect(top.gone.map((g) => g.why)).toEqual(["banned", "banned", "banned", "banned", "banned", "banned"]);
    expect(enemyOptions(s, TL)[0]?.left).toEqual(["Ornn", "Renekton"]);
    expect(nextStep(s)?.label).toBe("B1");
  });

  it("mid phase 1: says who picked what and counts their answers after our last pick", () => {
    const board = play("first", [...BANS, "Orianna", "Ornn", "Rakan", "Xayah"]); // B1 Ori, R1 Ornn, R2 Rakan, B2 Xayah
    const s = snapshotOfBoard({ ...board, actions: board.actions.map((a) => (a.champion === "Ornn" ? { ...a, role: "top" as const } : a)) });
    const top = topTierOpen(s, TOP);
    expect(top.open).toEqual([]);
    expect(top.gone.find((g) => g.champion === "Ornn")?.why).toBe("picked by them");
    expect(top.ourPicksBeforeTheirs).toEqual({ count: 1, theirNext: "R3" }); // B3 then R3
    expect(enemyOptions(s, TL)[0]).toEqual({ name: "Morgan", role: "top", picked: "Ornn", left: [], of: 3 });
    expect(enemyOptions(s, TL)[1]?.left).toEqual(["Viktor", "Ahri"]); // Orianna went to us
    expect(counterpicksLeft(s)).toEqual({ after: { label: "B2", done: true }, byPhase: { pick1: 1, pick2: 2 }, total: 3 });
  });

  it("on a live board with no roles, the usual role says whose pick it was", () => {
    const s = snapshotOfBoard(play("first", [...BANS, "Orianna", "Ornn"]), (c) => (c === "Ornn" ? "top" : undefined));
    expect(enemyOptions(s, TL)[0]?.picked).toBe("Ornn");
  });

  it("Fearless locks count: ours close the top tier, theirs close their pools", () => {
    const s = snapshotOfBoard(play("first", [], { us: ["Orianna", "Viktor"], them: ["Viktor", "Renekton"] }));
    expect(topTierOpen(s, TOP).gone).toEqual([{ champion: "Orianna", why: "locked for us" }]);
    expect(enemyOptions(s, TL).map((p) => p.left)).toEqual([["Ornn", "Ambessa"], ["Orianna", "Ahri"]]);
  });

  it("drafting second: their B1 isn't a counterpick, and we pick twice before their next", () => {
    const s = snapshotOfBoard(play("second", [...BANS, "Orianna"]));
    expect(counterpicksLeft(s)).toEqual({ after: { label: "R1", done: false }, byPhase: { pick1: 2, pick2: 2 }, total: 4 });
    expect(topTierOpen(s, TOP).ourPicksBeforeTheirs).toEqual({ count: 2, theirNext: "B2" });
    expect(topTierOpen(s, TOP).gone).toContainEqual({ champion: "Orianna", why: "picked by them" });
  });

  it("works on a container: unlabelled slots fill the earliest free slot of their kind, and no pick order means no slot counts", () => {
    const s: DraftSnapshot = { ourDrafter: "first", lockedOut: NO_LOCKOUTS, taken: [{ champion: "Azir", as: "ban", by: "us" }, { champion: "Orianna", as: "pick", by: "us" }, { champion: "Vi", as: "ban" }] };
    expect([...filledSteps(s)].sort((a, b) => a - b)).toEqual([1, 2, 7]);
    expect(counterpicksLeft({ ...s, ourDrafter: undefined })).toBeUndefined();
    expect(topTierOpen({ ...s, ourDrafter: undefined }, TOP).ourPicksBeforeTheirs).toBeUndefined();
  });

  it("matches champion names through the key the caller passes", () => {
    const s = snapshotOfBoard(play("first", ["KSante"]));
    expect(topTierOpen(s, ["K'Sante"], (c) => c.replace(/\W/g, "").toLowerCase()).open).toEqual([]);
  });
});
