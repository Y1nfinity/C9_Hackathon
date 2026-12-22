import type { Board } from "@c9/model";

/** Remove the highest occupied step. A board with no actions comes back unchanged. Never mutates. */
export function undoLast(board: Board): Board {
  if (board.actions.length === 0) return board;
  const lastStep = Math.max(...board.actions.map((action) => action.step));
  return { ...board, actions: board.actions.filter((action) => action.step !== lastStep) };
}

/** Remove one selected step from a sketch. Never mutates the input board. */
export function removeSketchAction(board: Board, step: number): Board {
  if (!board.actions.some((action) => action.step === step)) return board;
  return { ...board, actions: board.actions.filter((action) => action.step !== step) };
}

/** Remove every action, keeping side, pick order and Fearless lockouts. Never mutates. */
export function clearBoard(board: Board): Board {
  return { ...board, actions: [] };
}
