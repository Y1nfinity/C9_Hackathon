import type { ActionType, Drafter, Token, TokenLabels } from "@c9/model";
import { DRAFT_ORDER } from "./draftOrder";

// Reading a Lab container: what its loosely labelled champion tokens add up to.

const stepsOf = (drafter: Drafter, type: ActionType) =>
  DRAFT_ORDER.filter((s) => s.drafter === drafter && s.type === type);

/** "B1" or "R3" for picks; "B ban 2" for bans, where B is the first drafter and R the second. */
export function slotLabel(step: number): string {
  const s = DRAFT_ORDER[step - 1];
  if (!s) return `Step ${step}`;
  if (s.label) return s.label;
  const n = stepsOf(s.drafter, "ban").findIndex((b) => b.step === step) + 1;
  return `${s.drafter === "first" ? "B" : "R"} ban ${n}`;
}

/** The draft step of a drafter's nth pick or ban, or undefined past the fifth. */
export function nthStep(drafter: Drafter, type: ActionType, n: number): number | undefined {
  return stepsOf(drafter, type)[n - 1]?.step;
}

/**
 * Whether we draft first, worked out from labelled slots: our pick at B2 means we do. Undefined
 * when no token says, or when they disagree.
 */
export function inferOurDrafter(tokens: readonly Pick<Token, "by" | "step">[]): Drafter | undefined {
  const votes = new Set<Drafter>();
  for (const t of tokens) {
    const slot = t.step === undefined ? undefined : DRAFT_ORDER[t.step - 1];
    if (!slot || !t.by) continue;
    const other = slot.drafter === "first" ? "second" : "first";
    votes.add(t.by === "us" ? slot.drafter : other);
  }
  return votes.size === 1 ? [...votes][0] : undefined;
}

export interface TokenCounts {
  bans: number;
  ourPicks: number;
  theirPicks: number;
  /** Picks with no team yet. */
  picks: number;
  maybes: number;
  unlabelled: number;
}

export function countTokens(tokens: readonly TokenLabels[]): TokenCounts {
  const n: TokenCounts = { bans: 0, ourPicks: 0, theirPicks: 0, picks: 0, maybes: 0, unlabelled: 0 };
  for (const t of tokens) {
    if (t.as === "ban") n.bans += 1;
    else if (t.as === "maybe") n.maybes += 1;
    else if (t.as !== "pick") n.unlabelled += 1;
    else if (t.by === "us") n.ourPicks += 1;
    else if (t.by === "them") n.theirPicks += 1;
    else n.picks += 1;
  }
  return n;
}
