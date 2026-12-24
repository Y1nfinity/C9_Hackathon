import type { Board, Branch, ChampionId, PlannedToken, Trigger } from "@c9/model";
import { describe, expect, it } from "vitest";
import { applyAction, NO_LOCKOUTS } from "./draft";
import { stepAt } from "./draftOrder";
import { closestPositions, livePlan, whatBroke } from "./live";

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

// The T06 example: open with three bans; if Orianna is open at B1 we take her, if they ban her we go bot lane.
const OPENING = node("A", null, { kind: "always" }, [t("Cassiopeia", "us", "ban", 1), t("Nocturne", "us", "ban", 3), t("Olaf", "us", "ban", 5)]);
const ORI = node("B", "A", { kind: "open-at", champion: "Orianna", step: 7 }, [t("Orianna", "us", "pick", 7), t("Lulu", "us", "maybe", 11), t("Ezreal", "us", "maybe", 10), t("Bard", "us", "maybe")]);
const GONE = node("C", "A", { kind: "banned", champion: "Orianna", by: "them" }, [t("Lucian", "us", "pick", 7), t("Milio", "us", "pick", 11)]);
const LATER = node("D", "B", { kind: "picked", champion: "Lucian", by: "them" }, [t("Varus", "us", "pick", 10)]);
const BOOK = [OPENING, ORI, GONE, LATER];

describe("livePlan", () => {
  it("before anything happens: the opening is current and its bans are next", () => {
    const plan = livePlan(BOOK, play("first", []));
    expect(plan.current.map((b) => b.id)).toEqual(["A"]);
    expect(plan.next.map((x) => x.champion)).toEqual(["Cassiopeia", "Nocturne", "Olaf"]);
    expect(plan.offPlan).toBe(false);
  });

  it("follows the plan through the bans and into a variation, listing what's left for us", () => {
    const board = play("first", ["Cassiopeia", "Vi", "Nocturne", "Akali", "Olaf", "Lee Sin"]);
    const plan = livePlan(BOOK, board);
    expect(plan.current.map((b) => b.id)).toEqual(["B"]); // Orianna still open at B1
    expect(plan.path.map((b) => b.id)).toEqual(["A", "B"]);
    expect(plan.next.map((x) => x.champion)).toEqual(["Orianna", "Ezreal", "Lulu", "Bard"]); // by step, then no step
    expect(plan.blocked).toEqual([]);
  });

  it("goes three deep when their pick triggers it, and keeps done moves out of next", () => {
    const board = play("first", ["Cassiopeia", "Vi", "Nocturne", "Akali", "Olaf", "Lee Sin", "Orianna", "Lucian"]);
    const plan = livePlan(BOOK, board);
    expect(plan.current.map((b) => b.id)).toEqual(["D"]);
    expect(plan.next.map((x) => x.champion)).toEqual(["Varus", "Ezreal", "Lulu", "Bard"]);
  });

  it("drops planned moves whose slot has passed, and slotless ones once we have no moves of that kind left", () => {
    // We take Orianna at B1, then Yunara and Milio at B2 and B3: the Ezreal (B2) and Lulu (B3) maybes are past.
    const board = play("first", ["Cassiopeia", "Vi", "Nocturne", "Akali", "Olaf", "Lee Sin", "Orianna", "Jinx", "Rell", "Yunara", "Milio"]);
    expect(livePlan(BOOK, board).next.map((x) => x.champion)).toEqual(["Bard"]); // no slot, and we still have picks left
    const done = play("first", [
      "Cassiopeia", "Vi", "Nocturne", "Akali", "Olaf", "Lee Sin", "Orianna", "Jinx", "Rell", "Yunara", "Milio", "Kai'Sa",
      "Ashe", "Karma", "Rumble", "Jax", "Gnar", "Sejuani", "Ezreal", "Nautilus",
    ]); // prettier-ignore
    expect(livePlan(BOOK, done).next).toEqual([]);
  });

  it("reports a planned pick the other team took", () => {
    const board = play("first", ["Cassiopeia", "Vi", "Nocturne", "Akali", "Olaf", "Lee Sin", "Orianna", "Ezreal"]);
    expect(livePlan(BOOK, board).blocked).toEqual([{ branchId: "B", tokens: [t("Ezreal", "us", "maybe", 10)] }]);
  });

  it("is off plan once every variation has broken", () => {
    // We ban Orianna ourselves: she's neither open at B1 nor banned by them, so both variations break.
    const board = play("first", ["Orianna"]);
    const plan = livePlan(BOOK, board);
    expect(plan.offPlan).toBe(true);
    expect(plan.current.map((b) => b.id)).toEqual(["A"]);
  });

  it("works the same when we draft second", () => {
    // Drafting second, our bans are steps 2, 4, 6 and the first pick is theirs.
    const board = play("second", ["Vi", "Cassiopeia", "Orianna"]); // they ban Orianna at step 3
    expect(livePlan(BOOK, board).current.map((b) => b.id)).toEqual(["C"]);
  });
});

describe("whatBroke", () => {
  it("names the action that broke each variation", () => {
    const board = play("first", ["Cassiopeia", "Orianna"]); // they ban Orianna at step 2
    const broke = whatBroke(BOOK, board);
    expect(broke.map((b) => [b.branchId, b.action?.step, b.action?.champion])).toEqual([
      ["B", 2, "Orianna"],
      ["D", 2, "Orianna"],
    ]);
  });

  it("is empty when nothing broke", () => {
    expect(whatBroke(BOOK, play("first", ["Cassiopeia"]))).toEqual([]);
  });
});

describe("closestPositions", () => {
  it("ranks positions by how much of their plan already happened, shallower first on a tie", () => {
    const board = play("first", ["Cassiopeia", "Vi", "Nocturne", "Akali", "Olaf", "Orianna", "Lucian"]); // they ban Orianna, we take Lucian
    expect(closestPositions(BOOK, board).map((p) => [p.branchId, p.shared])).toEqual([
      ["C", 4],
      ["A", 3],
    ]);
  });
});
