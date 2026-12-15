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
