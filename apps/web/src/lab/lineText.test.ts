import { describe, expect, it } from "vitest";
import { needsChampion, triggerText } from "./lineText";

describe("triggerText", () => {
  it("says it the way a coach would", () => {
    expect(triggerText({ kind: "always" })).toBe("always");
    expect(triggerText({ kind: "banned", champion: "Orianna", by: "them" })).toBe("if they ban Orianna");
    expect(triggerText({ kind: "picked", champion: "Vi", by: "us" })).toBe("if we pick Vi");
    expect(triggerText({ kind: "banned", champion: "Vi" })).toBe("if Vi is banned");
    expect(triggerText({ kind: "open-at", champion: "Vi", step: 11 })).toBe("if Vi is open at B3");
  });

  it("shows when the champion is still to be chosen", () => {
    expect(triggerText({ kind: "picked", champion: "", by: "them" })).toBe("if they pick …");
    expect([needsChampion({ kind: "picked", champion: "" }), needsChampion({ kind: "always" })]).toEqual([true, false]);
  });
});
