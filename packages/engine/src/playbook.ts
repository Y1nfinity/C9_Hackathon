import type { Branch, PlannedToken, Playbook, Token, Trigger } from "@c9/model";
import { inferOurDrafter } from "./experiment";
import { type Continuations, continuations, draftKey, type LabData, partyOfToken, type Reading, resolveContainer } from "./reading";

// Playbooks read Lab experiments like an opening book: the root container is the position at the
// start, each "continues" arrow is a variation with its trigger. Nothing is copied: branches are
// worked out from the Lab whenever they're needed, so editing an arrow edits the plan.

export type PromoteCode = "nothing" | "missing" | "two-roots" | "root-off" | "off" | "ignored-arrow" | "starts-from";

export interface PromoteNote {
  code: PromoteCode;
  message: string;
  containerIds: string[];
  lineId?: string;
}

export type PromoteCheck =
  | { ok: true; rootId: string; containerIds: string[]; notes: PromoteNote[] }
  | { ok: false; problems: PromoteNote[] };

const nameOf = (data: LabData, id: string) => data.containers[id]?.name ?? "a container";
const isLive = (data: LabData, id: string) => data.containers[id] !== undefined && !data.containers[id].removed;

function childrenOf(links: Continuations): Map<string, string[]> {
  const children = new Map<string, string[]>();
  for (const [child, { parentId }] of links.parentOf) children.set(parentId, [...(children.get(parentId) ?? []), child]);
  return children;
}

function ancestorsOf(id: string, links: Continuations): string[] {
  const out: string[] = [];
  for (let at = links.parentOf.get(id)?.parentId; at !== undefined; at = links.parentOf.get(at)?.parentId) out.push(at);
  return out;
}

/** The root and every container below it, breadth first. Containers that are off are left out with everything below them. */
function treeOf(data: LabData, rootId: string, links: Continuations): { ids: string[]; off: string[] } {
  const children = childrenOf(links);
  const ids: string[] = [];
  const off: string[] = [];
  const queue = [rootId];
  while (queue.length > 0) {
    const id = queue.shift() as string;
    if (!isLive(data, id)) continue;
    if (id !== rootId && data.containers[id]?.enabled === false) {
      off.push(id);
      continue;
    }
    ids.push(id);
    queue.push(...(children.get(id) ?? []));
  }
  return { ids, off };
}

/**
 * Can these containers become one playbook? The root is the selected container with no selected
 * container above it; the playbook is the root and everything that continues from it.
 */
export function promotable(data: LabData, selected: readonly string[], links: Continuations = continuations(data)): PromoteCheck {
  const ids = [...new Set(selected)];
  if (ids.length === 0) return { ok: false, problems: [{ code: "nothing", message: "Select a container to promote.", containerIds: [] }] };
  const gone = ids.filter((id) => !isLive(data, id));
  if (gone.length > 0) return { ok: false, problems: [{ code: "missing", message: "A selected container has been deleted.", containerIds: gone }] };

  const chosen = new Set(ids);
  const roots = ids.filter((id) => !ancestorsOf(id, links).some((a) => chosen.has(a)));
  if (roots.length > 1) {
    const names = roots.map((id) => nameOf(data, id)).join(", ");
    return {
      ok: false,
      problems: [{ code: "two-roots", message: `${names} don't continue from one another. A playbook starts from one container: promote them one at a time, or draw an arrow between them.`, containerIds: roots }],
    };
  }
  const rootId = roots[0] as string;
  if (data.containers[rootId]?.enabled === false) {
    return { ok: false, problems: [{ code: "root-off", message: `${nameOf(data, rootId)} is off. Turn it on to promote it.`, containerIds: [rootId] }] };
  }

  const { ids: tree, off } = treeOf(data, rootId, links);
  const inTree = new Set(tree);
  const notes: PromoteNote[] = [];
  const parent = links.parentOf.get(rootId);
  if (parent) {
    notes.push({
      code: "starts-from",
      message: `${nameOf(data, rootId)} continues from ${nameOf(data, parent.parentId)}, so the playbook starts with what that already holds.`,
      containerIds: [rootId, parent.parentId],
      lineId: parent.lineId,
    });
  }
  for (const id of off) {
    notes.push({ code: "off", message: `${nameOf(data, id)} is off, so it and what continues from it are left out.`, containerIds: [id] });
  }
  for (const { lineId, reason } of links.ignored) {
    const line = data.lines[lineId];
    if (!line || reason === "not-container" || !inTree.has(line.toId)) continue;
    const why = reason === "loop" ? "makes a loop" : `goes into ${nameOf(data, line.toId)}, which already continues from another container`;
    notes.push({ code: "ignored-arrow", message: `The arrow from ${nameOf(data, line.fromId)} ${why}, so it isn't part of the playbook.`, containerIds: [line.toId], lineId });
  }
  return { ok: true, rootId, containerIds: tree, notes };
}

function planned(tokens: readonly Token[], ourDrafter: Parameters<typeof partyOfToken>[1]): PlannedToken[] {
  return tokens.flatMap((t) => {
    const by = partyOfToken(t, ourDrafter);
    if (!t.as || !by) return [];
    const out: PlannedToken = { champion: t.champion, by, as: t.as };
    if (t.step !== undefined) out.step = t.step;
    if (t.role) out.role = t.role;
    if (t.notes?.length) out.notes = [...t.notes];
    return [out];
  });
}

const ALWAYS: Trigger = { kind: "always" };

/**
 * The playbook's branches, read from the Lab now. The root branch plans everything its container
 * holds (inherited tokens too); every other branch plans only what its container adds.
 * Empty when the root container is gone.
 */
export function branchesOf(data: LabData, playbook: Pick<Playbook, "rootContainerId">, links: Continuations = continuations(data)): Branch[] {
  const rootId = playbook.rootContainerId;
  if (!isLive(data, rootId)) return [];
  return treeOf(data, rootId, links).ids.map((id): Branch => {
    const resolved = resolveContainer(data, id, links);
    const ourDrafter = resolved.ourDrafter ?? inferOurDrafter(resolved.tokens.filter((t) => t.as !== undefined));
    const isRoot = id === rootId;
    const link = isRoot ? undefined : links.parentOf.get(id);
    const line = link ? data.lines[link.lineId] : undefined;
    const note = [line?.note, data.containers[id]?.note].filter(Boolean).join("\n");
    return {
      id,
      parentId: isRoot ? null : (link?.parentId ?? null),
      ...(line ? { lineId: line.id } : {}),
      trigger: line?.trigger ?? ALWAYS,
      response: planned(isRoot ? resolved.tokens : resolved.own, ourDrafter),
      evidence: [],
      ...(note ? { note } : {}),
    };
  });
}

/** Containers that reach the same draft by different routes, two or more to a group. */
export function transpositions(readings: Iterable<Reading>): string[][] {
  const byKey = new Map<string, string[]>();
  for (const r of readings) {
    if (r.status !== "read") continue;
    const key = draftKey(r);
    if (key) byKey.set(key, [...(byKey.get(key) ?? []), r.container.id]);
  }
  return [...byKey.values()].filter((ids) => ids.length > 1);
}
