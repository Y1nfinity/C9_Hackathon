import type { Token } from "@c9/model";
import { slotLabel } from "./experiment";
import { partyOfToken, type Reading } from "./reading";

// Versions: every way to settle a container's "maybe" tokens, one choice per open slot or role.

export interface VersionGroup {
  /** "B3", or "our mid". */
  label: string;
  options: Token[];
}

export interface Version {
  /** One token per group, in group order. */
  choices: Token[];
}

export interface Versions {
  groups: VersionGroup[];
  /** Maybes with no slot or role to fill, or whose slot is already taken. Listed, not multiplied. */
  loose: Token[];
  /** At most `limit`. */
  list: Version[];
  count: number;
  /** False when there were too many to count, so `count` is "at least". */
  exact: boolean;
}

export const VERSION_LIMIT = 50;
const COUNT_LIMIT = 10_000;
const WORK_LIMIT = 200_000;

export function versionsOf(reading: Reading, limit = VERSION_LIMIT): Versions {
  const { resolved, ourDrafter, maybes } = reading;
  const settled = resolved.tokens.filter((t) => t.as === "pick" || t.as === "ban");
  const takenSteps = new Set(settled.map((t) => t.step));
  const takenChampions = new Set(settled.map((t) => t.champion));
  const takenRoles = new Set(settled.filter((t) => t.as === "pick" && t.role).map((t) => `${partyOfToken(t, ourDrafter)} ${t.role}`));

  const groups = new Map<string, VersionGroup>();
  const loose: Token[] = [];
  for (const t of maybes) {
    const by = partyOfToken(t, ourDrafter);
    let label: string | undefined;
    if (t.step !== undefined) label = takenSteps.has(t.step) ? undefined : slotLabel(t.step);
    else if (by && t.role) label = takenRoles.has(`${by} ${t.role}`) ? undefined : `${by === "us" ? "our" : "their"} ${t.role}`;
    if (label === undefined) loose.push(t);
    else groups.set(label, { label, options: [...(groups.get(label)?.options ?? []), t] });
  }

  const isFree = (t: Token) => {
    if (takenChampions.has(t.champion)) return false;
    const by = partyOfToken(t, ourDrafter);
    const lockedFor = (p: "us" | "them") => resolved.lockedOut[p].includes(t.champion);
    return by ? !lockedFor(by) : !(lockedFor("us") && lockedFor("them"));
  };
  const all = [...groups.values()];
  const open = all.map((g) => g.options.filter(isFree));

  const found: Version[] = [];
  let count = 0;
  let work = 0;
  let exact = true;
  const choose = (i: number, choices: Token[]) => {
    if (count >= COUNT_LIMIT || work >= WORK_LIMIT) {
      exact = false;
      return;
    }
    work += 1;
    if (i === open.length) {
      count += 1;
      if (found.length < limit) found.push({ choices });
      return;
    }
    for (const option of open[i] ?? []) {
      if (!choices.some((c) => c.champion === option.champion)) choose(i + 1, [...choices, option]);
    }
  };
  if (all.length > 0) choose(0, []);
  return { groups: all, loose, list: found, count, exact };
}
