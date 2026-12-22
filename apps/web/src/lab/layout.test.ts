import { describe, expect, it } from "vitest";
import { besides, type Box, freeCell } from "./layout";

const cell = { w: 100, h: 140 };
const from = { x: 0, y: 0 };

describe("freeCell", () => {
  it("fills a row, then starts the next", () => {
    const taken: Box[] = [];
    for (let i = 0; i < 4; i += 1) taken.push(freeCell(taken, from, 300, cell));
    expect(taken.map(({ x, y }) => [x, y])).toEqual([[0, 0], [100, 0], [200, 0], [0, 140]]);
  });

  it("goes around things that are only partly in the way", () => {
    expect(freeCell([{ x: 60, y: 20, w: 50, h: 50 }], from, 300, cell)).toMatchObject({ x: 200, y: 0 });
  });

  it("still works in a space narrower than one cell", () => {
    expect(freeCell([{ x: 0, y: 0, w: 50, h: 50 }], from, 40, cell)).toMatchObject({ x: 0, y: 140 });
  });
});

describe("besides", () => {
  const size = { w: 100, h: 50 };
  const from = { x: 0, y: 0, w: 200, h: 100 };

  it("goes to the right, then down past whatever is there", () => {
    expect(besides(from, [from], size)).toEqual({ x: 330, y: 0 });
    const a = { x: 330, y: 0, w: 100, h: 50 };
    expect(besides(from, [from, a, { ...a, y: 100 }], size)).toEqual({ x: 330, y: 191 });
  });
});
