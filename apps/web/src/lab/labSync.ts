import type { Container, Line, Token } from "@c9/model";
import { NO_LOCKOUTS } from "@c9/engine";
import type { LabRecords } from "../store/draftStore";
import { reconcileLineArrows } from "./lineReconciliation";

// Keeps the shared store in step with the canvas. The canvas says what exists and what sits in
// which container; the store holds what it means. This file has no tldraw in it, so it can be
// tested on its own. LabCanvas collects the shapes and applies the result.

export interface PlacedToken {
  shapeId: string;
  tokenId: string;
  rev: string;
  /** Shape id of the container it sits in, however deeply grouped, or null. */
  inShapeId: string | null;
}

export interface PlacedContainer {
  shapeId: string;
  /** Missing on a frame we haven't seen before. */
  containerId?: string;
  rev: string;
}

export interface PlacedArrow {
  shapeId: string;
  lineId?: string;
  /** Set once the arrow's trigger or note has been edited, so undo can bring the old one back. */
  rev?: string;
  /** Shape ids of the containers it joins, or record ids of old boards. */
  start?: { container: string } | { board: string };
  end?: { container: string } | { board: string };
}

export interface Placed {
  tokens: readonly PlacedToken[];
  containers: readonly PlacedContainer[];
  arrows: readonly PlacedArrow[];
}

/**
 * What one open canvas remembers between syncs. tldraw's undo can't see our store, so every
 * label edit saves a snapshot under a new `rev` that is also written on the shape. When undo or
 * redo brings an old `rev` back, we bring back its snapshot.
 */
export interface LabMemory {
  /** Shape id -> record id, so we know which of two shapes is the copy. */
  recordOf: Map<string, string>;
  /** Record id -> the rev its data belongs to. */
  revOf: Map<string, string>;
  snapshots: Map<string, Token | Container | Line>;
}

/** The rev an arrow with no rev of its own stands for: its line as it was before the first edit. */
export const baseRev = (lineId: string) => `base:${lineId}`;

export const createLabMemory = (): LabMemory => ({ recordOf: new Map(), revOf: new Map(), snapshots: new Map() });

export interface SyncResult {
  /** Only the collections that changed. */
  changes: Partial<LabRecords>;
  /** Shapes that need a new record id written on them. */
  relink: { shapeId: string; kind: "token" | "container" | "line"; id: string }[];
}

export function nextContainerName(containers: Record<string, Container>): string {
  const used = Object.values(containers).map((c) => Number(/^Experiment (\d+)$/.exec(c.name)?.[1] ?? 0));
  return `Experiment ${Math.max(0, ...used) + 1}`;
}

export function blankContainer(id: string, name: string): Container {
  return { id, name, enabled: true, lockedOut: NO_LOCKOUTS };
}

function withoutRemoved<T extends { removed?: true }>(record: T): T {
  if (!record.removed) return record;
  const { removed: _removed, ...rest } = record;
  return rest as T;
}

interface Linked {
  shapeId: string;
  id: string | undefined;
  rev: string;
}

/** Pair shapes with records: follow undo, give copies their own record, mark missing ones removed. */
function pair<T extends Token | Container>(
  shapes: readonly Linked[],
  records: Record<string, T>,
  memory: LabMemory,
  newId: () => string,
  createBlank?: (id: string, soFar: Record<string, T>) => T,
) {
  const next: Record<string, T> = { ...records };
  const idOf = new Map<string, string>();
  const relinked: { shapeId: string; id: string }[] = [];
  const used = new Set<string>();

  // The shape we already knew keeps the record; any other shape with the same id is the copy.
  const known = (s: Linked) => (memory.recordOf.get(s.shapeId) === s.id ? 0 : 1);
  for (const shape of [...shapes].sort((a, b) => known(a) - known(b))) {
    // A snapshot is only ever read back for the kind of record that saved it.
    const snapshot = memory.snapshots.get(shape.rev) as T | undefined;
    let id = shape.id;

    if (!id || used.has(id)) {
      const source = snapshot ?? (id ? records[id] : undefined);
      const fresh = newId();
      if (source) next[fresh] = withoutRemoved({ ...source, id: fresh });
      else if (createBlank) next[fresh] = createBlank(fresh, next);
      else continue;
      id = fresh;
      relinked.push({ shapeId: shape.shapeId, id });
    } else {
      const record = next[id];
      if (!record) {
        if (snapshot) next[id] = withoutRemoved({ ...snapshot, id });
        else if (createBlank) next[id] = createBlank(id, next);
        else continue; // nothing to show; the shape says its data is missing
      } else {
        const undone = snapshot !== undefined && memory.revOf.get(id) !== shape.rev;
        next[id] = withoutRemoved(undone ? { ...snapshot, id } : record);
      }
    }
    used.add(id);
    idOf.set(shape.shapeId, id);
    memory.recordOf.set(shape.shapeId, id);
    memory.revOf.set(id, shape.rev);
  }

  for (const [id, record] of Object.entries(next)) {
    if (!used.has(id) && !record.removed) next[id] = { ...record, removed: true };
  }
  return { next, idOf, relinked };
}

