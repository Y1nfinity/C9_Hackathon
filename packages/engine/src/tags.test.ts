import { describe, expect, it } from "vitest";
import type { TagDef } from "@c9/model";
import {
  createTag,
  deleteTag,
  EMPTY_TAG_EDITS,
  renameTag,
  resolveTags,
  setChampionTag,
  setTagHidden,
  tagDefinitions,
} from "./tags";

const BUILT_IN: TagDef[] = [
  { id: "contested", label: "Contested", source: "data" },
  { id: "flex", label: "Flex", source: "data" },
  { id: "dash", label: "Dash", source: "kit" },
];
const ids = (defs: TagDef[]) => defs.map((d) => d.id);

describe("tagDefinitions", () => {
  it("returns the built-in tags when there are no edits", () => {
    expect(tagDefinitions(BUILT_IN, EMPTY_TAG_EDITS)).toEqual(BUILT_IN);
  });

  it("applies a rename without changing the id or source", () => {
    const defs = tagDefinitions(BUILT_IN, renameTag(EMPTY_TAG_EDITS, "contested", "Priority"));
    expect(defs[0]).toEqual({ id: "contested", label: "Priority", source: "data" });
  });

  it("adds custom tags after the built-in ones", () => {
    const { edits, id } = createTag(EMPTY_TAG_EDITS, "Lane bully", "#c33");
    const defs = tagDefinitions(BUILT_IN, edits);
    expect(id).toBe("custom-lane-bully");
    expect(defs.at(-1)).toEqual({ id, label: "Lane bully", color: "#c33", source: "custom" });
  });

  it("gives a second tag with the same name its own id", () => {
    const first = createTag(EMPTY_TAG_EDITS, "Engage");
    const second = createTag(first.edits, "Engage");
    expect(second.id).toBe("custom-engage-2");
  });
});

describe("resolveTags", () => {
  it("merges data and kit tags in definition order", () => {
    const defs = tagDefinitions(BUILT_IN, EMPTY_TAG_EDITS);
    expect(ids(resolveTags("Corki", ["flex", "contested"], [{ id: "dash", core: false }], defs, EMPTY_TAG_EDITS))).toEqual([
      "contested",
      "flex",
      "dash",
    ]);
  });

  it("keeps whether a kit tag is core, and which abilities cause it", () => {
    const defs = tagDefinitions(BUILT_IN, EMPTY_TAG_EDITS);
    const [flex, dash] = resolveTags("Corki", ["flex"], [{ id: "dash", core: false, via: ["W"] }], defs, EMPTY_TAG_EDITS);
    expect(flex).toMatchObject({ id: "flex", core: true }); // data tags always show
    expect(dash).toMatchObject({ id: "dash", core: false, via: ["W"] });
  });

  it("treats a tag the coach adds as core, even if the kit lists it as minor", () => {
    const edits = setChampionTag(EMPTY_TAG_EDITS, "Corki", "dash", true, false);
    const defs = tagDefinitions(BUILT_IN, edits);
    expect(resolveTags("Corki", [], [{ id: "dash", core: false }], defs, edits)[0]?.core).toBe(true);
  });

  it("lets the coach remove a kit tag from one champion", () => {
    const edits = setChampionTag(EMPTY_TAG_EDITS, "Corki", "dash", false, true);
    const defs = tagDefinitions(BUILT_IN, edits);
    expect(resolveTags("Corki", [], [{ id: "dash", core: true }], defs, edits)).toEqual([]);
  });

  it("applies per-champion additions and removals", () => {
    const { edits: withCustom, id } = createTag(EMPTY_TAG_EDITS, "Lane bully");
    let edits = setChampionTag(withCustom, "Corki", id, true, false);
    edits = setChampionTag(edits, "Corki", "flex", false, true);
    const defs = tagDefinitions(BUILT_IN, edits);
    expect(ids(resolveTags("Corki", ["flex"], [], defs, edits))).toEqual([id]);
    expect(ids(resolveTags("Azir", ["flex"], [], defs, edits))).toEqual(["flex"]); // other champions untouched
  });

  it("drops hidden tags everywhere", () => {
    const edits = setTagHidden(EMPTY_TAG_EDITS, "contested", true);
    const defs = tagDefinitions(BUILT_IN, edits);
    expect(ids(resolveTags("Azir", ["contested", "flex"], [], defs, edits))).toEqual(["flex"]);
  });

  it("ignores tag ids with no definition", () => {
    const defs = tagDefinitions(BUILT_IN, EMPTY_TAG_EDITS);
    expect(resolveTags("Azir", ["made-up"], [], defs, EMPTY_TAG_EDITS)).toEqual([]);
  });

  it("keeps a removal after the data changes, and a re-enable clears it", () => {
    const removed = setChampionTag(EMPTY_TAG_EDITS, "Ashe", "flex", false, true);
    const defs = tagDefinitions(BUILT_IN, removed);
    expect(resolveTags("Ashe", ["flex"], [], defs, removed)).toEqual([]); // next rebuild still says flex
    const back = setChampionTag(removed, "Ashe", "flex", true, true);
    expect(back.removed.Ashe).toEqual([]);
    expect(back.added.Ashe).toEqual([]);
  });
});

describe("deleteTag", () => {
  it("hides a built-in tag instead of deleting it", () => {
    const edits = deleteTag(EMPTY_TAG_EDITS, "flex", BUILT_IN);
    expect(tagDefinitions(BUILT_IN, edits).find((d) => d.id === "flex")?.hidden).toBe(true);
  });

  it("removes a custom tag and takes it off every champion", () => {
    const { edits: created, id } = createTag(EMPTY_TAG_EDITS, "Lane bully");
    const assigned = setChampionTag(setChampionTag(created, "Renekton", id, true, false), "Draven", id, true, false);
    const edits = deleteTag(assigned, id, BUILT_IN);
    expect(ids(tagDefinitions(BUILT_IN, edits))).toEqual(["contested", "flex", "dash"]);
    expect(edits.added).toEqual({ Renekton: [], Draven: [] });
  });
});
