import { describe, expect, it } from "vitest";
import { slotsBySide } from "./sideLayout";

const steps = (xs: { step: number }[]) => xs.map((s) => s.step);

describe("slotsBySide", () => {
  it("puts blue on the left whichever side we are", () => {
    const [left, right] = slotsBySide("red", "first");
    expect(left.side).toBe("blue");
    expect(left.party).toBe("them");
    expect(left.drafter).toBe("second");
    expect(right.party).toBe("us");
    expect(right.drafter).toBe("first");
  });
  it("gives each side 3 + 2 bans and 5 picks, in the order that side makes them", () => {
    for (const half of slotsBySide("blue", "first")) {
      expect(half.bans[0]).toHaveLength(3);
      expect(half.bans[1]).toHaveLength(2);
      expect(half.picks).toHaveLength(5);
      const all = [...steps(half.bans[0]), ...steps(half.bans[1]), ...steps(half.picks)];
      expect(new Set(all).size).toBe(10);
      expect(steps(half.picks)).toEqual([...steps(half.picks)].sort((a, b) => a - b));
      expect(Math.max(...steps(half.bans[0]))).toBeLessThanOrEqual(6);
    }
  });
});
