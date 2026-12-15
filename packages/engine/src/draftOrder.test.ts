import { describe, expect, it } from "vitest";
import { DRAFT_ORDER, stepAt } from "./draftOrder";

describe("DRAFT_ORDER", () => {
  it("has 20 steps: 10 bans and 10 picks", () => {
    expect(DRAFT_ORDER).toHaveLength(20);
    expect(DRAFT_ORDER.filter((s) => s.type === "ban")).toHaveLength(10);
    expect(DRAFT_ORDER.filter((s) => s.type === "pick")).toHaveLength(10);
  });

  it("gives each drafter 5 bans and 5 picks", () => {
    for (const d of ["first", "second"] as const) {
      expect(DRAFT_ORDER.filter((s) => s.drafter === d && s.type === "ban")).toHaveLength(5);
      expect(DRAFT_ORDER.filter((s) => s.drafter === d && s.type === "pick")).toHaveLength(5);
    }
  });

  it("follows the B R R B B R / R B B R pick pattern", () => {
    const picks = DRAFT_ORDER.filter((s) => s.type === "pick").map((s) => s.label);
    expect(picks).toEqual(["B1", "R1", "R2", "B2", "B3", "R3", "R4", "B4", "B5", "R5"]);
  });

  it("starts phase 2 bans with the second drafter", () => {
    expect(stepAt(13)).toMatchObject({ phase: "ban2", drafter: "second", type: "ban" });
  });

  it("rejects steps outside 1-20", () => {
    expect(() => stepAt(0)).toThrow(RangeError);
    expect(() => stepAt(21)).toThrow(RangeError);
  });
});
