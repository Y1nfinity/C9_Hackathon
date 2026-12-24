import type { Container, Line, Playbook, SeriesPlan, Token } from "@c9/model";
import { describe, expect, it } from "vitest";
import { layoutOrder, MAX_LINK_CHARS, packFromFragment, packSeries, readPack, remapSeries, shareFragment, type ShareSource } from "./pack";

const box = (id: string, name: string): Container => ({ id, name, enabled: true, lockedOut: { us: [], them: [] } });
const tok = (id: string, containerId: string | null, champion: string): Token => ({ id, champion, containerId, by: "us", as: "pick" });
const line = (id: string, fromId: string, toId: string): Line => ({ id, fromId, toId, trigger: { kind: "banned", champion: "Orianna", by: "them" } });
const live = { playbookId: "pb", branches: [{ id: "root", parentId: null, trigger: { kind: "always" as const }, response: [], evidence: [] }], names: { root: "Opening" }, frozenAt: "2026-12-24" };

const series: SeriesPlan = {
  id: "s1",
  name: "C9 vs TL",
  ourTeamId: "47351",
  opponentTeamId: "47363",
  format: "bo3",
  fearless: "full",
  games: [
    { gameNumber: 1, playbookId: "pb", outcome: "win", played: live, review: { grade: 55 } },
    { gameNumber: 2, live },
    { gameNumber: 3 },
  ],
};
const playbook: Playbook = { id: "pb", name: "G1", seriesId: "s1", gameNumber: 1, rootContainerId: "root", mainLine: ["root", "ori"] };
const src: ShareSource = {
  seriesPlans: { s1: series, other: { ...series, id: "other" } },
  playbooks: { pb: playbook, x: { ...playbook, id: "x", seriesId: "other", rootContainerId: "dive" } },
  containers: { above: box("above", "Bans"), root: box("root", "Opening"), ori: box("ori", "Orianna gone"), dive: box("dive", "Dive idea"), gone: { ...box("gone", "Deleted"), removed: true } },
  tokens: { a: tok("a", "root", "Azir"), b: tok("b", "ori", "Lucian"), c: tok("c", "dive", "Jarvan IV"), d: tok("d", null, "Vi"), e: { ...tok("e", "root", "Ahri"), removed: true } },
  lines: { l1: line("l1", "root", "ori"), l0: line("l0", "above", "root"), l2: line("l2", "ori", "gone") },
  scoutNotes: { "47363": "Bans Azir on blue" },
};

describe("packSeries", () => {
  const pack = packSeries(src, "s1", new Date("2026-12-24T12:00:00Z"))!;
  it("takes the series, its playbooks and only the containers they read, with what they continue from", () => {
    expect(pack.playbooks.map((p) => p.id)).toEqual(["pb"]);
    expect(pack.containers.map((c) => c.id).sort()).toEqual(["above", "ori", "root"]);
    expect(pack.tokens.map((t) => t.id).sort()).toEqual(["a", "b"]);
    expect(pack.lines.map((l) => l.id).sort()).toEqual(["l0", "l1"]);
    expect(pack.scoutNote).toBe("Bans Azir on blue");
  });
  it("drops an unfinished live copy but keeps a finished game's plan and review", () => {
    expect(pack.series.games[1]).toEqual({ gameNumber: 2 });
    expect(pack.series.games[0]?.played?.names).toEqual({ root: "Opening" });
    expect(pack.series.games[0]?.review).toEqual({ grade: 55 });
  });
  it("is undefined for a series that doesn't exist", () => {
    expect(packSeries(src, "nope")).toBeUndefined();
  });
});

describe("share links", () => {
  it("round-trips through a compressed #fragment that fits in a link", async () => {
    const pack = packSeries(src, "s1")!;
    const hash = await shareFragment(pack);
    expect(hash.startsWith("#share=")).toBe(true);
    expect(hash.length).toBeLessThan(MAX_LINK_CHARS);
    expect(await packFromFragment(hash)).toEqual(pack);
  });
  it("ignores other fragments and explains a damaged link", async () => {
    expect(await packFromFragment("#lab")).toBeUndefined();
    await expect(packFromFragment("#share=not-really")).rejects.toThrow("damaged");
  });
  it("refuses files that aren't shares or come from a newer version", () => {
    expect(() => readPack({ app: "draftgraph", version: 8 })).toThrow("isn't a DraftGraph share");
    expect(() => readPack({ ...packSeries(src, "s1"), version: 99 })).toThrow("newer version");
  });
});

describe("copying in", () => {
  it("gives the series and playbooks new ids and points them at the new containers", () => {
    const pack = packSeries(src, "s1")!;
    let n = 0;
    const ids = new Map([["root", "R"], ["ori", "O"], ["above", "A"]]);
    const { series: s, playbooks } = remapSeries(pack, ids, () => `new${++n}`);
    expect(s.id).toBe("new1");
    expect(playbooks[0]).toMatchObject({ id: "new2", seriesId: "new1", rootContainerId: "R", mainLine: ["R", "O"] });
    expect(s.games[0]?.playbookId).toBe("new2");
    expect(s.games[0]?.played).toMatchObject({ playbookId: "new2", names: { R: "Opening" } });
    expect(s.games[0]?.played?.branches[0]?.id).toBe("R");
  });
  it("lays containers out parents first, by depth", () => {
    const order = layoutOrder(packSeries(src, "s1")!).map((x) => [x.container.id, x.depth]);
    expect(order).toEqual([["above", 0], ["root", 1], ["ori", 2]]);
  });
});
