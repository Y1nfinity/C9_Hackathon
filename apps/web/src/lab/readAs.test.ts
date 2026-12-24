import type { Container, SeriesPlan } from "@c9/model";
import { describe, expect, it } from "vitest";
import { withReadAs } from "./readings";

const box = (id: string, readAs?: Container["readAs"]): Container => ({ id, name: id, enabled: true, lockedOut: { us: ["Ahri"], them: [] }, ...(readAs ? { readAs } : {}) });
const pick = (step: number, drafter: "first" | "second", champion: string) => ({ step, drafter, type: "pick" as const, champion });
const plan: SeriesPlan = {
  id: "s1",
  ourTeamId: "c9",
  opponentTeamId: "tl",
  format: "bo3",
  fearless: "full",
  games: [
    { gameNumber: 1, result: { id: "g1", ourSide: "blue", ourDrafter: "first", actions: [pick(7, "first", "Orianna"), pick(8, "second", "Ornn")], lockedOut: { us: [], them: [] } } },
    { gameNumber: 2 },
    { gameNumber: 3 },
  ],
};

describe("read as a game of a series", () => {
  it("adds that series' locks before the game to the container, keeping its own", () => {
    const data = { tokens: {}, lines: {}, containers: { a: box("a", { seriesId: "s1", gameNumber: 2 }), b: box("b") } };
    const read = withReadAs(data, { s1: plan });
    expect(read.containers.a?.lockedOut.us.sort()).toEqual(["Ahri", "Orianna", "Ornn"]);
    expect(read.containers.b).toBe(data.containers.b);
  });
  it("leaves everything alone when no container asks, or the series is gone", () => {
    const data = { tokens: {}, lines: {}, containers: { a: box("a", { seriesId: "gone", gameNumber: 2 }) } };
    expect(withReadAs(data, { s1: plan })).toBe(data);
    expect(withReadAs({ ...data, containers: { a: box("a", { seriesId: "s1", gameNumber: 1 }) } }, { s1: plan }).containers.a?.lockedOut.us).toEqual(["Ahri"]);
  });
});
