import type { ChampionFacts, LabData, Reading } from "@c9/engine";
import { continuations, readContainer, resolveTags, tagDefinitions, withSeriesLocks } from "@c9/engine";
import type { Role, SeriesPlan, TagEdits } from "@c9/model";
import { leagueSlug, type LeagueBundle, loadIndex, loadLeague, useBundles } from "../data/bundles";
import { championKey } from "../data/champions";
import { BUILT_IN_TAGS, kitTagsFor } from "../data/tags";
import { useDraftStore } from "../store/draftStore";
import { useEffect } from "react";

// Every container's reading, worked out once per change and shared by the canvas and the panel.

/** Worth pointing out when none of our picks brings it. */
const WANTED = ["hard_engage", "frontline", "waveclear", "disengage"];

export function championFacts(edits: TagEdits, league: LeagueBundle | null): ChampionFacts {
  const defs = tagDefinitions(BUILT_IN_TAGS, edits);
  const roles = new Map<string, Role>();
  for (const c of league?.champions ?? []) {
    const [top] = Object.entries(c.roles).sort(([, a], [, b]) => b.k - a.k);
    if (top) roles.set(championKey(c.champion), top[0] as Role);
  }
  const tagCache = new Map<string, ReturnType<ChampionFacts["tagsOf"]>>();
  return {
    // Tags from match data ("contested") say nothing about what a comp does, so leave them out.
    tagsOf: (champion) => {
      let tags = tagCache.get(champion);
      if (!tags) {
        tags = resolveTags(champion, [], kitTagsFor(champion), defs, edits);
        tagCache.set(champion, tags);
      }
      return tags;
    },
    usualRole: (champion) => roles.get(championKey(champion)),
    wanted: defs.filter((d) => WANTED.includes(d.id) && !d.hidden),
  };
}

let last: { inputs: unknown[]; readings: Map<string, Reading> } | null = null;

/**
 * Containers set to "read as game N" of a series get that series' Fearless locks before game N,
 * as the Planner reads it; what continues from them inherits the locks.
 */
export function withReadAs(data: LabData, plans: Record<string, SeriesPlan>): LabData {
  const asked = Object.values(data.containers).filter((c) => c.readAs && plans[c.readAs.seriesId]);
  if (asked.length === 0) return data;
  const containers = { ...data.containers };
  for (const c of asked) {
    const { readAs } = c;
    const plan = readAs ? plans[readAs.seriesId] : undefined;
    if (!plan || !readAs) continue;
    const locked = withSeriesLocks({ containers: { [c.id]: c } }, plan, readAs.gameNumber).containers[c.id];
    if (locked) containers[c.id] = locked;
  }
  return { ...data, containers };
}

const NO_PLANS: Record<string, SeriesPlan> = {};

export function readAll(raw: LabData, edits: TagEdits, league: LeagueBundle | null, plans: Record<string, SeriesPlan> = NO_PLANS): Map<string, Reading> {
  const inputs = [raw.tokens, raw.containers, raw.lines, edits, league, plans];
  if (last && last.inputs.every((x, i) => x === inputs[i])) return last.readings;
  const data = withReadAs(raw, plans);
  const facts = championFacts(edits, league);
  const links = continuations(data);
  const readings = new Map<string, Reading>();
  for (const id of Object.keys(data.containers)) {
    const reading = readContainer(data, id, facts, links);
    if (reading) readings.set(id, reading);
  }
  last = { inputs, readings };
  return readings;
}

/** The league bundle in use, loading it if needed. */
export function useLeague(): { slug: string | null; league: LeagueBundle | null } {
  const chosen = useDraftStore((s) => s.league);
  const index = useBundles((s) => s.index);
  const slug = leagueSlug(chosen, index);
  const league = useBundles((s) => (slug ? (s.leagues[slug] ?? null) : null));
  useEffect(() => {
    loadIndex();
    if (slug) loadLeague(slug);
  }, [slug]);
  return { slug, league };
}

export function useReadings(): Map<string, Reading> {
  const tokens = useDraftStore((s) => s.tokens);
  const containers = useDraftStore((s) => s.containers);
  const lines = useDraftStore((s) => s.lines);
  const edits = useDraftStore((s) => s.tagEdits);
  const plans = useDraftStore((s) => s.seriesPlans);
  const { league } = useLeague();
  return readAll({ tokens, containers, lines }, edits, league, plans);
}

/** "3 bans, 4 picks, 1 maybe". Problems are counted separately. */
export function statusText(reading: Reading): string {
  if (reading.status === "off") return "Off";
  if (reading.status === "waiting") return "Not read: it continues from a container that's off";
  const n = reading.counts;
  const part = (count: number, one: string, many = `${one}s`) => (count === 0 ? null : `${count} ${count === 1 ? one : many}`);
  const parts = [
    part(n.bans, "ban"),
    part(n.ourPicks + n.theirPicks + n.picks, "pick"),
    part(n.maybes, "maybe"),
    part(n.unlabelled, "unlabelled", "unlabelled"),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "Empty";
}
