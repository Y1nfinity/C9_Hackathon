import type { Branch, PlannedToken } from "@c9/model";
import { type BoardState, matchBranch, tokenState } from "./branch";
import { type Broke, whatBroke } from "./live";

// A finished game's draft against its playbook: how far it got, whether the main line held,
// where each variation broke and on which action, and what became of every planned move on the
// path taken. Built from the same rules as live mode, so the review says what live mode said.

export type MoveOutcome = "happened" | "blocked" | "never came up";

export interface ReviewedMove {
  branchId: string;
  token: PlannedToken;
  outcome: MoveOutcome;
}

export interface GameReview {
  /** Positions whose triggers all held, in playbook order. */
  reached: Branch[];
  /** The deepest of those: where the draft ended up. */
  deepest: Branch[];
  /** The main line (root first), split by whether each position was reached. */
  mainLine: { reached: string[]; missed: string[]; held: boolean };
  /** Variations that broke while their parent held, with the action that broke them, by step. */
  breaks: Broke[];
  /** Planned moves on the positions reached. */
  moves: ReviewedMove[];
  /** Every variation below the opening broke. */
  offPlan: boolean;
}

const OUTCOME = { done: "happened", blocked: "blocked", open: "never came up" } as const;

export function reviewGame(branches: readonly Branch[], result: BoardState, mainLine: readonly string[] = []): GameReview {
  const match = matchBranch(branches, result);
  const live = new Set(match.live.map((b) => b.id));
  const order = new Map(branches.map((b, i) => [b.id, i]));
  const byOrder = (a: Branch, b: Branch) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0);
  const reached = [...match.live].sort(byOrder);

  const step = (b: Broke) => b.action?.step ?? 0;
  const parentHeld = (id: string) => {
    const parentId = branches.find((b) => b.id === id)?.parentId;
    return parentId === null || parentId === undefined || live.has(parentId);
  };
  const breaks = whatBroke(branches, result)
    .filter((b) => parentHeld(b.branchId))
    .sort((a, b) => step(a) - step(b));

  const moves = reached.flatMap((b) => b.response.map((token): ReviewedMove => ({ branchId: b.id, token, outcome: OUTCOME[tokenState(token, result)] })));

  const below = branches.filter((b) => b.parentId !== null && !match.invalid.includes(b));
  const brokenIds = new Set(match.broken.map((b) => b.id));
  const onMain = mainLine.filter((id) => live.has(id));
  return {
    reached,
    deepest: [...match.current].sort(byOrder),
    mainLine: { reached: onMain, missed: mainLine.filter((id) => !live.has(id)), held: mainLine.length > 0 && onMain.length === mainLine.length },
    breaks,
    moves,
    offPlan: below.length > 0 && below.every((b) => brokenIds.has(b.id)),
  };
}
