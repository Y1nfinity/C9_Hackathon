import type { Branch, DraftAction, PlannedToken } from "@c9/model";
import { type BoardState, type BranchMatch, matchBranch, tokenState } from "./branch";
import { DRAFT_ORDER } from "./draftOrder";

// What the live draft screen reads: where the draft sits in the playbook, what's planned next for
// us, what broke and when, and how close the draft is to each prepared position when it leaves
// the book. Pure functions over the playbook's branches and the board.

export interface LivePlan {
  match: BranchMatch;
  /** The deepest live positions. Usually one. */
  current: Branch[];
  /** Root down to the first current position. */
  path: Branch[];
  /** Our planned moves on that path that haven't happened and still can, by step; moves with no step last. */
  next: PlannedToken[];
  /** Planned moves that can no longer happen, per live or pending position. */
  blocked: { branchId: string; tokens: PlannedToken[] }[];
  /** Every variation below the root has broken. */
  offPlan: boolean;
}

function pathOf(branch: Branch, byId: Map<string, Branch>): Branch[] {
  const path: Branch[] = [];
  const seen = new Set<string>();
  for (let at: Branch | undefined = branch; at && !seen.has(at.id); at = at.parentId ? byId.get(at.parentId) : undefined) {
    seen.add(at.id);
    path.unshift(at);
  }
  return path;
}

/** Every planned move from the root down to this position, deepest plan first for each champion. */
function cumulative(path: readonly Branch[]): { token: PlannedToken; depth: number }[] {
  const out: { token: PlannedToken; depth: number }[] = [];
  const seen = new Set<string>();
  for (let depth = path.length - 1; depth >= 0; depth -= 1) {
    for (const token of path[depth]?.response ?? []) {
      const key = `${token.by}:${token.champion}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ token, depth });
    }
  }
  return out;
}

/** Can this planned move of ours still happen? Its slot hasn't passed, or with no slot, we have a move of that kind left. */
function stillPossible(t: PlannedToken, board: BoardState): boolean {
  const filled = board.actions.length;
  if (t.step !== undefined) return t.step > filled;
  const type = t.as === "ban" ? "ban" : "pick";
  return DRAFT_ORDER.slice(filled).some((s) => s.type === type && s.drafter === board.ourDrafter);
}

export function livePlan(branches: readonly Branch[], board: BoardState): LivePlan {
  const match = matchBranch(branches, board);
  const byId = new Map(branches.map((b) => [b.id, b]));
  const first = match.current[0];
  const path = first ? pathOf(first, byId) : [];
  const next = cumulative(path)
    .filter(({ token }) => token.by === "us" && tokenState(token, board) === "open" && stillPossible(token, board))
    .sort((a, b) => (a.token.step ?? 99) - (b.token.step ?? 99) || b.depth - a.depth)
    .map(({ token }) => token);
  const blocked = [...match.live, ...match.pending].flatMap((b) => {
    const tokens = b.response.filter((t) => tokenState(t, board) === "blocked");
    return tokens.length > 0 ? [{ branchId: b.id, tokens }] : [];
  });
  const below = branches.filter((b) => b.parentId !== null && !match.invalid.includes(b));
  const broken = new Set(match.broken.map((b) => b.id));
  return { match, current: match.current, path, next, blocked, offPlan: below.length > 0 && below.every((b) => broken.has(b.id)) };
}

export interface Broke {
  branchId: string;
  /** The action after which this position could no longer happen. */
  action?: DraftAction;
}

/** For each broken position, the action that broke it, found by replaying the draft. */
export function whatBroke(branches: readonly Branch[], board: BoardState): Broke[] {
  const brokenNow = matchBranch(branches, board).broken;
  if (brokenNow.length === 0) return [];
  const brokenAt = new Map<string, DraftAction | undefined>();
  for (let n = 0; n <= board.actions.length && brokenAt.size < brokenNow.length; n += 1) {
    const prefix = { ...board, actions: board.actions.slice(0, n) };
    for (const b of matchBranch(branches, prefix).broken) {
      if (!brokenAt.has(b.id)) brokenAt.set(b.id, board.actions[n - 1]);
    }
  }
  return brokenNow.map((b) => {
    const action = brokenAt.get(b.id);
    return action ? { branchId: b.id, action } : { branchId: b.id };
  });
}

export interface Closeness {
  branchId: string;
  /** Planned moves on the way to this position that happened as planned. */
  shared: number;
}

/** Positions whose plan most resembles the draft so far. Shown when off plan; never applied. */
export function closestPositions(branches: readonly Branch[], board: BoardState, count = 2): Closeness[] {
  const byId = new Map(branches.map((b) => [b.id, b]));
  return branches
    .map((b) => {
      const path = pathOf(b, byId);
      const shared = cumulative(path).filter(({ token }) => tokenState(token, board) === "done").length;
      return { branchId: b.id, shared, depth: path.length };
    })
    .filter((c) => c.shared > 0)
    .sort((a, b) => b.shared - a.shared || a.depth - b.depth)
    .slice(0, count)
    .map(({ branchId, shared }) => ({ branchId, shared }));
}
