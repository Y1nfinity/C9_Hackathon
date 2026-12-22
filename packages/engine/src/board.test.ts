import { describe, expect, it } from "vitest";
import type { Board } from "@c9/model";
import { clearBoard, undoLast } from "./board";
import { applyAction, NO_LOCKOUTS } from "./draft";
import { stepAt } from "./draftOrder";

const empty: Board = { id: "b", ourSide: "red", ourDrafter: "second", actions: [], lockedOut: { us: ["Lux"], them: [] } };

function withBans(n: number): Board {
  let b = empty;
  for (let i = 1; i <= n; i += 1) {
    const s = stepAt(i);
    const res = applyAction(b, { step: i, drafter: s.drafter, type: s.type, champion: `C${i}` });
    if (!res.ok) throw new Error(res.error.code);
    b = res.board;
  }
  return b;
}

describe("undoLast", () => {
  it("removes the last action and leaves the input alone", () => {
    const b = withBans(3);
    const undone = undoLast(b);
    expect(undone.actions.map((a) => a.champion)).toEqual(["C1", "C2"]);
    expect(b.actions).toHaveLength(3);
  });

  it("lets the same step be played again", () => {
    const undone = undoLast(withBans(3));
    const s = stepAt(3);
    expect(applyAction(undone, { step: 3, drafter: s.drafter, type: s.type, champion: "Azir" }).ok).toBe(true);
  });

  it("returns an empty board unchanged", () => {
    expect(undoLast(empty)).toBe(empty);
  });

  it("removes the highest occupied step from a sparse board", () => {
    const sparse: Board = {
      ...empty,
      actions: [
        { step: 2, drafter: "second", type: "ban", champion: "C2" },
        { step: 9, drafter: "second", type: "pick", champion: "C9" },
        { step: 4, drafter: "second", type: "ban", champion: "C4" },
      ],
    };

    expect(undoLast(sparse).actions.map((action) => action.step)).toEqual([2, 4]);
  });
});

describe("clearBoard", () => {
  it("removes all actions but keeps side, pick order and lockouts", () => {
    const cleared = clearBoard(withBans(6));
    expect(cleared.actions).toEqual([]);
    expect(cleared).toMatchObject({ ourSide: "red", ourDrafter: "second", lockedOut: { us: ["Lux"], them: [] } });
  });

  it("works on an already empty board", () => {
    expect(clearBoard({ ...empty, lockedOut: NO_LOCKOUTS }).actions).toEqual([]);
  });
});
