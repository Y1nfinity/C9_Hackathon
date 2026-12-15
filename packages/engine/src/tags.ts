import type { ChampionId, KitTag, ResolvedTag, TagDef, TagEdits } from "@c9/model";

export const EMPTY_TAG_EDITS: TagEdits = Object.freeze({ defs: {}, added: {}, removed: {} }) as TagEdits;

/**
 * Every tag definition the coach can see or manage: built-in definitions with the coach's
 * overrides applied, then custom tags. Hidden tags are included (with hidden: true) so the
 * tag manager can show them; use `visibleTags` for display.
 */
export function tagDefinitions(builtIn: readonly TagDef[], edits: TagEdits): TagDef[] {
  const out: TagDef[] = builtIn.map((def) => ({ ...def, ...edits.defs[def.id], id: def.id, source: def.source }));
  const known = new Set(builtIn.map((d) => d.id));
  for (const [id, def] of Object.entries(edits.defs)) {
    if (known.has(id) || def.label === undefined) continue;
    out.push({ ...def, id, label: def.label, source: "custom" });
  }
  return out;
}

/**
 * A champion's final tags: data tags + kit tags + tags the coach added, minus tags the coach
 * removed, minus hidden or unknown tags. Order follows the tag definitions. Data tags and tags
 * the coach added always count as core; a kit tag is core when the curated file says so.
 */
export function resolveTags(
  champion: ChampionId,
  dataTags: readonly string[],
  kitTags: readonly KitTag[],
  defs: readonly TagDef[],
  edits: TagEdits,
): ResolvedTag[] {
  const removed = new Set(edits.removed[champion] ?? []);
  const always = new Set([...dataTags, ...(edits.added[champion] ?? [])]);
  const kit = new Map(kitTags.map((t) => [t.id, t]));
  return defs.flatMap((d) => {
    const fromKit = kit.get(d.id);
    if (d.hidden || removed.has(d.id) || (!fromKit && !always.has(d.id))) return [];
    const core = always.has(d.id) || fromKit?.core === true;
    return [{ ...d, core, ...(fromKit?.via ? { via: fromKit.via } : {}) }];
  });
}

// ---- edit helpers (pure: each returns new TagEdits) ---------------------------------------

export function renameTag(edits: TagEdits, id: string, label: string): TagEdits {
  return { ...edits, defs: { ...edits.defs, [id]: { ...edits.defs[id], label } } };
}

export function setTagHidden(edits: TagEdits, id: string, hidden: boolean): TagEdits {
  return { ...edits, defs: { ...edits.defs, [id]: { ...edits.defs[id], hidden } } };
}

export function createTag(edits: TagEdits, label: string, color?: string): { edits: TagEdits; id: string } {
  const base = `custom-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "tag"}`;
  let id = base;
  for (let i = 2; id in edits.defs; i += 1) id = `${base}-${i}`;
  const def: Partial<TagDef> = color === undefined ? { label } : { label, color };
  return { id, edits: { ...edits, defs: { ...edits.defs, [id]: def } } };
}

/** Custom tags are deleted outright (and taken off every champion); built-in tags are hidden. */
export function deleteTag(edits: TagEdits, id: string, builtIn: readonly TagDef[]): TagEdits {
  if (builtIn.some((d) => d.id === id)) return setTagHidden(edits, id, true);
  const { [id]: _gone, ...defs } = edits.defs;
  const strip = (m: Record<string, string[]>) =>
    Object.fromEntries(Object.entries(m).map(([c, ids]) => [c, ids.filter((t) => t !== id)]));
  return { defs, added: strip(edits.added), removed: strip(edits.removed) };
}

/** Turn a tag on or off for one champion, relative to what it has by default. */
export function setChampionTag(
  edits: TagEdits,
  champion: ChampionId,
  id: string,
  on: boolean,
  hasByDefault: boolean,
): TagEdits {
  const without = (list: string[] | undefined) => (list ?? []).filter((t) => t !== id);
  const added = { ...edits.added, [champion]: without(edits.added[champion]) };
  const removed = { ...edits.removed, [champion]: without(edits.removed[champion]) };
  if (on && !hasByDefault) added[champion] = [...(added[champion] ?? []), id];
  if (!on && hasByDefault) removed[champion] = [...(removed[champion] ?? []), id];
  return { ...edits, added, removed };
}
