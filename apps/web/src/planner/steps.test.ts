import { DRAFT_ORDER } from "@c9/engine";
import type { Board, DraftAction, Drafter, SeriesGamePlan, Side } from "@c9/model";
import { describe, expect, it } from "vitest";
import { gameSteps } from "./gameSteps";

const actions = (n: number): DraftAction[] => DRAFT_ORDER.slice(0, n).map((s) => ({ step: s.step, drafter: s.drafter, type: s.type, champion: `C${s.step}` }));
const board = (ourSide: Side, ourDrafter: Drafter, n: number): Board => ({ id: "b", ourSide, ourDrafter, actions: actions(n), lockedOut: { us: [], them: [] } });

describe("gameSteps", () => {
  it("starts with nothing done", () => {
    const steps = gameSteps({ gameNumber: 1 });
    expect(steps.map((s) => s.done)).toEqual([false, false, false, false]);
    expect(steps.map((s) => s.label)).toEqual(["Side and order", "Game plan", "Live draft", "Review"]);
  });
  it("ticks each step as the game moves on", () => {
    const half = gameSteps({ gameNumber: 1, side: "blue", drafter: "first", result: board("blue", "first", 6) }, "Liquid prep");
    expect(half.map((s) => s.done)).toEqual([true, true, false, false]);
    expect(half[0]?.status).toBe("Blue, picking first");
    expect(half[2]?.status).toBe(`6 of ${DRAFT_ORDER.length} steps`);
    const finished: SeriesGamePlan = { gameNumber: 1, side: "red", drafter: "second", outcome: "win", review: { grade: 4 }, result: board("red", "second", DRAFT_ORDER.length) };
    const done = gameSteps(finished);
    expect(done.map((s) => s.done)).toEqual([true, false, true, true]);
    expect(done[2]?.status).toBe("Done, won");
  });
});
