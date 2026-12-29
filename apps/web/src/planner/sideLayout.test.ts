import { describe, expect, it } from "vitest";
import { DRAFT_ORDER, slotLabel } from "@c9/engine";
import { mapSideLabel, slotsBySide } from "./sideLayout";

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
  it("labels by map side, as a broadcast does", () => {
    // Red picks first: the first ban and first pick are red's.
    expect(mapSideLabel(1, "red", "first")).toBe("R ban 1");
    expect(mapSideLabel(2, "red", "first")).toBe("B ban 1");
    expect(mapSideLabel(7, "red", "first")).toBe("R1");
    expect(mapSideLabel(8, "red", "first")).toBe("B1");
    expect(mapSideLabel(20, "red", "first")).toBe("B5");
    // The same when we're the other team of that draft.
    expect(mapSideLabel(7, "blue", "second")).toBe("R1");
    // Blue picking first matches the app's usual labels throughout.
    for (const s of DRAFT_ORDER) expect(mapSideLabel(s.step, "blue", "first")).toBe(slotLabel(s.step));
  });
});
