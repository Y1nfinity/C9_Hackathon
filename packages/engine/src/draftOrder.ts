import type { ActionType, Drafter } from "@c9/model";

export type Phase = "ban1" | "pick1" | "ban2" | "pick2";

export interface DraftStep {
  /** 1-20 */
  step: number;
  phase: Phase;
  drafter: Drafter;
  type: ActionType;
  /** Broadcast label: picks are B1-B5 (first drafter) and R1-R5 (second drafter). Bans have none. */
  label: string | null;
}

// Standard tournament draft. "first" is the team that picks first (historically blue side;
// under 2026 First Selection, pick order is chosen separately from side).
// Verified against GRID draftActions order in the hackathon data.
const ORDER: ReadonlyArray<[Phase, Drafter, ActionType]> = [
  ["ban1", "first", "ban"],
  ["ban1", "second", "ban"],
  ["ban1", "first", "ban"],
  ["ban1", "second", "ban"],
  ["ban1", "first", "ban"],
  ["ban1", "second", "ban"],
  ["pick1", "first", "pick"],
  ["pick1", "second", "pick"],
  ["pick1", "second", "pick"],
  ["pick1", "first", "pick"],
  ["pick1", "first", "pick"],
  ["pick1", "second", "pick"],
  ["ban2", "second", "ban"],
  ["ban2", "first", "ban"],
  ["ban2", "second", "ban"],
  ["ban2", "first", "ban"],
  ["pick2", "second", "pick"],
  ["pick2", "first", "pick"],
  ["pick2", "first", "pick"],
  ["pick2", "second", "pick"],
];

function buildOrder(): DraftStep[] {
  const picksSoFar: Record<Drafter, number> = { first: 0, second: 0 };
  return ORDER.map(([phase, drafter, type], i) => {
    let label: string | null = null;
    if (type === "pick") {
      picksSoFar[drafter] += 1;
      label = `${drafter === "first" ? "B" : "R"}${picksSoFar[drafter]}`;
    }
    return { step: i + 1, phase, drafter, type, label };
  });
}

export const DRAFT_ORDER: readonly DraftStep[] = Object.freeze(buildOrder());

export function stepAt(step: number): DraftStep {
  const s = DRAFT_ORDER[step - 1];
  if (!s) throw new RangeError(`Draft step must be 1-20, got ${step}`);
  return s;
}
