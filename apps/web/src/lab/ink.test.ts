import { describe, expect, it } from "vitest";
import { touchedBy } from "./ink";

const box = (id: string, x: number, y = 0) => ({ id, x, y, w: 50, h: 50 });

describe("touchedBy", () => {
  it("finds icons between two far-apart points, in the order they're reached", () => {
    expect(touchedBy([{ x: 500, y: 25 }, { x: 10, y: 25 }], [box("a", 0), box("b", 200), box("c", 200, 100)])).toEqual(["b", "a"]);
  });

  it("ignores a loop drawn around an icon", () => {
    const loop = [[-20, -20], [70, -20], [70, 70], [-20, 70], [-20, -20]].map(([x = 0, y = 0]) => ({ x, y }));
    expect(touchedBy(loop, [box("a", 0)])).toEqual([]);
  });

  it("counts a dot", () => {
    expect(touchedBy([{ x: 5, y: 5 }], [box("a", 0)])).toEqual(["a"]);
  });
});
