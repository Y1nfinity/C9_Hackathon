import { DRAFT_ORDER } from "@c9/engine";
import type { DraftAction, Drafter, Side } from "@c9/model";

// DraftGraph's mark: the 20 steps of a tournament draft in order, bans short and picks tall, each
// in its drafter's side colour, with a gap between the four phases. Drawn from the engine's draft
// order, so the logo is the real draft. Given a game, it shows that game's filled slots.

const BAR = 3;
const GAP = 1.5;
const PHASE_GAP = 4;
const PICK_H = 18;
const BAN_H = 10;
const PHASE_STARTS = new Set([7, 13, 17]);

interface Props {
  /** A game's draft: filled slots in colour, the rest blank. Without it, every slot is filled (the logo). */
  actions?: readonly Pick<DraftAction, "step" | "champion">[];
  /** Empty for a decorative strip, hidden from screen readers. */
  label?: string;
  /** Which side picks first in this game; blue when not given. */
  firstSide?: Side;
  height?: number;
}

const sideOf = (drafter: Drafter, firstSide: Side): Side => (drafter === "first" ? firstSide : firstSide === "blue" ? "red" : "blue");

export function DraftStrip({ actions, firstSide = "blue", height = 18, label = "DraftGraph" }: Props) {
  let x = 0;
  const bars = DRAFT_ORDER.map((s) => {
    if (PHASE_STARTS.has(s.step)) x += PHASE_GAP - GAP;
    const filled = !actions || actions.some((a) => a.step === s.step);
    const h = s.type === "pick" ? PICK_H : BAN_H;
    const bar = { step: s.step, x, y: PICK_H - h, h, side: sideOf(s.drafter, firstSide), filled, skipped: actions?.find((a) => a.step === s.step)?.champion === null };
    x += BAR + GAP;
    return bar;
  });
  const width = x - GAP;
  return (
    <svg
      className="draft-strip"
      viewBox={`0 0 ${width} ${PICK_H}`}
      height={height}
      width={(height * width) / PICK_H}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      {bars.map((b) => (
        <rect key={b.step} x={b.x} y={b.y} width={BAR} height={b.h} rx={0.6} className={b.filled ? (b.skipped ? "strip-bar-skip" : `strip-bar-${b.side}`) : "strip-bar-empty"} />
      ))}
    </svg>
  );
}
