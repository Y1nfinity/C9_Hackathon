import { describe, expect, it } from "vitest";
import type { Line } from "@c9/model";
import { reconcileLineArrows } from "./lineReconciliation";

describe("reconcileLineArrows", () => {
  it("creates a line for a fully bound arrow and attaches only its ID", () => {
    const result = reconcileLineArrows(
      [{ shapeId: "arrow-1", startBoardId: "board-a", endBoardId: "board-b" }],
      {},
      () => "line-1",
    );

    expect(result.created).toEqual([
      { id: "line-1", fromBoardId: "board-a", toBoardId: "board-b", trigger: { kind: "always" } },
    ]);
    expect(result.metaUpdates).toEqual([{ shapeId: "arrow-1", lineId: "line-1" }]);
    expect(result.updated).toEqual([]);
  });

  it("updates endpoints without replacing the trigger or note", () => {
    const line: Line = {
      id: "line-1",
      fromBoardId: "board-a",
      toBoardId: "board-b",
      trigger: { kind: "picked", champion: "Azir", by: "us" },
      note: "Keep the original plan note",
    };

    const result = reconcileLineArrows(
      [{ shapeId: "arrow-1", lineId: line.id, startBoardId: "board-c", endBoardId: "board-d" }],
      { [line.id]: line },
      () => "unused",
    );

    expect(result.updated).toEqual([{ ...line, fromBoardId: "board-c", toBoardId: "board-d" }]);
    expect(result.created).toEqual([]);
    expect(result.metaUpdates).toEqual([]);
  });

  it("preserves the shared line when an arrow is deleted or one endpoint is missing", () => {
    const line: Line = {
      id: "line-1",
      fromBoardId: "board-a",
      toBoardId: "board-b",
      trigger: { kind: "always" },
    };

    const result = reconcileLineArrows(
      [{ shapeId: "arrow-1", lineId: line.id, startBoardId: "board-a" }],
      { [line.id]: line },
      () => "unused",
    );

    expect(result.created).toEqual([]);
    expect(result.updated).toEqual([]);
  });

  it("assigns a copied arrow a new line ID while preserving independent endpoints", () => {
    const line: Line = {
      id: "line-1",
      fromBoardId: "board-a",
      toBoardId: "board-b",
      trigger: { kind: "always" },
      note: "Original",
    };

    const result = reconcileLineArrows(
      [
        { shapeId: "arrow-1", lineId: line.id, startBoardId: "board-a", endBoardId: "board-b" },
        { shapeId: "arrow-copy", lineId: line.id, startBoardId: "board-c", endBoardId: "board-d" },
      ],
      { [line.id]: line },
      () => "line-copy",
    );

    expect(result.created).toEqual([
      { ...line, id: "line-copy", fromBoardId: "board-c", toBoardId: "board-d" },
    ]);
    expect(result.metaUpdates).toEqual([{ shapeId: "arrow-copy", lineId: "line-copy" }]);
    expect(result.updated).toEqual([]);
  });

  it("waits for both board bindings before creating a new line", () => {
    const result = reconcileLineArrows(
      [{ shapeId: "arrow-1", startBoardId: "board-a" }],
      {},
      () => "unused",
    );

    expect(result.created).toEqual([]);
    expect(result.metaUpdates).toEqual([]);
  });
});