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
