import type { ActionType, Board, Branch, ChampionId, DraftAction, Drafter, Party, PlannedToken, Trigger } from "@c9/model";
import { DRAFT_ORDER } from "./draftOrder";

export type TriggerState = "met" | "pending" | "broken";

/** The parts of a board that branch matching reads. */
export type BoardState = Pick<Board, "actions" | "ourDrafter" | "lockedOut">;

export interface BranchMatch {
  /** Own trigger and every ancestor's trigger are met. */
  live: Branch[];
  /** Live branches with no live child: where the coach is in the playbook right now. */
  current: Branch[];
  /** Nothing broken yet, but some trigger on the path is still waiting. */
  pending: Branch[];
  /** Own trigger or an ancestor's can no longer be met. */
  broken: Branch[];
  /** Live or pending branches whose planned response uses a champion that is taken or Fearless-locked. */
  blockedResponse: Branch[];
  /** Parent missing, or part of a parent cycle. Excluded from every other list. */
  invalid: Branch[];
}

function partyOf(drafter: Drafter, ourDrafter: Drafter): Party {
  return drafter === ourDrafter ? "us" : "them";
}

function findUse(board: BoardState, champion: ChampionId): DraftAction | undefined {
  return board.actions.find((a) => a.champion === champion);
}

function contiguousPrefix(board: BoardState): BoardState {
  const byStep = new Map(board.actions.map((action) => [action.step, action]));
  const actions: DraftAction[] = [];
  for (const step of DRAFT_ORDER) {
    const action = byStep.get(step.step);
    if (!action) break;
    actions.push(action);
  }
  return { ...board, actions };
}

/** Does `party` (or either team, if undefined) still have a step of this type after the board's last action? */
function hasStepsLeft(board: BoardState, type: ActionType, party: Party | undefined): boolean {
  return DRAFT_ORDER.slice(board.actions.length).some(
    (s) => s.type === type && (party === undefined || partyOf(s.drafter, board.ourDrafter) === party),
  );
}

function lockedFor(board: BoardState, party: Party): readonly ChampionId[] {
  return party === "us" ? board.lockedOut.us : board.lockedOut.them;
}

function evaluateUse(
  board: BoardState,
  champion: ChampionId,
  type: ActionType,
  by: Party | undefined,
): TriggerState {
  const use = findUse(board, champion);
  if (use) {
    const sameType = use.type === type;
    const sameParty = by === undefined || partyOf(use.drafter, board.ourDrafter) === by;
    return sameType && sameParty ? "met" : "broken";
  }
  if (!hasStepsLeft(board, type, by)) return "broken";
  if (type === "pick") {
    // Without a named team, the trigger can still happen if either team may pick it.
    const parties: Party[] = by === undefined ? ["us", "them"] : [by];
    if (parties.every((p) => lockedFor(board, p).includes(champion))) return "broken";
  }
  return "pending";
}

/**
 * Whether a trigger has happened, can still happen, or never will, on this board.
 * `open-at X, step N` means X is still unused when step N comes up; once step N is reached
 * the trigger stays met, even if X is taken at step N or later.
 */
export function evaluateTrigger(trigger: Trigger, board: BoardState): TriggerState {
  const progress = contiguousPrefix(board);
  switch (trigger.kind) {
    case "always":
      return "met";
    case "banned":
      return evaluateUse(progress, trigger.champion, "ban", trigger.by);
    case "picked":
      return evaluateUse(progress, trigger.champion, "pick", trigger.by);
    case "open-at": {
      const use = findUse(progress, trigger.champion);
      if (use && use.step < trigger.step) return "broken";
      return progress.actions.length >= trigger.step - 1 ? "met" : "pending";
    }
  }
}

/** Ancestors from the root down to the branch's parent, or null if a parent is missing or loops. */
function ancestorsOf(branch: Branch, byId: Map<string, Branch>): Branch[] | null {
  const chain: Branch[] = [];
  const seen = new Set<string>([branch.id]);
  let parentId = branch.parentId;
  while (parentId !== null) {
    const parent = byId.get(parentId);
    if (!parent || seen.has(parent.id)) return null;
    seen.add(parent.id);
    chain.unshift(parent);
    parentId = parent.parentId;
  }
  return chain;
}

export type TokenState = "done" | "blocked" | "open";

/**
 * Where one planned move stands. Done: the same team made the same move (a "maybe" is done by a
 * pick), in any slot. Blocked: the champion went another way, or Fearless locks a planned pick.
 */
export function tokenState(t: PlannedToken, board: BoardState): TokenState {
  const use = findUse(board, t.champion);
  if (use) {
    const sameTeam = partyOf(use.drafter, board.ourDrafter) === t.by;
    const sameMove = t.as === "ban" ? use.type === "ban" : use.type === "pick";
    return sameTeam && sameMove ? "done" : "blocked";
  }
  return t.as !== "ban" && lockedFor(board, t.by).includes(t.champion) ? "blocked" : "open";
}

export interface PlanProgress {
  done: PlannedToken[];
  blocked: PlannedToken[];
  open: PlannedToken[];
}

export function planProgress(branch: Pick<Branch, "response">, board: BoardState): PlanProgress {
  const out: PlanProgress = { done: [], blocked: [], open: [] };
  for (const t of branch.response) out[tokenState(t, board)].push(t);
  return out;
}

function responseBlocked(branch: Branch, board: BoardState): boolean {
  return branch.response.some((t) => tokenState(t, board) === "blocked");
}

/**
 * Sort a playbook's branches (from `branchesOf`) by where the draft stands. Pure: never mutates its inputs.
 * A branch is live only if its own trigger and all its ancestors' triggers are met; any broken
 * trigger on the path breaks the whole subtree.
 */
export function matchBranch(branches: readonly Branch[], board: BoardState): BranchMatch {
  const byId = new Map(branches.map((b) => [b.id, b]));
  const states = new Map<string, TriggerState>();
  const stateOf = (b: Branch): TriggerState => {
    let s = states.get(b.id);
    if (s === undefined) {
      s = evaluateTrigger(b.trigger, board);
      states.set(b.id, s);
    }
    return s;
  };

  const result: BranchMatch = { live: [], current: [], pending: [], broken: [], blockedResponse: [], invalid: [] };

  for (const branch of branches) {
    const ancestors = ancestorsOf(branch, byId);
    if (ancestors === null) {
      result.invalid.push(branch);
      continue;
    }
    const path = [...ancestors, branch].map(stateOf);
    if (path.includes("broken")) {
      result.broken.push(branch);
      continue;
    }
    (path.every((s) => s === "met") ? result.live : result.pending).push(branch);
    if (responseBlocked(branch, board)) result.blockedResponse.push(branch);
  }

  const liveIds = new Set(result.live.map((b) => b.id));
  result.current = result.live.filter(
    (b) => !branches.some((child) => child.parentId === b.id && liveIds.has(child.id)),
  );
  return result;
}
