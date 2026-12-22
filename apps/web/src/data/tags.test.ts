import { describe, expect, it } from "vitest";
import type { BundleIndex, LeagueBundle } from "./bundles";
import { BUILT_IN_TAGS, KIT, KIT_TAGS, kitTagsFor } from "./tags";

const leagues = import.meta.glob<LeagueBundle>("../../public/bundles/leagues/*.json", { eager: true, import: "default" });
const index = import.meta.glob<BundleIndex>("../../public/bundles/index.json", { eager: true, import: "default" });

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

  it("has no id or label that clashes with another built-in tag", () => {
    expect(new Set(BUILT_IN_TAGS.map((t) => t.id)).size).toBe(BUILT_IN_TAGS.length);
    expect(new Set(BUILT_IN_TAGS.map((t) => t.label.toLowerCase())).size).toBe(BUILT_IN_TAGS.length);
  });

  it("returns nothing for a champion it doesn't know", () => {
    expect(kitTagsFor("Nobody")).toEqual([]);
  });
});
