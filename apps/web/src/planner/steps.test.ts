import { DRAFT_ORDER } from "@c9/engine";
import type { SeriesGamePlan } from "@c9/model";
import { describe, expect, it } from "vitest";
import { gameSteps } from "./gameSteps";

const actions = (n: number) => DRAFT_ORDER.slice(0, n).map((s) => ({ step: s.step, drafter: s.drafter, type: s.type, champion: `C${s.step}` }));

describe("gameSteps", () => {
  it("starts with nothing done", () => {
    const steps = gameSteps({ gameNumber: 1 } as SeriesGamePlan);
    expect(steps.map((s) => s.done)).toEqual([false, false, false, false]);
    expect(steps.map((s) => s.label)).toEqual(["Side and order", "Game plan", "Live draft", "Review"]);
  });
  it("ticks each step as the game moves on", () => {
    const half = gameSteps({ gameNumber: 1, side: "blue", drafter: "first", result: { actions: actions(6) } } as unknown as SeriesGamePlan, "Liquid prep");
    expect(half.map((s) => s.done)).toEqual([true, true, false, false]);
    expect(half[0]?.status).toBe("Blue, picking first");
    expect(half[2]?.status).toBe(`6 of ${DRAFT_ORDER.length} steps`);
    const done = gameSteps({ gameNumber: 1, side: "red", drafter: "second", outcome: "win", review: { grade: 4 }, result: { actions: actions(DRAFT_ORDER.length) } } as unknown as SeriesGamePlan);
    expect(done.map((s) => s.done)).toEqual([true, false, true, true]);
    expect(done[2]?.status).toBe("Done, won");
  });
});
