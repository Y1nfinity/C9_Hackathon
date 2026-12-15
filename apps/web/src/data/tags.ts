import type { KitTag, TagDef } from "@c9/model";
import kitJson from "./kitTags.json";

interface KitFile {
  dataDragonVersion: string;
  tags: { id: string; label: string; group: string; opinion: boolean; definition: string }[];
  champions: Record<string, { reviewed: boolean; tags: KitTag[] }>;
}

/** Curated kit tags, generated from data/champion_tags.json by `pnpm import-tags`. */
export const KIT = kitJson as KitFile;

const DATA_GROUP = "From match data";

/** Tags computed by the pipeline (see pipeline build_bundles TAG_RULES). */
export const DATA_TAGS: TagDef[] = [
  { id: "contested", label: "Contested", source: "data", group: DATA_GROUP, definition: "Picked or banned in at least half the games" },
  { id: "blind", label: "Blind pick", source: "data", group: DATA_GROUP, definition: "At least half its picks are B1, R1 or R2" },
  { id: "late", label: "Late pick", source: "data", group: DATA_GROUP, definition: "At least three quarters of its picks are in the last four" },
  { id: "flex", label: "Flex", source: "data", group: DATA_GROUP, definition: "Played in two or more roles" },
];

export const KIT_TAGS: TagDef[] = KIT.tags.map((t) => ({ ...t, source: "kit" as const }));

export const BUILT_IN_TAGS: TagDef[] = [...DATA_TAGS, ...KIT_TAGS];

export const kitTagsFor = (champion: string): KitTag[] => KIT.champions[champion]?.tags ?? [];

/** False until a person has checked the champion's curated tags. */
export const kitTagsReviewed = (champion: string): boolean => KIT.champions[champion]?.reviewed ?? false;
