import type { DraftStep } from "@c9/engine";
import type { DraftAction, Drafter, Side } from "@c9/model";
import { Champ, teamName, useIndex } from "./common";
import { type DraftView, setDraftView, useDraftView } from "./draftView";
import { mapSideLabel, type SideSlots, slotsBySide } from "./sideLayout";

// The draft as a broadcast shows it: blue side on the left, red on the right, each with its bans
// along the top (phase 1, a gap, phase 2) and its five picks as cards below. Red mirrors blue, so
// both sides read outward from the middle. Labels go by map side, as on a broadcast (blue's first
// pick is B1 whoever picks first).

interface Props {
  actions: readonly DraftAction[];
  side: Side;
  drafter: Drafter;
  ourTeamId?: string;
  opponentTeamId?: string;
  /** The step being entered or changed, marked like the strip's. */
  current?: number | null;
  onSlot?: (step: number) => void;
  /** "live" is larger, for the live draft screen. */
  size?: "live" | "entry";
}

export function SideBoard({ actions, side, drafter, ourTeamId, opponentTeamId, current, onSlot, size = "entry" }: Props) {
  const index = useIndex();
  const halves = slotsBySide(side, drafter);
  const label = (step: number) => mapSideLabel(step, side, drafter);
  return (
    <div className={`side-board side-board-${size}`} role="group" aria-label="Draft by side">
      {halves.map((h) => (
        <SideHalf
          key={h.side}
          half={h}
          name={teamName(index, h.party === "us" ? ourTeamId : opponentTeamId)}
          actions={actions}
          current={current}
          onSlot={onSlot}
          size={size}
          label={label}
        />
      ))}
    </div>
  );
}

function SideHalf({ half, name, actions, current, onSlot, size, label }: { half: SideSlots; name: string; actions: readonly DraftAction[]; current?: number | null; onSlot?: (step: number) => void; size: "live" | "entry"; label: (step: number) => string }) {
  const slot = (s: DraftStep, kind: "ban" | "pick") => (
    <Slot key={s.step} step={s} kind={kind} action={actions[s.step - 1]} party={half.party} side={half.side} current={current === s.step} onSlot={onSlot} size={size} label={label(s.step)} />
  );
  return (
    <section className={`side-half side-half-${half.side}`} aria-label={`${half.side === "blue" ? "Blue" : "Red"} side, ${half.party === "us" ? "us" : "them"}`}>
      <header className="side-head">
        <span className={`side-dot side-dot-${half.side}`} aria-hidden="true" />
        <b className="side-team">{name}</b>
        {half.party === "us" && <span className="side-us">us</span>}
        <span className="side-meta">
          {half.side === "blue" ? "Blue" : "Red"}, picks {half.drafter}
        </span>
      </header>
      <div className="side-bans">
        <div className="side-ban-group">{half.bans[0].map((s) => slot(s, "ban"))}</div>
        <div className="side-ban-group">{half.bans[1].map((s) => slot(s, "ban"))}</div>
      </div>
      <div className="side-picks">{half.picks.map((s) => slot(s, "pick"))}</div>
    </section>
  );
}

function Slot({ step, kind, action, party, side, current, onSlot, size, label: full }: { step: DraftStep; kind: "ban" | "pick"; action?: DraftAction; party: "us" | "them"; side: Side; current: boolean; onSlot?: (step: number) => void; size: "live" | "entry"; label: string }) {
  const label = full.replace(" ban ", "");
  const champ = action?.champion;
  const iconSize = kind === "pick" ? (size === "live" ? 40 : 34) : size === "live" ? 28 : 24;
  return (
    <button
      type="button"
      disabled={!action || !onSlot}
      aria-pressed={current}
      className={`side-slot side-${kind} entry-${side} entry-${party}${current ? " entry-next" : ""}${action ? " side-filled" : ""}`}
      title={`${full}, ${party === "us" ? "ours" : "theirs"}${action ? `: ${champ ?? "no ban"}. Click to change it` : ""}`}
      onClick={() => onSlot?.(step.step)}
    >
      <span className="side-label">{label}</span>
      {action ? champ ? <Champ name={champ} size={iconSize} /> : <span className="entry-skip">none</span> : <span className="side-empty" style={{ width: iconSize, height: iconSize }} />}
      {kind === "pick" && <span className="side-name">{champ ?? "\u00a0"}</span>}
    </button>
  );
}

const VIEWS: { id: DraftView; label: string }[] = [
  { id: "order", label: "In order" },
  { id: "side", label: "By side" },
];

/** In order (the 20-step strip) or by side (blue left, red right). Remembered in this browser. */
export function DraftViewToggle() {
  const view = useDraftView();
  return (
    <div className="view-toggle" role="radiogroup" aria-label="Draft view">
      {VIEWS.map((v) => (
        <button key={v.id} type="button" role="radio" aria-checked={view === v.id} onClick={() => setDraftView(v.id)}>
          {v.label}
        </button>
      ))}
    </div>
  );
}
