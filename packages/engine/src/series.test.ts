import { describe, expect, it } from "vitest";
import type { Board, ChampionId, Container, Drafter, FearlessMode, SeriesFormat, SeriesGamePlan, SeriesPlan } from "@c9/model";
import { applyAction, NO_LOCKOUTS } from "./draft";
import { stepAt } from "./draftOrder";
import { gamesToWin, maxGames, seriesLockouts, seriesState, withSeriesLocks } from "./series";

/** Fill steps 1..n in order (null = skipped ban). */
function draft(ourDrafter: Drafter, champions: ReadonlyArray<ChampionId | null>): Board {
  const empty: Board = { id: "g", ourSide: "blue", ourDrafter, actions: [], lockedOut: NO_LOCKOUTS };
  return champions.reduce<Board>((b, champion, i) => {
    const s = stepAt(i + 1);
    const res = applyAction(b, { step: s.step, drafter: s.drafter, type: s.type, champion });
    if (!res.ok) throw new Error(`step ${i + 1}: ${res.error.code}`);
    return res.board;
  }, empty);
}

const BANS = (g: number) => Array.from({ length: 6 }, (_, i) => `Ban${g}-${i}`);
// Steps 7-12: B1 R1 R2 B2 B3 R3, so the first drafter picks f1, f2, f3 and the second s1, s2, s3.
const firstRotation = (f: string[], s: string[]) => [f[0], s[0], s[1], f[1], f[2], s[2]] as string[];

function game(n: number, ourDrafter: Drafter, first: string[], second: string[], outcome?: "win" | "loss"): SeriesGamePlan {
  return {
    gameNumber: n,
    drafter: ourDrafter,
    result: draft(ourDrafter, [...BANS(n), ...firstRotation(first, second)]),
    ...(outcome ? { outcome } : {}),
  };
}

function plan(fearless: FearlessMode, games: SeriesGamePlan[], format: SeriesFormat = "bo5"): SeriesPlan {
  return { id: "s", ourTeamId: "c9", opponentTeamId: "tl", format, fearless, games };
}

const sorted = (xs: readonly string[]) => [...xs].sort();

describe("formats", () => {
  it("knows how many games a format has and how many wins it takes", () => {
    expect([maxGames("bo1"), maxGames("bo3"), maxGames("bo5")]).toEqual([1, 3, 5]);
    expect([gamesToWin("bo1"), gamesToWin("bo3"), gamesToWin("bo5")]).toEqual([1, 2, 3]);
  });
});

describe("seriesLockouts", () => {
  // Game 1: we draft first and pick A1-A3; they pick T1-T3. Game 2: we draft second and pick A4-A6.
  const g1 = game(1, "first", ["A1", "A2", "A3"], ["T1", "T2", "T3"]);
  const g2 = game(2, "second", ["T4", "T5", "T6"], ["A4", "A5", "A6"]);

  it("locks nothing in game 1", () => {
    expect(seriesLockouts(plan("full", [g1, g2]), 1).lockedOut).toEqual({ us: [], them: [] });
  });

  it("under Full, locks every earlier pick for both teams", () => {
    const { lockedOut } = seriesLockouts(plan("full", [g1, g2]), 3);
    const all = sorted(["A1", "A2", "A3", "A4", "A5", "A6", "T1", "T2", "T3", "T4", "T5", "T6"]);
    expect(sorted(lockedOut.us)).toEqual(all);
    expect(sorted(lockedOut.them)).toEqual(all);
  });

  it("under Soft, locks each team out of its own picks, through a change of pick order", () => {
    const { lockedOut } = seriesLockouts(plan("soft", [g1, g2]), 3);
    expect(sorted(lockedOut.us)).toEqual(["A1", "A2", "A3", "A4", "A5", "A6"]);
    expect(sorted(lockedOut.them)).toEqual(["T1", "T2", "T3", "T4", "T5", "T6"]);
  });

  it("locks nothing when Fearless is off", () => {
    expect(seriesLockouts(plan("off", [g1, g2]), 3).lockedOut).toEqual({ us: [], them: [] });
  });

  it("never locks bans", () => {
    const { lockedOut } = seriesLockouts(plan("full", [g1]), 2);
    expect(lockedOut.us.some((c) => c.startsWith("Ban"))).toBe(false);
  });

  it("counts only games before the one asked about", () => {
    expect(sorted(seriesLockouts(plan("full", [g1, g2]), 2).lockedOut.us)).toEqual(sorted(["A1", "A2", "A3", "T1", "T2", "T3"]));
  });

  it("reports earlier games with no draft entered, or only part of one, and still counts what is there", () => {
    const missing: SeriesGamePlan = { gameNumber: 2 };
    const g3 = game(3, "first", ["A7", "A8", "A9"], ["T7", "T8", "T9"]);
    const result = seriesLockouts(plan("full", [g1, missing, g3]), 4);
    expect(result.missing).toEqual([2]);
    expect(result.partial).toEqual([1, 3]); // 12 of 20 steps entered
    expect(result.lockedOut.us).toContain("A7");
  });
});

describe("seriesState", () => {
  it("counts the score and finds the next game", () => {
    const s = seriesState(plan("full", [game(1, "first", ["A1", "A2", "A3"], ["T1", "T2", "T3"], "win"), { gameNumber: 2 }, { gameNumber: 3 }], "bo3"));
    expect(s).toMatchObject({ us: 1, them: 0, nextGame: 2, over: false });
  });

  it("ends a Bo3 at 2-0 and says who won", () => {
    const s = seriesState(
      plan("full", [game(1, "first", ["A1", "A2", "A3"], ["T1", "T2", "T3"], "win"), game(2, "second", ["T4", "T5", "T6"], ["A4", "A5", "A6"], "win"), { gameNumber: 3 }], "bo3"),
    );
    expect(s).toMatchObject({ us: 2, them: 0, nextGame: null, over: true, winner: "us" });
  });

  it("starts at game 1", () => {
    expect(seriesState(plan("full", [], "bo5"))).toMatchObject({ us: 0, them: 0, nextGame: 1, over: false });
  });
});

describe("withSeriesLocks", () => {
  const container = (id: string, us: string[] = []): Container => ({ id, name: id, enabled: true, lockedOut: { us, them: [] } });
  const data = { tokens: {}, lines: {}, containers: { a: container("a", ["Lux"]), b: container("b") } };
  const series = plan("full", [game(1, "first", ["A1", "A2", "A3"], ["T1", "T2", "T3"])]);

  it("adds the series locks to every container's own, without touching the input", () => {
    const out = withSeriesLocks(data, series, 2);
    expect(sorted(out.containers.a?.lockedOut.us ?? [])).toEqual(sorted(["Lux", "A1", "A2", "A3", "T1", "T2", "T3"]));
    expect(out.containers.b?.lockedOut.them).toContain("T1");
    expect(data.containers.a.lockedOut.us).toEqual(["Lux"]);
  });

  it("gives back the same object when there is nothing to add", () => {
    expect(withSeriesLocks(data, series, 1)).toBe(data);
  });
});
