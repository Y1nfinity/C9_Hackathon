import type { Drafter, Token } from "@c9/model";
import { describe, expect, it } from "vitest";
import { changeLabels, describeLabels } from "./labels";

const first = (): Drafter => "first";
const t = (labels: Partial<Token> = {}): Token => ({ id: "t", champion: "Azir", containerId: null, ...labels });

describe("changeLabels", () => {
  it("sets a label on all, and takes it off only when all of them have it", () => {
    const mixed = [t({ by: "us" }), t()];
    expect(changeLabels(mixed, { kind: "by", by: "us" }, first).map((x) => x.by)).toEqual(["us", "us"]);
    expect(changeLabels([t({ by: "us" })], { kind: "by", by: "us" }, first)[0]?.by).toBeUndefined();
  });

  it("turns number keys into slots for the right team", () => {
    const slot = (labels: Partial<Token>, ours: Drafter, n = 2) => changeLabels([t(labels)], { kind: "slot", n }, () => ours)[0]?.step;
    expect(slot({ by: "us", as: "pick" }, "first")).toBe(10); // B2
    expect(slot({ by: "us", as: "pick" }, "second")).toBe(9); // R2
    expect(slot({ by: "them", as: "pick" }, "first")).toBe(9);
    expect(slot({ by: "them", as: "ban" }, "first", 1)).toBe(2); // R ban 1
  });

  it("makes an unlabelled champion a pick when it gets a pick slot, and leaves a maybe alone", () => {
    expect(changeLabels([t()], { kind: "slot", n: 1 }, first)[0]).toMatchObject({ as: "pick", step: 7 });
    expect(changeLabels([t({ as: "maybe" })], { kind: "slot", n: 1 }, first)[0]).toMatchObject({ as: "maybe", step: 7 });
  });

  it("drops a slot that no longer fits: a banned champion can't be at B1", () => {
    expect(changeLabels([t({ as: "pick", step: 7 })], { kind: "as", as: "ban" }, first)[0]).toMatchObject({ as: "ban", step: undefined });
    expect(changeLabels([t({ as: "pick", step: 7 })], { kind: "as", as: "maybe" }, first)[0]).toMatchObject({ as: "maybe", step: 7 });
  });

  it("adds and removes the coach's own labels without doubling them", () => {
    const once = changeLabels([t()], { kind: "addNote", note: " bait " }, first);
    expect(changeLabels(once, { kind: "addNote", note: "bait" }, first)[0]?.notes).toEqual(["bait"]);
    expect(changeLabels(once, { kind: "removeNote", note: "bait" }, first)[0]?.notes).toEqual([]);
    expect(changeLabels([t()], { kind: "addNote", note: "  " }, first)[0]?.notes).toBeUndefined();
  });

  it("never changes the tokens it was given", () => {
    const token = Object.freeze(t({ by: "us" }));
    changeLabels([token], { kind: "as", as: "ban" }, first);
    expect(token).toEqual(t({ by: "us" }));
  });
});

describe("describeLabels", () => {
  it("reads as a short phrase", () => {
    expect(describeLabels({ by: "us", as: "pick", step: 10, role: "mid" })).toBe("us pick B2, mid");
    expect(describeLabels({ by: "them", as: "ban", step: 2 })).toBe("them R ban 1");
    expect(describeLabels({ as: "maybe" })).toBe("maybe");
    expect(describeLabels({})).toBe("");
  });
});
