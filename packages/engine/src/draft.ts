import type { Board, ChampionId, DraftAction, Drafter, FearlessMode, Lockouts } from "@c9/model";
import { DRAFT_ORDER, type DraftStep } from "./draftOrder";

export const NO_LOCKOUTS: Lockouts = Object.freeze({ us: [], them: [] });

export type DraftErrorCode =
  | "draft-complete"
  | "wrong-step"
  | "wrong-drafter"
  | "wrong-type"
  | "empty-pick"
  | "duplicate"
  | "locked-out"
  | "later-actions";

export interface DraftError {
  code: DraftErrorCode;
  message: string;
  champion?: ChampionId;
}

/** Legal but probably a mistake. The coach decides; the engine only points it out. */
export interface DraftWarning {
  code: "ban-locked-out";
  champion: ChampionId;
}

export type ApplyResult =
  | { ok: true; board: Board; warnings: DraftWarning[] }
  | { ok: false; error: DraftError };

function fail(code: DraftErrorCode, message: string, champion?: ChampionId): ApplyResult {
  return { ok: false, error: champion === undefined ? { code, message } : { code, message, champion } };
}

function lockoutsFor(board: Board, drafter: Drafter): readonly ChampionId[] {
  return drafter === board.ourDrafter ? board.lockedOut.us : board.lockedOut.them;
}

/**
 * Apply the next draft action to a board. Returns a new board; never mutates the input.
 * Checks, in order: draft not finished, action is for the next step, right drafter and type,
 * picks are not empty, champion not already used this game, pick not Fearless-locked.
 */
export function applyAction(board: Board, action: DraftAction): ApplyResult {
  const expected = DRAFT_ORDER.find((step) => !board.actions.some((a) => a.step === step.step));
  if (!expected) return fail("draft-complete", "All 20 draft steps are already filled.");

  if (board.actions.some((a) => a.step > expected.step)) {
    return fail("later-actions", "Remove later sketch steps before continuing sequential drafting.");
  }
  if (action.step !== expected.step) {
    return fail("wrong-step", `Next step is ${expected.step}, got ${action.step}.`);
  }

  return applyAtStep(board, action, expected);
}

/** Fill or replace one explicit step in a sketch. Actions remain unique and sorted by step. */
export function setSketchAction(board: Board, action: DraftAction): ApplyResult {
  const expected = DRAFT_ORDER[action.step - 1];
  if (!expected) return fail("wrong-step", `Step ${action.step} is not part of this draft.`);
  return applyAtStep(board, action, expected);
}

function applyAtStep(board: Board, action: DraftAction, expected: DraftStep): ApplyResult {
  if (action.drafter !== expected.drafter) {
    return fail("wrong-drafter", `Step ${expected.step} belongs to the ${expected.drafter} drafter.`);
  }
  if (action.type !== expected.type) {
    return fail("wrong-type", `Step ${expected.step} is a ${expected.type}.`);
  }

  const champ = action.champion;
  const warnings: DraftWarning[] = [];

  if (champ === null) {
    if (action.type === "pick") return fail("empty-pick", `Step ${expected.step} is a pick and can't be empty.`);
  } else {
    if (board.actions.some((a) => a.step !== action.step && a.champion === champ)) {
      return fail("duplicate", `${champ} has already been picked or banned this game.`, champ);
    }
    const locked = lockoutsFor(board, action.drafter).includes(champ);
    if (locked && action.type === "pick") {
      return fail("locked-out", `${champ} is locked out by Fearless for this team.`, champ);
    }
    // Banning a champion locked for either team is allowed; warn only if it's locked for both,
    // since then the ban removes nothing from the opponent's options either.
    if (action.type === "ban" && board.lockedOut.us.includes(champ) && board.lockedOut.them.includes(champ)) {
      warnings.push({ code: "ban-locked-out", champion: champ });
    }
  }

  const actions = board.actions.filter((a) => a.step !== action.step);
  actions.push({ ...action });
  actions.sort((a, b) => a.step - b.step);
  return { ok: true, board: { ...board, actions }, warnings };
}

/**
 * Champions each team can't pick in the next game of a series, given the finished games so far.
 * Previous games are boards so "us"/"them" can be resolved through each game's `ourDrafter`.
 * Bans never create lockouts.
 */
export function fearlessLockouts(
  previousGames: ReadonlyArray<Pick<Board, "ourDrafter" | "actions">>,
  mode: FearlessMode,
): Lockouts {
  if (mode === "off") return { us: [], them: [] };

  const us = new Set<ChampionId>();
  const them = new Set<ChampionId>();
  for (const game of previousGames) {
    for (const a of game.actions) {
      if (a.type !== "pick" || a.champion === null) continue;
      (a.drafter === game.ourDrafter ? us : them).add(a.champion);
    }
  }

  if (mode === "full") {
    const all = [...new Set([...us, ...them])];
    return { us: all, them: [...all] };
  }
  return { us: [...us], them: [...them] };
}
