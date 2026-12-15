import type { Line } from "@c9/model";

export interface LineArrowSnapshot {
  shapeId: string;
  lineId?: string;
  startId?: string;
  endId?: string;
}

export interface LineReconciliation {
  created: Line[];
  updated: Line[];
  metaUpdates: Array<{ shapeId: string; lineId: string }>;
}

export function reconcileLineArrows(
  arrows: readonly LineArrowSnapshot[],
  lines: Record<string, Line>,
  createId: () => string,
): LineReconciliation {
  const knownLines = { ...lines };
  const result: LineReconciliation = { created: [], updated: [], metaUpdates: [] };
  const usedLineIds = new Set<string>();

  for (const arrow of arrows) {
    let lineId = arrow.lineId;
    let line = lineId ? knownLines[lineId] : undefined;

    if (lineId && usedLineIds.has(lineId)) {
      lineId = createId();
      line = line ? { ...line, id: lineId } : undefined;
      if (line) {
        knownLines[line.id] = line;
        result.created.push(line);
      }
    }

    if (!lineId && arrow.startId && arrow.endId) lineId = createId();
    if (lineId) usedLineIds.add(lineId);

    if (lineId && !line && arrow.startId && arrow.endId) {
      line = {
        id: lineId,
        fromId: arrow.startId,
        toId: arrow.endId,
        trigger: { kind: "always" },
      };
      knownLines[line.id] = line;
      result.created.push(line);
    }

    if (
      line &&
      arrow.startId &&
      arrow.endId &&
      (line.fromId !== arrow.startId || line.toId !== arrow.endId)
    ) {
      line = { ...line, fromId: arrow.startId, toId: arrow.endId };
      knownLines[line.id] = line;
      const createdIndex = result.created.findIndex((created) => created.id === line?.id);
      if (createdIndex >= 0) result.created[createdIndex] = line;
      else result.updated.push(line);
    }

    if (lineId && lineId !== arrow.lineId) result.metaUpdates.push({ shapeId: arrow.shapeId, lineId });
  }

  return result;
}