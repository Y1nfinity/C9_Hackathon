import { describe, expect, it } from "vitest";
import { matchChampions } from "./liveText";

const NAMES = ["Twisted Fate", "Tahm Kench", "Taliyah", "Orianna", "Ornn", "K'Sante", "Kassadin", "Lee Sin", "Sion", "Sejuani"];
const names = (text: string, unavailable: string[] = []) => matchChampions(text, NAMES, new Set(unavailable)).map((m) => m.name);

describe("matchChampions", () => {
  it("puts the start of a name first", () => {
    expect(names("or")).toEqual(["Orianna", "Ornn"]);
    expect(names("ta")).toEqual(["Tahm Kench", "Taliyah"]);
  });

  it("matches initials and the start of a later word", () => {
    expect(names("tf")).toEqual(["Twisted Fate"]);
    expect(names("sin")).toEqual(["Lee Sin"]);
  });

  it("ignores punctuation and case", () => {
    expect(names("ksan")).toEqual(["K'Sante"]);
    expect(names("K'SA")).toEqual(["K'Sante"]);
  });

  it("matches inside a name only from two letters, and after better matches", () => {
    expect(names("s")).toEqual(["Sejuani", "Sion", "K'Sante", "Lee Sin"]);
    expect(names("ion")[0]).toBe("Sion");
  });

  it("lists unavailable champions last", () => {
    const m = matchChampions("or", NAMES, new Set(["orianna"]));
    expect(m).toEqual([{ name: "Ornn", unavailable: false }, { name: "Orianna", unavailable: true }]);
  });

  it("returns nothing for empty text", () => {
    expect(names("  ")).toEqual([]);
  });
});
