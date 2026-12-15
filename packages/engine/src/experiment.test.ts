import { describe, expect, it } from "vitest";
import { DRAFT_ORDER } from "./draftOrder";
import { countTokens, inferOurDrafter, nthStep, slotLabel } from "./experiment";

describe("slotLabel", () => {
  it("names picks by broadcast label and bans by drafter and number", () => {
    expect([7, 8, 12, 20].map(slotLabel)).toEqual(["B1", "R1", "R3", "R5"]);
    expect([1, 2, 5, 13, 14, 16].map(slotLabel)).toEqual(["B ban 1", "R ban 1", "B ban 3", "R ban 4", "B ban 4", "B ban 5"]);
  });

  it("gives all 20 steps a different name", () => {
    expect(new Set(DRAFT_ORDER.map((s) => slotLabel(s.step))).size).toBe(20);
  });
});

describe("nthStep", () => {
  it("is the inverse of slotLabel", () => {
    expect(slotLabel(nthStep("first", "pick", 2) ?? 0)).toBe("B2");
    expect(slotLabel(nthStep("second", "ban", 5) ?? 0)).toBe("R ban 5");
  });

  it("has nothing past the fifth", () => {
    expect(nthStep("first", "pick", 6)).toBeUndefined();
  });
});

describe("inferOurDrafter", () => {
  it("reads it from our slots or theirs", () => {
    expect(inferOurDrafter([{ by: "us", step: 10 }])).toBe("first");
    expect(inferOurDrafter([{ by: "them", step: 7 }])).toBe("second");
    expect(inferOurDrafter([{ by: "us", step: 2 }])).toBe("second"); // bans count too
  });

  it("doesn't guess when nothing says or the labels disagree", () => {
    expect(inferOurDrafter([{ by: "us" }, { step: 7 }])).toBeUndefined();
    expect(inferOurDrafter([{ by: "us", step: 7 }, { by: "us", step: 8 }])).toBeUndefined();
  });
});

describe("countTokens", () => {
  it("counts by what each token is, with or without a team", () => {
    expect(
      countTokens([
        { as: "ban", by: "us" },
        { as: "ban" },
        { as: "pick", by: "us" },
        { as: "pick", by: "them" },
        { as: "pick" },
        { as: "maybe", by: "us" },
        { by: "us" },
        {},
      ]),
    ).toEqual({ bans: 2, ourPicks: 1, theirPicks: 1, picks: 1, maybes: 1, unlabelled: 2 });
  });
});
