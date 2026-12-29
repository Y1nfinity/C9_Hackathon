import { DRAFT_ORDER, type DraftStep } from "@c9/engine";
import type { Drafter, Party, Side } from "@c9/model";

// Splits the 20 draft steps by map side, for the broadcast-style view: each side's bans (phase 1,
// then phase 2) and picks, in the order that side makes them.

export interface SideSlots {
  side: Side;
  party: Party;
  drafter: Drafter;
  bans: [DraftStep[], DraftStep[]];
  picks: DraftStep[];
}

const other = (side: Side): Side => (side === "blue" ? "red" : "blue");

/** Blue first, then red. `side` and `drafter` are ours. */
export function slotsBySide(side: Side, drafter: Drafter): [SideSlots, SideSlots] {
  const ofDrafter = (d: Drafter) => DRAFT_ORDER.filter((s) => s.drafter === d);
  const half = (party: Party): SideSlots => {
    const d: Drafter = party === "us" ? drafter : drafter === "first" ? "second" : "first";
    const steps = ofDrafter(d);
    const bans = steps.filter((s) => s.type === "ban");
    return {
      side: party === "us" ? side : other(side),
      party,
      drafter: d,
      bans: [bans.filter((s) => s.step <= 6), bans.filter((s) => s.step > 6)],
      picks: steps.filter((s) => s.type === "pick"),
    };
  };
  const us = half("us");
  const them = half("them");
  return us.side === "blue" ? [us, them] : [them, us];
}

/**
 * A step's label as a broadcast gives it: by map side, counting that side's own bans and picks
 * (blue's first pick is B1 even when blue picks second). The app's usual labels (slotLabel) go by
 * pick order instead. Same shape as slotLabel: "R ban 2", "B3".
 */
export function mapSideLabel(step: number, ourSide: Side, ourDrafter: Drafter): string {
  const s = DRAFT_ORDER[step - 1];
  if (!s) return `Step ${step}`;
  const side = s.drafter === ourDrafter ? ourSide : other(ourSide);
  const n = DRAFT_ORDER.filter((d) => d.drafter === s.drafter && d.type === s.type).findIndex((d) => d.step === step) + 1;
  return `${side === "blue" ? "B" : "R"}${s.type === "ban" ? " ban " : ""}${n}`;
}
