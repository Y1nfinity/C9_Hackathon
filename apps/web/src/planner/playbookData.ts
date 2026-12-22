import { branchesOf, continuations, type LabData, readContainer, type Reading, transpositions, withSeriesLocks } from "@c9/engine";
import type { Branch, Playbook, SeriesPlan } from "@c9/model";
import { useMemo } from "react";
import type { LeagueBundle } from "../data/bundles";
import { championFacts } from "../lab/readings";
import { useDraftStore } from "../store/draftStore";

// A playbook read for its game: the Lab's containers with this series' Fearless locks added.

export interface PlaybookView {
  branches: Branch[];
  readings: Map<string, Reading>;
  /** Container id -> the other containers in the playbook that reach the same draft. */
  sameAs: Map<string, string[]>;
  data: LabData;
  rootMissing: boolean;
}

export function readPlaybook(data: LabData, plan: SeriesPlan, playbook: Playbook, facts: ReturnType<typeof championFacts>): PlaybookView {
  const locked = withSeriesLocks(data, plan, playbook.gameNumber);
  const links = continuations(locked);
  const branches = branchesOf(locked, playbook, links);
  const readings = new Map<string, Reading>();
  for (const b of branches) {
    const r = readContainer(locked, b.id, facts, links);
    if (r) readings.set(b.id, r);
  }
  const sameAs = new Map<string, string[]>();
  for (const group of transpositions(readings.values())) for (const id of group) sameAs.set(id, group.filter((x) => x !== id));
  const root = data.containers[playbook.rootContainerId];
  return { branches, readings, sameAs, data: locked, rootMissing: !root || Boolean(root.removed) };
}

export function usePlaybook(plan: SeriesPlan, playbook: Playbook, league: LeagueBundle | null): PlaybookView {
  const tokens = useDraftStore((s) => s.tokens);
  const containers = useDraftStore((s) => s.containers);
  const lines = useDraftStore((s) => s.lines);
  const edits = useDraftStore((s) => s.tagEdits);
  return useMemo(
    () => readPlaybook({ tokens, containers, lines }, plan, playbook, championFacts(edits, league)),
    [tokens, containers, lines, edits, league, plan, playbook],
  );
}

/** The path from the root down to a branch: what "make this the main line" stores. */
export function pathTo(branches: readonly Branch[], id: string): string[] {
  const byId = new Map(branches.map((b) => [b.id, b]));
  const path: string[] = [];
  for (let at = byId.get(id); at; at = at.parentId ? byId.get(at.parentId) : undefined) {
    path.unshift(at.id);
    if (path.length > branches.length) break;
  }
  return path;
}
