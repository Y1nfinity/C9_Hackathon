import type { Board } from "@c9/model";

/** Remove the last action. A board with no actions comes back unchanged. Never mutates. */
export function undoLast(board: Board): Board {
  if (board.actions.length === 0) return board;
  return { ...board, actions: board.actions.slice(0, -1) };
}

/** Remove every action, keeping side, pick order and Fearless lockouts. Never mutates. */
export function clearBoard(board: Board): Board {
  return { ...board, actions: [] };
}
