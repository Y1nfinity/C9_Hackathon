import type { TagDef } from "@c9/model";
import kit from "./kitTags.json";

/** Tags computed by the pipeline (see pipeline build_bundles TAG_RULES). */
export const DATA_TAGS: TagDef[] = [
  { id: "contested", label: "Contested", source: "data" },
  { id: "blind", label: "Blind pick", source: "data" },
  { id: "late", label: "Late pick", source: "data" },
  { id: "flex", label: "Flex", source: "data" },
];

export const KIT_TAGS: TagDef[] = kit.tags.map((t) => ({ ...t, source: "kit" as const }));

export const BUILT_IN_TAGS: TagDef[] = [...DATA_TAGS, ...KIT_TAGS];

const kitByChampion = kit.champions as Record<string, string[]>;
export const kitTagsFor = (champion: string): string[] => kitByChampion[champion] ?? [];
