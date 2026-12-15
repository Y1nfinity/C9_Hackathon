import type { Line } from "@c9/model";

export interface LineArrowSnapshot {
  shapeId: string;
  lineId?: string;
  startBoardId?: string;
  endBoardId?: string;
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

    if (!lineId && arrow.startBoardId && arrow.endBoardId) lineId = createId();
    if (lineId) usedLineIds.add(lineId);

    if (lineId && !line && arrow.startBoardId && arrow.endBoardId) {
      line = {
        id: lineId,
        fromBoardId: arrow.startBoardId,
        toBoardId: arrow.endBoardId,
        trigger: { kind: "always" },
      };
      knownLines[line.id] = line;
      result.created.push(line);
    }

    if (
      line &&
      arrow.startBoardId &&
      arrow.endBoardId &&
      (line.fromBoardId !== arrow.startBoardId || line.toBoardId !== arrow.endBoardId)
    ) {
      line = { ...line, fromBoardId: arrow.startBoardId, toBoardId: arrow.endBoardId };
      knownLines[line.id] = line;
      const createdIndex = result.created.findIndex((created) => created.id === line?.id);
      if (createdIndex >= 0) result.created[createdIndex] = line;
      else result.updated.push(line);
    }

    if (lineId && lineId !== arrow.lineId) result.metaUpdates.push({ shapeId: arrow.shapeId, lineId });
  }

  return result;
}