const changed = <T>(before: Record<string, T>, after: Record<string, T>) =>
  Object.keys(before).length !== Object.keys(after).length || Object.entries(after).some(([id, r]) => before[id] !== r);

export function syncLab(placed: Placed, records: LabRecords, memory: LabMemory, newId: () => string): SyncResult {
  const result: SyncResult = { changes: {}, relink: [] };

  const containers = pair<Container>(
    placed.containers.map((c) => ({ shapeId: c.shapeId, id: c.containerId, rev: c.rev })),
    records.containers,
    memory,
    newId,
    (id, soFar) => blankContainer(id, nextContainerName(soFar)),
  );
  if (changed(records.containers, containers.next)) result.changes.containers = containers.next;
  for (const r of containers.relinked) result.relink.push({ ...r, kind: "container" });

  const tokens = pair<Token>(
    placed.tokens.map((t) => ({ shapeId: t.shapeId, id: t.tokenId, rev: t.rev })),
    records.tokens,
    memory,
    newId,
  );
  for (const t of placed.tokens) {
    const id = tokens.idOf.get(t.shapeId);
    const token = id ? tokens.next[id] : undefined;
    if (!id || !token) continue;
    const containerId = t.inShapeId ? (containers.idOf.get(t.inShapeId) ?? null) : null;
    if (token.containerId !== containerId) tokens.next[id] = { ...token, containerId };
  }
  if (changed(records.tokens, tokens.next)) result.changes.tokens = tokens.next;
  for (const r of tokens.relinked) result.relink.push({ ...r, kind: "token" });

  // An arrow is a line only while both ends are attached. One that comes loose is kept as removed,
  // so its trigger and note are still there when it's attached again.
  const endId = (end: PlacedArrow["start"]) =>
    end === undefined ? undefined : "board" in end ? end.board : containers.idOf.get(end.container);
  const arrows = placed.arrows.map((a) => {
    const lineId = a.lineId ?? memory.recordOf.get(a.shapeId);
    const startId = endId(a.start);
    const endIdValue = endId(a.end);
    if (startId === endIdValue) return { shapeId: a.shapeId, ...(lineId ? { lineId } : {}) }; // loose, or joined to itself
    return {
      shapeId: a.shapeId,
      ...(lineId ? { lineId } : {}),
      ...(startId ? { startId } : {}),
      ...(endIdValue ? { endId: endIdValue } : {}),
    };
  });
  const lines = reconcileLineArrows(arrows, records.lines, newId);
  const nextLines = { ...records.lines };
  for (const line of [...lines.created, ...lines.updated]) nextLines[line.id] = line;
  const relinkedLines = new Map(lines.metaUpdates.map((u) => [u.shapeId, u.lineId]));
  const attached = new Set<string>();
  for (const a of arrows) {
    const id = relinkedLines.get(a.shapeId) ?? a.lineId;
    if (!id) continue;
    memory.recordOf.set(a.shapeId, id);
    if (a.startId && a.endId) attached.add(id);
  }
  // Undo or redo of a trigger or note: the arrow's rev changed back, so bring back its line's data.
  const revOfArrow = new Map(placed.arrows.map((a) => [a.shapeId, a.rev]));
  for (const a of arrows) {
    const id = relinkedLines.get(a.shapeId) ?? a.lineId;
    const line = id ? nextLines[id] : undefined;
    if (!id || !line) continue;
    const rev = revOfArrow.get(a.shapeId) ?? baseRev(id);
    const snapshot = memory.snapshots.get(rev) as Line | undefined;
    const known = memory.revOf.get(id);
    if (snapshot && known !== undefined && known !== rev) {
      const { note: _note, ...rest } = line;
      nextLines[id] = { ...rest, trigger: snapshot.trigger, ...(snapshot.note ? { note: snapshot.note } : {}) };
    }
    memory.revOf.set(id, rev);
  }
  for (const [id, line] of Object.entries(nextLines)) {
    if (attached.has(id)) nextLines[id] = withoutRemoved(line);
    else if (!line.removed) nextLines[id] = { ...line, removed: true };
  }
  if (changed(records.lines, nextLines)) result.changes.lines = nextLines;
  for (const [shapeId, id] of relinkedLines) result.relink.push({ shapeId, kind: "line", id });

  return result;
}

/** Undo history doesn't survive a reload, so anything still marked removed by then is gone for good. */
export function dropRemoved(records: LabRecords): LabRecords {
  const keep = <T extends { removed?: true }>(all: Record<string, T>) =>
    Object.fromEntries(Object.entries(all).filter(([, r]) => !r.removed));
  return { tokens: keep(records.tokens), containers: keep(records.containers), lines: keep(records.lines) };
}
