import type { Board, DraftAction, Token } from "@c9/model";
import { DRAFT_ORDER, stepAt } from "./draftOrder";
import type { Reading } from "./reading";

// Between a container and a draft laid out slot by slot.

export interface Tidy {
  board: Omit<Board, "id">;
  /** Picks and bans that can't be placed: no slot, or someone else is already in it. */
  leftOut: Token[];
}

/** The container as a board, or undefined until a slot is known and so is the pick order. */
export function toBoard(reading: Reading): Tidy | undefined {
  const { ourDrafter, resolved, container } = reading;
  if (!ourDrafter) return undefined;
  const actions: DraftAction[] = [];
  const leftOut: Token[] = [];
  for (const t of resolved.tokens) {
    if (t.as !== "pick" && t.as !== "ban") continue;
    const slot = t.step === undefined ? undefined : DRAFT_ORDER[t.step - 1];
    const taken = actions.some((a) => a.step === t.step || a.champion === t.champion);
    if (!slot || slot.type !== t.as || taken) leftOut.push(t);
    else actions.push({ step: slot.step, drafter: slot.drafter, type: slot.type, champion: t.champion, ...(t.role ? { role: t.role } : {}) });
  }
  if (actions.length === 0) return undefined;
  return {
    board: {
      name: container.name,
      ourSide: resolved.ourSide ?? (ourDrafter === "first" ? "blue" : "red"),
      ourDrafter,
      actions: actions.sort((a, b) => a.step - b.step),
      lockedOut: resolved.lockedOut,
      ...(container.note ? { note: container.note } : {}),
    },
    leftOut,
  };
}

/** A board's picks and bans as labelled tokens. Skipped bans have no champion, so they drop out. */
export function fromBoard(board: Board): Omit<Token, "id" | "containerId">[] {
  return board.actions.flatMap((a) =>
    a.champion === null
      ? []
      : [{ champion: a.champion, by: stepAt(a.step).drafter === board.ourDrafter ? ("us" as const) : ("them" as const), as: a.type, step: a.step, ...(a.role ? { role: a.role } : {}) }],
  );
}
