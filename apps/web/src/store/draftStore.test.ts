import type { Token } from "@c9/model";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDraftStore } from "./draftStore";

vi.mock("idb-keyval", () => ({
  del: vi.fn(async () => undefined),
  get: vi.fn(async () => null),
  set: vi.fn(async () => undefined),
}));

const store = () => useDraftStore.getState();

describe("draftStore", () => {
  beforeEach(() => {
    useDraftStore.setState({ tokens: {}, containers: {}, lines: {}, pieces: {}, selectedLineId: null });
  });

  it("adds and replaces tokens by id without touching the others", () => {
    const azir: Token = { id: "t1", champion: "Azir", containerId: null };
    const vi: Token = { id: "t2", champion: "Vi", containerId: null };
    store().putTokens([azir, vi]);
    store().putTokens([{ ...azir, by: "us" }]);

    expect(store().tokens).toEqual({ t1: { ...azir, by: "us" }, t2: vi });
    expect(store().tokens.t2).toBe(vi);
  });

  it("edits a line's trigger and note, and ignores lines that don't exist", () => {
    store().applyLab({ lines: { l1: { id: "l1", fromId: "a", toId: "b", trigger: { kind: "always" } } } });
    store().updateLine("l1", { trigger: { kind: "banned", champion: "Azir" }, note: "Only game 2" });
    store().updateLine("nope", { note: "x" });

    expect(store().lines).toEqual({
      l1: { id: "l1", fromId: "a", toId: "b", trigger: { kind: "banned", champion: "Azir" }, note: "Only game 2" },
    });
  });

  it("creates, edits and deletes pieces", () => {
    const piece = store().createPiece({ name: "R3 block", kind: "block-play", tokens: [{ champion: "Azir", as: "pick" }] });
    store().updatePiece(piece.id, { note: "Hold until second phase" });
    expect(store().pieces[piece.id]).toEqual({ ...piece, note: "Hold until second phase" });
    store().deletePiece(piece.id);
    expect(store().pieces).toEqual({});
  });
});

describe("series in the store", () => {
  beforeEach(() => {
    useDraftStore.setState({ seriesPlans: {}, playbooks: {}, selectedSeriesId: null, gameMessage: null });
  });
  const BANS = ["B1", "B2", "B3", "B4", "B5", "B6"];
  const enter = (id: string, n: number, champions: (string | null)[]) => champions.forEach((c) => store().playGame(id, n, c));

  it("creates a game per possible game, and keeps entered games when the format changes", () => {
    const plan = store().createSeries({ ourTeamId: "47351", opponentTeamId: "47363", format: "bo3", fearless: "full" });
    expect(store().seriesPlans[plan.id]?.games.map((g) => g.gameNumber)).toEqual([1, 2, 3]);
    expect(store().selectedSeriesId).toBe(plan.id);
    store().updateSeries(plan.id, { format: "bo5" });
    expect(store().seriesPlans[plan.id]?.games).toHaveLength(5);
    store().updateSeries(plan.id, { format: "bo1" });
    expect(store().seriesPlans[plan.id]?.games).toHaveLength(1);
  });

  it("needs side and pick order before a draft can be entered", () => {
    const plan = store().createSeries({ ourTeamId: "a", opponentTeamId: "b", format: "bo3", fearless: "full" });
    expect(store().playGame(plan.id, 1, "Azir")).toBe(false);
    expect(store().gameMessage?.text).toMatch(/side and pick order/);
  });

  it("refuses a pick that an earlier game locked, under Full Fearless", () => {
    const plan = store().createSeries({ ourTeamId: "a", opponentTeamId: "b", format: "bo3", fearless: "full" });
    store().updateGame(plan.id, 1, { side: "blue", drafter: "first" });
    store().updateGame(plan.id, 2, { side: "red", drafter: "second" });
    enter(plan.id, 1, [...BANS, "Azir", "Vi"]); // we pick Azir at B1, they pick Vi at R1
    enter(plan.id, 2, BANS);
    expect(store().playGame(plan.id, 2, "Vi")).toBe(false); // step 7 is theirs in game 2; Vi is locked for everyone
    expect(store().gameMessage?.text).toMatch(/locked out by Fearless/);
    expect(store().playGame(plan.id, 2, "Orianna")).toBe(true);
  });

  it("under Soft Fearless, lets the other team take a champion we used", () => {
    const plan = store().createSeries({ ourTeamId: "a", opponentTeamId: "b", format: "bo3", fearless: "soft" });
    store().updateGame(plan.id, 1, { side: "blue", drafter: "first" });
    store().updateGame(plan.id, 2, { side: "blue", drafter: "second" });
    enter(plan.id, 1, [...BANS, "Azir"]); // ours
    enter(plan.id, 2, BANS);
    expect(store().playGame(plan.id, 2, "Azir")).toBe(true); // step 7 is theirs now: they may take Azir
  });

  it("links a playbook to its game, replaces an older one, and unlinks on delete", () => {
    const plan = store().createSeries({ ourTeamId: "a", opponentTeamId: "b", format: "bo3", fearless: "full" });
    const first = store().createPlaybook({ name: "G2", seriesId: plan.id, gameNumber: 2, rootContainerId: "c1", mainLine: ["c1"] });
    const second = store().createPlaybook({ name: "G2 again", seriesId: plan.id, gameNumber: 2, rootContainerId: "c2", mainLine: ["c2"] });
    const game2 = () => store().seriesPlans[plan.id]?.games[1];
    expect(game2()?.playbookId).toBe(second.id);
    expect(store().playbooks[first.id]).toBeUndefined();
    store().deletePlaybook(second.id);
    expect(game2()?.playbookId).toBeUndefined();
    store().deleteSeries(plan.id);
    expect(store().seriesPlans).toEqual({});
  });
});

