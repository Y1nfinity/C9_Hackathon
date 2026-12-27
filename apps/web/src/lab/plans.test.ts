import { describe, expect, it } from "vitest";
import { nextPlanName, tidyName, uniqueName } from "./plans";

describe("plan names", () => {
  it("numbers new plans past the highest used", () => {
    expect(nextPlanName([])).toBe("Plan 1");
    expect(nextPlanName(["Tutorial", "Plan 1", "Plan 4"])).toBe("Plan 5");
    expect(nextPlanName(["Liquid prep"])).toBe("Plan 1");
  });

  it("adds a number when a name is taken", () => {
    expect(uniqueName("Tutorial", ["Plan 1"])).toBe("Tutorial");
    expect(uniqueName("Tutorial", ["Tutorial"])).toBe("Tutorial 2");
    expect(uniqueName("Tutorial", ["Tutorial", "Tutorial 2"])).toBe("Tutorial 3");
  });

  it("turns tldraw's page names into plan names and leaves others alone", () => {
    expect(tidyName("Page 1")).toBe("Plan 1");
    expect(tidyName("Page one")).toBe("Page one");
    expect(tidyName("Liquid prep")).toBe("Liquid prep");
  });
});
