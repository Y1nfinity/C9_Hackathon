import type { Board, Branch, ChampionId, PlannedToken, Trigger } from "@c9/model";
import { describe, expect, it } from "vitest";
import { applyAction, NO_LOCKOUTS } from "./draft";
import { stepAt } from "./draftOrder";
import { reviewGame } from "./review";

function play(ourDrafter: "first" | "second", champions: ReadonlyArray<ChampionId | null>): Board {
  const empty: Board = { id: "g", ourSide: "blue", ourDrafter, actions: [], lockedOut: NO_LOCKOUTS };
  return champions.reduce<Board>((b, champion, i) => {
    const s = stepAt(i + 1);
    const res = applyAction(b, { step: s.step, drafter: s.drafter, type: s.type, champion });
    if (!res.ok) throw new Error(`step ${i + 1}: ${res.error.code}`);
    return res.board;
  }, empty);
}

const t = (champion: string, by: "us" | "them", as: PlannedToken["as"], step?: number): PlannedToken => ({ champion, by, as, ...(step ? { step } : {}) });
const node = (id: string, parentId: string | null, trigger: Trigger, response: PlannedToken[]): Branch => ({ id, parentId, trigger, response, evidence: [], ...(parentId ? { lineId: `${parentId}>${id}` } : {}) });

// The T06 example tree: A opens with three bans; B if Orianna is open at B1; C if they ban her; D under B if they take Lucian.
const A = node("A", null, { kind: "always" }, [t("Cassiopeia", "us", "ban", 1), t("Nocturne", "us", "ban", 3), t("Olaf", "us", "ban", 5)]);
const B = node("B", "A", { kind: "open-at", champion: "Orianna", step: 7 }, [t("Orianna", "us", "pick", 7), t("Lulu", "us", "maybe", 11), t("Ezreal", "us", "maybe", 10)]);
const C = node("C", "A", { kind: "banned", champion: "Orianna", by: "them" }, [t("Lucian", "us", "pick", 7), t("Milio", "us", "pick", 11)]);
const D = node("D", "B", { kind: "picked", champion: "Lucian", by: "them" }, [t("Varus", "us", "pick", 10)]);
const BOOK = [A, B, C, D];
const MAIN = ["A", "B", "D"];
const BANS = ["Cassiopeia", "Vi", "Nocturne", "Akali", "Olaf", "Lee Sin"];
const rest = (n: number) => Array.from({ length: n }, () => null);

describe("reviewGame", () => {
  it("an on-plan game: the main line held to the end and every planned pick is accounted for", () => {
    const board = play("first", [...BANS, "Orianna", "Lucian", "Milio", "Varus", "Lulu", "Rumble", ...rest(4), "Jinx", "Ashe", "Kaisa", "Jax"]);
    const r = reviewGame(BOOK, board, MAIN);
    expect(r.reached.map((b) => b.id)).toEqual(["A", "B", "D"]);
    expect(r.deepest.map((b) => b.id)).toEqual(["D"]);
    expect(r.mainLine).toEqual({ reached: ["A", "B", "D"], missed: [], held: true });
    expect(r.breaks.map((b) => [b.branchId, b.action?.step])).toEqual([["C", 7]]); // C needed Orianna banned; we picked her at B1
    expect(r.moves.filter((m) => m.outcome === "happened").map((m) => m.token.champion)).toEqual(["Cassiopeia", "Nocturne", "Olaf", "Orianna", "Lulu", "Varus"]);
    expect(r.moves.find((m) => m.token.champion === "Ezreal")?.outcome).toBe("never came up");
    expect(r.offPlan).toBe(false);
  });

  it("a break in phase 1: they ban Orianna, so the main line stops at the opening and the review names the ban", () => {
    const board = play("first", ["Cassiopeia", "Orianna", "Nocturne", "Akali", "Olaf", "Lee Sin", "Lucian", "Vi"]);
    const r = reviewGame(BOOK, board, MAIN);
    expect(r.reached.map((b) => b.id)).toEqual(["A", "C"]);
    expect(r.mainLine).toEqual({ reached: ["A"], missed: ["B", "D"], held: false });
    const ori = r.breaks.find((b) => b.branchId === "B");
    expect(ori?.action).toMatchObject({ step: 2, type: "ban", champion: "Orianna" });
    expect(r.breaks.some((b) => b.branchId === "D")).toBe(false); // D broke because B did: not its own break
    expect(r.moves.find((m) => m.token.champion === "Milio")?.outcome).toBe("never came up");
  });

  it("off plan from the start: our own first ban kills both variations and the opening's bans", () => {
    const board = play("first", ["Orianna", "Cassiopeia", "Azir", "Nocturne", "Viktor", "Olaf", "Lucian"]);
    const r = reviewGame(BOOK, board, MAIN);
    expect(r.offPlan).toBe(true);
    expect(r.breaks.map((b) => [b.branchId, b.action?.step])).toEqual([["B", 1], ["C", 1]]);
    expect(r.moves.filter((m) => m.branchId === "A").map((m) => m.outcome)).toEqual(["blocked", "blocked", "blocked"]);
  });

  it("no playbook: nothing reached, nothing broken, no main line", () => {
    const r = reviewGame([], play("second", BANS), []);
    expect(r).toEqual({ reached: [], deepest: [], mainLine: { reached: [], missed: [], held: false }, breaks: [], moves: [], offPlan: false });
  });
});