describe("live copies", () => {
  beforeEach(() => {
    useDraftStore.setState({ seriesPlans: {}, playbooks: {}, tokens: {}, containers: {}, lines: {} });
  });

  it("freezes the playbook so later Lab edits don't change it, and refreshes on request", () => {
    const box = (id: string, name: string) => ({ id, name, enabled: true, lockedOut: { us: [], them: [] } });
    useDraftStore.setState({
      containers: { a: box("a", "Opening"), b: box("b", "If they ban Azir") },
      lines: { l: { id: "l", fromId: "a", toId: "b", trigger: { kind: "banned", champion: "Azir", by: "them" } } },
      tokens: { t: { id: "t", champion: "Orianna", containerId: "b", by: "us", as: "pick" } },
    });
    const plan = store().createSeries({ ourTeamId: "a", opponentTeamId: "b", format: "bo3", fearless: "full" });
    expect(store().startLive(plan.id, 1)).toBe(false); // no playbook yet
    store().createPlaybook({ name: "G1", seriesId: plan.id, gameNumber: 1, rootContainerId: "a", mainLine: ["a"] });
    expect(store().startLive(plan.id, 1)).toBe(true);
    const live = () => store().seriesPlans[plan.id]?.games[0]?.live;
    expect(live()?.branches.map((b) => b.id)).toEqual(["a", "b"]);
    expect(live()?.names).toEqual({ a: "Opening", b: "If they ban Azir" });

    store().updateLine("l", { trigger: { kind: "banned", champion: "Vi", by: "them" } });
    expect(live()?.branches[1]?.trigger).toMatchObject({ champion: "Azir" });
    store().startLive(plan.id, 1);
    expect(live()?.branches[1]?.trigger).toMatchObject({ champion: "Vi" });
    store().endLive(plan.id, 1);
    expect(live()).toBeUndefined();
    expect(store().seriesPlans[plan.id]?.games[0]?.played).toBeUndefined(); // the draft wasn't finished
  });

  it("keeps the frozen plan as 'played' when a finished draft leaves live mode, for the review", () => {
    useDraftStore.setState({ containers: { a: { id: "a", name: "Opening", enabled: true, lockedOut: { us: [], them: [] } } } });
    const plan = store().createSeries({ ourTeamId: "a", opponentTeamId: "b", format: "bo3", fearless: "full" });
    store().updateGame(plan.id, 1, { side: "blue", drafter: "first" });
    store().createPlaybook({ name: "G1", seriesId: plan.id, gameNumber: 1, rootContainerId: "a", mainLine: ["a"] });
    store().startLive(plan.id, 1);
    for (let i = 0; i < 20; i += 1) store().playGame(plan.id, 1, i < 6 || (i >= 12 && i < 16) ? null : `Champ${i}`);
    expect(store().seriesPlans[plan.id]?.games[0]?.result?.actions).toHaveLength(20);
    store().endLive(plan.id, 1);
    const game = store().seriesPlans[plan.id]?.games[0];
    expect(game?.live).toBeUndefined();
    expect(game?.played?.names).toEqual({ a: "Opening" });
  });
});

describe("game reviews", () => {
  beforeEach(() => {
    useDraftStore.setState({ seriesPlans: {}, playbooks: {} });
  });

  it("merges grade and notes, clamps the grade, and removes the review once both are blank", () => {
    const plan = store().createSeries({ ourTeamId: "a", opponentTeamId: "b", format: "bo3", fearless: "full" });
    const review = () => store().seriesPlans[plan.id]?.games.find((g) => g.gameNumber === 1)?.review;
    store().setReview(plan.id, 1, { grade: 55 });
    store().setReview(plan.id, 1, { notes: "Their jungle pool is thin" });
    expect(review()).toEqual({ grade: 55, notes: "Their jungle pool is thin" });
    store().setReview(plan.id, 1, { grade: 130 });
    expect(review()?.grade).toBe(100);
    store().setReview(plan.id, 1, { grade: null, notes: "" });
    expect(review()).toBeUndefined();
  });
});
