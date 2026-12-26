import { describe, expect, it } from "vitest";
import type { BundleIndex, LeagueBundle } from "./bundles";
import { BUILT_IN_TAGS, KIT, KIT_TAGS, kitTagsFor } from "./tags";

const leagues = import.meta.glob<LeagueBundle>("../../public/bundles/leagues/*.json", { eager: true, import: "default" });
const index = import.meta.glob<BundleIndex>("../../public/bundles/index.json", { eager: true, import: "default" });
const kitTag = (champion: string, id: string) => KIT.champions[champion]?.tags.find((tag) => tag.id === id);

describe("curated kit tags", () => {
  it("covers every champion in the stats bundles, spelled the same way", () => {
    const bundles = Object.values(leagues);
    expect(bundles).toHaveLength(Object.values(index)[0]?.leagues.length ?? -1);
    const names = new Set(bundles.flatMap((b) => b.champions.map((c) => c.champion)));
    expect(names.size).toBeGreaterThan(100);
    expect([...names].filter((name) => !KIT.champions[name])).toEqual([]);
  });

  it("only uses tags that are defined, once per champion, with real ability slots", () => {
    const ids = new Set(KIT_TAGS.map((t) => t.id));
    for (const [name, { tags }] of Object.entries(KIT.champions)) {
      const used = tags.map((t) => t.id);
      expect(used.filter((id) => !ids.has(id)), name).toEqual([]);
      expect(new Set(used).size, name).toBe(used.length);
      expect(tags.flatMap((t) => t.via ?? []).filter((slot) => !"PQWER".includes(slot)), name).toEqual([]);
    }
  });

  it("gives every fact tag the abilities behind it, so it can be checked", () => {
    const facts = new Set(KIT_TAGS.filter((t) => !t.opinion).map((t) => t.id));
    const missing = Object.entries(KIT.champions).flatMap(([name, c]) =>
      c.tags.filter((t) => facts.has(t.id) && !t.via?.length).map((t) => `${name}: ${t.id}`),
    );
    expect(missing).toEqual([]);
  });

  it("corrects audited assignments and ability slots", () => {
    expect(kitTag("Azir", "siege")).toBeUndefined();
    expect(kitTag("Bard", "global_presence")).toBeUndefined();
    expect(kitTag("Bard", "dash")).toMatchObject({ via: ["E"] });
    expect(kitTag("Kindred", "tank_shred")).toBeUndefined();
    expect(kitTag("Lissandra", "aoe_cc")).toMatchObject({ via: ["W"] });
    expect(kitTag("Morgana", "point_click_cc")).toBeUndefined();
    expect(kitTag("Neeko", "stealth")).toMatchObject({ via: ["W"] });
    expect(kitTag("Sejuani", "aoe_cc")).toBeUndefined();
    expect(kitTag("Annie", "point_click_cc")).toMatchObject({ via: ["Q"] });
    expect(kitTag("Nautilus", "point_click_cc")).toMatchObject({ via: ["P", "R"] });
  });

  it("includes clear non-AoE mechanics without promoting conditional AoE CC", () => {
    const expectedTags = [
      ["Annie", "enabler", false, ["E"]],
      ["Camille", "dash", true, ["E", "R"]],
      ["Darius", "antidash", false, ["E"]],
      ["Draven", "antidash", false, ["E"]],
      ["Garen", "tank_shred", true, ["E", "R"]],
      ["Gnar", "tank_shred", false, ["W"]],
      ["Gragas", "tank_shred", false, ["W"]],
      ["Jinx", "zone_control", false, ["E"]],
      ["K'Sante", "isolate", false, ["R"]],
      ["Lillia", "global_ult", false, ["E", "R"]],
      ["Maokai", "antidash", false, ["Q"]],
      ["Maokai", "disengage", true, ["Q", "R"]],
      ["Maokai", "tank_shred", false, ["Q"]],
      ["Milio", "antidash", false, ["Q"]],
      ["Nasus", "tank_shred", false, ["E", "R"]],
      ["Nidalee", "enabler", false, ["E"]],
      ["Rell", "enabler", false, ["E"]],
      ["Rell", "tank_shred", false, ["E"]],
      ["Rumble", "tank_shred", false, ["E"]],
      ["Shen", "tank_shred", false, ["Q"]],
      ["Sion", "tank_shred", false, ["W"]],
      ["Skarner", "tank_shred", false, ["P", "Q"]],
      ["Trundle", "anti_auto", false, ["Q"]],
      ["Udyr", "tank_shred", false, ["Q", "R"]],
      ["Urgot", "tank_shred", false, ["P"]],
      ["Viego", "untargetable", false, ["P"]],
      ["Xayah", "disengage", false, ["E"]],
      ["Yorick", "tank_shred", false, ["E", "R"]],
      ["Zaahen", "dash", false, ["E", "R"]],
      ["Zac", "tank_shred", false, ["W"]],
    ] as const;

    for (const [champion, id, core, via] of expectedTags) {
      expect(kitTag(champion, id), `${champion}: ${id}`).toMatchObject({ core, via });
    }

    expect(kitTag("Anivia", "aoe_cc")).toBeUndefined();
    expect(kitTag("Darius", "aoe_cc")).toBeUndefined();
  });

  it("has no id or label that clashes with another built-in tag", () => {
    expect(new Set(BUILT_IN_TAGS.map((t) => t.id)).size).toBe(BUILT_IN_TAGS.length);
    expect(new Set(BUILT_IN_TAGS.map((t) => t.label.toLowerCase())).size).toBe(BUILT_IN_TAGS.length);
  });

  it("returns nothing for a champion it doesn't know", () => {
    expect(kitTagsFor("Nobody")).toEqual([]);
  });
});
